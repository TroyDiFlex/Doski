'use strict';
// node tests/close.cjs. Exercise the actual step editor and modal with an in-memory DOM.
const assert = require('node:assert/strict');
const { resolveObjectURL } = require('node:buffer');
const source = require('node:fs').readFileSync(require.resolve('../main.js'), 'utf8');
const doc = Object.assign(new EventTarget(), {
  defaultView: Object.assign(new EventTarget(), { Event, URL, CSS: { supports: () => true } }),
  createElement: tag => new Element(tag)
});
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
  closest() { return null; }
  querySelector() { return null; }
  remove() { this.isConnected = false; }
  getBoundingClientRect() { return { top: 0, left: 0, bottom: 0, width: 0, height: 0 }; }
  isConnected = true;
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
  open() { Modal.current=this; this.onOpen?.(); }
  close() { this.closes++; this.onClose?.(); }
}
class Menu {
  addItem(build) { build(this); return this; }
  setTitle(title) { this.title = title; return this; }
  setIcon(icon) { this.icon = icon; return this; }
  onClick(callback) { this.select = callback; return this; }
  showAtMouseEvent(event) { this.event = event; Menu.current = this; }
}
// Image actions run entirely in memory, without access to the desktop clipboard.
const copied = [];
const electron = {
  nativeImage: {
    createFromPath: path => ({ path, isEmpty: () => false }),
    createFromBuffer: buffer => ({ buffer, isEmpty: () => false })
  },
  clipboard: { writeImage: image => copied.push(image) }
};
class Notice { constructor(message) { Notice.last = message; } }
const stub = { Modal, Menu, Notice, ItemView: class {}, Plugin: class {}, getLanguage: () => 'en', setIcon() {} };
const { Dialog, stepsField, editTask, board, blank, BoardView, ATT } = new Function('require', 'module', source + '\nreturn {Dialog, stepsField, editTask, board, blank, BoardView, ATT};')(
  id => id === 'obsidian' ? stub : id === 'electron' ? electron : require(id), {});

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
async function copyImage(image) {
  const event = new Event('contextmenu', { cancelable: true });
  Notice.last = null;
  image.oncontextmenu(event);
  assert.ok(event.defaultPrevented);
  assert.equal(Menu.current.event, event);
  assert.equal(Menu.current.title, 'Copy image');
  assert.equal(Menu.current.icon, 'copy');
  assert.equal(copied.length, 0);
  await Menu.current.select();
  assert.equal(Notice.last, 'Image copied');
  assert.equal(copied.length, 1);
  return copied.pop();
}
async function checkCopyFallback(image, file) {
  const native = electron.nativeImage.createFromBuffer;
  const bitmap = { width: 6, height: 4, close() { this.closed = true; } };
  const png = new Blob(['converted'], { type: 'image/png' });
  const canvas = {
    getContext: () => ({ drawImage: source => { canvas.source = source; } }),
    toBlob: (done, type) => done(type === png.type ? png : null)
  };
  const original = image.ownerDocument;
  image.ownerDocument = {
    defaultView: {
      createImageBitmap: async input => { assert.equal(input, file); return bitmap; },
      ClipboardItem: class { constructor(data) { this.data = data; } },
      navigator: { clipboard: { write: items => copied.push(...items) } }
    },
    createElement: tag => { assert.equal(tag, 'canvas'); return canvas; }
  };
  electron.nativeImage.createFromBuffer = () => ({ isEmpty: () => true });
  try {
    const result = await copyImage(image);
    assert.equal(result.data['image/png'], png);
    assert.equal(canvas.source, bitmap);
    assert.deepEqual([canvas.width, canvas.height], [6, 4]);
    assert.ok(bitmap.closed);
  } finally {
    electron.nativeImage.createFromBuffer = native;
    image.ownerDocument = original;
  }
}
async function checkImages() {
  const b = board('Studio');
  const files = ['notes.pdf', 'photo.JPG', 'second.png'].map(name => ATT + '/' + name);
  const task = { ...blank(b), title: 'Review', files: [...files] };
  const urlFor = path => 'app://test/' + path;
  let prefs = {}, tabs = 0;
  const plugin = {
    app: {
      loadLocalStorage: () => prefs,
      saveLocalStorage: (_, next) => { prefs = next; },
      vault: { adapter: { getResourcePath: urlFor }, getAbstractFileByPath: path => ({ path }) },
      workspace: { getLeaf() { tabs++; return { openFile() {} }; } }
    },
    store: { db: { version: 1, boards: [b], tasks: [task], history: [] }, attachment: () => __filename }
  };
  const cover = view => {
    const stack = new Element('div');
    view.card(stack, b, task);
    return stack.find(el => el.className === 'bb-cover');
  };
  const toggleImages = view => {
    doc.body = new Element('body');
    view.draw = () => {};
    view.more(new Element('button'));
    const option = doc.body.find(el => el['aria-label'] === 'Show images on cards');
    assert.equal(option['aria-checked'], String(view.showImages));
    option.onclick(new Event('click'));
  };
  for (const compact of [true, false]) {
    prefs = { compact };
    const view = new BoardView(null, plugin);
    const image = cover(view);
    assert.equal(image.src, urlFor(files[1]));
    assert.equal((await copyImage(image)).path, __filename);
    toggleImages(view);
    const restored = new BoardView(null, plugin);
    assert.equal(restored.compact, compact);
    assert.equal(cover(restored), undefined);
    toggleImages(restored);
    assert.equal(cover(restored).src, urlFor(files[1]));
    toggleImages(restored);
  }

  // The full editor always shows images, even with card covers turned off.
  editTask(plugin, new BoardView(null, plugin), b, task);
  const dialog = Modal.current;
  const preview = src => dialog.contentEl.find(el =>
    el.tagName === 'IMG' && el.className === 'bb-file-preview' && el.src === src);
  assert.equal((await copyImage(preview(urlFor(files[1])))).path, __filename);
  assert.ok(preview(urlFor(files[2])));
  assert.ok(!preview(urlFor(files[0])));
  dialog.contentEl.find(el => el['aria-label'] === 'Enlarge · photo.JPG').onclick(new Event('click'));
  const enlarged = Modal.current.contentEl.find(el => el.className === 'bb-image-full');
  assert.equal(enlarged.src, urlFor(files[1]));
  assert.equal((await copyImage(enlarged)).path, __filename);
  enlarged.onclick();
  assert.equal(Modal.current.closes, 1);
  assert.equal(dialog.closes, 0);
  const link = name => dialog.contentEl.find(el => el.className === 'bb-link' && el.children.includes(name));
  await link('second.png').onclick(new Event('click'));
  assert.equal(tabs, 0);
  const fromName = Modal.current.contentEl.find(el => el.className === 'bb-image-full');
  assert.equal(fromName.src, urlFor(files[2]));
  fromName.onclick();
  await link('notes.pdf').onclick(new Event('click'));
  assert.equal(tabs, 1);
  const picker = dialog.contentEl.find(el => el.type === 'file');
  const attach = () => {
    picker.files = [new File(['sample'], 'draft.jpg', { type: 'image/jpeg' })];
    picker.onchange();
    const row = dialog.contentEl.find(el => el.className === 'bb-file' &&
      el.find(child => child.textContent === 'draft.jpg'));
    const url = dialog.contentEl.find(el => el.src?.startsWith('blob:')).src;
    assert.ok(preview(url));
    assert.ok(resolveObjectURL(url));
    return { row, url };
  };
  const first = attach();
  assert.deepEqual((await copyImage(preview(first.url))).buffer, Buffer.from('sample'));
  await checkCopyFallback(preview(first.url), picker.files[0]);
  first.row.find(el => el['aria-label']?.startsWith('Detach')).onclick(new Event('click'));
  assert.ok(!preview(first.url));
  assert.equal(resolveObjectURL(first.url), undefined);
  const second = attach();
  dialog.discard();
  assert.equal(resolveObjectURL(second.url), undefined);
  assert.deepEqual(task.files, files);
}
async function run() {
  await checkImages();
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
