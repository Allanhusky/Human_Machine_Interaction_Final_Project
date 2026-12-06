import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, transition, loadState, saveState, STORAGE_KEY, validState, ORIGINAL_BODY, REVISED_BODY } from '../dist/state.js';

test('workshop Undo changes only this correction and its rule', () => {
  let state = initialState();
  state.course.confirmed = true;
  state.recruitment.draft.body = 'My independent draft';
  state.workshop.rules.push({ id: 'unrelated', context: 'Unrelated preference', expires: '2099-01-01', active: true });
  const before = structuredClone(state);
  state = transition(state, { type: 'CORRECT_WORKSHOP', scope: 'future', context: 'Optional workshops', expires: '2099-01-01', ruleId: 'this-correction' });
  assert.equal(state.workshop.removed, true);
  assert.equal(state.workshop.rules.length, 2);
  state = transition(state, { type: 'UNDO_WORKSHOP' });
  assert.deepEqual(state, before);
  assert.deepEqual(transition(state, { type: 'UNDO_WORKSHOP' }), before);
});

test('future rules reject missing, expired and impossible dates without mutation', () => {
  const state = initialState();
  const before = structuredClone(state);
  for (const fields of [
    { context: '', expires: '2099-01-01' },
    { context: 'Optional workshops', expires: '' },
    { context: 'Optional workshops', expires: '2026-01-01' },
    { context: 'Optional workshops', expires: '2099-02-31' },
  ]) {
    assert.throws(() => transition(state, { type: 'CORRECT_WORKSHOP', scope: 'future', today: '2026-11-11', ruleId: 'new', ...fields }));
    assert.deepEqual(state, before);
  }
});

test('a successful clarification is idempotent and does not finish real-world tasks', () => {
  let state = transition(initialState(), { type: 'UPDATE_DRAFT', body: 'Please clarify the conflicting dates.' });
  state = transition(state, { type: 'BEGIN_SEND', outcome: 'success', sentAt: '2026-11-24T10:00:00Z' });
  state = transition(state, { type: 'FINISH_SEND' });
  const once = structuredClone(state);
  state = transition(state, { type: 'BEGIN_SEND', outcome: 'success' });
  state = transition(state, { type: 'FINISH_SEND' });
  assert.deepEqual(state, once);
  assert.equal(state.recruitment.outbox.length, 1);
  assert.equal(state.recruitment.deadline, 'pending');
  assert.equal(state.recruitment.portfolioCompleted, false);
  assert.equal(state.recruitment.interviewCompleted, false);
});

test('send failure keeps the exact edited subject and body for persistence and retry', () => {
  let state = transition(initialState(), { type: 'UPDATE_DRAFT', subject: 'A different subject', body: 'My exact wording\nIncluding a second line.' });
  state = transition(state, { type: 'BEGIN_SEND', outcome: 'failure' });
  state = transition(state, { type: 'FINISH_SEND' });
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  assert.equal(saveState(storage, state), true);
  const restored = loadState(storage).state;
  assert.equal(restored.recruitment.draft.body, 'My exact wording\nIncluding a second line.');
  assert.equal(restored.recruitment.draft.subject, 'A different subject');
  assert.equal(restored.recruitment.delivery, 'failed');
  assert.equal(restored.recruitment.outbox.length, 0);
});

test('invalid saved data safely recovers instead of breaking the inbox', () => {
  for (const raw of ['invalid json', '{}', JSON.stringify({ ...initialState(), recruitment: { delivery: 'sent' } })]) {
    const restored = loadState({ getItem: key => { assert.equal(key, STORAGE_KEY); return raw; } });
    assert.deepEqual(restored.state, initialState());
    assert.ok(restored.warning);
  }
  assert.equal(saveState({ setItem() { throw new Error('Storage blocked'); } }, initialState()), false);
});

test('D AI-C01: selecting and restoring prepared drafts changes actual wording', () => {
  let state = transition(initialState(), { type: 'SELECT_TEMPLATE', variant: 'revised' });
  assert.equal(state.recruitment.draft.body, REVISED_BODY);
  assert.equal(state.recruitment.draft.variant, 'revised');
  state = transition(state, { type: 'SELECT_TEMPLATE', variant: 'original' });
  assert.equal(state.recruitment.draft.body, ORIGINAL_BODY);
  assert.equal(state.recruitment.outbox.length, 0);
  assert.equal(validState(state), true);
});

test('unknown accepted delivery blocks resend and checks the same receipt without duplication', () => {
  let state = transition(initialState(), { type: 'BEGIN_SEND', outcome: 'unknown-delivered' });
  state = transition(state, { type: 'FINISH_SEND' });
  assert.equal(state.recruitment.delivery, 'unknown');
  assert.throws(() => transition(state, { type: 'BEGIN_SEND', outcome: 'success', retry: true }), /Check sent status/);
  assert.throws(() => transition(state, { type: 'UPDATE_DRAFT', body: 'Changed wording' }), /Check the delivery/);
  assert.throws(() => transition(state, { type: 'SELECT_TEMPLATE', variant: 'revised' }), /Check the delivery/);
  state = transition(state, { type: 'CHECK_DELIVERY' });
  state = transition(state, { type: 'CHECK_DELIVERY' });
  assert.equal(state.recruitment.delivery, 'sent');
  assert.equal(state.recruitment.outbox.length, 1);
  assert.equal(validState(state), true);
});

test('unknown not-delivered result becomes retryable only after status check', () => {
  let state = transition(initialState(), { type: 'BEGIN_SEND', outcome: 'unknown-not-delivered' });
  state = transition(state, { type: 'FINISH_SEND' });
  assert.equal(state.recruitment.delivery, 'unknown');
  state = transition(state, { type: 'CHECK_DELIVERY' });
  assert.equal(state.recruitment.delivery, 'failed');
  state = transition(state, { type: 'BEGIN_SEND', outcome: 'failure', retry: true });
  state = transition(state, { type: 'FINISH_SEND' });
  assert.equal(state.recruitment.retries, 1);
  assert.throws(() => transition(state, { type: 'BEGIN_SEND', outcome: 'success', retry: true }), /single retry/);
  assert.equal(state.recruitment.outbox.length, 0);
});

test('reload during a send restores unknown status, not an automatic retry or false failure', () => {
  const state = transition(initialState(), { type: 'BEGIN_SEND', outcome: 'success' });
  const restored = loadState({ getItem: () => JSON.stringify(state) }).state;
  assert.equal(restored.recruitment.delivery, 'unknown');
  assert.equal(restored.recruitment.outbox.length, 0);
  const checked = transition(restored, { type: 'CHECK_DELIVERY' });
  assert.equal(checked.recruitment.delivery, 'sent');
  assert.equal(checked.recruitment.outbox.length, 1);
  assert.equal(checked.recruitment.deadline, 'pending');
});
