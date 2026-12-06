import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { createApp } from '../dist/app.js';
import { STORAGE_KEY, ORIGINAL_BODY, REVISED_BODY, ALL_MAILS } from '../dist/state.js';
import { REAL_MAILS } from '../dist/real-mails.js';

const html = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8');

function setup(saved, extra = {}) {
  const dom = new JSDOM(html, { url: 'http://localhost:5173/' });
  const { document: doc, localStorage: storage } = dom.window;
  dom.window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  dom.window.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  if (saved) storage.setItem(STORAGE_KEY, saved);
  let deliveryOutcome = 'success';
  const app = createApp({ document: doc, storage, delay: async () => {}, deliveryOutcome: () => deliveryOutcome, ...extra });
  const click = (action, selector = '') => {
    const element = doc.querySelector(`[data-action="${action}"]${selector}`);
    assert.ok(element, `Missing control: ${action}${selector}`);
    assert.equal(element.disabled, false, `Disabled control: ${action}`);
    element.click();
  };
  const input = (id, value) => {
    const element = doc.getElementById(id);
    assert.ok(element, `Missing input ${id}`);
    element.value = value;
    element.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  };
  return { dom, doc, storage, app, click, input, setOutcome(value) { deliveryOutcome=value; }, close() { app.destroy(); dom.window.close(); } };
}

test('T1: returning from source evidence does not confirm; explicit confirmation does', () => {
  const ctx = setup();
  try {
    ctx.click('mail', '[data-mail="course"]'); ctx.click('course-evidence');
    assert.match(ctx.doc.querySelector('.evidence').textContent, /Friday at 17:00/);
    ctx.click('course-back');
    assert.equal(ctx.app.getState().course.confirmed, false);
    ctx.click('course-evidence'); ctx.click('confirm-course');
    assert.equal(ctx.app.getState().course.confirmed, true);
    assert.match(ctx.doc.querySelector('#assistant').textContent, /Task not completed/);
    assert.equal(ctx.doc.querySelectorAll('.mail-row').length, ALL_MAILS.length);
  } finally { ctx.close(); }
});

test('T2: cancelling does nothing; confirmed removal keeps mail and Undo restores the suggestion', () => {
  const ctx = setup();
  try {
    const originalIds = [...ctx.doc.querySelectorAll('.mail-row')].map(x => x.dataset.mail);
    ctx.click('mail', '[data-mail="workshop"]'); ctx.click('correct-workshop'); ctx.click('preview-correction'); ctx.click('workshop-cancel');
    assert.equal(ctx.app.getState().workshop.removed, false);
    ctx.click('correct-workshop'); ctx.click('preview-correction'); ctx.click('confirm-correction');
    assert.equal(ctx.app.getState().workshop.removed, true);
    assert.deepEqual([...ctx.doc.querySelectorAll('.mail-row')].map(x => x.dataset.mail), originalIds);
    assert.match(ctx.doc.querySelector('#reader').textContent, /Registration is optional/);
    ctx.click('undo-correction');
    assert.equal(ctx.app.getState().workshop.removed, false);
  } finally { ctx.close(); }
});

test('T2 future rule: validate fields, preview actual input, disable and undo locally', () => {
  const ctx = setup();
  try {
    ctx.click('mail', '[data-mail="workshop"]'); ctx.click('correct-workshop');
    const radio = ctx.doc.querySelector('input[value="future"]');
    radio.checked = true;
    radio.dispatchEvent(new ctx.dom.window.Event('change', { bubbles: true }));
    ctx.click('preview-correction');
    assert.match(ctx.doc.querySelector('#assistant [role="alert"]').textContent, /context and an expiry/);
    ctx.input('rule-context', 'Optional workshops this term'); ctx.input('rule-expires', '2099-01-01');
    ctx.click('preview-correction');
    assert.match(ctx.doc.querySelector('#reader').textContent, /Optional workshops this term/);
    ctx.click('confirm-correction'); ctx.click('workshop-rules'); ctx.click('disable-rule');
    assert.equal(ctx.app.getState().workshop.rules[0].active, false);
    ctx.click('workshop-back'); ctx.click('undo-correction');
    assert.equal(ctx.app.getState().workshop.rules.length, 0);
  } finally { ctx.close(); }
});

test('T3: conflict sources remain separate and evidence navigation preserves pending status', () => {
  const ctx = setup();
  try {
    ctx.click('mail', '[data-mail="recruitment"]'); ctx.click('compare-dates');
    assert.match(ctx.doc.querySelector('#reader').textContent, /Friday at 17:00/);
    assert.match(ctx.doc.querySelector('#reader').textContent, /Thursday at 17:00/);
    ctx.click('attachment-evidence');
    assert.match(ctx.doc.querySelector('.evidence').textContent, /Thursday at 17:00/);
    ctx.click('compare-dates'); ctx.click('email-evidence'); ctx.click('compare-dates'); ctx.click('keep-pending');
    assert.equal(ctx.app.getState().recruitment.deadline, 'pending');
    assert.equal(ctx.app.getState().recruitment.portfolioCompleted, false);
  } finally { ctx.close(); }
});

test('T3: editable wording survives save, failed send, leaving, refresh and successful retry', async () => {
  const ctx = setup();
  let saved;
  try {
    ctx.click('mail', '[data-mail="recruitment"]'); ctx.click('prepare-reply'); ctx.click('edit-draft');
    ctx.input('draft-subject', 'Please confirm the correct portfolio date');
    ctx.input('draft-body', 'Hello team,\nCould you confirm Thursday or Friday?\nBest, Alex');
    ctx.click('save-draft'); ctx.click('resume-draft'); ctx.click('edit-draft');
    assert.equal(ctx.doc.getElementById('draft-body').value, 'Hello team,\nCould you confirm Thursday or Friday?\nBest, Alex');
    ctx.click('review-draft'); ctx.click('request-send');
    ctx.setOutcome('failure');
    ctx.click('confirm-send');
    await ctx.app.whenIdle();
    assert.equal(ctx.app.getState().recruitment.delivery, 'failed');
    assert.equal(ctx.app.getState().recruitment.outbox.length, 0);
    ctx.click('return-with-draft');
    saved = ctx.storage.getItem(STORAGE_KEY);
  } finally { ctx.close(); }
  const restored = setup(saved);
  try {
    restored.click('mail', '[data-mail="recruitment"]'); restored.click('resume-draft'); restored.click('edit-draft');
    assert.equal(restored.doc.getElementById('draft-subject').value, 'Please confirm the correct portfolio date');
    assert.match(restored.doc.getElementById('draft-body').value, /Best, Alex/);
    restored.click('review-draft'); restored.click('retry-send');
    await restored.app.whenIdle();
    assert.equal(restored.app.getState().recruitment.delivery, 'sent');
    assert.equal(restored.app.getState().recruitment.outbox.length, 1);
    assert.equal(restored.app.getState().recruitment.deadline, 'pending');
    assert.match(restored.doc.querySelector('#assistant').textContent, /Interview not completed/);
  } finally { restored.close(); }
});

test('T3: double activation cannot create duplicate simulated sends', async () => {
  let finish;
  const ctx = setup(undefined, { delay: () => new Promise(resolve => { finish = resolve; }) });
  try {
    ctx.click('mail', '[data-mail="recruitment"]'); ctx.click('prepare-reply'); ctx.click('edit-draft'); ctx.click('review-draft'); ctx.click('request-send');
    const sendButton = ctx.doc.querySelector('[data-action="confirm-send"]');
    sendButton.click();
    sendButton.click();
    assert.equal(ctx.app.getState().recruitment.outbox.length, 0);
    finish();
    await ctx.app.whenIdle();
    assert.equal(ctx.app.getState().recruitment.outbox.length, 1);
  } finally { ctx.close(); }
});

test('draft text is escaped in review and empty messages cannot be sent', () => {
  const ctx = setup();
  try {
    ctx.click('mail', '[data-mail="recruitment"]'); ctx.click('prepare-reply'); ctx.click('edit-draft'); ctx.input('draft-body', '   '); ctx.click('review-draft');
    assert.match(ctx.doc.querySelector('#assistant [role="alert"]').textContent, /Add a subject and a message/);
    ctx.input('draft-body', '<img src=x onerror="alert(1)"> is plain text.'); ctx.click('review-draft');
    assert.equal(ctx.doc.querySelector('#reader img'), null);
    assert.match(ctx.doc.querySelector('.draft-body').textContent, /<img src=x/);
  } finally { ctx.close(); }
});

test('informational messages open and resetting returns directly to the first email', () => {
  const ctx = setup();
  try {
    for (const id of ['library', 'it', 'services', 'careers']) {
      ctx.click('mail', `[data-mail="${id}"]`);
      assert.match(ctx.doc.querySelector('#assistant').textContent, /No action identified/);
    }
    ctx.click('mail', '[data-mail="course"]'); ctx.click('course-evidence'); ctx.click('confirm-course');
    ctx.click('reset-dialog'); ctx.click('reset');
    assert.equal(ctx.app.getState().course.confirmed, false);
    assert.equal(ctx.doc.querySelectorAll('.mail-row').length, ALL_MAILS.length);
    assert.equal(ctx.doc.querySelector('.real-subject').textContent, ALL_MAILS[0].subject);
  } finally { ctx.close(); }
});

test('T3: direct retry after a definite failure sends once with the same wording', async () => {
  const ctx = setup();
  try {
    ctx.click('mail', '[data-mail="recruitment"]'); ctx.click('prepare-reply'); ctx.click('edit-draft');
    ctx.input('draft-body', 'Please clarify the portfolio deadline.');
    ctx.click('review-draft'); ctx.click('request-send');
    ctx.setOutcome('failure');
    ctx.click('confirm-send'); await ctx.app.whenIdle();
    assert.equal(ctx.app.getState().recruitment.outbox.length, 0);
    ctx.click('retry-send'); await ctx.app.whenIdle();
    const recruitment = ctx.app.getState().recruitment;
    assert.equal(recruitment.outbox.length, 1);
    assert.equal(recruitment.outbox[0].body, 'Please clarify the portfolio deadline.');
    assert.equal(recruitment.deadline, 'pending');
  } finally { ctx.close(); }
});

test('blocked browser storage shows a warning and does not claim the draft survived refresh', () => {
  const ctx = setup(undefined, { storage: { getItem() { return null; }, setItem() { throw new Error('Storage blocked'); } } });
  try {
    ctx.click('mail', '[data-mail="recruitment"]'); ctx.click('prepare-reply'); ctx.click('edit-draft'); ctx.input('draft-body', 'A temporary draft');
    assert.equal(ctx.doc.getElementById('storage-warning').hidden, false);
    assert.match(ctx.doc.getElementById('save-status').textContent, /kept for this visit/);
    assert.match(ctx.doc.getElementById('storage-warning').textContent, /may be lost/);
  } finally { ctx.close(); }
});

test('Prepared-draft labels match selection, and custom text is not replaced silently', () => {
  const ctx = setup();
  try {
    ctx.click('mail', '[data-mail="recruitment"]'); ctx.click('prepare-reply');
    assert.match(ctx.doc.querySelector('#assistant').textContent, /Review the recipient and selected draft/);
    assert.equal(ctx.doc.querySelector('.draft-body').textContent, ORIGINAL_BODY);
    ctx.click('use-revised');
    assert.equal(ctx.doc.querySelector('.draft-body').textContent, REVISED_BODY);
    assert.equal(ctx.doc.querySelector('[data-action="restore-original"]').textContent, 'Restore original draft');
    ctx.click('restore-original');
    assert.equal(ctx.doc.querySelector('.draft-body').textContent, ORIGINAL_BODY);
    ctx.click('edit-draft'); ctx.input('draft-body', 'My own clarification.'); ctx.click('review-draft');
    ctx.click('use-revised');
    assert.equal(ctx.doc.querySelector('#replace-draft-dialog').hasAttribute('open'), true);
    ctx.click('cancel-template');
    assert.equal(ctx.app.getState().recruitment.draft.body, 'My own clarification.');
    ctx.click('use-revised'); ctx.click('confirm-template');
    assert.equal(ctx.app.getState().recruitment.draft.body, REVISED_BODY);
    assert.equal(ctx.app.getState().recruitment.outbox.length, 0);
  } finally { ctx.close(); }
});

test('unknown accepted delivery offers status check, not another send; Sent shows one reply', async () => {
  const ctx = setup();
  try {
    ctx.click('mail', '[data-mail="recruitment"]'); ctx.click('prepare-reply'); ctx.click('use-revised'); ctx.click('request-send');
    ctx.setOutcome('unknown-delivered');
    ctx.click('confirm-send'); await ctx.app.whenIdle();
    assert.equal(ctx.app.getState().recruitment.delivery, 'unknown');
    assert.equal(ctx.doc.querySelector('[data-action="retry-send"]'), null);
    assert.equal(ctx.doc.querySelector('[data-action="edit-draft"]'), null);
    ctx.click('check-delivery');
    assert.equal(ctx.app.getState().recruitment.outbox.length, 1);
    ctx.click('sent');
    assert.equal(ctx.doc.querySelector('.draft-body').textContent, REVISED_BODY);
    assert.equal(ctx.doc.querySelector('#nav-sent').getAttribute('aria-current'), 'page');
    assert.equal(ctx.doc.querySelector('#sent-count').textContent, '1');
  } finally { ctx.close(); }
});

test('unknown not-delivered result enables one retry after checking and preserves the selected draft', async () => {
  const ctx = setup();
  try {
    ctx.click('mail', '[data-mail="recruitment"]'); ctx.click('prepare-reply'); ctx.click('use-revised'); ctx.click('request-send');
    ctx.setOutcome('unknown-not-delivered');
    ctx.click('confirm-send'); await ctx.app.whenIdle();
    ctx.click('check-delivery');
    assert.equal(ctx.app.getState().recruitment.delivery, 'failed');
    assert.equal(ctx.app.getState().recruitment.outbox.length, 0);
    ctx.click('retry-send'); await ctx.app.whenIdle();
    assert.equal(ctx.app.getState().recruitment.retries, 1);
    assert.equal(ctx.app.getState().recruitment.outbox[0].body, REVISED_BODY);
    assert.equal(ctx.app.getState().recruitment.deadline, 'pending');
  } finally { ctx.close(); }
});

test('search and filters keep chronological order and clearing restores all original emails', () => {
  const ctx = setup();
  try {
    const original = [...ctx.doc.querySelectorAll('.mail-row')].map(x => x.dataset.mail);
    ctx.input('mail-search', 'Interview and portfolio');
    assert.deepEqual([...ctx.doc.querySelectorAll('.mail-row')].map(x => x.dataset.mail), ['recruitment']);
    ctx.input('mail-search', 'nothing-matches-this-query');
    assert.match(ctx.doc.querySelector('#mail-list').textContent, /No matching/);
    ctx.click('clear-search');
    assert.deepEqual([...ctx.doc.querySelectorAll('.mail-row')].map(x => x.dataset.mail), original);
    ctx.click('filter-review');
    assert.deepEqual([...ctx.doc.querySelectorAll('.mail-row')].map(x => x.dataset.mail).filter(id=>!id.startsWith('real-')), ['recruitment', 'course', 'workshop']);
    ctx.click('mail', '[data-mail="course"]'); ctx.click('course-evidence'); ctx.click('confirm-course');
    assert.deepEqual([...ctx.doc.querySelectorAll('.mail-row')].map(x => x.dataset.mail).filter(id=>!id.startsWith('real-')), ['recruitment', 'workshop']);
    ctx.click('filter-all');
    assert.deepEqual([...ctx.doc.querySelectorAll('.mail-row')].map(x => x.dataset.mail), original);
  } finally { ctx.close(); }
});

test('global rule list reflects scoped creation, disabling and a later local Undo', () => {
  const ctx = setup();
  try {
    ctx.click('mail', '[data-mail="workshop"]'); ctx.click('correct-workshop');
    const radio = ctx.doc.querySelector('input[value="future"]');
    radio.checked = true; radio.dispatchEvent(new ctx.dom.window.Event('change', { bubbles: true }));
    ctx.input('rule-context', 'Optional workshops this term'); ctx.input('rule-expires', '2099-01-01');
    ctx.click('preview-correction'); ctx.click('confirm-correction'); ctx.click('rules');
    assert.match(ctx.doc.querySelector('#reader').textContent, /Optional workshops this term/);
    ctx.click('disable-rule');
    assert.match(ctx.doc.querySelector('#reader').textContent, /Turned off/);
    ctx.click('mail', '[data-mail="workshop"]'); ctx.click('undo-correction'); ctx.click('rules');
    assert.match(ctx.doc.querySelector('#reader').textContent, /No rules yet/);
  } finally { ctx.close(); }
});

test('every real email opens with the correct English content and operational task controls', () => {
  const ctx=setup();
  try{
    for(const mail of REAL_MAILS){
      ctx.click('mail',`[data-mail="${mail.id}"]`);
      assert.equal(ctx.doc.querySelector('.real-subject').textContent,mail.subject);
      assert.equal(ctx.doc.querySelectorAll('[data-real-task]').length,mail.tasks.length);
      assert.equal(ctx.doc.querySelector('[data-action="real-source"]'),null);
      assert.ok(ctx.doc.querySelector('[data-action="prepare-reply"]'));
    }
    assert.equal(ctx.doc.querySelectorAll('.mail-row').length,24);
  }finally{ctx.close();}
});

test('Presentation detail confirmation leaves local task completion and legacy course untouched', () => {
  const ctx=setup();
  try{
    ctx.click('mail','[data-mail="real-hci-presentation"]');ctx.click('real-evidence');
    assert.match(ctx.doc.querySelector('#reader').textContent,/Seven minutes/);
    ctx.click('real-back');
    assert.equal(ctx.app.getState().realMails['real-hci-presentation'].verified,false);
    ctx.click('real-evidence');ctx.click('real-verify');
    assert.equal(ctx.app.getState().realMails['real-hci-presentation'].verified,true);
    assert.deepEqual(ctx.app.getState().realMails['real-hci-presentation'].completedTasks,[]);
    assert.equal(ctx.app.getState().course.confirmed,false);
    const task=ctx.doc.querySelector('[data-real-task="slides"]');
    task.checked=true;task.dispatchEvent(new ctx.dom.window.Event('change',{bubbles:true}));
    assert.deepEqual(ctx.app.getState().realMails['real-hci-presentation'].completedTasks,['slides']);
  }finally{ctx.close();}
});

test('real board-game correction supports cancel, preview and local Undo without changing the original mail', () => {
  const ctx=setup();
  try{
    ctx.click('mail','[data-mail="real-boardgame"]');ctx.click('real-correct');ctx.click('real-preview');ctx.click('real-cancel');
    assert.equal(ctx.app.getState().realMails['real-boardgame'].removed,false);
    ctx.click('real-correct');ctx.click('real-preview');ctx.click('real-confirm-correction');
    assert.equal(ctx.app.getState().realMails['real-boardgame'].removed,true);
    assert.match(ctx.doc.querySelector('#reader').textContent,/Capacity: 12 participants/);
    assert.equal(ctx.doc.querySelectorAll('.mail-row').length,24);
    ctx.click('real-undo');
    assert.equal(ctx.app.getState().realMails['real-boardgame'].removed,false);
    assert.equal(ctx.app.getState().workshop.removed,false);
  }finally{ctx.close();}
});

test('real robotics draft survives failed send and refresh, then checks uncertain accepted delivery without resending', async () => {
  const ctx=setup();let saved;
  try{
    ctx.click('mail','[data-mail="real-robotics"]');ctx.click('prepare-reply');ctx.click('use-revised');ctx.click('edit-draft');
    ctx.input('draft-body','Hello, could you confirm our presentation slot and exam venue?');
    ctx.click('review-draft');ctx.click('request-send');
    ctx.setOutcome('failure');
    ctx.click('confirm-send');await ctx.app.whenIdle();ctx.click('return-with-draft');
    saved=ctx.storage.getItem(STORAGE_KEY);
  }finally{ctx.close();}
  const restored=setup(saved);
  try{
    restored.click('mail','[data-mail="real-robotics"]');restored.click('resume-draft');
    assert.match(restored.doc.querySelector('.draft-body').textContent,/confirm our presentation slot/);
    assert.match(restored.doc.querySelector('#reader').textContent,/Robotics Teaching Team/);
    restored.click('retry-send');await restored.app.whenIdle();
    assert.equal(restored.app.getState().realMails['real-robotics'].reply.outbox.length,1);
    assert.deepEqual(restored.app.getState().realMails['real-robotics'].completedTasks,[]);
    assert.equal(restored.app.getState().recruitment.outbox.length,0);
    restored.click('sent');assert.match(restored.doc.querySelector('#reader').textContent,/confirm our presentation slot/);
    restored.click('mail','[data-mail="real-hci-presentation"]');restored.click('prepare-reply');restored.click('request-send');
    restored.setOutcome('unknown-delivered');
    restored.click('confirm-send');await restored.app.whenIdle();
    assert.equal(restored.doc.querySelector('[data-action="retry-send"]'),null);
    restored.click('check-delivery');
    assert.equal(restored.app.getState().realMails['real-hci-presentation'].reply.outbox.length,1);
    restored.click('sent');assert.equal(restored.doc.querySelectorAll('.sent-message').length,2);
  }finally{restored.close();}
});

test('all mailbox views use English and omit screenshot, provenance and project labels', () => {
  const ctx=setup();
  const check=()=>{
    assert.doesNotMatch(ctx.doc.body.textContent,/[\p{Script=Han}]/u);
    assert.doesNotMatch(ctx.doc.body.textContent,/screenshot|HCI|partD|source attribution|\bdemo\b|sample workspace|simulated|quick guide|recovery scenario/i);
    assert.equal(ctx.doc.querySelector('#source-dialog, [data-action="real-source"], .mail-origin, #guide-dialog, [data-action="guide"], .overview-intro, .demo-controls, #delivery-outcome, img'),null);
  };
  try{
    check();
    assert.equal(ctx.doc.querySelector('.real-subject').textContent, ALL_MAILS[0].subject);
    for(const mail of ALL_MAILS){
      ctx.click('mail',`[data-mail="${mail.id}"]`);check();
      if(mail.id.startsWith('real-')){
        ctx.click('real-evidence');check();ctx.click('real-back');
        ctx.click('real-correct');check();ctx.click('real-preview');check();ctx.click('real-cancel');
        ctx.click('prepare-reply');check();ctx.click('edit-draft');check();ctx.click('review-draft');
        ctx.click('request-send');check();ctx.click('cancel-send');
      }
    }
    ctx.click('rules');check();ctx.click('sent');check();
  }finally{ctx.close();}
});

test('calendar export and category filters preserve independent task progress and all 24 messages', () => {
  let download;
  const ctx=setup(undefined,{onDownload:value=>{download=value;}});
  const category=value=>{
    const select=ctx.doc.getElementById('mail-category');
    select.value=value;select.dispatchEvent(new ctx.dom.window.Event('change',{bubbles:true}));
  };
  try{
    category('events');
    assert.equal(ctx.doc.querySelectorAll('.mail-row').length,14);
    ctx.click('mail','[data-mail="real-boardgame"]');ctx.click('real-calendar');
    assert.equal(download.filename,'harmonia-blood-on-the-clocktower.ics');
    assert.match(download.text,/DTSTART:20261129T060000Z/);
    assert.deepEqual(ctx.app.getState().realMails['real-boardgame'].exportedEvents,['boardgame']);
    assert.deepEqual(ctx.app.getState().realMails['real-boardgame'].completedTasks,[]);
    category('course');
    assert.equal(ctx.doc.querySelectorAll('.mail-row').length,5);
    category('other');
    assert.deepEqual([...ctx.doc.querySelectorAll('.mail-row')].map(x=>x.dataset.mail),['recruitment','library','it','services','careers']);
    category('all');
    assert.equal(ctx.doc.querySelectorAll('.mail-row').length,24);
  }finally{ctx.close();}
});

test('generated real-email controls have text names and explicitly associated input labels', () => {
  const ctx=setup();
  const check=()=>{
    for(const control of ctx.doc.querySelectorAll('button')) assert.ok(control.getAttribute('aria-label')?.trim() || control.textContent.trim(),'Unnamed button');
    for(const control of ctx.doc.querySelectorAll('input,textarea,select')) assert.ok(control.getAttribute('aria-label')?.trim() || control.labels?.length,`Unlabelled ${control.id}`);
    for(const image of ctx.doc.querySelectorAll('img')) assert.ok(image.hasAttribute('alt'),'Image without alt');
  };
  try{
    for(const mail of REAL_MAILS){ctx.click('mail',`[data-mail="${mail.id}"]`);check();}
    ctx.click('mail','[data-mail="real-boardgame"]');ctx.click('real-correct');check();
    ctx.click('real-cancel');ctx.click('prepare-reply');ctx.click('edit-draft');check();
    ctx.click('review-draft');ctx.click('request-send');check();
  }finally{ctx.close();}
});
