'use strict';
// node tests/close.cjs. Exercise the actual step editor and modal with an in-memory DOM.
const assert = require('node:assert/strict');
const source = require('node:fs').readFileSync(require.resolve('../main.js'), 'utf8');
const doc = {
  defaultView: { Event, CSS: { supports: () => true } },
  createElement: tag => new Element(tag)
};
class Element extends EventTarget {
  constructor(tag) {
    super();
    this.tagName = tag.toUpperCase();
    this.ownerDocument = doc;
    this.dataset = {};
    this.classList = { add() {} };
    this.style = {setProperty() {}, removeProperty() {}};
    this.children = [];
  }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  setAttribute(key, value) { this[key] = value; }
  focus() {}
  scrollIntoView() {}
  find(match) {
    if (match(this)) return this;
    for (const child of this.children) {
      const node = child.find?.(match);
      if (node) return node;
    }
  }
  requestSubmit(submitter) { return this.onsubmit({ preventDefault() {}, submitter }); }
}
class Modal {
  modalEl = new Element('div');
  contentEl = new Element('div');
  closes = 0;
  setTitle() {}
  open() { Modal.current=this; this.onOpen(); }
  close() { this.closes++; this.onClose(); }
}
const stub = { Modal, ItemView: class {}, Plugin: class {}, getLanguage: () => 'en', setIcon() {} };
const { Dialog, stepsField, editTask, board, blank } = new Function('require', 'module', source + '\nreturn {Dialog, stepsField, editTask, board, blank};')(
  id => id === 'obsidian' ? stub : require(id), {});

function editor(auto = true) {
  const state = { saved: [], fail: false };
  const dialog = new Dialog({}, 'Task', form => {
    const steps = stepsField(form, {});
    const { draft } = steps;
    Object.assign(state, { form, draft });
    return {
      autoSave: () => auto,
      save: async () => {
        if (state.fail) throw Error('Write failed');
        state.saved.push(steps.collect().map(s => s.title));
      }
    };
  });
  dialog.open();
  state.dialog = dialog;
  state.draft.value = 'Verify delivery';
  const enter = new Event('keydown', { cancelable: true });
  state.draft.onkeydown(Object.assign(enter, { key: 'Enter' }));
  assert.ok(enter.defaultPrevented);
  assert.equal(state.draft.value, '');
  return state;
}
const tick = () => new Promise(resolve => setImmediate(resolve));
async function run() {
  const b=board('Studio');
  const task={...blank(b),title:'Review'};
  const db={version:1,boards:[b],tasks:[task],history:[]};
  let writes=0;
  const plugin={autoSave:true,profile:'Me',store:{db,update(fn){writes++;return fn(db)}}};
  const open=()=>{
    editTask(plugin,{saved(){}},b,db.tasks[0]);
    return Modal.current;
  };
  open().close();
  await tick();
  assert.equal(writes,0);
  const full=open();
  const input=full.contentEl.find(el=>el.className?.includes('bb-step-new'));
  input.value='Proofread';
  input.onkeydown(Object.assign(new Event('keydown'),{key:'Enter'}));
  full.close();
  await tick();
  assert.equal(full.closes,1);
  assert.equal(writes,1);
  assert.equal(db.tasks[0].steps[0].title,'Proofread');
  const conflict=open();
  conflict.contentEl.find(el=>el.className==='bb-task-name').value='Local edit';
  db.tasks[0]={...db.tasks[0],title:'Other window'};
  conflict.close();
  await tick();
  assert.equal(conflict.closes,0);
  assert.equal(db.tasks[0].title,'Other window');
  assert.ok(conflict.contentEl.find(el=>el['aria-label']==='Save a copy'));
  conflict.discard();

  const auto = editor();
  auto.dialog.close();
  await tick();
  assert.deepEqual(auto.saved, [['Verify delivery']]);
  assert.equal(auto.dialog.closes, 1);

  const cancel = editor();
  cancel.form.find(el => el['aria-label'] === 'Cancel').onclick(new Event('click'));
  await tick();
  assert.deepEqual(cancel.saved, []);
  assert.equal(cancel.dialog.closes, 1);

  const off = editor(false);
  off.dialog.close();
  await tick();
  assert.deepEqual(off.saved, []);
  assert.equal(off.dialog.closes, 1);

  const retry = editor();
  retry.fail = true;
  retry.dialog.close();
  await tick();
  assert.equal(retry.dialog.closes, 0);
  assert.equal(retry.form.find(el => el.role === 'alert').textContent, 'Write failed');
  retry.fail = false;
  retry.form.requestSubmit();
  await tick();
  assert.deepEqual(retry.saved, [['Verify delivery']]);
  assert.equal(retry.dialog.closes, 1);

  const manual = editor();
  manual.form.requestSubmit();
  manual.dialog.close(); // Closing while a save is in flight must not submit twice.
  assert.equal(manual.dialog.closes, 0);
  await tick();
  assert.deepEqual(manual.saved, [['Verify delivery']]);
  assert.equal(manual.dialog.closes, 1);
  console.log('Task dialog checks passed.');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
