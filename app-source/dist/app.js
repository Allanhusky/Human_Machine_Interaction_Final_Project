import { MAILS, ALL_MAILS, loadState, saveState, transition, validateRule, localToday } from './state.js';
import { REAL_MAILS, getRealMail, calendarFile } from './real-mails.js';
import { realReader, realAssistant } from './real-mail-ui.js';

const escapeHTML = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const paths = {
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/>',
  source: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  edit: '<path d="m16 3 5 5-12 12-6 1 1-6Z M14 5l5 5"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 17h.01"/>',
  shield: '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Z"/><path d="m8 12 3 3 5-6"/>',
  send: '<path d="m21 3-7 18-4-7-7-4Z M10 14l5-5"/>',
  clip: '<path d="m8 13 6-6a3 3 0 0 1 4 4l-8 8a5 5 0 0 1-7-7l9-9"/>',
  rules: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="8" cy="18" r="2" fill="currentColor"/>',
};
const icon = (name, className = '') => `<svg class="icon ${className}" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] ?? paths.mail}</svg>`;
const buttonIcons = { 'confirm-course': 'check', 'course-evidence': 'source', 'confirm-correction': 'check', 'undo-correction': 'clock', 'correct-workshop': 'edit', 'compare-dates': 'source', 'prepare-reply': 'edit', 'resume-draft': 'edit', 'confirm-send': 'send', 'request-send': 'send', 'check-delivery': 'shield', 'edit-draft': 'edit' };
const button = (action, label, kind = 'secondary', extra = '') => `<button class="button ${kind}" data-action="${action}" ${extra}>${buttonIcons[action] ? icon(buttonIcons[action]) : ''}<span>${label}</span></button>`;
const card = (title, body, kind = '', extra = '') => `<div class="card ${kind} ${extra}"><strong>${title}</strong><div class="card-copy">${body}</div></div>`;
const notice = (title, body, kind = 'neutral') => `<div class="notice ${kind}"><strong>${title}</strong><div class="card-copy">${body}</div></div>`;

export function createApp(options = {}) {
  const doc = options.document ?? globalThis.document;
  let storage = options.storage;
  if (storage === undefined) {
    try { storage = doc.defaultView.localStorage; } catch { storage = null; }
  }
  const loaded = loadState(storage);
  let state = loaded.state;
  let warning = loaded.warning;
  let persisted = !warning;
  const freshUI = () => ({ mail: ALL_MAILS[0].id, panel: 'real', scope: 'current', context: '', expires: '', error: '', query: '', filter: 'all', category: 'all', pendingTemplate: null, sending: false, attachmentIndex: 0 });
  let ui = freshUI();
  let toastTimer;
  let pending = Promise.resolve();
  let destroyed = false;
  const delay = options.delay ?? (ms => new Promise(resolve => setTimeout(resolve, ms)));

  function activeRealId() { return getRealMail(ui.mail)?.id ?? null; }
  function replyFor(mailId = activeRealId()) { return mailId ? state.realMails[mailId].reply : state.recruitment; }
  function realContext() { return {mail: getRealMail(ui.mail), record: state.realMails[ui.mail], ui, persisted, h: {escapeHTML, icon, button, card, notice, heading: assistantHeading}}; }
  function sentMessages() { return [...state.recruitment.outbox.map(message => ({...message, mailId:'recruitment'})), ...REAL_MAILS.flatMap(mail => state.realMails[mail.id].reply.outbox.map(message => ({...message,mailId:mail.id})))].sort((a,b) => b.sentAt.localeCompare(a.sentAt)); }
  function allRules() { return [...state.workshop.rules.map(rule=>({...rule,mailId:null})), ...REAL_MAILS.flatMap(mail=>state.realMails[mail.id].rules.map(rule=>({...rule,mailId:mail.id})))]; }
  function unknownReplies() { return [...(state.recruitment.delivery==='unknown'?[{id:'recruitment',subject:state.recruitment.draft.subject}]:[]), ...REAL_MAILS.filter(mail=>state.realMails[mail.id].reply.delivery==='unknown').map(mail=>({id:mail.id,subject:mail.subject}))]; }

  function announce(message) { doc.querySelector('#announcer').textContent = message; }
  function toast(message) {
    const node = doc.querySelector('#toast');
    node.textContent = message;
    node.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { node.hidden = true; }, 3500);
    announce(message);
  }

  function updateWarning() {
    const node = doc.querySelector('#storage-warning');
    node.textContent = warning;
    node.hidden = !warning;
  }

  function dispatch(action) {
    state = transition(state, action);
    persisted = saveState(storage, state);
    if (!persisted) warning = 'Browser storage is unavailable. Your changes are kept for this visit, but may be lost when you close or refresh the page.';
    updateWarning();
    options.onState?.(structuredClone(state));
  }

  function select(mail, panel) {
    ui.mail = mail;
    ui.panel = panel ?? (getRealMail(mail) ? 'real' : mail);
    ui.error = '';
    render();
  }

  function assistantHeading(title) {
    return `<div class="assistant-masthead"><span class="assistant-mark" aria-hidden="true">✳</span><span>Action assistant</span></div><h2 id="assistant-title" tabindex="-1">${title}</h2>`;
  }

  function needsReview(mail) {
    const record=state.realMails[mail.id];
    return record ? !record.removed && (!record.verified || record.completedTasks.length<mail.tasks.length || ['failed','unknown'].includes(record.reply.delivery))
      : mail.id==='recruitment' || (mail.id==='course'&&!state.course.confirmed) || (mail.id==='workshop'&&!state.workshop.removed);
  }

  function categoryOf(mail) {
    if(mail.kind==='required'||mail.kind==='conditional'||mail.id==='course')return 'course';
    if(getRealMail(mail.id)||mail.id==='workshop')return 'events';
    return 'other';
  }

  function filteredMails() {
    return ALL_MAILS.filter(mail=>{
      const matches=`${mail.sender} ${mail.subject} ${mail.preview} ${mail.body??''}`.toLowerCase().includes(ui.query.trim().toLowerCase());
      return matches && (ui.category==='all'||categoryOf(mail)===ui.category) && (ui.filter==='all'||needsReview(mail));
    });
  }

  function mailListHTML() {
    const mails = filteredMails();
    return mails.length ? mails.map(mail => {
      let preview = mail.preview;
      const record = state.realMails[mail.id];
      if (record?.removed) preview = 'Suggestion removed · Email kept';
      else if (record?.reply.delivery==='sent') preview = 'Clarification sent · Tasks still open';
      else if (record?.reply.delivery==='unknown') preview = 'Delivery unknown · Check before retrying';
      else if (record?.reply.hasDraft) preview = 'Draft saved · Not sent';
      else if (record?.verified) preview = 'Details confirmed · '+mail.preview;
      if (mail.id === 'course' && state.course.confirmed) preview = 'Interpretation confirmed · Task open';
      if (mail.id === 'workshop' && state.workshop.removed) preview = 'Suggestion removed · Email kept';
      if (mail.id === 'recruitment') {
        if (state.recruitment.delivery === 'sent') preview = 'Clarification sent · Deadline pending';
        else if (state.recruitment.delivery === 'unknown') preview = 'Delivery unknown · Check status';
        else if (state.recruitment.hasDraft) preview = 'Draft saved · Deadline pending';
      }
      return `<button class="mail-row${ui.mail === mail.id ? ' active' : ''}" data-action="mail" data-mail="${mail.id}" aria-controls="reader assistant" ${ui.mail === mail.id ? 'aria-current="true"' : ''}><span class="mail-row-top"><span class="sender-avatar ${mail.color}" aria-hidden="true">${mail.initials}</span><span class="mail-sender">${escapeHTML(mail.sender)}</span><span class="mail-time">${mail.time}</span></span><span class="mail-subject">${escapeHTML(mail.subject)}</span><span class="mail-preview">${escapeHTML(preview)}</span></button>`;
    }).join('') : `<div class="empty-search">${icon('search')}<strong>No matching messages</strong><p>Try another search or show all mail.</p>${button('clear-search', 'Show all mail')}</div>`;
  }

  function inboxHTML() {
    return `<div class="inbox-header"><div class="title-row"><h1>Inbox</h1><span class="total-count">${ALL_MAILS.length}</span></div><label class="search-field">${icon('search')}<input id="mail-search" type="search" placeholder="Search your mail" value="${escapeHTML(ui.query)}" aria-label="Search your mail" autocomplete="off"></label><label class="category-filter">Category<select id="mail-category"><option value="all" ${ui.category==='all'?'selected':''}>All categories</option><option value="course" ${ui.category==='course'?'selected':''}>Courses and projects</option><option value="events" ${ui.category==='events'?'selected':''}>Events and invitations</option><option value="other" ${ui.category==='other'?'selected':''}>Other messages</option></select></label><div class="mail-filters" role="group" aria-label="Filter messages"><button data-action="filter-all" aria-pressed="${ui.filter==='all'}">All mail</button><button data-action="filter-review" aria-pressed="${ui.filter==='review'}">Needs review</button></div><div class="list-meta"><span>Newest first</span><span id="mail-count">${filteredMails().length} messages</span></div></div><div class="mail-list" id="mail-list">${mailListHTML()}</div>`;
  }

  function messageHeading(mail) {
    return `<div class="reader-topline"><span class="eyebrow">MESSAGE</span><span class="category-tag">${mail.category}</span></div><h2>${mail.subject}</h2><div class="sender-line"><span class="sender-avatar ${mail.color}" aria-hidden="true">${mail.initials}</span><div><strong>${mail.sender}</strong><span class="meta">To: Alex Morgan</span></div><time>${mail.received}</time></div><div class="divider"></div>`;
  }

  function courseReader() {
    const evidence = ui.panel === 'course-evidence';
    return messageHeading(MAILS.find(x => x.id === 'course')) + `<div class="message-body"><p>Hi Alex,</p><p>Please submit Assignment 2 as a PDF via Blackboard by Friday at 17:00.</p><p class="muted">The appendix is optional.</p></div>`
      + (evidence ? `<span class="section-label">REQUIREMENT IN THE ORIGINAL MESSAGE</span><div class="evidence"><span class="source-heading">COURSE TEACHING TEAM · BLACKBOARD INSTRUCTIONS</span><blockquote><mark>“Please submit Assignment 2 as a PDF through Blackboard by Friday at 17:00.”</mark></blockquote><p class="muted">The appendix is optional.</p></div>` : `<span class="section-label">REQUIREMENT CHECK</span><div class="two-cols">${card('Deliverable', 'Assignment 2 as a PDF via Blackboard.')}${card('Deadline', 'Friday at 17:00. Submission is still outstanding.')}</div>${card('Course Teaching Team', 'This message contains the course requirement. Confirmation in Aster Mail records your interpretation; it does not submit your assignment.', 'white')}`)
      + (state.course.confirmed ? notice('Interpretation confirmed', 'You confirmed the requirement. The course email remains in the inbox. Assignment 2 has not been submitted.', 'success') : '');
  }

  function workshopReader() {
    const preview = ui.panel === 'workshop-preview';
    return messageHeading(MAILS.find(x => x.id === 'workshop')) + `<div class="message-body"><p>Hi Alex,</p><p>Registration is optional. Students who want to attend can use the registration link.</p><p>If you do not plan to attend, there is nothing to do.</p></div><span class="section-label">INVITATION CONTEXT</span><div class="two-cols">${card('Who needs to register?', 'Only students who plan to attend the design workshop.', 'white')}${card('What happens to the email?', 'The invitation remains available after a correction.', 'white')}</div>`
      + (preview ? notice('Preview: what will change', `Remove the registration suggestion for this message. ${ui.scope === 'future' ? `Create one rule for “${escapeHTML(ui.context)}”, expiring ${escapeHTML(ui.expires)}.` : 'No future rule will be created.'} The original email and all other tasks stay unchanged.`, 'purple') : '')
      + (state.workshop.removed ? notice('Effect on the task list', 'The registration suggestion has been removed for this message. The original invitation is unchanged.', 'success') : '');
  }

  function recruitmentBody() {
    return `<div class="message-body"><p>Hi Alex,</p><p>Please confirm your interview by <strong>Wednesday at 12:00</strong>. Submit your portfolio by <strong>Friday at 17:00</strong>.</p><p class="muted">The attached guide contains portfolio instructions.</p></div><button class="card attachment" data-action="attachment-evidence"><span class="attachment-symbol">${icon('source')}</span><span><strong>Candidate_Guide.pdf</strong><span class="card-copy">2 pages · Page 1 available · Page 2 not read</span></span>${icon('clip')}</button>`;
  }

  function draftPreview(kind = 'Saved draft') {
    const r = state.recruitment;
    const sent = r.delivery === 'sent';
    const draft = sent ? r.outbox[0] : r.draft;
    const variant = { original: 'Original draft', revised: 'Revised draft', custom: 'Your edited draft' }[draft.variant];
    return `<div class="section-heading"><h3>${kind}</h3><span class="draft-variant">${variant}</span></div><div class="draft-preview" id="draft-preview"><div class="draft-address"><span>To</span><strong>${escapeHTML(draft.to)}</strong></div><div class="draft-address"><span>Subject</span><strong>${escapeHTML(draft.subject)}</strong></div><div class="draft-body">${escapeHTML(draft.body)}</div><div class="save-status">${icon(sent ? 'check' : 'source')}${sent ? 'Saved to Sent · On this device' : persisted ? 'Saved in this browser · Not sent' : 'Kept for this visit · Not sent'}</div></div>`;
  }

  function recruitmentReader() {
    const r = state.recruitment;
    const heading = messageHeading(MAILS.find(x => x.id === 'recruitment'));
    if (ui.panel === 'draft-edit') {
      return `<span class="eyebrow">CLARIFICATION / EDIT TEXT</span><h2>Edit reply</h2><p class="muted">Draft saved as you type.</p><label class="field" for="draft-to">Recipient<input id="draft-to" value="Recruitment Team" readonly></label><label class="field" for="draft-subject">Subject<input id="draft-subject" name="subject" maxlength="160" value="${escapeHTML(r.draft.subject)}" autocomplete="off"></label><label class="field" for="draft-body">Message<textarea id="draft-body" name="body" maxlength="6000" spellcheck="true">${escapeHTML(r.draft.body)}</textarea></label><div id="save-status" class="save-status" role="status">${persisted ? 'Draft saved in this browser' : 'Draft kept for this visit'} · Not sent</div>${notice('Portfolio deadline is still pending', 'Editing a clarification does not resolve the conflicting dates or complete the portfolio task.', 'warning')}`;
    }
    if (['draft-review', 'send-confirm'].includes(ui.panel)) {
      return heading + recruitmentBody() + draftPreview('Clarification draft') + notice('The date is still unconfirmed', 'Sending a question does not confirm the deadline, submit your portfolio or complete the interview task.', 'warning');
    }
    let extra = '';
    if (ui.panel === 'email-evidence') {
      extra = `<span class="section-label">EMAIL DETAILS</span><div class="evidence"><span class="source-heading">RECRUITMENT TEAM · MESSAGE</span><blockquote><mark>“Submit your portfolio by Friday at 17:00.”</mark></blockquote><div class="source-page">Email body · The email lists this date</div></div>`;
    } else if (ui.panel === 'attachment-evidence') {
      extra = `<span class="section-label">ATTACHMENT DETAILS</span><div class="evidence"><span class="source-heading">CANDIDATE_GUIDE.PDF · PAGE 1 OF 2</span><blockquote><mark>“Submit your portfolio by Thursday at 17:00.”</mark></blockquote><div class="source-page">Page 1 · Page 2 not read</div></div>${notice('Incomplete attachment coverage', 'This excerpt is not a full document review. The dates do not establish one confirmed deadline.', 'warning')}`;
    } else if (ui.panel === 'date-compare') {
      extra = `<span class="section-label">COMPARE THE DATES</span><div class="two-cols">${card('Email body · Friday 17:00', '“Submit your portfolio by Friday at 17:00.”', 'purple')}${card('Candidate_Guide.pdf · p. 1', '“Submit your portfolio by Thursday at 17:00.”', 'purple')}</div>${notice('Attachment coverage · 1 of 2 pages', 'Page 2 was not read. These excerpts do not establish a single confirmed date.', 'warning')}`;
    } else if (r.delivery === 'sent') {
      extra = draftPreview('Clarification sent') + notice('A question sent. A date still pending.', 'The portfolio has not been submitted and the interview task is still outstanding.', 'warning');
    } else if (r.hasDraft) {
      extra = draftPreview('Saved draft');
      if (r.delivery === 'failed') extra += notice('No message sent', 'The reply could not be saved. The recipient, subject and selected wording are retained.', 'failure');
      if (r.delivery === 'unknown') extra += notice('Delivery status unknown', 'Check sent status before trying again. Your draft is protected while delivery is uncertain.', 'warning');
    }
    return heading + recruitmentBody() + extra;
  }

  function readerHTML() {
    if (getRealMail(ui.mail)) return realReader(realContext());
    if (ui.mail === 'sent') return sentReader();
    if (ui.mail === 'rules') return rulesReader();
    if (ui.mail === 'course') return courseReader();
    if (ui.mail === 'workshop') return workshopReader();
    if (ui.mail === 'recruitment') return recruitmentReader();
    const mail = MAILS.find(x => x.id === ui.mail);
    return messageHeading(mail) + `<div class="message-body"><p>${escapeHTML(mail.body)}</p></div>`;
  }

  function sentReader() {
    const messages=sentMessages();
    const unknown=unknownReplies();
    return `<span class="eyebrow">REPLIES</span><h2>Sent</h2><div class="divider"></div>${unknown.map(mail=>notice('Delivery status unknown',escapeHTML(mail.subject),'warning')+button('check-delivery','Check sent status','primary',`data-mail="${mail.id}"`)).join('')}${messages.length ? messages.map(message=>`<article class="draft-preview sent-message"><div class="draft-address"><span>To</span><strong>${escapeHTML(message.to)}</strong></div><div class="draft-address"><span>Subject</span><strong>${escapeHTML(message.subject)}</strong></div><div class="draft-body">${escapeHTML(message.body)}</div><div class="save-status">Saved to Sent · ${escapeHTML(new Date(message.sentAt).toLocaleString('en-GB'))}</div>${button('mail','View email','secondary',`data-mail="${message.mailId}"`)}</article>`).join('') : `<div class="empty-state"><span class="empty-symbol">${icon('send')}</span><h3>No replies yet</h3></div>`}`;
  }

  function rulesReader() {
    const rules = allRules();
    return `<span class="eyebrow">YOUR PREFERENCES</span><h2>Correction rules</h2><p class="muted">Every rule has an explicit context, an expiry and an off switch.</p><div class="divider"></div>${rules.length ? `<div class="rule-list">${rules.map(rule => `<article class="rule-card"><div class="rule-card-top"><span class="rule-symbol">${icon('rules')}</span><span class="status-label ${rule.active && rule.expires >= localToday() ? 'success-label' : ''}">${!rule.active ? 'Turned off' : rule.expires < localToday() ? 'Expired' : 'Active'}</span></div><h3>${escapeHTML(rule.context)}</h3><p>${escapeHTML(rule.mailId ? getRealMail(rule.mailId).subject : 'Optional design workshop')}</p><div class="rule-card-bottom"><span>Expires ${escapeHTML(rule.expires)}</span>${rule.active && rule.expires >= localToday() ? button('disable-rule', 'Turn off rule', 'secondary', `data-rule="${escapeHTML(rule.id)}" ${rule.mailId?`data-mail="${rule.mailId}"`:''}`) : ''}</div></article>`).join('')}</div>` : `<div class="empty-state"><span class="empty-symbol">${icon('rules')}</span><h3>No rules yet.</h3><p>New rules will appear here.</p>${button('mail', 'Review board game invitation', 'primary','data-mail="real-boardgame"')}</div>`}`;
  }

  function courseAssistant() {
    if (ui.panel === 'course-evidence') {
      return assistantHeading('Course requirement') + `<div class="stack">${card('Email body · Complete', 'PDF via Blackboard by Friday at 17:00.', 'purple')}<p class="helper">Confirming the interpretation does not submit or complete the assignment.</p>${button('confirm-course', state.course.confirmed ? 'Interpretation confirmed' : 'Confirm interpretation', 'primary', state.course.confirmed ? 'disabled' : '')}${button('course-back', 'Back to course action')}</div>`;
    }
    return assistantHeading(state.course.confirmed ? 'Interpretation confirmed' : 'Course action') + `<div class="stack">${card('Submit Assignment 2', `Friday 17:00 · ${state.course.confirmed ? 'Interpretation confirmed' : 'Needs confirmation'}<br>Task not completed.`, state.course.confirmed ? 'success' : '')}<p class="helper">${state.course.confirmed ? 'You confirmed the requirement. The assignment itself is still outstanding.' : 'Review the requirement before confirming your interpretation.'}</p>${button('course-evidence', state.course.confirmed ? 'Review confirmed details' : 'Review requirement', 'primary')}${button('inbox', 'Return to inbox')}</div>`;
  }

  function workshopAssistant() {
    const w = state.workshop;
    if (ui.panel === 'workshop-scope') {
      return assistantHeading('Review correction scope') + `<div class="stack"><p class="helper">Remove the workshop suggestion. Choose how far this correction should apply.</p><label class="choice ${ui.scope === 'current' ? 'selected' : ''}"><input type="radio" name="scope" value="current" ${ui.scope === 'current' ? 'checked' : ''}><span><strong>Current email only</strong><small>No future rule. Other tasks stay unchanged.</small></span></label><label class="choice ${ui.scope === 'future' ? 'selected' : ''}"><input type="radio" name="scope" value="future" ${ui.scope === 'future' ? 'checked' : ''}><span><strong>Future rule </strong><small>Add a context and expiry. Review before applying.</small></span></label></div>${ui.scope === 'future' ? `<label class="field" for="rule-context">Context<input id="rule-context" maxlength="240" placeholder="e.g. Optional design workshops this term" value="${escapeHTML(ui.context)}"></label><label class="field" for="rule-expires">Expires<input id="rule-expires" type="date" min="${new Date().toISOString().slice(0, 10)}" value="${escapeHTML(ui.expires)}"></label>` : ''}<div class="stack" style="margin-top:14px">${button('preview-correction', 'Preview correction', 'primary')}${button('workshop-cancel', 'Cancel')}</div>`;
    }
    if (ui.panel === 'workshop-preview') {
      return assistantHeading('Review the correction') + `<div class="stack">${card('Remove workshop registration', 'The task suggestion will be removed. The original email stays in the inbox.')}${card(ui.scope === 'future' ? 'Current email + one rule' : 'Current email only', ui.scope === 'future' ? `${escapeHTML(ui.context)}<br>Expires ${escapeHTML(ui.expires)}. Undo will remove only this correction’s rule.` : 'No future rule will be created.', 'white')}${button('confirm-correction', 'Confirm correction', 'primary')}${button('workshop-back-scope', 'Back to scope')}${button('workshop-cancel', 'Cancel')}</div>`;
    }
    if (ui.panel === 'workshop-rules') {
      return assistantHeading('Correction rules') + `<div class="stack">${w.rules.length ? w.rules.map(rule => card(escapeHTML(rule.context), `Expires ${escapeHTML(rule.expires)} · ${rule.active && rule.expires >= new Date().toISOString().slice(0, 10) ? 'Active' : 'Inactive'}${rule.active ? `<div class="rule-line">${button('disable-rule', 'Turn off this rule', 'secondary', `data-rule="${escapeHTML(rule.id)}"`)}</div>` : ''}`, 'white')).join('') : card('No future rules', 'This correction applies to the current email only.')}${button('workshop-back', 'Back to workshop')}</div>`;
    }
    if (w.removed) {
      return assistantHeading('Workshop item removed') + `<div class="stack">${card('Suggestion removed', 'Original email kept. Other tasks are unchanged.', 'success')}${card(w.lastCorrection?.ruleId ? 'Current email + one rule' : 'Current email only', w.lastCorrection?.ruleId ? 'This correction created one scoped rule. You can review or turn it off.' : 'No future rule was created.', 'white')}${card('What Undo restores', 'Restores this suggestion only and removes only the rule created by this correction.', 'white')}${button('undo-correction', 'Undo correction', 'primary')}${button('workshop-rules', 'Review correction rules')}${button('inbox', 'Return to inbox')}</div>`;
    }
    return assistantHeading('Workshop registration') + `<div class="stack">${card('Optional workshop', 'Registration is a suggestion. Only register if you plan to attend.')}${button('correct-workshop', 'This is not my to-do', 'primary')}${button('inbox', 'Return to inbox')}<p class="helper">Correcting a suggestion never deletes the original email.</p></div>`;
  }

  function recruitmentAssistant() {
    const r = state.recruitment;
    if (r.delivery === 'sending') return assistantHeading('Sending clarification…') + `<div class="stack">${card('Your reply is on its way', 'The draft stays protected until the delivery result is known.', 'purple')}${button('noop', 'Sending…', 'primary', 'disabled')}</div>`;
    if (r.delivery === 'unknown' && !['email-evidence', 'attachment-evidence', 'date-compare'].includes(ui.panel)) {
      return assistantHeading('Check before retrying.') + `<div class="stack">${card('Delivery status unknown', 'The reply may have been accepted. Do not send it again yet.', 'warning')}${card('Your draft is protected', 'Recipient, subject and selected wording are kept. Editing and retrying are paused until the result is checked.', 'white')}${button('check-delivery', 'Check sent status', 'primary')}${button('inbox', 'Return to inbox')}</div>`;
    }
    if (['email-evidence', 'attachment-evidence'].includes(ui.panel)) {
      return assistantHeading(ui.panel === 'email-evidence' ? 'Email date' : 'Attachment date') + `<div class="stack">${card(ui.panel === 'email-evidence' ? 'Friday 17:00' : 'Thursday 17:00', ui.panel === 'email-evidence' ? 'Date stated in the original message.' : 'Date stated on page 1. Page 2 has not been read.', 'purple')}${button('compare-dates', 'Back to comparison', 'primary')}${button('recruitment-back', 'Back to recruitment tasks')}</div>`;
    }
    if (ui.panel === 'date-compare') {
      return assistantHeading('Compare the dates') + `<div class="stack">${card('Email body · Friday 17:00', 'Portfolio submission date in the message.', 'purple')}${card('Attachment p. 1 · Thursday 17:00', 'Different date in Candidate_Guide.pdf.', 'purple')}${card('Page 2 not read', 'Coverage incomplete. No date confirmed.', 'warning')}${button('email-evidence', 'Review the email date')}${button('attachment-evidence', 'Open attachment page 1')}${button('keep-pending', 'Keep pending', 'primary')}${button('recruitment-back', 'Back to recruitment tasks')}</div>`;
    }
    if (ui.panel === 'draft-edit') {
      return assistantHeading('Edit reply') + `<div class="stack">${card('Portfolio deadline pending', 'The conflicting dates still need clarification.', 'warning')}${button('review-draft', 'Review reply', 'primary')}${button('save-draft', 'Save draft and return')}</div>`;
    }
    if (ui.panel === 'draft-review') {
      const templateAction = r.draft.variant === 'revised' ? 'restore-original' : 'use-revised';
      const templateLabel = r.draft.variant === 'revised' ? 'Restore original draft' : 'Use revised draft';
      return assistantHeading('Review clarification') + `<div class="stack">${card('To: Recruitment Team', `Subject: ${escapeHTML(r.draft.subject)} · Unsent draft`, 'white')}${card('Check the reply preview', 'Review the recipient and selected draft in the center pane.', 'purple')}${card('Portfolio deadline pending', 'Drafting does not send a message.', 'warning')}${r.delivery === 'failed' ? button('retry-send', 'Retry once', 'primary', r.retries >= 1 ? 'disabled' : '') : button('request-send', 'Send reply', 'primary')}${button(templateAction, templateLabel)}${button('edit-draft', 'Edit draft text')}${button('save-draft', 'Save draft and return')}</div>`;
    }
    if (ui.panel === 'send-confirm') {
      return assistantHeading('Confirm reply') + `<div class="stack">${card('Recruitment Team', escapeHTML(r.draft.subject), 'white')}<p class="helper">Save this reply to Sent on this device?</p>${button('confirm-send', 'Confirm reply', 'primary')}${button('cancel-send', 'Back to review')}</div>`;
    }
    if (ui.panel === 'send-failed') {
      return assistantHeading('Reply could not be sent') + `<div class="stack">${card('No message sent. Draft saved.', 'Recipient, subject and selected wording are retained.', 'failure')}${card('A definite failure', 'It is safe to try this draft once more. The portfolio deadline is still pending.', 'warning')}${button('retry-send', r.retries ? 'Retry already used' : 'Retry once', 'primary', r.retries >= 1 ? 'disabled' : '')}${button('return-with-draft', 'Return with draft saved')}</div>`;
    }
    if (r.delivery === 'sent') {
      return assistantHeading('Clarification sent.') + `<div class="stack">${card('Reply sent once', 'To: Recruitment Team · Saved locally', 'success')}${card('Portfolio deadline still pending', 'Portfolio not submitted. Interview not completed.', 'warning')}${button('sent', 'View sent reply', 'primary')}${button('compare-dates', 'Compare dates')}${button('inbox', 'Return to inbox')}</div>`;
    }
    return assistantHeading('Two tasks. One conflict.') + `<div class="stack">${card('Confirm interview', 'Wednesday 12:00 · Task not completed.')}${card('Submit portfolio', 'Deadline pending · Portfolio not submitted', 'warning')}${button('compare-dates', 'Check portfolio date', r.hasDraft ? 'secondary' : 'primary')}${r.hasDraft ? button('resume-draft', 'Resume saved draft', 'primary') : button('prepare-reply', 'Prepare clarification reply')}${r.delivery === 'failed' ? button('review-failure', 'Review failed send') : ''}${r.delivery === 'failed' ? '<p class="helper">The last attempt failed. Your draft is saved.</p>' : ''}${button('inbox', 'Return to inbox')}</div>`;
  }

  function assistantHTML() {
    if (getRealMail(ui.mail)) return realAssistant(realContext());
    if (ui.mail === 'sent') return assistantHeading('Reply activity') + `<div class="stack">${state.recruitment.delivery === 'unknown' ? card('One reply needs a status check', 'Delivery is not confirmed. Check before retrying.', 'warning') + button('check-delivery', 'Check sent status', 'primary') : button('start-recruitment', 'Review recruitment tasks', 'primary')}${button('inbox', 'Return to inbox')}</div>`;
    if (ui.mail === 'rules') return assistantHeading('Manage rules') + `<div class="stack">${button('start-workshop', 'Review workshop action', 'primary')}${button('inbox', 'Return to inbox')}</div>`;
    if (ui.mail === 'course') return courseAssistant();
    if (ui.mail === 'workshop') return workshopAssistant();
    if (ui.mail === 'recruitment') return recruitmentAssistant();
    return assistantHeading('No action identified') + `<div class="stack">${card('For your information', 'No tasks found in this message.')}${button('inbox', 'Return to inbox', 'primary')}</div>`;
  }

  function render() {
    doc.querySelector('#inbox').innerHTML = inboxHTML();
    doc.querySelector('#reader').innerHTML = readerHTML();
    doc.querySelector('#assistant').innerHTML = assistantHTML() + (ui.error ? `<div class="field-error" role="alert">${escapeHTML(ui.error)}</div>` : '');
    for (const name of ['inbox', 'sent', 'rules']) {
      const active = name === 'inbox' ? !['sent', 'rules'].includes(ui.mail) : ui.mail === name;
      doc.querySelector(`#nav-${name}`)?.classList.toggle('active', active);
      if (active) doc.querySelector(`#nav-${name}`)?.setAttribute('aria-current', 'page');
      else doc.querySelector(`#nav-${name}`)?.removeAttribute('aria-current');
    }
    const sentCount = doc.querySelector('#sent-count');
    sentCount.textContent = sentMessages().length;
    sentCount.hidden = !sentMessages().length;
    doc.querySelector('#inbox-total').textContent = ALL_MAILS.length;
    updateWarning();
  }

  function ensureDraft(mailId = activeRealId()) {
    const r = replyFor(mailId);
    if (!r.draft.subject.trim() || !r.draft.body.trim()) throw new Error('Add a subject and a message before continuing.');
  }

  function saveDraftAndReturn() {
    const mailId = activeRealId();
    dispatch({ type: 'SAVE_DRAFT', mailId });
    select(mailId ?? 'recruitment');
    toast(persisted ? 'Draft saved. No message sent.' : 'Draft kept for this visit. Browser storage unavailable.');
  }

  function send(outcome = 'success', retry = false) {
    const mailId=activeRealId();
    const targetMail=mailId ?? 'recruitment';
    if (ui.sending || ['sent', 'sending'].includes(replyFor(mailId).delivery)) return pending;
    ensureDraft(mailId);
    dispatch({ type: 'BEGIN_SEND', outcome, retry, mailId });
    const draftId = replyFor(mailId).draft.id;
    ui.sending = true;
    ui.error = '';
    ui.mail = targetMail;
    ui.panel = mailId ? 'real' : 'recruitment';
    render();
    pending = (async () => {
      await delay(650);
      if (destroyed) return;
      if (replyFor(mailId).draft.id !== draftId) return;
      dispatch({ type: 'FINISH_SEND', mailId });
      ui.sending = false;
      if (ui.mail === targetMail) ui.panel = replyFor(mailId).delivery === 'failed' ? (mailId ? 'real-failed' : 'send-failed') : (mailId ? 'real' : 'recruitment');
      render();
      const messages = { failed: 'No message sent. Your draft is kept for recovery.', sent: 'Clarification sent once. Underlying tasks remain open.', unknown: 'Delivery is unknown. Check sent status before retrying.' };
      toast(messages[replyFor(mailId).delivery]);
    })().catch(error => {
      ui.sending = false;
      ui.error = error.message;
      render();
    });
    return pending;
  }

  function useTemplate(variant) {
    const mailId = activeRealId();
    if (replyFor(mailId).draft.variant === 'custom') {
      ui.pendingTemplate = {variant,mailId};
      doc.querySelector('#replace-draft-dialog').showModal();
      return;
    }
    dispatch({ type: 'SELECT_TEMPLATE', variant, mailId });
    select(mailId ?? 'recruitment', mailId ? 'real-draft-review' : 'draft-review');
    toast(variant === 'revised' ? 'Revised draft selected. Nothing sent.' : 'Original draft restored. Nothing sent.');
  }

  function refreshInbox() {
    doc.querySelector('#inbox').innerHTML = inboxHTML();
  }

  function downloadCalendar(mail, event) {
    const text = calendarFile(mail,event);
    const filename = `${event.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.ics`;
    if (options.onDownload) options.onDownload({filename,text});
    else {
      const win = doc.defaultView;
      const url = win.URL.createObjectURL(new win.Blob([text],{type:'text/calendar;charset=utf-8'}));
      const link = doc.createElement('a');
      link.href=url; link.download=filename; doc.body.append(link); link.click(); link.remove();
      win.setTimeout(()=>win.URL.revokeObjectURL(url),30000);
    }
    dispatch({type:'EXPORT_REAL_EVENT',mailId:mail.id,eventId:event.id});
    render();
    toast('Calendar file exported. Registration and tasks remain unchanged.');
  }

  function handleRealAction(action,target) {
    const mailId = activeRealId();
    const mail = getRealMail(mailId);
    switch(action) {
      case 'real-back': case 'real-cancel': select(mailId); break;
      case 'real-evidence': select(mailId,'real-evidence'); break;
      case 'real-verify': dispatch({type:'VERIFY_REAL',mailId}); select(mailId); toast('Details confirmed. No task was automatically completed.'); break;
      case 'real-correct':
        if (ui.panel!=='real-preview') {ui.scope='current';ui.context='';ui.expires='';}
        select(mailId,'real-correct'); break;
      case 'real-preview':
        if(ui.scope==='future') validateRule({context:ui.context,expires:ui.expires});
        select(mailId,'real-preview'); break;
      case 'real-confirm-correction':
        dispatch({type:'CORRECT_REAL',mailId,scope:ui.scope,context:ui.context,expires:ui.expires,ruleId:`rule-${mailId}-${Date.now()}`});
        select(mailId);toast('Suggestion removed. Email kept. Undo is available.');break;
      case 'real-undo': dispatch({type:'UNDO_REAL',mailId});select(mailId);toast('Correction undone. Other messages and tasks are unchanged.');break;
      case 'real-attachment': ui.attachmentIndex=Number(target.dataset.index ?? 0);select(mailId,'real-attachment');break;
      case 'real-registration': select(mailId,'real-registration');break;
      case 'real-calendar': {
        const event=mail.events.find(event=>event.id===target.dataset.event);
        if(event)downloadCalendar(mail,event);
        break;
      }
    }
  }

  function onClick(event) {
    const target = event.target.closest?.('[data-action]');
    if (!target || target.disabled) return;
    const action = target.dataset.action;
    ui.error = '';
    try {
      if (action.startsWith('real-')) {handleRealAction(action,target);doc.querySelector('#assistant-title')?.focus({preventScroll:true});return;}
      switch (action) {
        case 'noop': return;
        case 'mail': select(target.dataset.mail); break;
        case 'inbox': select(ALL_MAILS[0].id); break;
        case 'sent': select('sent'); break;
        case 'rules': select('rules'); break;
        case 'filter-all': ui.filter = 'all'; refreshInbox(); doc.querySelector('[data-action="filter-all"]').focus(); return;
        case 'filter-review': ui.filter = 'review'; refreshInbox(); doc.querySelector('[data-action="filter-review"]').focus(); return;
        case 'clear-search': ui.query = ''; ui.filter = 'all'; ui.category='all'; refreshInbox(); doc.querySelector('#mail-search').focus(); return;
        case 'reset-dialog':
          if (ui.sending) { toast('Wait for the reply to finish before resetting.'); return; }
          doc.querySelector('#reset-dialog').showModal(); return;
        case 'close-reset': doc.querySelector('#reset-dialog').close(); return;
        case 'reset':
          if (ui.sending) return;
          dispatch({ type: 'RESET' });
          ui = freshUI();
          doc.querySelector('#reset-dialog').close(); render(); toast('Workspace reset. All 24 messages are unchanged.'); break;
        case 'start-course': select('course'); break;
        case 'start-workshop': select('workshop'); break;
        case 'start-recruitment': select('recruitment'); break;
        case 'course-evidence': select('course', 'course-evidence'); break;
        case 'course-back': select('course'); break;
        case 'confirm-course': dispatch({ type: 'CONFIRM_COURSE' }); select('course'); toast('Interpretation confirmed. Assignment not completed.'); break;
        case 'correct-workshop': ui.scope = 'current'; ui.context = ''; ui.expires = ''; select('workshop', 'workshop-scope'); break;
        case 'workshop-back-scope': select('workshop', 'workshop-scope'); break;
        case 'workshop-cancel': select('workshop'); toast('Correction cancelled. No task or rule was changed.'); break;
        case 'preview-correction':
          if (ui.scope === 'future') validateRule({ context: ui.context, expires: ui.expires });
          select('workshop', 'workshop-preview'); break;
        case 'confirm-correction':
          dispatch({ type: 'CORRECT_WORKSHOP', scope: ui.scope, context: ui.context, expires: ui.expires, ruleId: `workshop-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` });
          select('workshop'); toast('Suggestion removed. Original email kept. Undo is available.'); break;
        case 'undo-correction': dispatch({ type: 'UNDO_WORKSHOP' }); select('workshop'); toast('Workshop suggestion restored. Only this correction was undone.'); break;
        case 'workshop-rules': select('workshop', 'workshop-rules'); break;
        case 'disable-rule': dispatch({ type: target.dataset.mail ? 'DISABLE_REAL_RULE' : 'DISABLE_RULE', mailId:target.dataset.mail, id: target.dataset.rule }); render(); toast('Rule turned off.'); break;
        case 'workshop-back': select('workshop'); break;
        case 'compare-dates': select('recruitment', 'date-compare'); break;
        case 'email-evidence': select('recruitment', 'email-evidence'); break;
        case 'attachment-evidence': select('recruitment', 'attachment-evidence'); break;
        case 'keep-pending': select('recruitment'); toast('Portfolio deadline kept pending. No real-world task completed.'); break;
        case 'recruitment-back': select('recruitment'); break;
        case 'prepare-reply': {const mailId=activeRealId();dispatch({ type: 'SAVE_DRAFT',mailId });select(mailId??'recruitment',mailId?'real-draft-review':'draft-review');break;}
        case 'edit-draft':
          if (['sending', 'unknown', 'sent'].includes(replyFor().delivery)) throw new Error('Check delivery status before editing this draft.');
          select(activeRealId()??'recruitment',activeRealId()?'real-draft-edit':'draft-edit');break;
        case 'resume-draft': select(activeRealId()??'recruitment',activeRealId()?'real-draft-review':'draft-review');break;
        case 'use-revised': useTemplate('revised'); break;
        case 'restore-original': useTemplate('original'); break;
        case 'cancel-template': ui.pendingTemplate = null; doc.querySelector('#replace-draft-dialog').close(); return;
        case 'confirm-template': {
          const chosen=ui.pendingTemplate;
          if(chosen)dispatch({type:'SELECT_TEMPLATE',variant:chosen.variant,mailId:chosen.mailId});
          ui.pendingTemplate=null;doc.querySelector('#replace-draft-dialog').close();
          select(chosen?.mailId??'recruitment',chosen?.mailId?'real-draft-review':'draft-review');
          toast('Prepared draft selected. Nothing sent.');break;
        }
        case 'review-draft': {const mailId=activeRealId();ensureDraft(mailId);dispatch({type:'SAVE_DRAFT',mailId});select(mailId??'recruitment',mailId?'real-draft-review':'draft-review');break;}
        case 'save-draft': case 'return-with-draft': saveDraftAndReturn(); break;
        case 'request-send': ensureDraft();select(activeRealId()??'recruitment',activeRealId()?'real-send-confirm':'send-confirm');break;
        case 'cancel-send': select(activeRealId()??'recruitment',activeRealId()?'real-draft-review':'draft-review');break;
        case 'confirm-send': send(options.deliveryOutcome?.() ?? 'success'); break;
        case 'retry-send': send('success', true); break;
        case 'review-failure':select(activeRealId()??'recruitment',activeRealId()?'real-failed':'send-failed');break;
        case 'check-delivery': {
          const mailId=getRealMail(target.dataset.mail)?.id??activeRealId();
          dispatch({type:'CHECK_DELIVERY',mailId});
          select(mailId??'recruitment',replyFor(mailId).delivery==='failed'?(mailId?'real-failed':'send-failed'):(mailId?'real':'recruitment'));
          toast(replyFor(mailId).delivery==='sent'?'Delivery confirmed. No second reply was sent.':'Not delivered. Your draft is safe to retry once.');break;
        }
      }
      if (action !== 'confirm-send' && action !== 'retry-send') doc.querySelector('#assistant-title')?.focus({ preventScroll: true });
    } catch (error) {
      ui.error = error.message;
      // Keep editor focus and unsaved scope inputs when displaying validation feedback.
      doc.querySelector('#assistant').innerHTML = assistantHTML() + `<div class="field-error" role="alert">${escapeHTML(ui.error)}</div>`;
      announce(error.message);
    }
  }

  function onInput(event) {
    const target = event.target;
    if (target.id === 'mail-search') {
      ui.query = target.value;
      doc.querySelector('#mail-list').innerHTML = mailListHTML();
      doc.querySelector('#mail-count').textContent = `${filteredMails().length} messages`;
      return;
    }
    if (target.id === 'draft-subject' || target.id === 'draft-body') {
      dispatch({ type: 'UPDATE_DRAFT',mailId:target.dataset.mail??activeRealId(), [target.name]: target.value });
      const status = doc.querySelector('#save-status');
      if (status) status.textContent = `${persisted ? 'Draft saved in this browser' : 'Draft kept for this visit'} · Not sent`;
    }
    if (target.id === 'rule-context') ui.context = target.value;
    if (target.id === 'rule-expires') ui.expires = target.value;
    if (target.id === 'real-rule-context') ui.context = target.value;
    if (target.id === 'real-rule-expires') ui.expires = target.value;
  }

  function onChange(event) {
    if (event.target.name === 'scope') { ui.scope = event.target.value; ui.error = ''; render(); doc.querySelector(`input[name="scope"][value="${ui.scope}"]`)?.focus(); }
    if (event.target.id === 'rule-expires') ui.expires = event.target.value;
    if(event.target.name==='real-scope'){ui.scope=event.target.value;ui.error='';render();doc.querySelector(`input[name="real-scope"][value="${ui.scope}"]`)?.focus();}
    if(event.target.id==='real-rule-expires')ui.expires=event.target.value;
    if(event.target.id==='mail-category'){ui.category=event.target.value;refreshInbox();doc.querySelector('#mail-category').focus();}
    if(event.target.dataset.realTask){dispatch({type:'TOGGLE_REAL_TASK',mailId:event.target.dataset.mail,taskId:event.target.dataset.realTask});render();doc.querySelector(`[data-real-task="${event.target.dataset.realTask}"]`)?.focus();}
  }

  doc.addEventListener('click', onClick);
  doc.addEventListener('input', onInput);
  doc.addEventListener('change', onChange);
  render();
  return {
    getState: () => structuredClone(state),
    whenIdle: () => pending,
    destroy() {
      destroyed = true;
      clearTimeout(toastTimer);
      doc.removeEventListener('click', onClick);
      doc.removeEventListener('input', onInput);
      doc.removeEventListener('change', onChange);
    },
  };
}

if (typeof document !== 'undefined' && document.querySelector('#workspace')) createApp();
