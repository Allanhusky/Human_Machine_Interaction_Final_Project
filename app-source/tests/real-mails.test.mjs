import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { REAL_MAILS, getRealMail, calendarFile } from '../dist/real-mails.js';
import { MAILS, ALL_MAILS, initialState, transition, validState, loadState } from '../dist/state.js';

test('17 added emails and all 7 original messages are retained in stable order', () => {
  assert.equal(REAL_MAILS.length,17);
  assert.equal(MAILS.length,7);
  assert.equal(ALL_MAILS.length,24);
  assert.equal(new Set(ALL_MAILS.map(x=>x.id)).size,24);
  assert.deepEqual(ALL_MAILS.slice(17).map(x=>x.id),['recruitment','course','workshop','library','it','services','careers']);
  assert.deepEqual(REAL_MAILS.map(x=>x.received),REAL_MAILS.map(x=>x.received).sort().reverse());
});

test('distributed application contains no original screenshot files or source metadata', async () => {
  const entries=await readdir(new URL('../dist/',import.meta.url),{recursive:true});
  assert.equal(entries.some(name=>/\.(png|jpe?g|webp)$/i.test(name)),false);
  for(const mail of REAL_MAILS){
    assert.equal('sources' in mail,false);
    assert.equal('supplement' in mail,false);
    assert.doesNotMatch(JSON.stringify(mail),/[\p{Script=Han}]/u);
  }
});

test('text and status palette has sufficient calculated contrast in the declared color pairs', async () => {
  const css=await readFile(new URL('../dist/styles.css',import.meta.url),'utf8');
  const color=name=>css.match(new RegExp(`--${name}:\\s*(#[a-f0-9]{6})`,'i'))[1];
  const luminance=hex=>{
    const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
  };
  const pairs=[[color('ink'),color('paper')],[color('muted'),color('paper')],[color('muted'),'#f6f7fb'],['#ffffff',color('purple')],['#286449',color('green')],['#7b5b1a',color('amber')],['#963d48',color('rose')],[color('purple-dark'),color('purple-pale')]];
  for(const [foreground,background]of pairs){
    const [a,b]=[luminance(foreground),luminance(background)].sort((a,b)=>b-a);
    assert.ok((a+.05)/(b+.05)>=4.5,`${foreground} on ${background}`);
  }
});

test('each added message has readable details, local tasks and a dedicated English reply', () => {
  const state=initialState();
  assert.equal(validState(state),true);
  for(const mail of REAL_MAILS){
    assert.ok(mail.body.length>80,mail.id);
    assert.ok(mail.facts.length>0 && mail.tasks.length>0,mail.id);
    assert.equal(state.realMails[mail.id].reply.draft.to,mail.sender);
    const saved=loadState({getItem:()=>JSON.stringify(state)}).state;
    assert.equal(saved.realMails[mail.id].reply.draft.body,state.realMails[mail.id].reply.draft.body);
  }
});

test('course-specific dates remain distinct and unconfirmed competition deadlines are not scheduled', () => {
  const hci=getRealMail('real-hci-presentation');
  const robotics=getRealMail('real-robotics');
  const ml=getRealMail('real-ml-project');
  assert.match(hci.body,/maximum of seven minutes/);
  assert.match(robotics.body,/10–12 minutes/);
  assert.match(robotics.body,/December 9 for all groups/);
  assert.match(ml.body,/23:59 on Friday, December 11, 2026/);
  assert.equal(getRealMail('real-shaw-adaptation').expired,true);
  assert.deepEqual(getRealMail('real-vibe-competition').events,[]);
});

test('confirming a real email and correcting another never completes or deletes underlying tasks', () => {
  let state=transition(initialState(),{type:'VERIFY_REAL',mailId:'real-hci-presentation'});
  state=transition(state,{type:'TOGGLE_REAL_TASK',mailId:'real-hci-presentation',taskId:'slides'});
  const before=structuredClone(state);
  state=transition(state,{type:'CORRECT_REAL',mailId:'real-boardgame',scope:'future',context:'Not joining optional board games',expires:'2099-01-01',ruleId:'board-only'});
  assert.equal(state.realMails['real-boardgame'].removed,true);
  state=transition(state,{type:'UNDO_REAL',mailId:'real-boardgame'});
  assert.deepEqual(state,before);
  assert.equal(state.course.confirmed,false);
  assert.equal(ALL_MAILS.length,24);
});

test('real-message reply state is independent, survives unknown delivery and does not complete tasks', () => {
  let state=transition(initialState(),{type:'UPDATE_DRAFT',mailId:'real-robotics',body:'Please confirm our presentation slot.'});
  state=transition(state,{type:'UPDATE_DRAFT',mailId:'real-boardgame',body:'Are there any places left?'});
  state=transition(state,{type:'BEGIN_SEND',mailId:'real-robotics',outcome:'unknown-delivered'});
  state=transition(state,{type:'FINISH_SEND',mailId:'real-robotics'});
  assert.throws(()=>transition(state,{type:'BEGIN_SEND',mailId:'real-robotics',outcome:'success',retry:true}),/Check sent status/);
  const restored=loadState({getItem:()=>JSON.stringify(state)}).state;
  state=transition(restored,{type:'CHECK_DELIVERY',mailId:'real-robotics'});
  assert.equal(state.realMails['real-robotics'].reply.outbox.length,1);
  assert.equal(state.realMails['real-boardgame'].reply.draft.body,'Are there any places left?');
  assert.equal(state.realMails['real-boardgame'].reply.outbox.length,0);
  assert.deepEqual(state.realMails['real-robotics'].completedTasks,[]);
  assert.equal(state.recruitment.outbox.length,0);
  assert.equal(validState(state),true);
});

test('calendar export has the correct Shanghai instant, all-day boundaries and English content', () => {
  const boardgame=getRealMail('real-boardgame');
  const text=calendarFile(boardgame,boardgame.events[0]);
  assert.match(text,/DTSTART:20261129T060000Z/);
  assert.match(text,/DTEND:20261129T100000Z/);
  for(const line of text.split('\r\n')) assert.ok(Buffer.byteLength(line)<=75);
  const robotics=getRealMail('real-robotics');
  assert.match(calendarFile(robotics,robotics.events[1]),/DTSTART;VALUE=DATE:20261209/);
  assert.match(calendarFile(robotics,robotics.events[1]),/DTEND;VALUE=DATE:20261210/);
  assert.doesNotMatch(text,/[\p{Script=Han}]/u);
});
