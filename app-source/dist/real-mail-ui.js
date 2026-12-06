export function realReader(ctx) {
  const { mail, record, ui, persisted, h } = ctx;
  const { escapeHTML:e, icon, button, notice, card } = h;
  const reply = record.reply;
  const head = `<div class="reader-topline"><span class="eyebrow">MESSAGE</span><span class="category-tag">${e(mail.category)}</span></div><h2 class="real-subject">${e(mail.subject)}</h2><div class="sender-line"><span class="sender-avatar ${mail.color}" aria-hidden="true">${mail.initials}</span><div><strong>${e(mail.sender)}</strong><span class="meta">To: you · ${mail.received}</span></div></div><div class="divider"></div>`;
  const details = `<div class="section-heading"><h3>At a glance</h3></div><div class="stack">${mail.facts.map(fact=>card(e(fact.label),e(fact.value),'white')).join('')}</div>`;

  function draftCard() {
    const message=reply.delivery==='sent'?reply.outbox[0]:reply.draft;
    const variant={original:'Original draft',revised:'Revised draft',custom:'Your edited draft'}[message.variant];
    return `<div class="section-heading"><h3>${reply.delivery==='sent'?'Sent clarification':'Clarification draft'}</h3><span class="draft-variant">${variant}</span></div><div class="draft-preview" id="draft-preview"><div class="draft-address"><span>To</span><strong>${e(message.to)}</strong></div><div class="draft-address"><span>Subject</span><strong>${e(message.subject)}</strong></div><div class="draft-body">${e(message.body)}</div><div class="save-status">${icon(reply.delivery==='sent'?'check':'source')}${reply.delivery==='sent'?'Saved to Sent · On this device':persisted?'Saved in this browser · Not sent':'Kept for this visit · Not sent'}</div></div>`;
  }

  if(ui.panel==='real-draft-edit') return `<span class="eyebrow">CLARIFICATION / EDIT DRAFT</span><h2>Edit reply</h2><p class="muted">Draft saved as you type.</p><label class="field" for="draft-to">Recipient<input id="draft-to" readonly value="${e(reply.draft.to)}"></label><label class="field" for="draft-subject">Subject<input id="draft-subject" name="subject" maxlength="160" value="${e(reply.draft.subject)}" data-mail="${mail.id}"></label><label class="field" for="draft-body">Message<textarea id="draft-body" name="body" maxlength="6000" data-mail="${mail.id}">${e(reply.draft.body)}</textarea></label><div class="save-status" id="save-status" role="status">${persisted?'Draft saved in this browser':'Draft kept for this visit'} · Not sent</div>`;
  if(ui.panel==='real-evidence') return head+details;
  if(ui.panel==='real-attachment') {
    const attachment=mail.attachments?.[ui.attachmentIndex??0];
    return head+(attachment?`<span class="section-label">ATTACHMENT PREVIEW</span><h3>${e(attachment.name)}</h3><div class="attachment-preview">${e(attachment.text)}</div>`:notice('No attachment available','Contact the sender if you need further details.'));
  }
  if(ui.panel==='real-registration') return head+notice('Registration is your choice','Checking a task or exporting a reminder does not register a place. Complete the event form if you decide to attend.','purple')+(mail.registration?`<a class="button primary" href="${e(mail.registration)}" target="_blank" rel="noopener noreferrer">Open registration page</a><p class="helper">Opens the organizer’s website in a new tab.</p>`:`<p class="muted">A registration link is not included. Contact the organizer for the current arrangements.</p>`);

  let content=head+`<div class="message-body real-message"><p>${e(mail.body)}</p></div>`;
  if(mail.expired) content+=notice('This event has passed','The event date is September 11. A recent arrival in your inbox does not mean it has been rescheduled.','warning');
  if(mail.attachments?.length) content+=`<span class="section-label">ATTACHMENTS</span><div class="stack">${mail.attachments.map((attachment,index)=>`<button class="card attachment" data-action="real-attachment" data-index="${index}"><span class="attachment-symbol">${icon('source')}</span><span><strong>${e(attachment.name)}</strong><span class="card-copy">Open preview</span></span></button>`).join('')}</div>`;
  if(['real-draft-review','real-send-confirm','real-failed'].includes(ui.panel)||reply.hasDraft||reply.delivery==='sent') content+=draftCard();
  if(ui.panel==='real-preview') content+=notice('Preview the change',`Remove only the suggested actions for this email. The message, checked tasks and exported reminders stay unchanged. ${ui.scope==='future'?`Create one rule for “${e(ui.context)}”, expiring ${e(ui.expires)}.`:'No future rule will be created.'}`,'purple');
  content+=`<div class="section-heading"><h3>Your checklist</h3><span>${record.completedTasks.length}/${mail.tasks.length} checked</span></div><div class="task-checklist">${mail.tasks.map(task=>`<label class="task-check-row"><input type="checkbox" data-real-task="${task.id}" data-mail="${mail.id}" ${record.completedTasks.includes(task.id)?'checked':''}><span>${e(task.label)}</span></label>`).join('')}</div>`;
  if(mail.events.length) content+=`<div class="section-heading"><h3>Dates and reminders</h3><span>Asia / Shanghai</span></div><div class="event-list">${mail.events.map(event=>`<div class="event-row"><span class="event-icon">${icon('clock')}</span><div><strong>${e(event.title)}</strong><small>${e(event.start.replace('T',' '))} · ${e(event.location)}</small></div>${button('real-calendar',record.exportedEvents.includes(event.id)?'Export again':'Add to calendar','secondary',`data-event="${event.id}"`)}</div>`).join('')}</div>`;
  return content;
}

export function realAssistant(ctx) {
  const { mail,record,ui,h }=ctx;
  const { escapeHTML:e,button,card,heading }=h;
  const r=record.reply;
  const stack=content=>`<div class="stack">${content}</div>`;
  const back=button('real-back','Back to email');
  if(r.delivery==='sending') return heading('Sending clarification…')+stack(card('Your draft is protected','The recipient, subject and message stay intact until delivery is confirmed.','purple')+button('noop','Sending…','primary','disabled'));
  if(r.delivery==='unknown'&&!['real-evidence','real-correct','real-preview','real-attachment'].includes(ui.panel)) return heading('Check before retrying.')+stack(card('Delivery status unknown','The reply may have been accepted. Check its status before sending again.','warning')+button('check-delivery','Check sent status','primary',`data-mail="${mail.id}"`)+button('inbox','Return to inbox'));
  if(ui.panel==='real-evidence') return heading('Message details')+stack(card(record.verified?'Details confirmed':'Review pending',e(mail.summary),record.verified?'success':'purple')+button('real-verify',record.verified?'Details confirmed':'Confirm these details','primary',record.verified?'disabled':'')+back);
  if(ui.panel==='real-attachment'||ui.panel==='real-registration') return heading('Message details')+stack(button('real-evidence','Review key details','primary')+back);
  if(ui.panel==='real-correct') return heading('Choose the scope.')+stack(card('This email only, by default',`Remove the suggested actions for “${e(mail.subject)}”. The email stays in your inbox.`,'purple')+`<label class="choice ${ui.scope==='current'?'selected':''}"><input type="radio" name="real-scope" value="current" ${ui.scope==='current'?'checked':''}><span><strong>Current email only</strong><small>Other messages, tasks and rules stay unchanged.</small></span></label><label class="choice ${ui.scope==='future'?'selected':''}"><input type="radio" name="real-scope" value="future" ${ui.scope==='future'?'checked':''}><span><strong>Add a scoped rule</strong><small>Set an explicit context and expiry.</small></span></label>`+(ui.scope==='future'?`<label class="field" for="real-rule-context">Context<input id="real-rule-context" maxlength="240" value="${e(ui.context)}" placeholder="e.g. Optional board games this term"></label><label class="field" for="real-rule-expires">Expires<input id="real-rule-expires" type="date" value="${e(ui.expires)}"></label>`:'')+button('real-preview','Preview correction','primary')+button('real-cancel','Cancel'));
  if(ui.panel==='real-preview') return heading('Review the correction.')+stack(card('Original email kept','Remove this suggestion only. Cancelling does not change anything.','purple')+card(ui.scope==='future'?'One scoped rule':'Current email only',ui.scope==='future'?`${e(ui.context)} · Expires ${e(ui.expires)}`:'No future rule will be created.','white')+button('real-confirm-correction','Confirm correction','primary')+button('real-correct','Back to scope')+button('real-cancel','Cancel'));
  if(ui.panel==='real-draft-edit') return heading('Edit reply')+stack(button('review-draft','Review reply','primary')+button('save-draft','Save draft and return'));
  if(ui.panel==='real-draft-review') return heading('Review clarification')+stack(card(`To: ${e(r.draft.to)}`,'Review the recipient and selected draft in the center pane.','purple')+(r.delivery==='failed'?button('retry-send','Retry once','primary',r.retries?'disabled':''):button('request-send','Send reply','primary'))+button(r.draft.variant==='revised'?'restore-original':'use-revised',r.draft.variant==='revised'?'Restore original draft':'Use revised draft')+button('edit-draft','Edit draft text')+button('save-draft','Save draft and return'));
  if(ui.panel==='real-send-confirm') return heading('Confirm reply')+stack(card(e(r.draft.to),e(r.draft.subject),'white')+`<p class="helper">Save this reply to Sent on this device?</p>`+button('confirm-send','Confirm reply','primary')+button('cancel-send','Back to review'));
  if(ui.panel==='real-failed') return heading('Reply could not be sent')+stack(card('No message sent. Draft saved.','The recipient, subject and selected wording are retained.','failure')+button('retry-send',r.retries?'Retry already used':'Retry once','primary',r.retries?'disabled':'')+button('return-with-draft','Return with draft saved'));
  let content=card(mail.kind==='required'?'Action needed':mail.kind==='conditional'?'If you choose to act':'Optional invitation',e(mail.summary),mail.expired?'warning':mail.kind==='required'?'purple':'white');
  if(record.removed) content+=card('Suggestion removed','The email, checked tasks and exported reminders are unchanged.','success')+button('real-undo','Undo correction','primary');
  else content+=button('real-evidence',record.verified?'Review confirmed details':'Review key details',record.verified?'secondary':'primary')+button('real-correct','This is not my to-do');
  if(r.delivery==='sent') content+=card('Clarification sent once','The underlying tasks have not been marked complete.','success')+button('sent','View sent reply');
  else content+=button(r.hasDraft?'resume-draft':'prepare-reply',r.hasDraft?'Resume saved draft':'Prepare clarification',record.verified?'primary':'secondary')+(r.delivery==='failed'?button('review-failure','Review failed send'):'');
  if(mail.kind!=='required') content+=button('real-registration','Participation details');
  content+=button('inbox','Return to inbox');
  return heading(record.verified?'Details confirmed':'Suggested actions')+stack(content);
}
