import { REAL_MAILS, getRealMail, replyTemplate } from './real-mails.js';

export const STORAGE_KEY = 'aster-mail-final:v4';
export const ORIGINAL_BODY = 'The email says Friday at 17:00, but the attachment says Thursday. Which deadline applies?';
export const REVISED_BODY = 'Could you confirm which portfolio deadline applies: Thursday 17:00 in the guide or Friday 17:00 in the email? Thank you.';
export const DEFAULT_BODY = ORIGINAL_BODY;

export const MAILS = Object.freeze([
  { id: 'recruitment', initials: 'RT', color: 'violet', time: '10:30', sender: 'Recruitment Team', subject: 'Interview and portfolio', preview: 'Confirm interview · Portfolio date conflict', received: 'Today, 10:30', category: 'Recruitment' },
  { id: 'course', initials: 'CT', color: 'blue', time: '09:20', sender: 'Course Teaching Team', subject: 'Assignment 2 submission', preview: 'Submit PDF · Friday 17:00', received: 'Today, 09:20', category: 'Course' },
  { id: 'workshop', initials: 'CC', color: 'rose', time: 'Yesterday', sender: 'Campus Clubs', subject: 'Optional design workshop', preview: 'Registration suggested', received: 'Yesterday', category: 'Campus' },
  { id: 'library', initials: 'UL', color: 'green', time: 'Yesterday', sender: 'University Library', subject: 'Library hours update', preview: 'Extended hours for revision week', received: 'Yesterday', category: 'Campus', body: 'Hi Alex,\n\nThe library will stay open until 23:00 during revision week. Opening hours are available at the library entrance. This message is for your information.\n\nUniversity Library' },
  { id: 'it', initials: 'IT', color: 'slate', time: 'Monday', sender: 'Campus IT', subject: 'Service maintenance', preview: 'Sunday, 02:00–04:00 · No action needed', received: 'Monday', category: 'Campus', body: 'Hi Alex,\n\nRoutine maintenance is scheduled for Sunday from 02:00 to 04:00. Campus services will resume automatically. No action is required.\n\nCampus IT' },
  { id: 'services', initials: 'SS', color: 'orange', time: 'Monday', sender: 'Student Services', subject: 'Campus access reminder', preview: 'Your current access remains active', received: 'Monday', category: 'Campus', body: 'Hi Alex,\n\nPlease keep your existing student card with you when entering campus. Your current access remains active. This is an informational reminder.\n\nStudent Services' },
  { id: 'careers', initials: 'CA', color: 'blue', time: 'Sunday', sender: 'Careers Centre', subject: 'Weekly opportunities digest', preview: 'Optional events and opportunities', received: 'Sunday', category: 'Recruitment', body: 'Hi Alex,\n\nThis week’s careers digest includes optional events and opportunities. Browse them when convenient; this digest does not assign you a task.\n\nCareers Centre' },
]);

export const ALL_MAILS = Object.freeze([...REAL_MAILS, ...MAILS]);

function initialReply(mail) {
  return { draft: { id: `reply-${mail.id}`, to: mail.sender, subject: `Re: ${mail.subject}`.slice(0,160), body: replyTemplate(mail), variant: 'original' }, hasDraft: false, delivery: 'idle', retries: 0, receipt: null, outbox: [] };
}

export function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function initialState() {
  return {
    version: 4,
    course: { confirmed: false },
    workshop: { removed: false, lastCorrection: null, rules: [] },
    recruitment: {
      deadline: 'pending', interviewCompleted: false, portfolioCompleted: false,
      draft: { id: 'portfolio-clarification-v2', to: 'Recruitment Team', subject: 'Portfolio deadline', body: ORIGINAL_BODY, variant: 'original' },
      hasDraft: false, delivery: 'idle', retries: 0, receipt: null, outbox: [],
    },
    realMails: Object.fromEntries(REAL_MAILS.map(mail => [mail.id, { verified: false, removed: false, lastCorrection: null, rules: [], completedTasks: [], exportedEvents: [], reply: initialReply(mail) }])),
  };
}

const isText = value => typeof value === 'string';
const isDraft = value => value && isText(value.id) && value.id.length > 0 && isText(value.to) && value.to.length > 0 && value.to.length <= 180
  && isText(value.subject) && value.subject.length <= 160 && isText(value.body) && value.body.length <= 6000
  && ['original', 'revised', 'custom'].includes(value.variant);
const OUTCOMES = ['success', 'failure', 'unknown-delivered', 'unknown-not-delivered'];

export function validState(value) {
  if (!value || value.version !== 4) return false;
  const { course: c, workshop: w, recruitment: r } = value;
  if (typeof c?.confirmed !== 'boolean' || typeof w?.removed !== 'boolean' || !Array.isArray(w.rules)) return false;
  if (!w.rules.every(x => x && isText(x.id) && isText(x.context) && isText(x.expires) && typeof x.active === 'boolean')) return false;
  if (w.lastCorrection !== null && (!w.lastCorrection || ![null, ...w.rules.map(x => x.id)].includes(w.lastCorrection.ruleId))) return false;
  if (!r || r.deadline !== 'pending' || r.interviewCompleted !== false || r.portfolioCompleted !== false || !isDraft(r.draft)) return false;
  if (typeof r.hasDraft !== 'boolean' || !['idle', 'draft', 'sending', 'failed', 'unknown', 'sent'].includes(r.delivery)) return false;
  if (![0, 1].includes(r.retries) || !Array.isArray(r.outbox) || r.outbox.length > 1) return false;
  if (!r.outbox.every(x => isDraft(x) && x.id === r.draft.id && isText(x.sentAt))) return false;
  if (r.receipt !== null && (!r.receipt || r.receipt.id !== r.draft.id || typeof r.receipt.accepted !== 'boolean'
    || !isDraft(r.receipt.message) || r.receipt.message.id !== r.draft.id || !isText(r.receipt.sentAt) || !OUTCOMES.includes(r.receipt.outcome))) return false;
  if (['sending', 'unknown'].includes(r.delivery) && !r.receipt) return false;
  if (r.delivery === 'sent' && (r.outbox.length !== 1 || r.hasDraft)) return false;
  if (r.delivery !== 'sent' && r.outbox.length !== 0) return false;
  if (r.draft.to !== 'Recruitment Team') return false;
  if (!value.realMails || !REAL_MAILS.every(mail => validRealRecord(value.realMails[mail.id], mail))) return false;
  return true;
}

function validRealRecord(record, mail) {
  if (!record || typeof record.verified !== 'boolean' || typeof record.removed !== 'boolean') return false;
  if (!Array.isArray(record.rules) || !record.rules.every(rule => rule && isText(rule.id) && isText(rule.context) && isText(rule.expires) && typeof rule.active === 'boolean')) return false;
  if (record.lastCorrection !== null && (!record.lastCorrection || ![null, ...record.rules.map(x => x.id)].includes(record.lastCorrection.ruleId))) return false;
  if (!Array.isArray(record.completedTasks) || !record.completedTasks.every(id => mail.tasks.some(task => task.id === id))) return false;
  if (!Array.isArray(record.exportedEvents) || !record.exportedEvents.every(id => mail.events.some(event => event.id === id))) return false;
  const r = record.reply;
  if (!r || !isDraft(r.draft) || r.draft.to !== mail.sender || !['idle','draft','sending','failed','unknown','sent'].includes(r.delivery) || typeof r.hasDraft !== 'boolean' || ![0,1].includes(r.retries)) return false;
  if (!Array.isArray(r.outbox) || r.outbox.length > 1 || !r.outbox.every(x => isDraft(x) && x.id === r.draft.id && isText(x.sentAt))) return false;
  if (r.receipt !== null && (!r.receipt || r.receipt.id !== r.draft.id || typeof r.receipt.accepted !== 'boolean' || !isDraft(r.receipt.message) || r.receipt.message.id !== r.draft.id || !isText(r.receipt.sentAt) || !OUTCOMES.includes(r.receipt.outcome))) return false;
  if (['sending','unknown'].includes(r.delivery) && !r.receipt) return false;
  return r.delivery === 'sent' ? r.outbox.length === 1 && !r.hasDraft : r.outbox.length === 0;
}

export function loadState(storage) {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return { state: initialState(), warning: storage ? '' : 'Browser storage is unavailable. Progress is kept for this visit only.' };
    const parsed = JSON.parse(raw);
    if (!validState(parsed)) throw new Error('Invalid saved state');
    if (parsed.recruitment.delivery === 'sending') parsed.recruitment.delivery = 'unknown';
    for (const record of Object.values(parsed.realMails)) if (record.reply.delivery === 'sending') record.reply.delivery = 'unknown';
    return { state: parsed, warning: '' };
  } catch {
    return { state: initialState(), warning: 'Saved progress could not be read. Your inbox has been reset.' };
  }
}

export function saveState(storage, state) {
  try { storage.setItem(STORAGE_KEY, JSON.stringify(state)); return true; }
  catch { return false; }
}

export function validateRule({ context, expires, today = localToday() }) {
  const trimmed = String(context ?? '').trim();
  const date = String(expires ?? '');
  const parsed = new Date(`${date}T00:00:00Z`);
  if (!trimmed || trimmed.length > 240 || !/^\d{4}-\d{2}-\d{2}$/.test(date)
    || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date || date < today) {
    throw new Error('Add a context and an expiry date of today or later before previewing the rule.');
  }
  return { context: trimmed, expires: date };
}

function editable(r) {
  if (['sending', 'unknown', 'sent'].includes(r.delivery)) throw new Error('Check the delivery status before changing or sending this draft.');
}

function checkMessage(r) {
  if (!r.draft.subject.trim() || !r.draft.body.trim()) throw new Error('Add a subject and a message before continuing.');
}

function recordSuccess(r) {
  if (!r.outbox.some(x => x.id === r.draft.id)) r.outbox.push({ ...r.receipt.message, sentAt: r.receipt.sentAt });
  r.delivery = 'sent';
  r.hasDraft = false;
}

export function transition(previous, action) {
  const state = structuredClone(previous);
  if (action.mailId && !state.realMails[action.mailId]) throw new Error('Choose a valid email.');
  const record = action.mailId ? state.realMails[action.mailId] : null;
  const r = record ? record.reply : state.recruitment;
  switch (action.type) {
    case 'CONFIRM_COURSE': state.course.confirmed = true; break;
    case 'CORRECT_WORKSHOP': {
      if (state.workshop.removed) throw new Error('This suggestion has already been removed.');
      let ruleId = null;
      if (action.scope === 'future') {
        const rule = validateRule(action);
        ruleId = action.ruleId;
        if (!isText(ruleId) || !ruleId || state.workshop.rules.some(x => x.id === ruleId)) throw new Error('A unique rule identifier is required.');
        state.workshop.rules.push({ id: ruleId, ...rule, active: true });
      } else if (action.scope !== 'current') throw new Error('Choose a correction scope.');
      state.workshop.removed = true;
      state.workshop.lastCorrection = { ruleId };
      break;
    }
    case 'UNDO_WORKSHOP': {
      if (!state.workshop.lastCorrection) break;
      const { ruleId } = state.workshop.lastCorrection;
      state.workshop.removed = false;
      state.workshop.rules = state.workshop.rules.filter(rule => rule.id !== ruleId);
      state.workshop.lastCorrection = null;
      break;
    }
    case 'DISABLE_RULE': {
      const rule = state.workshop.rules.find(x => x.id === action.id);
      if (rule) rule.active = false;
      break;
    }
    case 'SELECT_TEMPLATE':
      editable(r);
      if (!['original', 'revised'].includes(action.variant)) throw new Error('Choose an original or revised draft.');
      r.draft.body = record ? replyTemplate(getRealMail(action.mailId), action.variant) : action.variant === 'revised' ? REVISED_BODY : ORIGINAL_BODY;
      r.draft.variant = action.variant;
      r.hasDraft = true;
      r.delivery = 'draft';
      r.receipt = null;
      break;
    case 'UPDATE_DRAFT':
      editable(r);
      if (isText(action.subject)) r.draft.subject = action.subject.slice(0, 160);
      if (isText(action.body)) r.draft.body = action.body.slice(0, 6000);
      r.draft.variant = 'custom';
      r.hasDraft = true;
      r.delivery = 'draft';
      r.receipt = null;
      break;
    case 'SAVE_DRAFT':
      if (!['sent', 'sending'].includes(r.delivery)) {
        r.hasDraft = true;
        if (r.delivery === 'idle') r.delivery = 'draft';
      }
      break;
    case 'BEGIN_SEND': {
      if (r.delivery === 'sent' || r.delivery === 'sending') break;
      if (r.delivery === 'unknown') throw new Error('Delivery is unknown. Check sent status before retrying.');
      checkMessage(r);
      if (action.retry && (r.delivery !== 'failed' || r.retries >= 1)) throw new Error('The single retry for this draft has already been used. Keep the draft and review its status.');
      if (r.delivery === 'failed' && !action.retry) throw new Error('Use the recovery action to retry this draft.');
      if (!OUTCOMES.includes(action.outcome)) throw new Error('Choose a delivery outcome.');
      if (action.retry) r.retries += 1;
      r.receipt = { id: r.draft.id, accepted: ['success', 'unknown-delivered'].includes(action.outcome), message: structuredClone(r.draft), sentAt: action.sentAt ?? new Date().toISOString(), outcome: action.outcome };
      r.delivery = 'sending';
      r.hasDraft = true;
      break;
    }
    case 'FINISH_SEND':
      if (r.delivery !== 'sending') break;
      if (r.receipt.outcome.startsWith('unknown')) r.delivery = 'unknown';
      else if (r.receipt.accepted) recordSuccess(r);
      else r.delivery = 'failed';
      break;
    case 'CHECK_DELIVERY':
      if (r.delivery !== 'unknown') break;
      if (r.receipt.accepted) recordSuccess(r);
      else r.delivery = 'failed';
      break;
    case 'VERIFY_REAL':
      if (!record) throw new Error('Choose an email.');
      record.verified = true;
      break;
    case 'CORRECT_REAL': {
      if (!record || record.removed) throw new Error('This suggestion has already been removed.');
      let ruleId = null;
      if (action.scope === 'future') {
        const fields = validateRule(action);
        ruleId = action.ruleId;
        if (!isText(ruleId) || !ruleId || record.rules.some(x => x.id === ruleId)) throw new Error('A unique rule identifier is required.');
        record.rules.push({id: ruleId, ...fields, active: true});
      } else if (action.scope !== 'current') throw new Error('Choose a correction scope.');
      record.removed = true;
      record.lastCorrection = {ruleId};
      break;
    }
    case 'UNDO_REAL':
      if (record?.lastCorrection) {
        record.rules = record.rules.filter(rule => rule.id !== record.lastCorrection.ruleId);
        record.removed = false;
        record.lastCorrection = null;
      }
      break;
    case 'DISABLE_REAL_RULE': {
      const rule = record?.rules.find(x => x.id === action.id);
      if (rule) rule.active = false;
      break;
    }
    case 'TOGGLE_REAL_TASK': {
      if (!record || !getRealMail(action.mailId).tasks.some(task => task.id === action.taskId)) throw new Error('Choose a valid task.');
      if (record.completedTasks.includes(action.taskId)) record.completedTasks = record.completedTasks.filter(id => id !== action.taskId);
      else record.completedTasks.push(action.taskId);
      break;
    }
    case 'EXPORT_REAL_EVENT':
      if (!record || !getRealMail(action.mailId).events.some(event => event.id === action.eventId)) throw new Error('Choose a valid event.');
      if (!record.exportedEvents.includes(action.eventId)) record.exportedEvents.push(action.eventId);
      break;
    case 'RESET': return initialState();
    default: throw new Error(`Unknown action: ${action.type}`);
  }
  return state;
}
