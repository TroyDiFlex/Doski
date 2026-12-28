'use strict';
// Run from the repository root with Node 20 or newer. No packages required.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const source = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
const manifest = require('../manifest.json');
assert.equal(manifest.id, 'doski');
assert.equal(manifest.isDesktopOnly, true);
assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
assert.ok(manifest.description.length <= 250 && manifest.description.endsWith('.'));
function load(language) {
  const stub = {Plugin:class {}, ItemView:class {}, Modal:class {}, getLanguage:()=>language,
    moment:{locale:()=>language}};
  return new Function('require', 'module', source + '\nreturn {board,blank,Store,loaded,parseQuick,clock,plus,dateColumns,periodMatches,safePath,FILE,ATT};')(
    id => id === 'obsidian' ? stub : require(id), {});
}
for(const language of ['en','ru','de']){
  const p = load(language);
  const b = p.board('Studio');
  assert.equal(b.lanes.filter(l => l.done).length, 1);
  assert.equal(/[а-я]/i.test(b.lanes[0].name),language==='ru');
  const t = p.parseQuick({...p.blank(b),title:'Mix #audio !1 '+(language==='ru'?'@завтра':'@tomorrow')});
  assert.equal(t.title,'Mix');
  assert.equal(t.priority,1);
  assert.deepEqual(t.tags,['audio']);
  assert.equal(t.due,p.plus(p.clock().slice(0,10),1));
  const now='2026-12-31T10:00';
  for(const [due,id] of [['','none'],['2026-12-31T09:00','late'],['2026-12-31','today'],['2027-01-01','tomorrow']]){
    assert.deepEqual(p.dateColumns(undefined,now).filter(g=>p.periodMatches(g,due,now)).map(g=>g.id),[id]);
  }
  assert.ok(p.safePath(p.ATT+'/test.jpg'));
  for(const name of ['../private','..\\outside','/abs','x:y','.hidden'])assert.ok(!p.safePath(p.ATT+'/'+name));
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'doski-test-'));
  const s=new p.Store(root);
  try {
    assert.equal(s.file,path.join(root,p.FILE));
    fs.writeFileSync(s.file,JSON.stringify({version:1,boards:[b],tasks:[t],history:[]}));
    assert.ok(s.refresh());
    assert.equal(s.refresh(),false);
    s.update(db=>{db.tasks[0].title='Master'});
    assert.equal(p.loaded(fs.readFileSync(s.file,'utf8')).tasks[0].title,'Master');
    assert.throws(()=>s.update(db=>{db.tasks[0].title=''}));
    assert.throws(()=>s.update(db=>{db.tasks[0].title='Conflict';fs.appendFileSync(s.file,' ')}));
    assert.equal(JSON.parse(fs.readFileSync(s.file)).tasks[0].title,'Master');
    fs.writeFileSync(s.file,'{');
    assert.throws(()=>s.update(()=>{}));
    assert.equal(fs.readFileSync(s.file,'utf8'),'{');
  } finally {
    fs.unlinkSync(s.file);
    fs.rmdirSync(root);
  }
  console.log(language, 'OK');
}
