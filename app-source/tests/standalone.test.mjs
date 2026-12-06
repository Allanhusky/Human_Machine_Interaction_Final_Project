import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { JSDOM, VirtualConsole } from 'jsdom';

test('standalone file boots without external resources and supports tasks, drafts, corrections and reset', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'aster-offline-'));
  let dom;
  try {
    const target = join(temp, 'Open-Aster-Mail.html');
    execFileSync(process.execPath, [fileURLToPath(new URL('../scripts/build-standalone.mjs', import.meta.url)), target]);
    const html = await readFile(target, 'utf8');
    const errors = [];
    const virtualConsole = new VirtualConsole();
    virtualConsole.on('jsdomError', error => errors.push(error));
    dom = new JSDOM(html, {
      url: 'file:///classroom/Open-Aster-Mail.html',
      runScripts: 'dangerously',
      virtualConsole,
      beforeParse(window) {
        window.structuredClone = structuredClone;
        window.TextEncoder = TextEncoder;
        window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
        window.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
      },
    });
    const doc = dom.window.document;
    const click = (action, selector='') => {
      const element = doc.querySelector(`[data-action="${action}"]${selector}`);
      assert.ok(element, `Missing offline control: ${action}`);
      assert.equal(element.disabled, false);
      element.click();
    };
    assert.deepEqual(errors, []);
    assert.equal(doc.querySelector('script[src], script[type="module"], link[rel="stylesheet"], img, iframe'), null);
    assert.equal(doc.querySelectorAll('.mail-row').length, 24);
    click('mail', '[data-mail="real-ml-project"]');
    click('real-evidence'); click('real-verify');
    const task = doc.querySelector('[data-real-task]');
    task.click();
    assert.equal(doc.querySelector('[data-real-task]').checked, true);
    click('mail', '[data-mail="real-boardgame"]');
    click('real-correct'); click('real-preview'); click('real-confirm-correction');
    assert.match(doc.querySelector('#assistant').textContent, /Suggestion removed/);
    click('real-undo');
    click('mail', '[data-mail="real-robotics"]');
    click('prepare-reply'); click('use-revised'); click('edit-draft');
    const textarea = doc.getElementById('draft-body');
    textarea.value = 'Please confirm our presentation slot.';
    textarea.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    click('save-draft'); click('resume-draft');
    assert.equal(doc.querySelector('.draft-body').textContent, 'Please confirm our presentation slot.');
    click('reset-dialog'); click('reset');
    assert.equal(doc.querySelectorAll('.mail-row').length, 24);
    click('mail', '[data-mail="real-robotics"]');
    assert.equal(doc.querySelector('.draft-body'), null);
    assert.doesNotMatch(doc.body.textContent, /[\p{Script=Han}]/u);
    assert.deepEqual(errors, []);
  } finally {
    dom?.window.close();
    await rm(temp, { recursive: true, force: true });
  }
});
