'use strict';
// Дни без времени не имеют часового пояса. Часы и напоминания локальные.
const { Plugin, ItemView, Modal, Menu, Notice, setIcon, getLanguage, moment } = require('obsidian');
// Obsidian reloads the app when its language changes. Older versions expose the locale via Moment.
const uiLanguage=/^ru(?:[-_]|$)/i.test(getLanguage?.() || moment?.locale?.() || '')?'ru':'en';
const localized=(ru,en)=>uiLanguage==='ru'?ru:en;
const TYPE='doski', FILE='Doski.json', ATT='Doski attachments';
const validColor=c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c);
const priorities=[localized("Без приоритета","No priority"),localized("Высокий","High"),localized("Средний","Medium"),localized("Низкий","Low")];
const colors=['#8292a9','#438bdf','#d79533','#209e80','#9a77d2','#c97694'];
const periodKey='doski-periods';
const legacyPeriods=[
  {id:'late',name:localized("Просрочено","Overdue")},
  {id:'today',name:localized("Сегодня","Today"),end:0},
  {id:'tomorrow',name:localized("Завтра","Tomorrow"),end:1},
  {id:'week',name:localized("Неделя","Week"),end:7},
  {id:'month',name:localized("Месяц","Month"),end:30},
  {id:'later',name:localized("Позже","Later")},
  {id:'none',name:localized("Без срока","No due date")},
  {id:'done',name:localized("Готово","Done"),done:true}
];
const periods=[
  legacyPeriods[0],legacyPeriods[1],{...legacyPeriods[2],color:'#ff922b'},
  {id:'week',name:localized("На этой неделе","This week"),boundary:'week'},
  {id:'nextWeek',name:localized("На следующей неделе","Next week"),boundary:'nextWeek'},
  {id:'month',name:localized("В этом месяце","This month"),boundary:'month'},
  ...legacyPeriods.slice(-3)
];
const uid=()=>require('crypto').randomUUID();
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function clock(now=Date.now()){
  const date=new Date(now);
  return new Date(+date-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
}
const plus=(date,n)=>new Date(Date.parse(date+'T00:00Z')+n*86400000).toISOString().slice(0,10);
function bucket(due,now=clock()){
  if(!due)return 'none';
  const d=due.slice(0,10),today=now.slice(0,10);
  if(d<today || (due.length>10 && due<now))return 'late';
  return d===today?'today':d<=plus(today,7)?'soon':'later';
}
function board(name){
  return {id:uid(),name,lanes:[localized("В планах","Planned"),localized("В работе","In progress"),localized("Жду ответа","Waiting for a reply"),localized("Готово","Done")].map((name,i)=>({id:uid(),name,color:colors[i],done:i===3}))};
}
// Профиль задаёт начальное значение, поручение может прийти от другого человека.
const noAuthor=localized("Не указан","Unspecified");
const profileKey='doski-profile', defaultProfile=localized("Я","Me"), agentName=localized("ИИ-агент","AI assistant"), externalName=localized("Внешний источник","External source");
const norm=s=>s.trim().toLocaleLowerCase('ru');
const cleanName=s=>s.trim().replace(/\s+/g,' ');
const validName=s=>typeof s==='string'&&!!s.trim()&&!/[\x00-\x1f]/.test(s);
// Both locales can write to one vault. Keep historical names intact when the UI language changes.
const agentNames=['ИИ-агент','AI assistant'],externalNames=['Внешний источник','External source'],emptyNames=['Не указан','Unspecified'];
const reservedNames=['user',...agentNames,...externalNames,...emptyNames].map(norm);
const validProfile=s=>validName(s)&&!reservedNames.includes(norm(s));
const isNamedPerson=name=>!emptyNames.includes(name)&&!externalNames.includes(name);
const personIcon=name=>agentNames.includes(name)?'bot':externalNames.includes(name)?'file-input':'user';
function setAssignee(t,name){
  if(name)t.assignee=name;
  else delete t.assignee;
}
function blank(b,createdBy=defaultProfile){
  return {id:uid(),board:b.id,lane:active(b).id,createdBy,title:'',note:'',priority:0,tags:[],due:'',alarm:'',files:[]};
}
const isDone=(db,t)=>db.boards.find(b=>b.id===t.board)?.lanes.find(l=>l.id===t.lane)?.done===true;
function validDate(s){
  if(s==='')return true;
  if(typeof s!=='string'||!/^\d{4}-\d\d-\d\d(T\d\d:\d\d)?$/.test(s))return false;
  const date=new Date(s+(s.length===10?'T00:00':'')+'Z');
  return Number.isFinite(+date)&&date.toISOString().slice(0,s.length)===s;
}
function safePath(p){
  return typeof p==='string' && p.startsWith(ATT+'/') && !p.slice(ATT.length+1).match(/[/\\:\x00-\x1f]|^\./) && p.length>ATT.length+1;
}
function validate(db){
  const ids=new Set();
  function check(ok){if(!ok)throw Error(localized("Проверьте структуру файла «Doski.json». Изменения не записаны.","Check the structure of Doski.json. Changes were not saved."));}
  function unique(x){check(typeof x.id==='string' && x.id.length>0 && !ids.has(x.id));ids.add(x.id);}
  check(db?.version===1 && Array.isArray(db.boards) && Array.isArray(db.tasks));
  check(db.tagColors===undefined || (db.tagColors && typeof db.tagColors==='object' && !Array.isArray(db.tagColors) && Object.values(db.tagColors).every(validColor)));
  for(const b of db.boards){
    check(!b.color||validColor(b.color));
    unique(b);check(typeof b.name==='string' && b.name.trim() && Array.isArray(b.lanes) && b.lanes.some(l=>!l.done) && b.lanes.filter(l=>l.done).length===1);
    for(const l of b.lanes){unique(l);check(typeof l.name==='string' && l.name.trim() && (l.done===undefined||typeof l.done==='boolean') && (!l.color||/^#[0-9a-f]{6}$/i.test(l.color)));}
  }
  for(const t of db.tasks){
    unique(t);check(db.boards.find(b=>b.id===t.board)?.lanes.some(l=>l.id===t.lane));
    check(validName(t.createdBy)&&(t.assignee===undefined||validName(t.assignee)));
    check(typeof t.title==='string'&&t.title.trim()&&typeof t.note==='string'&&Array.isArray(t.tags)&&t.tags.every(s=>typeof s==='string')&&Array.isArray(t.files)&&t.files.every(safePath));
    check(Number.isInteger(t.priority)&&t.priority>=0&&t.priority<=3&&validDate(t.due)&&validDate(t.alarm)&&(!t.alarm||t.alarm.length===16));
    check(!t.color||validColor(t.color));
    check(!t.start || (isDay(t.start)&&(!t.due||t.start<=t.due)));
    check(!t.plan||isDay(t.plan));
    check(!t.deferredFrom||(isDay(t.deferredFrom)&&t.deferredFrom<=day(t.due)));
    check(t.repeat!=='custom'||validWeek(t.weekdays));
    check(t.comments===undefined || (Array.isArray(t.comments)&&t.comments.every(c=>typeof c.text==='string'&&validDate(c.at)&&c.at.length===16)));
    if(t.steps!==undefined){
      check(Array.isArray(t.steps));
      const stepIds=new Set();
      for(const s of t.steps){
        check(typeof s?.id==='string'&&s.id.trim()&&!stepIds.has(s.id)&&typeof s.title==='string'&&s.title.trim()&&typeof s.done==='boolean');
        stepIds.add(s.id);
      }
    }
    check(t.repeat===undefined||(Object.hasOwn(repeats,t.repeat)&&typeof t.repeat==='string'));
    check(t.monthDay===undefined||(Number.isInteger(t.monthDay)&&t.monthDay>0&&t.monthDay<=31));
  }
  if(db.calendar!==undefined)check(validWeek(db.calendar.weekdays)&&Array.isArray(db.calendar.vacations)&&db.calendar.vacations.every(v=>isDay(v.from)&&isDay(v.to)&&v.from<=v.to));
  if(db.missed!==undefined)check(Array.isArray(db.missed)&&db.missed.every(h=>typeof h.id==='string'&&typeof h.title==='string'&&Array.isArray(h.dates)&&h.dates.every(isDay)&&(!h.seen||isDay(h.seen))));
  check(db.history===undefined||(Array.isArray(db.history)&&db.history.every(h=>typeof h.title==='string'&&typeof h.done==='boolean'&&validDate(h.at)&&h.at.length===16&&validDate(h.due))));
  return db;
}
function reorder(xs,id,anchor,after){
  if(id===anchor)return;
  const i=xs.findIndex(x=>x.id===id);
  if(i<0)return;
  const [item]=xs.splice(i,1);
  const pos=xs.findIndex(x=>x.id===anchor);
  xs.splice(pos===-1?xs.length:pos+Number(!!after),0,item);
}
function moveBoard(t,from,to){
  const src=from.lanes.find(l=>l.id===t.lane);
  t.lane=(to.lanes.find(l=>!!l.done===!!src.done && l.name===src.name)||to.lanes.find(l=>!!l.done===!!src.done)).id;
  t.board=to.id;
  delete t.previous;
}
function toggle(b,t){
  const done=b.lanes.find(l=>l.done);
  if(t.lane===done.id){
    t.lane=(b.lanes.find(l=>!l.done&&l.id===t.previous)||b.lanes.find(l=>!l.done)).id;
    delete t.previous;
  }else{t.previous=t.lane;t.lane=done.id;}
}
// Каждая граница задаёт последний день колонки. Следующая начинается на день позже.
function dateColumns(settings=periods,now=clock(),dateField='due'){
  const today=day(now),one=id=>find(settings,id);
  const sunday=7-(new Date(today).getUTCDay()||7);
  const nextMonth=plus(today.slice(0,8)+'01',32).slice(0,8)+'01';
  const offsets={week:sunday,nextWeek:sunday+7,month:daysBetween(today,nextMonth)-1};
  // Ближайшие две недели имеют приоритет на стыке месяцев.
  const limits=new Map();
  for(const g of settings){
    if(g.boundary==='month'&&offsets.month<=offsets.nextWeek)continue;
    const end=g.boundary?offsets[g.boundary]:g.end;
    if(Number.isInteger(end)&&(!limits.has(end)||!g.boundary))limits.set(end,g);
  }
  let from=today;
  const ranges=[...limits].sort(([a],[b])=>a-b).map(([end,g])=>{
    const to=plus(today,end),range={...g,from,to};
    from=plus(to,1);
    return range;
  });
  return [one('late'),...ranges,{...one('later'),from},one('none'),one('done')].map(g=>
    ({...g,dateField,name:periodName(g,dateField)}));
}
function periodName(g,field){
  if(field==='start'&&['late','none'].includes(g.id))return g.startName||(g.id==='late'?localized("Уже начались","Already started"):localized("Без даты начала","No start date"));
  return g.name;
}
function periodMatches(g,due,now){
  if(!due)return g.id==='none';
  if(due<day(now)||due.length>10&&due<now)return g.id==='late';
  return !!g.from&&g.from<=day(due)&&(!g.to||day(due)<=g.to);
}
function periodHint(g){
  const start=g.dateField==='start';
  if(start&&g.id==='late')return localized("Начало раньше сегодняшнего дня. Задачи попадают сюда автоматически.","Tasks with a start date before today appear here automatically.");
  if(start&&g.id==='none')return localized("Перенос сюда снимает дату начала. Срок сохраняется.","Move here to clear the start date and keep the due date.");
  if(g.id==='late')return localized("Срок прошёл. Задачи попадают сюда автоматически.","Overdue tasks appear here automatically.");
  if(g.id==='none')return localized("Без срока. Перенос сюда снимает срок и связанное напоминание, повтор встаёт на паузу.","Move here to clear the due date and linked reminder and pause recurrence.");
  if(g.done)return localized("Выполненные задачи","Completed tasks");
  const range=!g.to?localized("С ","From ")+dateLabel(g.from,false):g.from===g.to?dateLabel(g.to,false):
    dateLabel(g.from,false)+' – '+dateLabel(g.to,false);
  return range+localized(" · При добавлении или переносе "," · Adding or moving a task here sets its ")+(start?localized("начало ","start date to "):localized("срок ","due date to "))+dateLabel(g.to||g.from,false);
}
function periodDropLabel(g,t){
  if(g.dateField==='start'){
    if(g.id==='late')return localized("Прошедшую дату можно задать в карточке","Set a past date in the task editor");
    if(g.id==='none')return localized("Снять дату начала","Clear start date");
    if(t.due&&g.from>day(t.due))return localized("Начало позже срока. Сначала измените срок.","The start date is after the due date. Change the due date first.");
    return localized("Начало · ","Starts · ")+dateLabel(t.due&&day(t.due)<g.to?day(t.due):g.to||g.from);
  }
  return g.id==='none'?(t.repeat?localized("Снять срок и приостановить повтор","Clear due date and pause recurrence"):localized("Снять срок и напоминание","Clear due date and reminder")):
    g.id==='late'?localized("Просрочка определяется автоматически","Overdue tasks are identified automatically"):localized("Срок · ","Due · ")+dateLabel(g.to||g.from);
}
function dateDrop(t,g,now=clock()){
  if(periodMatches(g,t[g.dateField||'due'],now))return;
  assert(g.id!=='late',localized("Прошедшую дату можно задать в карточке.","Set a past date in the task editor."));
  const next=g.to||g.from,suffix=t.due.slice(10);
  assert(next||g.id==='none',localized("Выберите колонку со сроком.","Choose a column with a due date."));
  if(g.dateField==='start'){
    if(!next){delete t.start;return}
    assert(!t.due||g.from<=day(t.due),localized("Начало позже срока. Сначала измените срок.","The start date is after the due date. Change the due date first."));
    t.start=t.due&&day(t.due)<next?day(t.due):next;
    return;
  }
  reschedule(t,next?next+(next+suffix<now?'':suffix):'');
}
function ensureCurrent(db,original){
  if(!same(db.tasks.find(t=>t.id===original.id),original))throw Object.assign(Error(localized("Карточка изменилась в другом окне. Ваш ввод не записан. Откройте её заново или сохраните копию.","This task changed in another window. Your edits were not saved. Reopen the task or save a copy.")),{conflict:true});
}

const fs=require('fs'), path=require('path');
const repeats={'':localized("Не повторять","Do not repeat"),daily:localized("По рабочему графику","Work schedule"),all:localized("Все 7 дней","Every day"),custom:localized("Выбрать дни недели","Choose weekdays"),weekly:localized("Еженедельно","Weekly"),monthly:localized("Ежемесячно","Monthly"),work:localized("С понедельника по пятницу","Monday to Friday")};
const find=(list,id)=>list.find(x=>x.id===id);
const active=b=>b.lanes.find(l=>!l.done);
const completed=b=>b.lanes.find(l=>l.done);
const assert=(ok,text)=>{if(!ok)throw Error(text)};
const day=s=>s.slice(0,10);
const daysBetween=(a,b)=>Math.round((Date.parse(day(b))-Date.parse(day(a)))/86400000);
function dueTone(due,done,now=clock()){
  if(!due)return '';
  const days=daysBetween(now,due);
  return done||days>2?'bb-due-muted':days<=0?'bb-due-urgent':'bb-due-near';
}
const dateLabel=(s,relative=true)=>{
  if(!s)return '';
  const today=day(clock()),d=day(s);
  const label=relative&&d===today?localized("Сегодня","Today"):relative&&d===plus(today,1)?localized("Завтра","Tomorrow"):
    d.slice(8)+'.'+d.slice(5,7)+(relative&&d.slice(0,4)===today.slice(0,4)?'':'.'+d.slice(0,4));
  return label+(s.length>10?' '+s.slice(11):'');
};

const defaultCalendar=()=>({weekdays:[1,2,3,4,5],vacations:[]});
const weekNames=[localized("Пн","Mon"),localized("Вт","Tue"),localized("Ср","Wed"),localized("Чт","Thu"),localized("Пт","Fri"),localized("Сб","Sat"),localized("Вс","Sun")];
const isDay=s=>validDate(s)&&s.length===10;
const validWeek=xs=>Array.isArray(xs)&&xs.length>0&&new Set(xs).size===xs.length&&xs.every(d=>Number.isInteger(d)&&d>0&&d<=7);
const holiday=(cal,d)=>cal.vacations.some(v=>v.from<=d&&d<=v.to);
const weekLabel=days=>days.map(x=>weekNames[x-1]).join(' ');
function repeatLabel(t,db){
  if(t.repeat==='custom')return weekLabel(t.weekdays);
  if(t.repeat==='daily')return weekLabel((db.calendar||defaultCalendar()).weekdays);
  return repeats[t.repeat||''];
}
function permitted(t,d,cal){
  if(holiday(cal,d))return false;
  const days=t.repeat==='custom'?t.weekdays:t.repeat==='daily'?cal.weekdays:t.repeat==='work'?[1,2,3,4,5]:null;
  return !days||days.includes(new Date(d).getUTCDay()||7);
}
function nextDate(t,d=day(t.due)){
  if(t.repeat==='monthly'){
    const first=plus(d.slice(0,8)+'01',32).slice(0,8)+'01';
    const last=plus(plus(first,32).slice(0,8)+'01',-1);
    return plus(first,Math.min(t.monthDay||Number(d.slice(8)),Number(last.slice(8)))-1);
  }
  return plus(d,t.repeat==='weekly'?7:1);
}
function needsAdvance(db,t,today){
  if(!t.repeat||!t.due)return false;
  const d=day(t.due);
  return d<today||(!isDone(db,t)&&!permitted(t,d,db.calendar||defaultCalendar()));
}
// Одна серия = один id. Храним только даты пропусков. У записи о выполнении
// остаётся исходный срок даже после перехода на следующую дату.
function advance(db,today=day(clock())){
  const cal=db.calendar||defaultCalendar();
  let n=0;
  for(const t of db.tasks){
    if(!needsAdvance(db,t,today))continue;
    const initial=day(t.due),done=isDone(db,t),misses=[];
    if(t.repeat==='monthly')t.monthDay ||= Number(initial.slice(8));
    let d=initial,steps=0;
    if(initial<today)delete t.deferredFrom;
    while(d<today||!permitted(t,d,cal)){
      assert(++steps<=36600,localized("Проверьте начальную дату и расписание задачи «","Check the start date and schedule for “")+t.title+localized("».","”."));
      if(d<today&&(!done||d!==initial)&&permitted(t,d,cal))misses.push(d);
      if(d>=today&&!permitted(t,d,cal))t.deferredFrom??=d;
      d=nextDate(t,d);
      assert(isDay(d),localized("Повтор вышел за границы календаря. Проверьте год.","Recurrence exceeds the calendar range. Check the year."));
    }
    if(misses.length){
      db.missed??=[];
      let log=find(db.missed,t.id);
      if(!log){log={id:t.id,board:t.board,title:t.title,dates:[]};db.missed.push(log)}
      log.dates=[...new Set([...log.dates,...misses])].sort();
      log.title=t.title;log.board=t.board;
    }
    if(done)toggle(find(db.boards,t.board),t);
    // Новая дата серии начинается с чистого списка. Перенос на рабочий день сохраняет отметки.
    if(initial<today&&(done||misses.length))for(const s of t.steps||[])s.done=false;
    const shift=daysBetween(initial,d);
    if(t.start)t.start=plus(t.start,shift);
    if(t.alarm)t.alarm=plus(day(t.alarm),shift)+t.alarm.slice(10);
    t.due=d+t.due.slice(10);
    delete t.notified;delete t.plan;
    n++;
  }
  return n;
}
// Отмена ещё не наступившего отпуска возвращает ближайшее занятие,
// но не превращает уже прошедшие выходные в задолженность.
function restoreDeferred(db,today=day(clock())){
  for(const t of db.tasks){
    if(!t.deferredFrom||!t.repeat||!t.due||isDone(db,t))continue;
    const limit=day(t.due);
    let d=t.deferredFrom;
    delete t.deferredFrom;
    while(d<today&&d<limit)d=nextDate(t,d);
    if(d>=limit)continue;
    const delta=daysBetween(limit,d);
    if(t.start)t.start=plus(t.start,delta);
    if(t.alarm)t.alarm=plus(day(t.alarm),delta)+t.alarm.slice(10);
    t.due=d+t.due.slice(10);
    delete t.notified;
  }
}
function dayGroup(db,t,now=clock()){
  const today=day(now);
  if(isDone(db,t)){
    const last=db.history?.findLast(h=>h.id===t.id);
    return (last?.done&&day(last.at)===today)||(!last&&day(t.due)===today)?'done':'past';
  }
  if(bucket(t.due,now)==='late')return 'late';
  if(t.plan===today)return 'today';
  if(t.repeat&&!t.due)return 'paused';
  if(t.repeat&&!permitted(t,today,db.calendar||defaultCalendar()))return 'upcoming';
  if(day(t.due)===today||t.start&&t.start<=today&&t.due&&day(t.due)>=today)return 'today';
  if(t.start&&t.start<=today)return 'available';
  if(t.due||t.start)return 'upcoming';
  return 'none';
}
function missedDates(db,log,openOnly=false){
  const cal=db.calendar||defaultCalendar();
  return log.dates.filter(d=>(!openOnly||!log.seen||log.seen<d)&&!holiday(cal,d));
}
function finishChecklist(db,t,previous){
  if(!t.repeat||!t.steps?.length||isDone(db,t)||!t.steps.every(s=>s.done))return;
  if(!t.steps.some(s=>!previous?.find(old=>old.id===s.id)?.done))return;
  toggle(find(db.boards,t.board),t);
  record(db,t,true);
}
function record(db,t,done,now=clock()){
  (db.history??=[]).push({id:t.id,title:t.title,board:t.board,due:t.due,at:now,done});
}
function transition(db,t,dest,lane){
  const src=find(db.boards,t.board),old=t.lane,was=isDone(db,t);
  assert(dest&&find(dest.lanes,lane),localized("Статус изменился. Выберите колонку заново.","The status changed. Choose the column again."));
  if(src!==dest)moveBoard(t,src,dest);
  t.lane=lane;
  const done=isDone(db,t);
  if(!was&&done)t.previous=src===dest?old:active(dest).id;
  if(!done)delete t.previous;
  if(was!==done)record(db,t,done);
}
function loaded(raw){
  try{
    const db=JSON.parse(raw.replace(/^\uFEFF/,''));
    for(const t of db.tasks){
      // В старых версиях «user» означал первого пользователя этого хранилища.
      // Имя текущего профиля нельзя приписывать чужим или импортированным задачам.
      if(t.createdBy==='user')t.createdBy=defaultProfile;
      if(t.createdBy===undefined)t.createdBy=externalName;
      if(t.assignee===null||t.assignee==='')delete t.assignee;
    }
    return validate(db);
  }
  catch(e){throw Error(localized("Doski.json повреждён или ещё записывается. Запись приостановлена. Проверьте файл, доска обновится автоматически.","Doski.json is invalid or still being written. Saving is paused. Check the file. The board will refresh automatically."))}
}
function fileMessage(e){
  if(e.code==='ENOENT')return localized("Файл не найден. Проверьте путь к файлу в хранилище.","File not found. Check the path in your vault.");
  if(e.code)return localized("Ошибка файла (","File error (")+e.code+localized("). Проверьте доступ и свободное место в хранилище.","). Check permissions and free space in your vault.");
  return e.message||String(e);
}
// Повторно читаем диск перед каждой правкой. Запись целиком через соседний временный файл.
class Store {
  constructor(root){
    this.root=root;this.file=path.join(root,FILE);
    this.db={version:1,boards:[],tasks:[],history:[]};
  }
  read(){
    assert(fs.lstatSync(this.file).isFile(),localized("Ожидается обычный файл досок.","Expected a regular boards file."));
    return fs.readFileSync(this.file,'utf8');
  }
  update(fn,undoId){
    const raw=this.read(), db=loaded(raw);
    const before=structuredClone({tasks:db.tasks,boards:db.boards,calendar:db.calendar,missed:db.missed,tagColors:db.tagColors});
    if(undoId)undoChange(db,undoId);
    const result=fn(db);
    validate(db);
    const parts=collectChanges(before,db);
    if(parts.length){
      const prior=undoId&&find(db.changes,undoId);
      const repeatAction=prior?.undoId&&!prior.repeatAction||undefined;
      (db.changes??=[]).push({id:uid(),at:clock(),undoId,repeatAction,parts});
    }
    const tmp=this.file+'.'+uid()+'.tmp';
    const text=JSON.stringify(db,null,2)+'\n';
    const fd=fs.openSync(tmp,'wx');
    try{
      try{fs.writeFileSync(fd,text)}finally{fs.closeSync(fd)}
      assert(raw===this.read(),localized("Файл изменился при сохранении. Повторите действие.","The file changed while saving. Try again."));
      fs.renameSync(tmp,this.file);
      this.raw=text;this.db=db;
    }finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
    return result;
  }
  refresh(){
    const raw=this.read();
    if(this.raw===raw)return false;
    this.db=loaded(raw);this.raw=raw;return true;
  }
  attachment(name){
    assert(safePath(name),localized("Неверный путь вложения.","Invalid attachment path."));
    const dir=path.join(this.root,ATT),file=path.join(this.root,name);
    if(fs.existsSync(dir))assert(!fs.lstatSync(dir).isSymbolicLink(),localized("Папка вложений должна находиться в хранилище.","The attachments folder must be inside the vault."));
    if(fs.existsSync(file))assert(fs.lstatSync(file).isFile(),localized("Можно открыть только обычный файл.","Only regular files can be opened."));
    return file;
  }
  async importFiles(files,out=[]){
    for(const f of files){
      const base=f.name.replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').replace(/^[. ]+|[. ]+$/g,'');
      assert(base,localized("Выберите файл с именем.","Choose a file with a name."));
      const buf=new Uint8Array(await f.arrayBuffer());
      const key=ATT+'/'+uid()+'-'+base;
      const dest=this.attachment(key);
      fs.mkdirSync(path.dirname(dest),{recursive:true});
      fs.writeFileSync(dest,buf,{flag:'wx'});out.push(key);
    }
    return out;
  }
}

function el(parent,tag,cls,text){
  const e=parent.ownerDocument.createElement(tag);
  if(cls)e.className=cls;
  if(text!=null)e.textContent=text;
  parent.append(e);
  return e;
}
const div=(p,c,s)=>el(p,'div',c,s), span=(p,c,s)=>el(p,'span',c,s);
function icon(p,id,title){
  const e=span(p,'');setIcon(e,id);
  e.classList.add('bb-icon-inline');
  if(title)hint(e,title);
  return e;
}
// Obsidian показывает aria-label сам. HTML title дал бы вторую подсказку.
function hint(e,text){e.setAttribute('aria-label',text);return e}
function button(p,label,action,cls='',symbol='',tooltip=label){
  const e=el(p,'button',cls);e.type='button';
  if(symbol)setIcon(e,symbol);
  if(label)e.append(label);
  if(tooltip)hint(e,tooltip);
  e.onclick=ev=>{ev.stopPropagation();return action?.(ev)};
  return e;
}
const tool=(p,id,title,action)=>button(p,'',action,'bb-icon',id,title);
function field(p,label){
  const wrap=el(p,'label','bb-field');span(wrap,'',label);return wrap;
}
function input(p,label,value='',type='text',cls=''){
  const e=el(label?field(p,label):p,'input',cls);
  e.type=type;e.value=value;return e;
}


const hues=['#8b83ef','#5c92ec','#39a8bf','#2ca883','#73ae52','#d8a338','#e68747','#e16066','#d56fa4','#a677dd','#8795ad','#667085'];
// Яркие варианты первых десяти оттенков в прежнем порядке, чтобы синие теги остались синими.
const tagHues=['#7457ff','#327cff','#18e5eb','#00eeb4','#22e85d','#ffb919','#ff8214','#ff304e','#ff278a','#b247ff'];
const palette=[
  [hues[0],localized("Индиго","Indigo")],[hues[1],localized("Синий","Blue")],['#63bcdd',localized("Голубой","Sky blue")],[hues[2],localized("Бирюзовый","Turquoise")],
  [hues[3],localized("Мятный","Mint")],['#4ecb7d',localized("Нефритовый","Jade")],[hues[4],localized("Зелёный","Green")],['#bfd66e',localized("Фисташковый","Pistachio")],
  [hues[5],localized("Янтарный","Amber")],[hues[6],localized("Оранжевый","Orange")],['#c97751',localized("Терракотовый","Terracotta")],[hues[7],localized("Красный","Red")],
  [hues[8],localized("Розовый","Pink")],[hues[9],localized("Сиреневый","Lilac")],[hues[10],localized("Серый","Gray")],[hues[11],localized("Графит","Graphite")],
  [tagHues[0],localized("Яркий индиго","Bright indigo")],[tagHues[1],localized("Ярко-синий","Bright blue")],['#00b3ff',localized("Лазурный","Azure")],[tagHues[2],localized("Ярко-бирюзовый","Bright turquoise")],
  [tagHues[3],localized("Ярко-мятный","Bright mint")],[tagHues[4],localized("Ярко-зелёный","Bright green")],['#94ec17',localized("Лаймовый","Lime")],['#dbee00',localized("Лимонный","Lemon")],
  ['#ffe21a',localized("Ярко-жёлтый","Bright yellow")],[tagHues[5],localized("Золотой","Gold")],[tagHues[6],localized("Ярко-оранжевый","Bright orange")],['#ff4d1f',localized("Киноварь","Vermilion")],
  [tagHues[7],localized("Алый","Scarlet")],[tagHues[8],localized("Ярко-розовый","Hot pink")],['#ed34e9',localized("Фуксия","Fuchsia")],[tagHues[9],localized("Ярко-фиолетовый","Bright purple")]
];
const shortDate=(s)=>{
  if(!s)return '';
  const d=day(s),today=day(clock());
  if(d===today||d===plus(today,1))return dateLabel(s);
  return Number(d.slice(8))+' '+[localized("янв","Jan"),localized("фев","Feb"),localized("мар","Mar"),localized("апр","Apr"),localized("мая","May"),localized("июн","Jun"),localized("июл","Jul"),localized("авг","Aug"),localized("сен","Sep"),localized("окт","Oct"),localized("ноя","Nov"),localized("дек","Dec")][Number(d.slice(5,7))-1]+
    (d.slice(0,4)===today.slice(0,4)?'':' '+d.slice(0,4))+(s.length>10?' · '+s.slice(11):'');
};
function tint(node,color){
  node.style.setProperty('--bb-tint',validColor(color)?color:hues[10]);return node;
}
function dot(parent,color){return tint(span(parent,'bb-dot'),color)}
function band(node,color){
  if(!node)return;
  node.classList.toggle('bb-band',validColor(color));
  if(validColor(color))tint(node,color);else node.style.removeProperty('--bb-tint');
}
// Старые служебные цвета статусов используются в Ганте, но не подсвечивают шапки.
const laneBand=color=>colors.includes(color)?'':color;
const pressed=(e,yes)=>{e.setAttribute('aria-pressed',String(!!yes));return e};
const newButton=(parent,label,symbol,fn,cls='',tip=label)=>button(parent,label,e=>fn(e.currentTarget),cls,symbol,tip);
const sep=p=>div(p,'bb-sep');
const caption=(p,s)=>div(p,'bb-caption',s);
const menus=new WeakMap();
function dismiss(node){
  const opened=menus.get(node.ownerDocument);
  if(opened&&node.contains(opened.anchor))opened.close(false);
}
// Рисуем меню рядом с кнопкой, в том же окне и в пределах экрана. Esc возвращает фокус.
function pop(anchor,title,build,width=252){
  const doc=anchor.ownerDocument,w=doc.defaultView||window;
  const last=menus.get(doc);
  last?.close(false);
  if(last?.anchor===anchor)return;
  const box=div(anchor.closest('.bb-modal')||doc.body,'bb-pop');
  box.style.width=width+'px';
  box.setAttribute('role','dialog');box.setAttribute('aria-label',title);
  anchor.setAttribute('aria-expanded','true');
  if(box.showPopover){box.setAttribute('popover','manual');box.showPopover()}
  let observer;
  function close(restore=true){
    if(menus.get(doc)?.box!==box)return;
    menus.delete(doc);
    doc.removeEventListener('pointerdown',outside,true);
    doc.removeEventListener('keydown',keys,true);
    doc.removeEventListener('scroll',place,true);
    w.removeEventListener('resize',place);
    observer?.disconnect();box.remove();
    anchor.setAttribute('aria-expanded','false');
    if(restore&&anchor.isConnected)anchor.focus({preventScroll:true});
  }
  function outside(e){if(!box.contains(e.target)&&!anchor.contains(e.target))close(false)}
  function place(){
    if(!anchor.isConnected||!box.isConnected){close(false);return}
    const a=anchor.getBoundingClientRect(),r=box.getBoundingClientRect(),maxY=w.innerHeight-8-r.height;
    const left=Math.min(a.left,w.innerWidth-8-r.width);
    box.style.left=Math.max(8,left)+'px';
    const top=a.bottom+6<=maxY?a.bottom+6:a.top-6>=r.height?a.top-r.height-6:
      (a.top>w.innerHeight/2?8:maxY);
    box.style.top=Math.max(8,Math.min(maxY,top))+'px';
  }
  function keys(e){
    if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();return}
    if(!box.contains(e.target))return;
    const opts=[...box.querySelectorAll('button:not(:disabled),input:not(:disabled)')].filter(n=>n.tabIndex!==-1&&!n.hidden);
    if(!opts.length)return;
    if(e.key==='Tab'){
      if((!e.shiftKey&&e.target===opts.at(-1))||(e.shiftKey&&e.target===opts[0])){
        e.preventDefault();opts[e.shiftKey?opts.length-1:0].focus();
      }
    }else if(['ArrowUp','ArrowDown'].includes(e.key)&&e.target.tagName==='BUTTON'&&!e.target.closest('.bb-cal')){
      e.preventDefault();opts[(opts.indexOf(e.target)+(e.key==='ArrowUp'?-1:1)+opts.length)%opts.length].focus();
    }
  }
  menus.set(doc,{box,anchor,close});
  doc.addEventListener('pointerdown',outside,true);
  doc.addEventListener('keydown',keys,true);
  doc.addEventListener('scroll',place,true);
  w.addEventListener('resize',place);
  // Меню внутри диалога не должно отправлять форму.
  box.onkeydown=e=>e.stopPropagation();
  try{
    const focus=build(box,close);
    if(w.ResizeObserver){observer=new w.ResizeObserver(place);observer.observe(box)}
    place();
    (focus?.focus?focus:box.querySelector('button:not(:disabled)'))?.focus({preventScroll:true});
  }catch(e){close();throw e}
}
function menuItem(parent,text,symbol,action,selected=false,color){
  const btn=button(parent,'',action,'bb-option','',text);
  if(color)dot(btn,color);
  else if(symbol)icon(btn,symbol);
  span(btn,'bb-option-text',text);
  if(selected){icon(btn,'check');btn.classList.add('is-checked')}
  return btn;
}
function chooseOne(anchor,title,items,current,apply){
  pop(anchor,title,(box,close)=>{
    caption(box,title);let focus;
    for(const [value,label,color,symbol] of items){
      const btn=menuItem(box,label,symbol,()=>{close();apply(value)},value===current,color);
      if(value===current)focus=btn;
    }
    return focus;
  });
}
function swatches(parent,current,onChange,clear=false){
  const row=div(parent,'bb-swatches');
  const selected=validColor(current)?current.toLowerCase():'';
  row.setAttribute('role','group');row.setAttribute('aria-label',localized("Выбор цвета","Choose a color"));
  function set(v){for(const b of row.children)pressed(b,b.dataset.hue===v);onChange(v)}
  function swatch(c,name){
    const btn=tint(button(row,'',()=>set(c),'bb-swatch','check',name),c);
    btn.dataset.hue=c;pressed(btn,c.toLowerCase()===selected);
    // Контрастная галочка остаётся видна и на лимонном, и на тёмном фоне.
    const [r,g,b]=c.match(/[a-f\d]{2}/gi).map(pair=>parseInt(pair,16)/255)
      .map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
    if(.2126*r+.7152*g+.0722*b>.179)btn.classList.add('bb-dark-ink');
  }
  for(const [c,name] of palette)swatch(c,name);
  if(selected&&!palette.some(([c])=>c===selected))swatch(current,localized("Исходный цвет","Original color"));
  if(clear){
    const off=button(row,localized("Без цвета","No color"),()=>set(''),'bb-clear','ban');off.dataset.hue='';pressed(off,!selected);
  }
  return row;
}
function colorMenu(anchor,title,value,apply){
  pop(anchor,title,(box,close)=>{
    caption(box,title);
    swatches(box,value,v=>{close();apply(v)},true);
  },286);
}
function priorityMenu(anchor,value,apply){
  pop(anchor,localized("Приоритет","Priority"),(box,close)=>{
    caption(box,localized("Приоритет","Priority"));let focus;
    for(const n of [1,2,3,0]){
      const btn=menuItem(box,priorities[n],n?'flag':'minus',()=>{close();apply(n)},n===value);
      btn.classList.add('is-p'+n);
      if(n===value)focus=btn;
    }
    return focus;
  },216);
}
function when(anchor,value,apply,kind='due'){
  const title={due:localized("Срок","Due date"),alarm:localized("Напоминание","Reminder"),start:localized("Начало","Start date")}[kind];
  pop(anchor,title,(box,close)=>{
    caption(box,title);
    return datePicker(box,value,kind==='alarm',v=>{close();apply(v)},kind==='start');
  },332);
}
function tagColor(db,tag,changes){
  if(changes&&Object.hasOwn(changes,tag))return changes[tag];
  if(db.tagColors&&Object.hasOwn(db.tagColors,tag))return db.tagColors[tag];
  let n=0;for(const c of tag)n=(n*31+c.codePointAt(0))>>>0;
  return tagHues[n%tagHues.length];
}
const allTags=db=>[...new Set(db.tasks.flatMap(t=>t.tags))].sort((a,b)=>a.localeCompare(b,uiLanguage));
const peopleText=t=>localized("Постановщик · ","Requested by · ")+t.createdBy+(t.assignee?localized("\nИсполнитель · ","\nAssigned to · ")+t.assignee:'');
function taskPeople(parent,t){
  const line=hint(span(parent,'bb-people'),peopleText(t));
  const mark=icon(line,personIcon(t.createdBy));
  if(agentNames.includes(t.createdBy))mark.className='bb-agent';
  span(line,'bb-author',t.createdBy);
  if(t.assignee){
    icon(line,'arrow-right');
    span(line,'bb-assignee',t.assignee);
  }
  return line;
}
function knownPeople(names){
  const unique=new Map();
  for(const name of names)if(name&&!unique.has(norm(name)))unique.set(norm(name),name);
  return [...unique.values()];
}
// Имена и теги выводятся из сохранённых карточек.
function directoryTasks(db,key,name){
  return db.tasks.filter(t=>key==='tags'?t.tags.includes(name):t[key]&&norm(t[key])===norm(name));
}
function changeDirectory(db,base,key,name,value){
  const tagged=key==='tags',items=directoryTasks(db,key,name);
  const snapshot=tasks=>tasks.map(t=>[t.id,t[key]]);
  assert(same(snapshot(items),snapshot(directoryTasks(base,key,name)))&&
    (!tagged||same(db.tagColors,base.tagColors)),localized("Список изменился. Откройте «Люди и теги» заново.","The list changed. Reopen People and tags."));
  if(tagged){
    assert(!value||validName(value)&&!value.includes(','),localized("Введите один тег.","Enter a single tag."));
    assert(!value||!allTags(db).some(s=>s!==name&&norm(s)===norm(value)),localized("Такой тег уже есть. Выберите другое название.","This tag already exists. Choose another name."));
    const color=tagColor(db,name);
    if(db.tagColors)delete db.tagColors[name];
    if(value)db.tagColors={...db.tagColors,[value]:color};
    for(const t of items)t.tags=value?t.tags.map(s=>s===name?value:s):t.tags.filter(s=>s!==name);
  }else{
    assert(!value||validProfile(value)||agentNames.includes(value),localized("Укажите другое имя.","Enter a different name."));
    for(const t of items){
      if(key==='createdBy')t.createdBy=value||noAuthor;
      else setAssignee(t,value);
    }
  }
}
function directoryDialog(p){
  new Dialog(p,localized("Люди и теги","People and tags"),form=>{
    div(form,'bb-hint',localized("Здесь изменения касаются всех досок. Чтобы добавить имя или тег, укажите его в карточке. Имя профиля и ИИ-агент всегда доступны для выбора.","Changes here affect all boards. Add names or tags in the task editor. Your profile and the AI assistant are always available."));
    const search=input(form,'','','text','bb-name');
    hint(search,localized("Найти имя или тег","Search names or tags"));search.placeholder=localized("Найти имя или тег","Search names or tags");
    const list=div(form,'bb-directory');
    function render(){
      list.replaceChildren();
      const db=p.store.db,query=norm(search.value);
      for(const [key,label] of [['createdBy',localized("Постановщики","Requesters")],['assignee',localized("Исполнители","Assignees")],['tags',localized("Теги","Tags")]]){
        const tagged=key==='tags';
        const names=tagged?allTags(db):knownPeople(db.tasks.map(t=>t[key])).filter(isNamedPerson);
        const visible=names.filter(n=>norm(n).includes(query));
        if(!visible.length)continue;
        caption(list,label);
        for(const name of visible){
          const count=directoryTasks(db,key,name).length;
          const row=div(list,'bb-flex');
          if(tagged)dot(row,tagColor(db,name));else icon(row,personIcon(name));
          span(row,'bb-dir-name',name);span(row,'bb-hint',String(count));
          const edit=remove=>new Dialog(p,(remove?localized("Удалить","Delete"):localized("Переименовать","Rename"))+localized(" «"," “")+name+localized("»?","”?"),area=>{
            div(area,'bb-hint',label+localized(" · Затронуто задач на всех досках — "," · Tasks affected across all boards – ")+count+'.');
            if(remove)div(area,'bb-hint',tagged?localized("Тег будет снят. Задачи сохранятся.","This removes the tag and keeps all tasks."):key==='createdBy'?localized("В поле «Постановщик» останется «Не указан».","The requester will be set to “Unspecified”."):localized("Исполнитель будет снят. Постановщик останется прежним.","The assignee will be cleared. The requester stays the same."));
            const box=!remove&&input(area,tagged?localized("Новое название","New title"):localized("Новое имя","New name"),name,'text','bb-name');
            if(box)box.required=true;
            return {focus:box||undefined,ok:remove?localized("Удалить","Delete"):localized("Переименовать","Rename"),save:()=>{
              const value=remove?'':tagged?box.value.trim().replace(/^#+/,'').trim():cleanName(box.value);
              assert(remove||value,localized("Введите значение.","Enter a value."));
              if(value===name)return;
              p.store.update(data=>changeDirectory(data,db,key,name,value));
              const filter=tagged?'tag':key==='createdBy'?'author':'assignee';
              for(const view of p.openViews){
                if(view[filter]===name)view[filter]=value||(key==='assignee'?null:'');
              }
              p.afterChange();render();
            }};
          }).open();
          tool(row,'pencil',localized("Переименовать «","Rename “")+name+localized("»","”"),()=>edit(false));
          tool(row,'trash-2',localized("Удалить «","Delete “")+name+localized("»","”"),()=>edit(true));
        }
      }
      if(!list.children.length)div(list,'bb-hint',localized("Ничего не найдено","No results"));
    }
    search.oninput=render;render();
    return {focus:search,info:true,ok:localized("Закрыть","Close"),save:()=>{}};
  }).open();
}
function assigneeMenu(anchor,plugin,current,apply,author=false){
  const label=author?localized("Постановщик","Requester"):localized("Исполнитель","Assignee");
  pop(anchor,label,(box,close)=>{
    caption(box,label);
    const names=knownPeople([plugin.profile,agentName,current,...plugin.store.db.tasks.flatMap(t=>[t.createdBy,t.assignee])])
      .filter(isNamedPerson);
    const search=input(box,'','','text','bb-person-search');
    search.placeholder=localized("Выбрать или ввести имя","Choose or enter a name");hint(search,search.placeholder);
    const list=div(box,'bb-person-list');
    function pick(name){close();apply(name)}
    function show(){
      list.replaceChildren();
      const name=cleanName(search.value),query=norm(name);
      if(!name)menuItem(list,author?noAuthor:localized("Без исполнителя","Unassigned"),'user-minus',()=>pick(author?noAuthor:''),author?emptyNames.includes(current):!current);
      for(const item of names){
        if(norm(item).includes(query))menuItem(list,item,personIcon(item),()=>pick(item),item===current);
      }
      if(validProfile(name)&&!names.some(n=>norm(n)===query))menuItem(list,localized("Назначить «","Assign “")+name+localized("»","”"),'user-plus',()=>pick(name));
    }
    search.oninput=show;
    search.onkeydown=e=>{
      if(e.isComposing)return;
      if(e.key==='ArrowDown'){e.preventDefault();list.querySelector('button')?.focus()}
      if(e.key==='Enter'){
        e.preventDefault();
        const name=cleanName(search.value);
        const match=names.find(n=>norm(n)===norm(name));
        if(match||validProfile(name))pick(match||name);
      }
    };
    show();return search;
  },276);
}
function tagChip(p,name,color,action,remove=false){
  const chip=tint(button(p,'',action,'bb-tag','',(remove?localized("Убрать тег ","Remove tag "):localized("Отобрать по тегу ","Filter by tag "))+name),color);
  dot(chip,color);span(chip,'',name);
  if(remove)icon(chip,'x');
  return chip;
}
function applyColors(db,changes,base){
  for(const tag of Object.keys(changes)){
    const before=base?.[tag],now=db.tagColors?.[tag];
    assert(before===now||now===changes[tag],localized("Цвет тега уже изменился в другом окне. Откройте карточку заново.","The tag color changed in another window. Reopen the task."));
  }
  if(Object.keys(changes).length)db.tagColors={...db.tagColors,...changes};
}
function tagsMenu(anchor,db,t,colors,apply){
  pop(anchor,localized("Теги","Tags"),(box,close)=>{
    const tags=new Set(t.tags),known=new Set([...t.tags,...allTags(db)]),edits={...colors};
    let paint=null,replacing=null;
    const head=div(box,'bb-flex');
    caption(head,localized("Теги","Tags"));div(head,'bb-spacer');
    button(head,localized("Готово","Done"),commit,'bb-primary','check');
    const search=input(box,'','','text','bb-tag-search');
    hint(search,localized("Найти или создать тег","Find or create a tag"));search.placeholder=localized("Найти или создать тег","Find or create a tag");
    const notice=div(box,'bb-hint',localized("Для всех досок — «Параметры» → «Люди и теги».","For all boards, go to Settings → People and tags."));
    const list=div(box,'bb-tag-list');
    const value=()=>search.value.trim().replace(/^#+/,'').trim();
    function add(){
      const entries=value().split(',').map(s=>s.trim().replace(/^#+/,'').trim()).filter(Boolean);
      if(replacing!==null){
        if(entries.length!==1){notice.textContent=localized("Введите одно название или отмените замену.","Enter one name or cancel the replacement.");return false}
        const name=[...known].find(s=>s!==replacing&&norm(s)===norm(entries[0]))||entries[0];
        if(!known.has(name))Object.defineProperty(edits,name,{value:tagColor(db,replacing,edits),writable:true,enumerable:true,configurable:true});
        if(name!==replacing)delete edits[replacing];
        const changed=[...tags].map(s=>s===replacing?name:s);
        tags.clear();for(const s of changed)tags.add(s);
        known.add(name);replacing=null;notice.textContent=localized("Замена только в этой задаче.","This change applies only to this task.");
        entries.length=0;
      }
      for(const entry of entries){
        const name=[...known].find(x=>norm(x)===norm(entry))||entry;
        tags.add(name);known.add(name);
      }
      search.value='';paint=null;render();search.focus();
    }
    function commit(){
      if((value()||replacing!==null)&&add()===false)return;
      close();apply([...tags],edits);
    }
    function render(){
      const y=list.scrollTop;
      let picker;
      list.replaceChildren();
      const needle=norm(value());
      if(replacing!==null){
        menuItem(list,localized("Заменить в этой задаче","Replace in this task"),'check',add);
        menuItem(list,localized("Отмена","Cancel"),'x',()=>{replacing=null;notice.textContent='';search.value='';render();search.focus()});
        return;
      }
      if(needle&&![...known].some(x=>norm(x)===needle))
        menuItem(list,localized("Создать «","Create “")+value()+localized("»","”"),'plus',add);
      for(const tag of known){
        if(!norm(tag).includes(needle))continue;
        const row=div(list,'bb-flex');
        const color=tagColor(db,tag,edits);
        const opt=menuItem(row,tag,'',()=>{
          if(tags.has(tag))tags.delete(tag);else tags.add(tag);
          search.value='';paint=null;render();search.focus();
        },tags.has(tag),color);
        pressed(opt,tags.has(tag));
        if(tags.has(tag)){
          tool(row,'pencil',localized("Заменить «","Replace “")+tag+localized("» в этой задаче","” in this task"),()=>{
            replacing=tag;search.value=tag;paint=null;
            notice.textContent=localized("Заменить «","Replace “")+tag+localized("» только в этой задаче","” in this task only");render();search.focus();search.select();
          });
          tool(row,'x',localized("Убрать «","Remove “")+tag+localized("» из этой задачи","” from this task"),()=>{tags.delete(tag);paint=null;render();search.focus()});
        }
        const brush=tool(row,'palette',localized("Цвет тега «","Color for tag “")+tag+localized("»","”"),()=>{paint=paint===tag?null:tag;render()});
        if(paint===tag){
          pressed(brush,true);
          picker=swatches(list,color,c=>{Object.defineProperty(edits,tag,{value:c,writable:true,enumerable:true,configurable:true});paint=null;render();search.focus()});
          div(list,'bb-hint',localized("Цвет этого тега меняется на всех досках.","Tag colors apply across all boards."));
        }
      }
      if(!known.size&&!needle)div(list,'bb-hint',localized("Введите название и нажмите Enter.","Enter a name and press Enter."));
      list.scrollTop=y;
      picker?.scrollIntoView({block:'nearest'});
    }
    search.oninput=()=>{paint=null;render()};
    search.onkeydown=e=>{
      if(e.key==='Enter'&&!e.isComposing){e.preventDefault();if(value()&&!e.ctrlKey)add();else commit()}
      if(e.key==='ArrowDown'){e.preventDefault();list.querySelector('button')?.focus()}
    };
    render();return search;
  },344);
}

// Меняем только черновик срока или напоминания. Все расчёты по местному календарю.
function datePicker(parent, value, isAlarm, apply, onlyDay=false) {
  const now=clock(), today=day(now), hour=Number(now.slice(11,13));
  const months=[localized("Январь","January"),localized("Февраль","February"),localized("Март","March"),localized("Апрель","April"),localized("Май","May"),localized("Июнь","June"),localized("Июль","July"),localized("Август","August"),localized("Сентябрь","September"),localized("Октябрь","October"),localized("Ноябрь","November"),localized("Декабрь","December")];
  const full=new Intl.DateTimeFormat(localized('ru-RU','en-GB'),{dateStyle:'full',timeZone:'UTC'});
  const monday=d=>(new Date(d).getUTCDay()+6)%7;
  const suggested=d=>d===today&&hour>=9&&hour<23?String(hour+1).padStart(2,'0')+':00':'09:00';
  let selected=day(value)||(isAlarm&&hour===23?plus(today,1):today);
  let cursor=selected, autoTime=isAlarm&&!value;
  const box=div(parent,'bb-cal');
  box.setAttribute('role','group');
  box.setAttribute('aria-label',isAlarm?localized("Напоминание","Reminder"):localized("Срок","Due date"));
  const fast=div(box,'bb-cal-fast');
  const shortcuts=[[localized("Сегодня","Today"),0],[localized("Завтра","Tomorrow"),1],[localized("Через неделю","In a week"),7]].map(([text,n])=>{
    const date=plus(today,n);
    return [date,button(fast,text,()=>choose(date),'','',text+' · '+dateLabel(date,false))];
  });
  const heading=div(box,'bb-cal-heading');
  const prev=tool(heading,'chevron-left',localized("Предыдущий месяц","Previous month"),()=>browse(-1));
  const caption=span(heading,'bb-cal-caption');
  caption.setAttribute('aria-live','polite');
  const next=tool(heading,'chevron-right',localized("Следующий месяц","Next month"),()=>browse(1));
  const week=div(box,'bb-cal-week');
  week.setAttribute('aria-hidden','true');
  for(const name of [localized("Пн","Mon"),localized("Вт","Tue"),localized("Ср","Wed"),localized("Чт","Thu"),localized("Пт","Fri"),localized("Сб","Sat"),localized("Вс","Sun")])span(week,'',name);
  const days=div(box,'bb-cal-days');
  days.setAttribute('role','group');
  days.setAttribute('aria-label',localized("Выбор дня. Перемещение стрелками, выбор клавишей Enter","Choose a day. Move with the arrow keys and press Enter to select."));
  const line=div(box,'bb-cal-row');
  const jump=button(line,'',()=>{cursor=selected;render().focus()},'bb-cal-jump','calendar-days',localized("Показать выбранный день","Show selected day"));
  const summary=span(jump,'');
  const field=div(line,'bb-cal-time');
  icon(field,'clock-3');
  const time=input(field,'',value.slice(11)||(autoTime?suggested(selected):''),'text');
  hint(time,isAlarm?localized("Время напоминания, ЧЧ:ММ","Reminder time, HH:MM"):localized("Время, ЧЧ:ММ. Можно оставить пустым","Time, HH:MM. Optional."));
  time.placeholder=localized("ЧЧ:ММ","HH:MM");
  time.autocomplete='off';
  const clearTime=!isAlarm&&tool(field,'x',localized("Убрать время","Clear time"),()=>{
    time.value='';check();time.focus();
  });
  field.hidden=onlyDay;
  const message=div(box,'bb-cal-message');
  message.setAttribute('role','status');
  const actions=div(box,'bb-cal-actions');
  button(actions,isAlarm?localized("Не напоминать","No reminder"):onlyDay?localized("Без начала","No start date"):localized("Без срока","No due date"),()=>apply(''));
  button(actions,localized("Применить","Apply"),submit,'bb-primary');

  function check(){
    const text=time.value.trim();
    const match=text.match(/^(\d{1,2}):?(\d{2})$/);
    const suffix=match?'T'+match[1].padStart(2,'0')+':'+match[2]:'';
    const result=selected+suffix;
    const ok=(!text&&!isAlarm)||(!!match&&validDate(result));
    time.setAttribute('aria-invalid',String(!ok));
    if(clearTime)clearTime.hidden=!time.value;
    message.textContent=!ok?localized("Введите время от 00:00 до 23:59","Enter a time between 00:00 and 23:59"):
      isAlarm&&result<=clock()&&result!==value?localized("Это время уже прошло. Напоминание сработает сразу.","This time has passed. The reminder will fire immediately."):'';
    return ok?result:null;
  }
  function submit(){
    const result=check();
    if(result)apply(result);
    else time.focus();
  }
  time.oninput=()=>{autoTime=false;check()};
  time.onblur=()=>{const result=check();if(result)time.value=result.slice(11)};
  time.onkeydown=e=>{
    if(e.key==='Enter'){e.preventDefault();e.stopPropagation();submit()}
  };
  function choose(d,refocus=false){
    selected=cursor=d;
    if(autoTime)time.value=suggested(d);
    const focused=render();
    if(refocus)focused.focus();
  }
  function browse(n,refocus=false){
    const end=new Date(cursor);
    end.setUTCMonth(end.getUTCMonth()+n+1,0);
    if(end.getUTCFullYear()<0||end.getUTCFullYear()>9999)return;
    end.setUTCDate(Math.min(end.getUTCDate(),Number(cursor.slice(8))));
    cursor=day(end.toISOString());
    const focused=render();
    if(refocus)focused.focus();
  }
  function keys(e){
    const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7,Home:-monday(cursor),End:6-monday(cursor)}[e.key];
    if(delta===undefined&&e.key!=='PageUp'&&e.key!=='PageDown')return;
    e.preventDefault();e.stopPropagation();
    if(delta===undefined)return browse((e.key==='PageUp'?-1:1)*(e.shiftKey?12:1),true);
    const target=plus(cursor,delta);
    if(validDate(target)){cursor=target;render().focus()}
  }
  function render(){
    const first=cursor.slice(0,8)+'01', offset=monday(first);
    const label=months[Number(first.slice(5,7))-1]+' '+first.slice(0,4);
    if(caption.textContent!==label)caption.textContent=label;
    prev.disabled=first==='0000-01-01';next.disabled=first==='9999-12-01';
    summary.textContent=dateLabel(selected,false);
    for(const [d,b] of shortcuts)b.setAttribute('aria-pressed',String(selected===d));
    days.replaceChildren();
    let focused;
    for(let i=0;i<42;i++){
      const d=plus(first,i-offset);
      if(!validDate(d)){span(days,'');continue}
      const outside=d.slice(0,7)!==first.slice(0,7);
      const btn=button(days,String(Number(d.slice(8))),()=>choose(d,true),
        outside?'bb-cal-other':'','',full.format(new Date(d)));
      btn.setAttribute('aria-pressed',String(d===selected));
      if(d===today)btn.setAttribute('aria-current','date');
      btn.tabIndex=d===cursor?0:-1;
      btn.onkeydown=keys;
      if(d===cursor)focused=btn;
    }
    check();
    return focused;
  }
  return render();
}

class Dialog extends Modal {
  constructor(plugin,name,build){super(plugin.app);this.plugin=plugin;this.name=name;this.build=build}
  discard(){if(!this.saving)super.close()}
  close(){
    if(this.saving)return;
    if(this.saveOnClose?.())return;
    super.close();
  }
  onClose(){this.dispose?.();dismiss(this.modalEl)}
  onOpen(){
    this.modalEl.classList.add('bb-modal');this.setTitle(this.name);
    const form=el(this.contentEl,'form','bb-form');
    const spec=this.build(form);
    this.dispose=spec.dispose;
    if(spec.wide)this.modalEl.classList.add('bb-wide');
    const error=div(form,'bb-error');error.setAttribute('role','alert');
    const actions=div(form,'bb-actions');
    const remove=spec.remove&&button(actions,localized("Удалить","Delete"),()=>confirmDelete(this,spec),'bb-danger','trash-2');
    div(actions,'bb-spacer');
    if(!spec.info)button(actions,localized("Отмена","Cancel"),()=>this.discard());
    const submit=button(actions,spec.ok||localized("Сохранить","Save"),null,'bb-primary');
    submit.type='submit';
    this.saveOnClose=()=>{
      if(!spec.autoSave?.())return false;
      form.requestSubmit(submit);
      return true;
    };
    let duplicate;
    form.onsubmit=async ev=>{
      ev.preventDefault();if(submit.disabled)return;
      submit.disabled=true;if(remove)remove.disabled=true;if(duplicate)duplicate.disabled=true;
      this.saving=true;form.inert=true;
      try{await spec.save(!!duplicate&&ev.submitter===duplicate);super.close()}
      catch(e){
        this.saving=false;form.inert=false;
        if(e.conflict&&spec.allowCopy&&!duplicate){
          duplicate=button(actions,localized("Сохранить копию","Save a copy"),null,'','copy');duplicate.type='submit';
        }
        error.textContent=fileMessage(e);error.scrollIntoView({block:'nearest'});
        submit.disabled=false;if(remove)remove.disabled=false;if(duplicate)duplicate.disabled=false;
      }
    };
    form.onkeydown=e=>{if(e.defaultPrevented||e.isComposing)return;if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();form.requestSubmit()}};
    spec.focus?.focus();
  }
}
function confirmDelete(parent,spec){
  new Dialog(parent.plugin,localized("Удалить?","Delete?"),form=>{
    div(form,'bb-hint',spec.question);
    return {ok:localized("Удалить","Delete"),save:async()=>{await spec.remove();parent.discard()}};
  }).open();
}

function periodDefaults(settings){
  return find(settings,'week')?.boundary==='week'?periods:legacyPeriods;
}
function readPeriods(app){
  let saved=app.loadLocalStorage?.(periodKey);
  if(!Array.isArray(saved)||!saved.every(g=>g&&validName(g.id)&&validName(g.name)&&(!g.startName||validName(g.startName))&&(!g.color||validColor(g.color))))return periods;
  const defaults=periodDefaults(saved);
  if(defaults===periods&&!find(saved,'tomorrow'))saved=[...saved,find(periods,'tomorrow')];
  const ranges=saved.filter(g=>g.end!==undefined);
  if(new Set(saved.map(g=>g.id)).size!==saved.length||new Set(ranges.map(g=>g.end)).size!==ranges.length||
    !ranges.every(g=>Number.isInteger(g.end)&&g.end>=0&&g.end<=36500)||
    !defaults.every(g=>saved.some(x=>x.id===g.id))||!saved.every(g=>{
      const base=find(defaults,g.id);
      if(!!g.done!==!!base?.done||g.boundary!==base?.boundary)return false;
      return base&&!(base.end>=2)?g.end===base.end:g.end>=2;
    }))return periods;
  return saved;
}
function periodDialog(view,id){
  const p=view.plugin,settings=p.periods,item=find(settings,id),other=settings.filter(g=>g!==item);
  const field=view.dateField||'due',defaults=periodDefaults(settings);
  const adjustable=!item||item.end>=2;
  new Dialog(p,item?localized("Настройки колонки периода","Date column settings"):localized("Новая колонка периода","New date column"),form=>{
    const title=input(form,localized("Название","Name"),item?periodName(item,field):'','text','bb-name');
    title.required=true;
    let days;
    if(adjustable){
      let suggested=14;
      while(other.some(g=>g.end===suggested))suggested++;
      days=input(form,localized("Через сколько дней заканчивается период","Days until the period ends"),String(item?.end??suggested),'number','bb-period-days');
      days.min='2';days.max='36500';days.step='1';days.required=true;
    }
    const help=div(form,'bb-hint');help.setAttribute('aria-live','polite');
    function entry(){
      const group=item?{...item}:{id:'preview'};
      if(days){
        group.end=days.valueAsNumber;
        assert(Number.isInteger(group.end)&&group.end>=2&&group.end<=36500,localized("Укажите целое число дней от 2 до 36500.","Enter a whole number between 2 and 36500."));
        const occupied=other.find(g=>g.end===group.end);
        assert(!occupied,localized("Этот день уже завершает период «","This day already ends the period “")+occupied?.name+localized("». Укажите другой день.","”. Choose another day."));
      }
      return group;
    }
    function explain(){
      try{
        const group=entry();
        const previewGroup=find(dateColumns([...other,group],clock(),field),group.id);
        help.textContent=previewGroup?periodHint(previewGroup):localized("Сегодня этот период совпадает с другой колонкой.","Today this period overlaps another column.");
        help.classList.remove('is-invalid');
      }catch(e){help.textContent=e.message;help.classList.add('is-invalid')}
    }
    if(days)days.oninput=explain;
    explain();
    if(adjustable)div(form,'bb-hint',localized("Период начинается после предыдущей колонки. Если границы совпадут, приоритет у вашего периода. Даты задач сохраняются.","The period starts after the previous column ends. If the boundaries match, your period takes precedence. Task dates stay the same."));
    const paint=div(form,'bb-field'),preview=form.closest('.bb-modal')?.querySelector('.modal-title');
    let color=item?.color||'';
    caption(paint,localized("Цвет колонки","Column color"));
    const pick=v=>{color=v;band(preview,v)};
    swatches(paint,color,pick,true);pick(color);
    const apply=(next,focusId)=>{
      assert(p.periods===settings,localized("Колонки уже изменились. Откройте настройки заново.","The columns changed. Reopen settings."));
      p.app.saveLocalStorage(periodKey,next);p.periods=next;
      if(focusId){view.fold=false;view.savePrefs()}
      for(const v of p.openViews)if(v.mode==='all'&&v.by==='dates')v.draw();
      if(focusId)[...view.contentEl.querySelectorAll('.bb-grid .bb-lane')].find(n=>n.dataset.lane===focusId)
        ?.querySelector('.bb-head')?.scrollIntoView({block:'nearest',inline:'nearest'});
    };
    return {focus:title,ok:item?localized("Сохранить","Save"):localized("Создать","Create"),save:()=>{
      const g=entry(),name=cleanName(title.value);
      assert(validName(name),localized("Введите название колонки.","Enter a column name."));
      assert(!other.some(x=>norm(periodName(x,field))===norm(name)),localized("Это название уже занято.","This name is already in use."));
      if(field==='start'&&['none','late'].includes(id))g.startName=name;
      else g.name=name;
      if(!item)g.id=uid();
      if(color)g.color=color;else delete g.color;
      apply([...other,g],g.id);
    },question:localized("Убрать колонку «","Remove column “")+item?.name+localized("»? Задачи останутся на своих досках с прежними сроками.","”? Tasks will stay on their boards with the same due dates."),
    remove:item&&!find(defaults,id)?()=>apply(other):null};
  }).open();
}

function structure(plugin,view,b,lane,isLane=false){
  const item=isLane?lane:b;
  const name=isLane?localized("колонки","column"):localized("доски","board");
  new Dialog(plugin,(item?localized("Настройки ","Edit "):localized("Создание ","Create "))+name,form=>{
    const title=input(form,localized("Название","Name"),item?.name||'','text','bb-name');title.required=true;
    let color=item?.color||'';
    const paint=div(form,'bb-field');
    caption(paint,localized("Цвет ","Color of ")+name);
    const preview=form.closest('.bb-modal')?.querySelector('.modal-title');
    const pick=v=>{color=v;band(preview,isLane?laneBand(v):v)};
    swatches(paint,color,pick,true);
    pick(color);
    if(isLane){
      if(lane?.done)div(form,'bb-hint',localized("В этой колонке хранятся выполненные задачи. Её можно переименовать и переместить.","Completed tasks go here. You can rename or move this column."));
    }
    const list=isLane?b.lanes:plugin.store.db.boards;
    const rest=list.filter(x=>x!==item);
    const positions=[...rest.map(x=>[x.id,localized("Перед «","Before “")+x.name+localized("»","”")]),['',localized("В конце","At the end")]];
    let before=item?list[list.indexOf(item)+1]?.id||'':isLane?completed(b).id:'';
    const order=div(form,'bb-field');
    caption(order,localized("Положение","Position"));
    const orderBtn=newButton(order,'','',a=>chooseOne(a,localized("Положение","Position"),positions,before,v=>{before=v;display()}),'bb-choice',localized("Положение","Position"));
    function display(){
      orderBtn.replaceChildren();icon(orderBtn,'arrow-up-down');
      span(orderBtn,'',positions.find(([id])=>id===before)[1]);icon(orderBtn,'chevron-down');
    }
    display();
    const tasks=plugin.store.db.tasks.filter(t=>t.board===b?.id&&(!isLane||t.lane===lane?.id));
    const fallback=isLane&&rest.find(x=>!x.done);
    const canDelete=item&&(!isLane||(!lane.done&&fallback));
    if(isLane&&lane&&!lane.done&&!fallback)div(form,'bb-hint',localized("Для открытых задач нужна хотя бы одна колонка.","Keep at least one column for open tasks."));
    const getList=db=>{
      const current=isLane?find(db.boards,b.id)?.lanes:db.boards;
      assert(same(current,list),localized("Список изменён. Откройте настройки заново.","The list changed. Reopen settings."));return current;
    };
    return {focus:title,save:()=>{
      const value=title.value.trim();assert(value,localized("Введите название.","Enter a name."));
      assert(!rest.some(x=>x.name.toLowerCase()===value.toLowerCase()),localized("Это название уже занято.","This name is already in use."));
      const id=plugin.change(db=>{
        const xs=getList(db);
        const x=item?find(xs,item.id):isLane?{id:uid(),done:false}:board(value);
        x.name=value;
        if(color)x.color=color;else delete x.color;
        if(!item)xs.push(x);
        reorder(xs,x.id,before,false);return x.id;
      });
      if(!isLane)view.choose(id);
      else if(!item){view.fold=false;view.savePrefs();view.draw()}
    },question:isLane?localized("Удалить «","Delete “")+item?.name+localized("»? Задачи (","”? Tasks (")+tasks.length+localized(") перейдут в «",") will move to “")+fallback?.name+localized("».","”."):
      localized("Удалить доску «","Delete board “")+item?.name+localized("» и все её задачи (","” and all its tasks (")+tasks.length+localized(")? История и файлы останутся.",")? History and files will be kept."),
    remove:canDelete?()=>plugin.change(db=>{
      const xs=getList(db);
      const affected=db.tasks.filter(t=>t.board===b.id&&(!isLane||t.lane===lane.id));
      assert(same(affected,tasks),localized("Состав задач изменился. Проверьте список перед удалением.","The tasks changed. Review them before deleting."));
      if(isLane){
        for(const t of db.tasks.filter(t=>t.board===b.id)){
          if(t.lane===lane.id)t.lane=fallback.id;
          if(t.previous===lane.id)t.previous=fallback.id;
        }
      }else db.tasks=db.tasks.filter(t=>t.board!==b.id);
      xs.splice(xs.findIndex(x=>x.id===item.id),1);
    }):null};
  }).open();
}

const imageFile=name=>/\.(png|webp|jpe?g|gif)$/i.test(name);
function savedImageURL(plugin,file){
  try{
    if(fs.existsSync(plugin.store.attachment(file)))return plugin.app.vault.adapter.getResourcePath(file);
  }catch{/* Keep the file link usable even if the preview is unavailable. */}
  return '';
}
async function copyImage(plugin,file,doc){
  try{
    const full=typeof file==='string'?plugin.store.attachment(file):null;
    let copied=false;
    try{
      const {clipboard,nativeImage}=require('electron');
      const image=full?nativeImage.createFromPath(full):nativeImage.createFromBuffer(Buffer.from(await file.arrayBuffer()));
      if(!image.isEmpty()){clipboard.writeImage(image);copied=true}
    }catch{/* Some renderer versions only expose the web clipboard. */}
    if(!copied){
      // Decode the original file locally when Electron cannot read its format.
      const win=doc.defaultView;
      const bitmap=await win.createImageBitmap(full?new Blob([await fs.promises.readFile(full)]):file);
      try{
        const canvas=doc.createElement('canvas');
        canvas.width=bitmap.width;canvas.height=bitmap.height;
        canvas.getContext('2d').drawImage(bitmap,0,0);
        const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
        if(!png)throw Error();
        await win.navigator.clipboard.write([new win.ClipboardItem({'image/png':png})]);
      }finally{bitmap.close()}
    }
    new Notice(localized("Изображение скопировано","Image copied"));
  }catch{new Notice(localized("Не удалось скопировать изображение","Could not copy image"))}
}
function imageMenu(image,plugin,file){
  image.oncontextmenu=e=>{
    e.preventDefault();e.stopPropagation();
    const menu=new Menu();
    menu.addItem(item=>item.setTitle(localized("Копировать изображение","Copy image")).setIcon('copy')
      .onClick(()=>copyImage(plugin,file,image.ownerDocument)));
    menu.showAtMouseEvent(e);
  };
}
function enlargeImage(plugin,src,name,file){
  const modal=new Modal(plugin.app);
  modal.modalEl.classList.add('bb-modal','bb-image-viewer');
  modal.setTitle(name);
  const image=el(modal.contentEl,'img','bb-image-full');
  image.alt=name;image.src=src;
  imageMenu(image,plugin,file);
  image.onclick=()=>modal.close();
  modal.open();
}
function filesField(plugin,form,t){
  const wrap=div(form,'bb-files');
  const list=div(wrap,'');
  const files=[...t.files];
  const urls=new Set();
  const dispose=()=>{
    for(const url of urls)URL.revokeObjectURL(url);
    urls.clear();
  };
  const picker=input(wrap,'','','file');picker.hidden=true;picker.multiple=true;
  const render=()=>{
    dispose();
    list.replaceChildren();
    files.forEach((f,i)=>{
      const row=div(list,'bb-file');
      const name=typeof f==='string'?f.slice(ATT.length+1).replace(/^[a-f0-9-]{36}-/i,''):f.name;
      let src;
      if(imageFile(name)){
        if(typeof f==='string')src=savedImageURL(plugin,f);
        else{
          try{src=URL.createObjectURL(f);urls.add(src)}
          catch{/* The file can still be saved without a preview. */}
        }
      }
      const enlarge=()=>enlargeImage(plugin,src,name,f);
      if(typeof f==='string')button(row,name,async()=>{
        try{
          if(src)return enlarge();
          const full=plugin.store.attachment(f);
          assert(fs.existsSync(full),localized("Вложение отсутствует в папке «Doski attachments».","Attachment missing from the Doski attachments folder."));
          const item=plugin.app.vault.getAbstractFileByPath(f);
          if(item&&/\.(png|jpg|jpeg|gif|webp|pdf|mp4|webm|mp3|wav|ogg)$/i.test(f))await plugin.app.workspace.getLeaf('tab').openFile(item);
          else require('electron').shell.showItemInFolder(full);
        }catch(e){new Notice(fileMessage(e))}
      },'bb-link','paperclip',src?localized("Открыть изображение","Open image"):localized("Открыть или показать в папке","Open or show in folder"));
      else span(row,'bb-hint',name);
      tool(row,'x',localized("Открепить без удаления файла","Detach without deleting the file"),()=>{files.splice(i,1);render()});
      if(!src)return;
      const preview=button(list,'',enlarge,'bb-preview-button','',localized("Увеличить · ","Enlarge · ")+name);
      const image=el(preview,'img','bb-file-preview');
      imageMenu(image,plugin,f);
      image.alt=name;image.draggable=false;image.loading='lazy';
      image.onerror=()=>{preview.remove();src=''};
      image.src=src;
    });
  };
  button(wrap,localized("Прикрепить файл","Attach file"),()=>picker.click(),'','paperclip');
  span(wrap,'bb-hint',localized("или перетащите сюда","or drop here"));
  picker.onchange=()=>{files.push(...picker.files);picker.value='';render()};
  wrap.ondragover=e=>{e.preventDefault();e.stopPropagation();wrap.classList.add('is-target')};
  wrap.ondragleave=()=>wrap.classList.remove('is-target');
  wrap.ondrop=e=>{e.preventDefault();e.stopPropagation();wrap.classList.remove('is-target');files.push(...e.dataTransfer.files);render()};
  render();
  return {files,dispose};
}


function weekdays(parent,values,change){
  const row=div(parent,'bb-week');
  for(let i=1;i<=7;i++){
    const btn=button(row,weekNames[i-1],()=>{
      if(values.includes(i)&&values.length===1){new Notice(localized("Оставьте хотя бы один день недели.","Keep at least one weekday."));return}
      values=values.includes(i)?values.filter(d=>d!==i):[...values,i].sort();
      pressed(btn,values.includes(i));change(values);
    });
    pressed(btn,values.includes(i));
  }
}
function scheduleDialog(plugin){
  const db=plugin.store.db,cal=db.calendar||defaultCalendar();
  const daily=db.tasks.filter(t=>t.repeat);
  const chosen=new Map();
  let days=cal.weekdays,ranges=cal.vacations.map(x=>({...x}));
  new Dialog(plugin,localized("Расписание","Schedule"),form=>{
    caption(form,localized("Рабочие дни","Workdays"));
    weekdays(form,days,x=>{days=x});
    div(form,'bb-hint',localized("Для повторов по рабочему графику. В выходные пропусков нет.","For tasks that repeat on workdays. Days off do not count as missed."));
    sep(form);
    const header=div(form,'bb-flex');
    caption(header,localized("Отпуск","Vacation"));div(header,'bb-spacer');
    const list=div(form,'bb-ranges');
    function paint(){
      list.replaceChildren();
      for(const range of ranges){
        const row=div(list,'bb-flex');
        for(const [key,label] of [['from',localized("С","From")],['to',localized("По","To")]])
          newButton(row,range[key]?dateLabel(range[key],false):label+'…','calendar',a=>when(a,range[key]||range.from,v=>{range[key]=v;paint()},'start'),'bb-choice',key==='from'?localized("С какого числа","Start date"):localized("По какое число","End date"));
        tool(row,'x',localized("Убрать период","Remove period"),()=>{ranges=ranges.filter(x=>x!==range);paint()});
      }
    }
    button(header,localized("Добавить","Add"),()=>{ranges.push({from:'',to:''});paint()},'bb-minor','plus');
    paint();
    div(form,'bb-hint',localized("Включая обе даты. Все повторы и их напоминания на это время остановятся. Разовые сроки сохранятся.","Includes both dates. All recurring tasks and their reminders pause during this period. One-time due dates stay the same."));
    if(daily.length){
      sep(form);caption(form,localized("Повторяющиеся задачи · ","Recurring tasks · ")+daily.length);
      const paused=daily.filter(t=>!t.due);
      const panel=div(form,'bb-series');
      function show(){
        panel.replaceChildren();
        if(paused.length>1)newButton(panel,localized("Первая дата для всех на паузе (","First due date for all paused tasks (")+paused.length+')','calendar-plus',a=>when(a,'',v=>{
          for(const t of paused)chosen.set(t.id,v);show();
        }),'bb-minor');
        for(const t of daily){
          const row=div(panel,'bb-series-row');
          const text=div(row,'');span(text,'',t.title);div(text,'bb-hint',repeats[t.repeat]);
          const val=chosen.has(t.id)?chosen.get(t.id):t.due;
          newButton(row,shortDate(val)||localized("На паузе","Paused"),val?'calendar-days':'pause',a=>when(a,val,v=>{
            chosen.set(t.id,v);show();
          }),'bb-minor',localized("Изменить ближайший срок · ","Change next due date · ")+t.title);
        }
      }
      show();
    }
    return {save:()=>{
      assert(ranges.every(v=>isDay(v.from)&&isDay(v.to)&&v.from<=v.to),localized("Укажите даты начала и окончания отпуска по порядку.","Enter the vacation start and end dates in order."));
      plugin.change(data=>{
        assert(same(data.calendar,db.calendar),localized("Расписание изменилось. Откройте его заново.","The schedule changed. Reopen it."));
        data.calendar={weekdays:days,vacations:ranges};
        for(const [id,value] of chosen){
          ensureCurrent(data,find(daily,id));
          const t=find(data.tasks,id);
          if(t.due===value)continue;
          assert(!isDone(data,t),localized("Сначала верните выполненную задачу в работу.","Reopen the completed task first."));
          reschedule(t,value);
        }
        if(!same(cal,data.calendar))restoreDeferred(data);
        advance(data);
      });
    }};
  }).open();
}
function reschedule(t,value){
  const old=t.due;
  if(value===old)return;
  if(old){
    if(t.start&&value)t.start=plus(t.start,daysBetween(old,value));
    if(t.alarm)t.alarm=value?plus(day(t.alarm),daysBetween(old,value))+t.alarm.slice(10):'';
  }
  assert(!t.start||!value||t.start<=value,localized("Срок раньше начала. Уточните даты в карточке.","The due date is before the start date. Check the dates in the task editor."));
  t.due=value;delete t.monthDay;delete t.deferredFrom;delete t.notified;
}
function archiveMenu(parent,db,log,openOnly){
  const dates=missedDates(db,log,openOnly);
  if(!dates.length)return;
  const details=el(parent,'details','bb-misses');
  const head=el(details,'summary','bb-flex');
  icon(head,'history');span(head,'bb-option-text',log.title);
  span(head,'bb-missed-count',localized("Пропуски · ","Missed · ")+dates.length);icon(head,'chevron-down');
  const panel=div(details,'bb-miss-dates');
  details.ontoggle=()=>{
    if(!details.open||panel.children.length)return;
    for(const d of [...dates].reverse())span(panel,'',dateLabel(d,false));
  };
  return panel;
}


// Добавление и редактор пишут в одно хранилище. Копируем только поля формы,
// чтобы сохранить служебные отметки, историю серии и поля внешних помощников.
function commitTask(db,original,t,edits,base,profile){
  const b=find(db.boards,t.board);
  assert(b&&find(b.lanes,t.lane),localized("Доска или колонка изменились. Выберите колонку заново.","The board or column changed. Choose a column again."));
  const name=t.title.trim();
  assert(name,localized("Введите название задачи.","Enter a task title."));
  assert(!t.start||!t.due||t.start<=t.due,localized("Срок не может быть раньше даты начала.","The due date cannot precede the start date."));
  if(original)ensureCurrent(db,original);
  applyColors(db,edits,base);
  const x=original?find(db.tasks,t.id):blank(b,profile);
  if(!original)db.tasks.unshift(x);
  x.createdBy=t.createdBy||profile;
  setAssignee(x,t.assignee);
  if(x.due!==t.due||x.repeat!==t.repeat||!same(x.weekdays,t.weekdays)){delete x.monthDay;delete x.deferredFrom}
  if(x.alarm!==t.alarm)delete x.notified;
  x.title=name;
  for(const key of ['note','priority','tags','due','alarm','files'])x[key]=t[key];
  for(const key of ['start','color','repeat','comments','steps','plan','weekdays']){
    if(t[key]?.length)x[key]=t[key];else delete x[key];
  }
  if(x.repeat!=='custom')delete x.weekdays;
  transition(db,x,b,t.lane);
  if(original&&original.lane===t.lane&&original.board===t.board)finishChecklist(db,x,original.steps);
  if(x.repeat)advance(db);
  return x.id;
}
function noteField(parent,title,value,cls,placeholder){
  const box=el(parent,'textarea',cls);
  box.rows=1;box.value=value;box.placeholder=placeholder;hint(box,title);return box;
}
function autoGrow(field){
  const resize=()=>{field.style.removeProperty('height');field.style.height=field.scrollHeight+2+'px'};
  field.addEventListener('input',resize);resize();
  field.ownerDocument.defaultView.requestAnimationFrame?.(()=>{if(field.isConnected)resize()});
  return resize;
}
function commentsField(form,t){
  const box=div(form,'bb-comments'),list=div(box,'bb-comments-list');
  const row=div(box,'bb-flex');
  const draft=noteField(row,localized("Комментарий","Comment"),'','bb-comment-input',localized("Добавить комментарий…","Add a comment…"));
  const entries=[...(t.comments||[])];
  const add=()=>{
    const text=draft.value.trim();if(!text)return;
    entries.push({text,at:clock()});draft.value='';render();draft.focus();
  };
  tool(row,'arrow-up',localized("Добавить комментарий · Ctrl+Enter","Add comment · Ctrl+Enter"),add);
  draft.onkeydown=e=>{
    if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();e.stopPropagation();add()}
  };
  function render(){
    list.replaceChildren();
    entries.forEach((c,i)=>{
      const entry=div(list,'bb-comment');
      const heading=div(entry,'bb-flex');span(heading,'bb-hint',dateLabel(c.at,false));
      tool(heading,'x',localized("Убрать комментарий","Remove comment"),()=>{entries.splice(i,1);render()});
      div(entry,'',c.text);
    });
  }
  render();return {draft,entries,collect:()=>{add();return entries}};
}
function stepCount(steps){
  return steps.filter(s=>s.done).length+'/'+steps.length;
}
function stepButton(parent,s,change){
  const btn=button(parent,'',change,'bb-step-check','check',s.title);
  btn.setAttribute('role','checkbox');btn.setAttribute('aria-checked',String(s.done));
  btn.dataset.step=s.id;
  return btn;
}
function expandingText(parent,label,value,cls,placeholder=''){
  const field=noteField(parent,label,value,cls,placeholder);
  const win=field.ownerDocument.defaultView;
  if(!win.CSS?.supports('field-sizing','content')){
    const resize=autoGrow(field);
    if(win.ResizeObserver){
      let width;
      const observer=new win.ResizeObserver(()=>{
        if(!field.isConnected){observer.disconnect();return}
        if(width!==field.clientWidth){
          width=field.clientWidth;
          resize();
        }
      });
      observer.observe(field);
    }
  }
  return field;
}
function taskDates(db,id){
  // Дата перехода для задач, созданных до включения истории.
  const fallback='2026-12-26';
  let created='',modified='';
  for(const change of db.changes||[]){
    const part=change.parts.find(p=>p.kind==='tasks'&&p.id===id);
    if(!part)continue;
    if(!created&&part.next&&!part.old&&!change.undoId)created=change.at;
    modified=change.at;
  }
  const last=db.history?.findLast(h=>h.id===id)?.at;
  if(last&&last>modified)modified=last;
  return [created||fallback,modified||fallback];
}
function descriptionField(main,toolbar,value){
  const actions=div(toolbar,'bb-note-actions');
  const note=expandingText(main,localized("Описание","Description"),value,'bb-note',localized("Детали, ссылки, ожидаемый результат…","Details, links, expected outcome…"));
  note.readOnly=!!note.value.trim();
  const copy=tool(actions,'copy',localized("Скопировать описание","Copy description"),async()=>{
    try{
      await note.ownerDocument.defaultView.navigator.clipboard.writeText(note.value);
      new Notice(localized("Описание скопировано","Description copied"));
    }catch{
      note.focus();note.select();new Notice(localized("Текст выделен. Нажмите Ctrl+C","Text selected. Press Ctrl+C"));
    }
  });
  let editing=false;
  const edit=tool(actions,'pencil',localized("Редактировать описание","Edit description"),()=>{
    setEditing(!editing);
    if(editing)note.focus();
    else note.blur();
  });
  function setEditing(active){
    editing=active;
    note.readOnly=!active&&!!note.value.trim();
    setIcon(edit,active?'check':'pencil');
    hint(edit,active?localized("Завершить редактирование","Finish editing"):localized("Редактировать описание","Edit description"));
  }
  note.addEventListener('focus',()=>{if(!note.readOnly&&!editing)setEditing(true)});
  copy.disabled=!value;
  note.addEventListener('input',()=>{copy.disabled=!note.value});
  return note;
}
function stepsField(parent,t){
  const steps=(t.steps||[]).map(s=>({...s}));
  const box=div(parent,'bb-steps-editor'), list=div(box,'bb-step-list');
  const addLine=div(box,'bb-step-entry bb-step-add');
  tool(addLine,'plus',localized("Добавить этап · Enter","Add step · Enter"),()=>add());
  const draft=expandingText(addLine,localized("Добавить этап","Add step"),'','bb-step-input bb-step-new',localized("Добавить этап…","Add a step…"));
  draft.placeholder=localized("Добавить этап…","Add a step…");hint(draft,localized("Добавить этап · Enter","Add step · Enter"));
  function add(lines=[draft.value]){
    for(const line of lines){
      const title=line.trim();
      if(title)steps.push({id:uid(),title,done:false});
    }
    draft.value='';draft.dispatchEvent(new draft.ownerDocument.defaultView.Event('input'));paint();draft.focus();
  }
  function next(e,fn){
    if(e.key==='Enter'&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.isComposing){
      e.preventDefault();e.stopPropagation();fn();
    }
  }
  draft.onkeydown=e=>next(e,()=>add());
  draft.onpaste=e=>{
    const text=e.clipboardData?.getData('text/plain');
    if(!text||!/[\r\n]/.test(text))return;
    e.preventDefault();
    add((draft.value.slice(0,draft.selectionStart)+text+draft.value.slice(draft.selectionEnd)).split(/\r\n?|\n/));
  };
  function focusAt(i){(list.querySelectorAll('.bb-step-input')[i]||draft).focus()}
  function paint(){
    list.replaceChildren();
    steps.forEach((s,i)=>{
      const row=div(list,'bb-step-entry');
      const check=stepButton(row,s,()=>{
        s.done=!s.done;check.setAttribute('aria-checked',String(s.done));
      });
      const text=expandingText(row,localized("Этап ","Step ")+(i+1),s.title,'bb-step-input');
      hint(text,localized("Этап ","Step ")+(i+1));text.required=true;
      text.oninput=()=>{s.title=text.value;hint(check,s.title)};
      text.onkeydown=e=>next(e,()=>focusAt(i+1));
      function move(delta){
        steps.splice(i,1);steps.splice(i+delta,0,s);paint();focusAt(i+delta);
      }
      tool(row,'chevron-up',localized("Выше","Move up"),()=>move(-1)).disabled=!i;
      tool(row,'chevron-down',localized("Ниже","Move down"),()=>move(1)).disabled=i===steps.length-1;
      tool(row,'x',localized("Удалить этап","Delete step"),()=>{steps.splice(i,1);paint();focusAt(i)});
    });
  }
  paint();
  return {draft,steps,collect:()=>{
    if(draft.value.trim())add();
    assert(steps.every(s=>s.title.trim()),localized("Укажите название этапа или удалите пустую строку.","Enter a step name or remove the empty row."));
    return steps.map(s=>({...s,title:s.title.trim()}));
  }};
}
function editTask(plugin,view,b,original=null,quick=null,focus=''){
  const db=plugin.store.db,boards=db.boards;
  const t={...(original||quick?.task||blank(b,plugin.profile))};
  let edits={...quick?.edits};
  const base=quick?.base??db.tagColors;
  new Dialog(plugin,original?localized("Задача","Task"):localized("Новая задача","New task"),form=>{
    const title=noteField(form,localized("Название задачи","Task title"),t.title,'bb-task-name',localized("Что нужно сделать?","What needs to be done?"));
    title.required=true;autoGrow(title);
    const body=div(form,'bb-editor'),main=div(body,'bb-detail'),side=div(body,'bb-props');
    const titleRow=(p,s,id)=>{const r=div(p,'bb-label');icon(r,id);span(r,'',s);return r};
    const heading=titleRow(main,localized("Описание","Description"),'align-left');
    const toolbar=original?div(main,'bb-note-toolbar'):heading;
    if(original){
      const [created,modified]=taskDates(db,t.id);
      const dates=div(toolbar,'bb-hint bb-task-dates');
      span(dates,'',localized("Поставлена ","Created ")+dateLabel(created,false));
      span(dates,'',localized("Изменена ","Updated ")+dateLabel(modified,false));
    }
    const note=descriptionField(main,toolbar,t.note);
    titleRow(main,localized("Этапы","Steps"),'list-checks');
    const steps=stepsField(main,t);
    const tags=div(side,'bb-edit-tags');
    function fillTags(){
      tags.replaceChildren();
      for(const name of t.tags)tagChip(tags,name,tagColor(db,name,edits),()=>{
        t.tags=t.tags.filter(s=>s!==name);fillTags();
      },true);
      newButton(tags,t.tags.length?localized("Тег","Tag"):localized("Добавить тег","Add tag"),'plus',a=>tagsMenu(a,db,t,edits,(values,newColors)=>{
        t.tags=values;edits=newColors;fillTags();
      }),'bb-new-tag',localized("Добавить или настроить теги","Add or edit tags"));
    }
    fillTags();
    titleRow(main,localized("Вложения","Attachments"),'paperclip');
    const {files,dispose}=filesField(plugin,main,t);
    titleRow(main,localized("Комментарии","Comments"),'message-square');
    const comments=commentsField(main,t);
    const entries=(db.history||[]).filter(x=>x.id===t.id);
    if(entries.length)div(main,'bb-hint',entries.slice(-3).reverse().map(x=>(x.done?localized("Выполнено","Completed"):localized("Возвращено","Reopened"))+' '+dateLabel(x.at,false)).join(' · '));
    function properties(){
      side.replaceChildren();
      const dest=find(boards,t.board),lane=find(dest.lanes,t.lane);
      const prop=(label,text,symbol,open,color,cls='')=>{
        const row=div(side,'bb-prop');
        span(row,'bb-prop-key',label);
        const btn=newButton(row,'','',open,'bb-choice '+cls,label+' · '+text);
        if(color)dot(btn,color);else icon(btn,symbol);
        span(btn,'bb-option-text',text);icon(btn,'chevron-down');
        return btn;
      };
      prop(localized("Доска","Board"),dest.name,'columns-3',a=>chooseOne(a,localized("Доска","Board"),boards.map(x=>[x.id,x.name,x.color,'columns-3']),t.board,id=>{
        if(id!==t.board)moveBoard(t,dest,find(boards,id));properties();
      }),dest.color);
      prop(localized("Колонка","Column"),lane.name,'list',a=>chooseOne(a,localized("Колонка","Column"),dest.lanes.map(x=>[x.id,x.name,x.color,'list']),t.lane,id=>{
        t.lane=id;properties();
      }),lane.color);
      prop(localized("Постановщик","Requester"),t.createdBy,personIcon(t.createdBy),a=>
        assigneeMenu(a,plugin,t.createdBy,value=>{t.createdBy=value;properties()},true));
      prop(localized("Исполнитель","Assignee"),t.assignee||localized("Не назначен","Unassigned"),t.assignee?personIcon(t.assignee):'user-plus',a=>
        assigneeMenu(a,plugin,t.assignee,value=>{setAssignee(t,value);properties()}));
      const pr=div(side,'bb-prop bb-priorities');span(pr,'bb-prop-key',localized("Приоритет","Priority"));
      const buttons=div(pr,'bb-prio-set');
      for(const n of [0,3,2,1]){
        const btn=button(buttons,n===0?localized("Нет","None"):priorities[n],()=>{t.priority=n;properties()},'is-p'+n,n?'flag':'minus',priorities[n]);
        pressed(btn,n===t.priority);
      }
      prop(localized("Цвет","Color"),t.color?localized("Метка","Label"):localized("Без цвета","No color"),'palette',a=>colorMenu(a,localized("Цвет карточки","Card color"),t.color,c=>{t.color=c;properties()}),t.color);
      const tagRow=div(side,'bb-prop');
      span(tagRow,'bb-prop-key',localized("Теги","Tags"));tagRow.append(tags);
      sep(side);
      const pick=(key,label,icon,placeholder)=>{
        const value=t[key]||'';
        prop(label,shortDate(value)||placeholder,icon,a=>when(a,value,v=>{
          t[key]=v;properties();
        },key),null,key==='due'?dueTone(value,lane.done):'');
      };
      pick('start',localized("Начало","Start date"),'calendar-range',localized("Не задано","Not set"));
      pick('due',localized("Срок","Due date"),'calendar-days',localized("Без срока","No due date"));
      pick('alarm',localized("Напомнить","Remind me"),'bell',localized("Не напоминать","No reminder"));
      prop(localized("Повтор","Repeat"),repeats[t.repeat||''],'repeat-2',a=>chooseOne(a,localized("Повтор","Repeat"),Object.entries(repeats).filter(([k])=>k!=='work'||t.repeat==='work'),t.repeat||'',v=>{
        t.repeat=v;if(v==='custom')t.weekdays||=[...(db.calendar||defaultCalendar()).weekdays];properties();
      }));
      if(t.repeat==='custom')weekdays(side,t.weekdays,x=>{t.weekdays=x});
      if(t.repeat==='daily')div(side,'bb-hint',localized("Рабочие дни · ","Workdays · ")+repeatLabel(t,db));
      if(t.repeat&&t.due){
        const cal=db.calendar||defaultCalendar();
        let d=day(t.due),n=0;
        while((d<day(clock())||!permitted(t,d,cal))&&n++<36600)d=nextDate(t,d);
        if(d!==day(t.due))div(side,'bb-hint',localized("Ближайший повтор · ","Next occurrence · ")+shortDate(d)+localized(" (прошедшие даты учитываются как пропуски)."," (past dates count as missed)."));
      }
      if(t.repeat&&!t.due)div(side,'bb-hint',localized("Повтор на паузе. Укажите первый срок для запуска.","Recurrence paused. Set the first due date to start."));
      if(t.alarm)div(side,'bb-hint',localized("Напоминание сработает при открытом Obsidian.","Reminders only work while Obsidian is open."));
    }
    properties();
    // Reading the draft must not submit a pending comment or step.
    const snapshot=()=>JSON.stringify([t,title.value,note.value,edits,files,steps.steps,
      steps.draft.value,comments.entries,comments.draft.value]);
    const initial=snapshot();
    return {wide:true,dispose,focus:focus==='steps'?steps.draft:focus==='comments'?comments.draft:focus==='note'?note:title,
      autoSave:()=>plugin.autoSave&&(snapshot()!==initial||(!original&&!!title.value.trim())),
      question:localized("Удалить «","Delete “")+t.title+localized("»? ","”? ")+(t.repeat?localized("Будущие повторы прекратятся. ","Future occurrences will stop. "):'')+localized("История выполнения и файлы останутся.","Completion history and files will be kept."),
      remove:original?()=>plugin.change(db=>{ensureCurrent(db,original);db.tasks=db.tasks.filter(x=>x.id!==original.id)}):null,
      allowCopy:true,save:async asCopy=>{
        t.title=title.value.trim();t.note=note.value;
        assert(t.title,localized("Введите название задачи.","Enter a task title."));
        if(quick&&view.mode==='day'&&!t.due&&!t.repeat&&!t.start)t.plan=day(clock());
        t.steps=steps.collect();t.comments=comments.collect();
        const editing=asCopy?null:original;
        const pending=files.filter(f=>typeof f!=='string'),uploads=[];
        if(editing&&pending.length)ensureCurrent(loaded(plugin.store.read()),editing);
        let committed=false;
        try{
          if(pending.length)await plugin.store.importFiles(pending,uploads);
          t.files=[...files.filter(f=>typeof f==='string'),...uploads];
          const id=plugin.store.update(data=>commitTask(data,editing,t,edits,base,plugin.profile));
          committed=true;
          view.saved(t,id,quick,!editing);
        }finally{
          if(!committed)for(const key of uploads)fs.unlinkSync(plugin.store.attachment(key));
        }
      }};
  }).open();
}

// Одна запись соответствует одному сохранению, в том числе массовой замене.
const changeFields={
  title:localized("Название","Name"),name:localized("Название","Name"),note:localized("Описание","Description"),tags:localized("Теги","Tags"),priority:localized("Приоритет","Priority"),
  createdBy:localized("Постановщик","Requester"),assignee:localized("Исполнитель","Assignee"),board:localized("Доска","Board"),lane:localized("Статус","Status"),
  color:localized("Цвет","Color"),steps:localized("Этапы","Steps"),files:localized("Вложения","Attachments"),comments:localized("Комментарии","Comments"),lanes:localized("Колонки","Columns"),
  start:localized("Начало","Start date"),due:localized("Срок","Due date"),alarm:localized("Напоминание","Reminder"),plan:localized("Мой день","My day"),repeat:localized("Повтор","Repeat"),
  weekdays:localized("Рабочие дни","Workdays"),calendar:localized("Расписание","Schedule"),missed:localized("Пропуски","Missed"),previous:localized("Прежняя колонка","Previous column"),
  monthDay:localized("Число месяца","Day of month"),deferredFrom:localized("Перенесено с","Rescheduled from")
};
function collectChanges(before,after){
  const parts=[];
  for(const kind of ['boards','tasks']){
    const a=before[kind],b=after[kind];
    const left=new Map(a.map(x=>[x.id,x])),right=new Map(b.map(x=>[x.id,x]));
    for(const id of new Set([...left.keys(),...right.keys()])){
      const old=left.get(id),next=right.get(id);
      if(same(old,next))continue;
      const x=next||old,db=next?after:before;
      const part={kind,id,title:x.title||x.name,board:find(db.boards,x.board)?.name};
      if(!old||!next){
        parts.push({...part,old,next,index:(old?a:b).indexOf(x)});
        continue;
      }
      const fields=[];
      for(const key of new Set([...Object.keys(old),...Object.keys(next)])){
        if(same(old[key],next[key]))continue;
        const f={key,old:old[key],next:next[key]};
        if(key==='lane'||key==='board'){
          const label=(data,t)=>{const board=find(data.boards,t.board);return key==='board'?board?.name:board&&find(board.lanes,t.lane)?.name};
          f.from=label(before,old);f.to=label(after,next);
        }
        fields.push(f);
      }
      if(fields.some(f=>f.key!=='notified'))parts.push({...part,fields});
    }
    const old=a.map(x=>x.id),next=b.map(x=>x.id);
    if(!same(old.filter(id=>right.has(id)),next.filter(id=>left.has(id)))){
      const indexes=new Map(old.map((id,i)=>[id,i]));
      let moved,distance=0;
      next.forEach((id,i)=>{
        const delta=Math.abs(indexes.get(id)-i);
        if(delta>distance){distance=delta;moved=id}
      });
      const item=right.get(moved),title=kind==='tasks'?localized("Порядок задач","Task order"):localized("Порядок досок","Board order");
      parts.push({kind:'order',key:kind,title,old,next,position:item&&{
        key:'position',old:(old.indexOf(moved)+1)+' · '+(item.title||item.name),
        next:(next.indexOf(moved)+1)+' · '+(item.title||item.name)}});
    }
  }
  for(const key of ['calendar','missed']){
    if(!same(before[key],after[key]))parts.push({kind:'setting',key,title:changeFields[key],old:before[key],next:after[key]});
  }
  const a=before.tagColors||{},b=after.tagColors||{};
  for(const tag of new Set([...Object.keys(a),...Object.keys(b)])){
    const old=Object.hasOwn(a,tag)?a[tag]:undefined,next=Object.hasOwn(b,tag)?b[tag]:undefined;
    if(old!==next)parts.push({kind:'tagColor',key:'color',title:'#'+tag,tag,old,next});
  }
  return parts;
}

function undoChange(db,id){
  const entry=find(db.changes||[],id);
  assert(entry&&!db.changes.some(x=>x.undoId===id),localized("Запись уже отменена или отсутствует.","This entry has already been undone or is missing."));
  const conflict=localized("После этой правки данные изменились. Отмена остановлена, чтобы сохранить новые значения.","Data changed after this edit. Undo stopped to preserve the new values.");
  const done=new Map(db.tasks.map(t=>[t.id,isDone(db,t)]));
  const restore=(obj,key,part)=>{
    assert(same(Object.hasOwn(obj,key)?obj[key]:undefined,part.next),conflict);
    if(part.old===undefined)delete obj[key];
    else Object.defineProperty(obj,key,{value:structuredClone(part.old),writable:true,enumerable:true,configurable:true});
  };
  for(const p of entry.parts){
    if(p.kind==='order'){
      assert(['tasks','boards'].includes(p.key)&&same(db[p.key].map(x=>x.id),p.next),conflict);
    }else if(p.kind==='tagColor'){
      restore(db.tagColors??={},p.tag,p);
      if(!Object.keys(db.tagColors).length)delete db.tagColors;
    }else if(p.kind==='setting'){
      assert(['calendar','missed'].includes(p.key),conflict);
      restore(db,p.key,p);
    }else{
      assert(['tasks','boards'].includes(p.kind),conflict);
      const list=db[p.kind],x=find(list,p.id);
      if(p.fields){
        assert(x,conflict);
        for(const f of p.fields)restore(x,f.key,f);
      }else if(p.next){
        assert(same(x,p.next),conflict);
        list.splice(list.indexOf(x),1);
      }else{
        assert(!x,conflict);
        list.splice(p.index,0,structuredClone(p.old));
      }
    }
  }
  for(const p of entry.parts)if(p.kind==='order'){
    const items=new Map(db[p.key].map(x=>[x.id,x]));
    assert(items.size===p.old.length&&p.old.every(id=>items.has(id)),conflict);
    db[p.key]=p.old.map(id=>items.get(id));
  }
  for(const t of db.tasks)if(done.has(t.id)&&done.get(t.id)!==isDone(db,t))record(db,t,isDone(db,t));
}

function historyValue(key,value){
  if(value==null||value===''||Array.isArray(value)&&!value.length)return '—';
  switch(key){
    case 'priority':return priorities[value];
    case 'steps':return value.map(s=>(s.done?'✓ ':'○ ')+s.title).join('\n');
    case 'comments':return value.map(c=>dateLabel(c.at,false)+' · '+c.text).join('\n');
    case 'lanes':return value.map(l=>l.name+(l.done?' ✓':'')+(l.color?' '+l.color:'')).join(' · ');
    case 'repeat':return repeats[value];
    case 'weekdays':return weekLabel(value);
    case 'calendar':return [weekLabel(value.weekdays),...value.vacations.map(v=>dateLabel(v.from,false)+' – '+dateLabel(v.to,false))].join(' · ');
    case 'missed':return value.map(log=>log.title+' · '+log.dates.join(', ')+(log.seen?localized(" · просмотрено "," · reviewed ")+log.seen:'')).join('\n');
    case 'tags':return value.map(n=>'#'+n).join('  ');
    case 'due':case 'start':case 'alarm':case 'plan':return dateLabel(value,false);
  }
  return Array.isArray(value)?value.join(' · '):String(value);
}
function historyLines(p){
  if(p.kind==='order')return p.position?[p.position]:[];
  if(p.kind==='setting'||p.kind==='tagColor')return [p];
  if(p.fields)return p.fields.filter(f=>!['previous','notified'].includes(f.key));
  const x=p.next||p.old;
  return ['note','tags','createdBy','assignee','due','steps','lanes'].filter(k=>x[k]?.length)
    .map(key=>({key,old:p.old?.[key],next:p.next?.[key]}));
}
class History extends Modal {
  constructor(view,routines=false){super(view.plugin.app);this.view=view;this.plugin=view.plugin;this.routines=routines}
  onOpen(){
    this.setTitle(localized("История","History"));this.modalEl.classList.add('bb-modal','bb-wide','bb-log');
    const bar=div(this.contentEl,'bb-log-bar');
    this.mode=!this.routines&&this.plugin.store.db.changes?.length?'changes':'done';
    this.tabs=[];
    for(const [mode,name] of [['changes',localized("Изменения","Changes")],['done',localized("Выполнение","Completion")],['missed',localized("Пропуски","Missed")]]){
      const tab=button(bar,name,()=>{this.mode=mode;this.render()},'bb-minor');
      this.tabs.push([mode,tab]);
    }
    this.query=input(bar,'','','search');
    this.query.placeholder=localized("Поиск по истории","Search history");hint(this.query,localized("Название, тег, имя или дата","Title, tag, name or date"));
    this.query.oninput=()=>this.render();
    this.list=div(this.contentEl,'bb-history');this.render();
  }
  openTask(parent,db,id){
    const t=find(db.tasks,id);
    if(t)tool(parent,'arrow-up-right',localized("Открыть задачу","Open task"),()=>{
      this.close();editTask(this.plugin,this.view,find(db.boards,t.board),t);
    });
  }
  render(){
    const db=this.plugin.store.db,list=this.list;
    list.replaceChildren();this.contentEl.scrollTop=0;
    for(const [mode,tab] of this.tabs)tab.setAttribute('aria-pressed',String(mode===this.mode));
    const q=norm(this.query.value),matches=(...values)=>!q||norm(values.join(' ')).includes(q);
    const changes=db.changes||[],undone=new Set(changes.map(c=>c.undoId));
    const items=this.mode==='changes'?changes:this.mode==='done'?db.history||[]:db.missed||[];
    let pos=items.length;
    const more=()=>{
      let count=0;
      while(pos&&count<40){
        const h=items[--pos];
        if(this.mode==='missed'){
          if(matches(h.title,...h.dates)&&archiveMenu(list,db,h,false))count++;
          continue;
        }
        const stamp=dateLabel(h.at,false);
        if(this.mode==='done'){
          if(this.routines&&!db.tasks.some(t=>t.id===h.id&&t.repeat&&t.board===this.view.activeBoard?.id))continue;
          const action=h.done?localized("Выполнено","Completed"):localized("Возвращено в работу","Reopened"),b=find(db.boards,h.board)?.name;
          if(!matches(h.title,b,stamp,h.due,action))continue;
          const row=div(list,'bb-record'),head=div(row,'bb-flex');
          icon(head,h.done?'check-circle':'rotate-ccw');
          span(head,h.done?'bb-log-ok':'',action);
          el(head,'small','',stamp);this.openTask(head,db,h.id);
          el(row,'strong','',h.title);
          el(row,'small','',[b,h.due?localized("Срок ","Due ")+dateLabel(h.due,false):''].filter(Boolean).join(' · '));
        }else{
          if(q&&!matches(stamp,...h.parts.flatMap(p=>[p.title,p.board,...historyLines(p).flatMap(f=>
            [changeFields[f.key],f.from??historyValue(f.key,f.old),f.to??historyValue(f.key,f.next)])])))continue;
          const row=div(list,'bb-record'),head=div(row,'bb-flex');
          icon(head,h.undoId?'undo-2':'pencil');
          span(head,'',h.repeatAction?localized("Повтор изменения","Redo change"):h.undoId?localized("Отмена изменения","Undo change"):localized("Изменение","Change"));
          el(head,'small','',stamp);
          if(undone.has(h.id))span(head,'bb-hint',localized("Отменено","Undone"));
          else button(head,h.undoId&&!h.repeatAction?localized("Повторить","Redo"):localized("Отменить","Undo"),()=>this.confirm(h),'bb-minor','undo-2');
          for(const p of h.parts){
            const body=div(row,'bb-log-part'),line=div(body,'bb-flex');
            const action=p.fields||!p.id?'':p.next?localized("Создано · ","Created · "):localized("Удалено · ","Deleted · ");
            el(line,'strong','',action+p.title);
            if(p.board)el(line,'small','',p.board);
            if(p.kind==='tasks')this.openTask(line,db,p.id);
            for(const f of historyLines(p)){
              const diff=div(body,'bb-log-diff');
              el(diff,'small','',f.key==='position'?localized("В общем списке","In the full list"):changeFields[f.key]||f.key);
              span(diff,'bb-log-before',f.from??historyValue(f.key,f.old));
              icon(diff,'arrow-right');
              span(diff,'',f.to??historyValue(f.key,f.next));
            }
          }
        }
        count++;
      }
      if(pos){const next=button(list,localized("Показать ещё","Show more"),()=>{next.remove();more()})}
    };
    more();
    if(!list.children.length)div(list,'bb-placeholder',q?localized("Совпадений нет","No matches"):this.mode==='changes'?localized("Здесь появятся новые правки после сохранения.","Saved changes will appear here."):this.mode==='done'?localized("Пока нет отметок","No activity yet"):localized("Нет пропусков","No missed tasks"));
  }
  confirm(h){
    const redo=h.undoId&&!h.repeatAction;
    new Dialog(this.plugin,redo?localized("Повторить изменение?","Redo change?"):localized("Отменить изменение?","Undo change?"),form=>{
      div(form,'bb-hint',localized("Будут восстановлены прежние значения всей записи от ","Restore all previous values from the entry dated ")+dateLabel(h.at,false)+localized(". Если эти поля менялись позже, действие будет остановлено.",". If any fields have since changed, the action will stop."));
      for(const p of h.parts)div(form,'',(!p.fields&&p.id?(p.next?localized("Удалить · ","Delete · "):localized("Восстановить · ","Restore · ")):'')+p.title);
      return {ok:redo?localized("Повторить","Redo"):localized("Восстановить","Restore"),save:()=>{
        this.plugin.store.update(()=>{},h.id);this.plugin.afterChange();this.render();
      }};
    }).open();
  }
}
function profileDialog(p){
  new Dialog(p,localized("Мой профиль","My profile"),form=>{
    const name=input(form,localized("Имя на этом устройстве","Name on this device"),p.profile,'text','bb-name');
    name.required=true;name.autocomplete='off';
    div(form,'bb-hint',localized("Это имя появится в поле «Постановщик» у новых задач. В старых карточках имя останется прежним.","This name is the default requester for new tasks. Existing tasks keep their original names."));
    div(form,'bb-hint',localized("Фильтр по постановщику ищет задачи по имени. Если у вас есть тёзка, добавьте фамилию.","The requester filter matches names. Include your surname if someone shares your name."));
    return {focus:name,save:()=>{
      const value=cleanName(name.value);
      assert(validName(value),localized("Введите имя.","Enter a name."));
      assert(validProfile(value),localized("Это служебное имя. Укажите своё имя.","This name is reserved. Enter your own name."));
      p.app.saveLocalStorage(profileKey,value);
      p.profile=value;
      p.draw();
    }};
  }).open();
}
function storageInfo(p){
  new Dialog(p,localized("Файл досок и подсказки","Boards file and tips"),form=>{
    caption(form,localized("Все задачи, доски, расписание и история","All tasks, boards, schedules and history"));
    div(form,'bb-path',p.store.file);
    const actions=div(form,'bb-flex');
    button(actions,localized("Показать в папке","Show in folder"),()=>{
      try{require('electron').shell.showItemInFolder(p.store.file)}catch(e){new Notice(fileMessage(e))}
    },'bb-minor','folder-open');
    button(actions,localized("Копировать путь","Copy path"),async()=>{
      try{await navigator.clipboard.writeText(p.store.file);new Notice(localized("Путь скопирован","Path copied"))}catch(e){new Notice(fileMessage(e))}
    },'bb-minor','copy');
    div(form,'bb-hint',localized("Закрытие вкладки не удаляет данные. Щёлкните «Doski.json» в списке файлов, чтобы открыть задачи. Вложения лежат рядом, в папке «Doski attachments».","Closing the tab keeps your data. Click Doski.json in the file explorer to open tasks. Attachments are in the adjacent Doski attachments folder."));
    div(form,'bb-hint',localized("Помощник с доступом к этой папке может менять тот же файл. Изменения подхватываются автоматически.","An assistant with access to this folder can edit the same file. Changes appear automatically."));
    caption(form,localized("Постановщик и исполнитель","Requester and assignee"));
    div(form,'bb-hint',localized("Стрелка ведёт от автора поручения к исполнителю. Нажмите на роль в карточке, чтобы выбрать, ввести или снять имя. Для новых задач по умолчанию подставляется имя из профиля.","The arrow points from the requester to the assignee. Click a role in the task editor to choose, enter or clear a name. New tasks use your profile name by default."));
    div(form,'bb-hint',localized("В файле createdBy обозначает автора поручения, даже если задачу записал помощник. В assignee укажите исполнителя. В «Люди и теги» можно изменить имя или тег сразу на всех досках.","The createdBy field identifies the requester, even if an assistant entered the task. Use assignee for the person doing the work. People and tags lets you rename a person or tag across all boards."));
    sep(form);caption(form,localized("Быстрое добавление","Quick add"));
    div(form,'bb-hint',localized("Enter сохраняет задачу, Ctrl+Enter открывает подробности, Esc отменяет ввод. В конце строки можно добавить #тег, !1, !2 или !3, @сегодня или @завтра.","Press Enter to save, Ctrl+Enter for details, or Esc to cancel. End the line with #tag, !1, !2 or !3, @today or @tomorrow."));
    caption(form,localized("Этапы","Steps"));
    div(form,'bb-hint',localized("В карточке добавляйте этапы по Enter или вставьте несколько строк. Квадратные флажки на доске сохраняются сразу. Задача закрывается отдельно. У нового повтора отметки снимаются.","Press Enter to add a step or paste several lines. Step checkboxes save immediately. Complete the task separately. Steps reset for each new occurrence."));
    caption(form,localized("Разделы и запуск","Views and startup"));
    div(form,'bb-hint',localized("«Все задачи» объединяет одноимённые колонки. При переносе карточка остаётся на своей доске. Если на ней нет нужной колонки, откройте исходную доску и добавьте колонку.","All tasks combines columns with matching names. Moving a card keeps it on its original board. If the destination column is missing, add it to the original board first."));
    div(form,'bb-hint',localized("Звёздочка сохраняет раздел, вид и группировку при запуске. Повторное нажатие возвращает запуск со «Всех задач».","Click the star to open this section, view and grouping at startup. Click again to start with All tasks."));
    caption(form,localized("Параметры → Мой день","Settings → My day"));
    div(form,'bb-hint',localized("Сюда попадают задачи со сроком сегодня, текущие периоды и выбранные вручную. Кнопка с солнцем добавляет задачу в план на один день, не меняя срок. Начало без срока попадает в «Можно начать».","Includes tasks due today, active date ranges and tasks you choose. Click the sun to plan a task for today without changing its due date. Tasks with only a start date appear in Ready to start."));
    return {ok:localized("Закрыть","Close"),save:()=>{},info:true};
  }).open();
}
function createFile(p){
  new Dialog(p,localized("Создать файл досок?","Create boards file?"),form=>{
    div(form,'bb-hint',localized("Создастся пустой файл «Doski.json». Если у вас были задачи, сначала восстановите прежний файл из резервной копии.","This creates an empty Doski.json. If you had tasks before, restore the previous file from a backup first."));
    return {ok:localized("Создать","Create"),save:()=>{
      fs.writeFileSync(p.store.file,JSON.stringify({version:1,boards:[board(localized("Основная","Main"))],tasks:[],history:[]},null,2)+'\n',{flag:'wx'});
      p.poll();
    }};
  }).open();
}


// Удержание мыши не мешает обычному щелчку. Запись возможна только после
// перехода порога и отпускания той же кнопки в допустимом месте.
function trackGesture(view,handle,down,begin){
  if(down.button!==0||down.isPrimary===false||view.cancelGesture)return;
  const w=handle.ownerDocument.defaultView,id=down.pointerId;
  const listen=(type,fn)=>w.addEventListener(type,fn,true);
  const off=(type,fn)=>w.removeEventListener(type,fn,true);
  let action,ended=false;
  function cleanup(commit=false){
    if(ended)return;
    ended=true;
    off('pointermove',move);off('pointerup',up);off('pointercancel',lost);
    off('blur',blur);off('keydown',key);
    handle.removeEventListener('lostpointercapture',lost);
    view.cancelGesture=null;view.drag=null;
    if(handle.hasPointerCapture?.(id))handle.releasePointerCapture(id);
    if(!action)return;
    // Браузер может прислать click уже новой карточке под курсором.
    const clear=()=>{off('click',suppress);off('pointerdown',clear);w.clearTimeout(timer)};
    const suppress=e=>{
      if(e.detail===0||e.pointerId!=null&&e.pointerId!==id)return;
      e.preventDefault();e.stopImmediatePropagation();clear();
    };
    const timer=w.setTimeout(clear,600);
    listen('click',suppress);listen('pointerdown',clear);
    action.finish(commit);
  }
  function cancel(){cleanup(false)}
  function key(e){
    if(e.key!=='Escape')return;
    if(action){e.preventDefault();e.stopImmediatePropagation()}
    cancel();
  }
  function lost(e){if(e.pointerId===id)cancel()}
  function blur(e){if(e.target===w)cancel()}
  function move(e){
    if(e.pointerId!==id)return;
    if((e.buttons&1)===0&&e.buttons!==undefined){cancel();return}
    try{
      if(!action){
        if(Math.hypot(e.clientX-down.clientX,e.clientY-down.clientY)<5)return;
        handle.setPointerCapture?.(id);
        action=begin();
        if(!action){cancel();return}
        view.drag=action;
      }
      e.preventDefault();action.move(e.clientX,e.clientY);
    }catch(err){cancel();throw err}
  }
  function up(e){
    if(e.pointerId!==id||e.button!==0)return;
    if(!action){cancel();return}
    e.preventDefault();
    try{action.move(e.clientX,e.clientY)}catch(err){cancel();throw err}
    cleanup(true);
  }
  view.cancelGesture=cancel;
  listen('pointermove',move);listen('pointerup',up);listen('pointercancel',lost);
  listen('blur',blur);listen('keydown',key);handle.addEventListener('lostpointercapture',lost);
}
const dropZones=new WeakMap();
function drop(view,node,group,card){
  dropZones.set(node,{group,card});
}
// Колонки «Все задачи» содержат ссылки на карточки исходных досок.
const statusKey=l=>'status:'+Number(!!l.done)+':'+norm(l.name);
function columnHeader(head,group,all,dates){
  if(!all||group.by==='status')band(head,laneBand(group.color));
  else if(group.by==='priority'){
    head.classList.add('bb-band','is-p'+group.value);
    head.classList.add('bb-use-priority');
  }else if(dates||group.color)band(head,group.color);
  else if(group.by==='tags')band(head,hues[10]);
  else if(group.icon)icon(head,group.icon);
  if(group.done)icon(head,'circle-check');
}
function taskColumns(view,db,b,tasks,q){
  const rows=new Map(),draft=q?.task;
  const add=group=>rows.set(group.id,{group,items:[],composing:false});
  let keys;
  if(view.mode==='board'){
    b.lanes.forEach(add);
    keys=t=>[t.lane];
  }else if(view.by==='status'){
    const laneKeys=new Map();
    for(const board of db.boards){
      const ids=new Map();
      laneKeys.set(board.id,ids);
      for(const lane of board.lanes){
        const id=statusKey(lane);
        if(!rows.has(id))add({...lane,id,by:'status',boards:new Map()});
        rows.get(id).group.boards.set(board.id,lane.id);
        ids.set(lane.id,id);
      }
    }
    keys=t=>[laneKeys.get(t.board)?.get(t.lane)];
  }else if(view.by==='priority'){
    for(const value of [1,2,3,0])add({id:'priority:'+value,by:'priority',value,name:priorities[value],icon:'flag'});
    keys=t=>['priority:'+t.priority];
  }else if(view.by==='dates'){
    const now=clock(),groups=dateColumns(view.plugin.periods,now,view.dateField);
    groups.forEach(add);
    keys=t=>[(t===draft?find(b.lanes,t.lane)?.done:isDone(db,t))?'done':
      groups.find(g=>periodMatches(g,t[view.dateField],now)).id];
  }else{
    const by=view.by,tags=by==='tags',pool=draft?[...db.tasks,draft]:db.tasks;
    const names=tags?[...new Set(pool.flatMap(t=>t.tags).filter(Boolean))]:knownPeople(pool.map(t=>t[by]));
    names.sort((a,b)=>a.localeCompare(b,uiLanguage,{numeric:true}));
    if(by==='createdBy'){
      if(!names.length)names.push(view.plugin.profile);
    }else names.push('');
    const key=name=>by+':'+(tags?name:norm(name));
    for(const value of names){
      const name=value||(tags?localized("Без тегов","Untagged"):localized("Без исполнителя","Unassigned"));
      add({id:key(value),by,value,name,color:tags&&value?tagColor(db,value,q?.edits):'',
        icon:tags?'tag':value?personIcon(value):'user-minus'});
    }
    keys=t=>{
      if(!tags)return [key(t[by]||'')];
      const values=[...new Set(t.tags.filter(Boolean))];
      return values.length?values.map(key):[key('')];
    };
  }
  // Закрытая карточка показывается один раз, даже если у неё несколько тегов.
  if(view.mode==='all'&&view.by!=='status'&&view.by!=='dates'){
    add({id:'done',name:localized("Готово","Done"),done:true,color:hues[3]});
    const openKeys=keys;
    keys=t=>(t===draft?find(b.lanes,t.lane)?.done:isDone(db,t))?['done']:openKeys(t);
  }
  for(const t of tasks)for(const id of keys(t))rows.get(id).items.push(t);
  // История сохраняет порядок даже при нескольких завершениях за одну минуту.
  const finished=new Map();
  db.history?.forEach((event,i)=>{if(event.done)finished.set(event.id,i)});
  for(const {group,items} of rows.values()){
    if(group.done)items.sort((a,b)=>(finished.get(b.id)??-1)-(finished.get(a.id)??-1));
  }
  if(draft){
    const ids=keys(draft),row=rows.get(ids.includes(q.column)?q.column:ids[0]);
    if(row)row.composing=true;
  }
  const result=[...rows.values()];
  if(view.mode==='all')result.sort((a,b)=>Number(!!a.group.done)-Number(!!b.group.done));
  const order=view.orders?.[view.by];
  if(view.mode==='all'&&view.by!=='dates'&&order){
    const ranks=new Map(order.map((id,i)=>[id,i]));
    const rank=row=>ranks.get(row.group.id)??order.length;
    result.sort((a,b)=>rank(a)-rank(b));
  }
  if(view.emptyLast){
    const vacant=row=>Number(!row.items.length&&!row.composing);
    result.sort((a,b)=>vacant(a)-vacant(b));
  }
  return result;
}
function parameterDrop(t,group,source){
  if(group.by==='priority')t.priority=group.value;
  else if(group.by==='createdBy'){
    t.createdBy=group.value;
  }else if(group.by==='assignee'){
    setAssignee(t,group.value);
  }else if(group.by==='tags'&&source?.id!==group.id){
    const rest=source?.done&&!group.value&&t.tags.length===1?[]:t.tags.filter(s=>s!==source?.value);
    assert(group.value||!rest.length,localized("У задачи есть другие теги. Снять их можно в карточке.","This task has other tags. Remove them in the task editor."));
    if(group.value&&!rest.includes(group.value))rest.push(group.value);
    t.tags=rest;
  }
}
const reducedMotion=w=>w.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
const glide='cubic-bezier(.2,.8,.25,1)';

function saveMove(view,kind,item,target){
  const {board,group,card,after,sourceGroup}=target,old=view.plugin.store.db;
  if(kind==='lane'&&view.mode==='all'){
    if(view.by==='dates')return;
    const rows=taskColumns({mode:'all',by:view.by,plugin:view.plugin},old,view.activeBoard,old.tasks,view.draft).map(row=>row.group);
    const ids=new Set(rows.map(g=>g.id));
    const order=(view.orders[view.by]||[]).filter(id=>ids.has(id)).map(id=>({id}));
    for(const g of rows)if(!find(order,g.id))order.push(g);
    if(ids.has(item.id)&&ids.has(group.id)){
      reorder(order,item.id,group.id,after);
      view.orders[view.by]=order.map(g=>g.id);
      view.savePrefs();view.draw();
    }
    return;
  }
  view.act(db=>{
    const checkedBoard=id=>{
      const b=find(db.boards,id);
      assert(b&&same(b.lanes,find(old.boards,id)?.lanes),localized("Колонки изменились. Повторите перенос.","The columns changed. Try moving again."));
      return b;
    };
    if(kind==='lane')return reorder(checkedBoard(view.boardId).lanes,item.id,group.id,after);
    ensureCurrent(db,item);
    if(card)ensureCurrent(db,card);
    const b=checkedBoard(item.board),t=find(db.tasks,item.id);
    if(board){
      moveBoard(t,b,checkedBoard(board.id));return;
    }
    if(view.mode==='all'){
      if(group.by==='status'){
        const lane=group.boards.get(b.id);
        assert(lane,localized("На исходной доске нет такой колонки.","The original board has no matching column."));
        if(t.lane!==lane)transition(db,t,b,lane);
      }else if(group.by){
        parameterDrop(t,group,sourceGroup);
        if(isDone(db,t)){toggle(b,t);record(db,t,false)}
      }
      else if(group.done)transition(db,t,b,completed(b).id);
      else{
        dateDrop(t,group);
        if(isDone(db,t)){toggle(b,t);record(db,t,false)}
        if(group.dateField!=='start')advance(db);
      }
    }else if(t.lane!==group.id)transition(db,t,b,group.id);
    reorder(db.tasks,t.id,card?.id,after);
  });
}
function drag(view,handle,kind,item){
  handle.classList.add('bb-grabbable');
  handle.onpointerdown=e=>{
    if(e.target.closest('button,input,textarea,select,a,.bb-step,.bb-desc,[contenteditable=true]'))return;
    trackGesture(view,handle,e,()=>boardGesture(view,handle,e,kind,item));
  };
}
function boardGesture(view,handle,down,kind,item){
  const root=view.contentEl,doc=handle.ownerDocument,w=doc.defaultView;
  const grid=handle.closest('.bb-grid'),list=grid.classList.contains('bb-list'),task=kind==='task';
  const source=task?handle:handle.closest('.bb-lane'),rect=source.getBoundingClientRect();
  const sourceGroup=dropZones.get(source)?.group;
  const head=handle.getBoundingClientRect(),lanes=[...grid.querySelectorAll('.bb-lane')];
  // Штатный drag image Chromium затухает у краёв. Рисуем копию целиком
  // поверх прокрутки, сохраняя точку захвата даже у закреплённой шапки.
  const flight=div(doc.body,'bb-root bb-flight'+(list?' bb-list-copy':'')+(view.compact?' bb-compact':''));
  flight.inert=true;flight.setAttribute('aria-hidden','true');
  flight.style.width=rect.width+'px';
  const copy=source.cloneNode(true);
  copy.classList.remove('bb-fresh','bb-just-done');flight.append(copy);
  // Колонку держим за шапку. Даже при прокрутке её ширина и точка захвата
  // не зависят от числа карточек, а низ может выходить за пределы окна.
  const scale=task?Math.min(1,(w.innerWidth-24)/rect.width,(w.innerHeight-28)/rect.height):1;
  const heldHeight=task?rect.height*scale:head.height;
  const ox=(down.clientX-rect.left)*scale,oy=(down.clientY-head.top)*scale;
  const transform=(x,y,s)=>'translate3d('+x+'px,'+y+'px,0) scale('+s+')';
  const frame=grid.getBoundingClientRect();
  const dock=root.querySelector('.bb-drops');
  if(task){
    const bounds=new Map(lanes.map(l=>[l.dataset.lane,l.getBoundingClientRect()]));
    for(const slot of root.querySelectorAll('.bb-drop-target')){
      const r=bounds.get(slot.dataset.lane);
      slot.hidden=!!r&&r.top<frame.bottom-36&&r.bottom>frame.top+36&&r.left<frame.right-56&&r.right>frame.left+56;
    }
    dock.classList.toggle('bb-has-targets',!!dock.querySelector('.bb-drop-target:not([hidden])'));
    root.classList.add('bb-moving');
  }
  root.classList.add('bb-transferring');source.classList.add('bb-origin');
  const guide=div(root,'bb-move-hint');
  guide.hidden=true;
  guide.setAttribute('role','status');
  const bounds=root.getBoundingClientRect();
  const motion=!reducedMotion(w);
  if(motion&&task)copy.animate?.([{transform:'scale(.985)'},{transform:'scale(1)'}],{duration:140,easing:glide});
  let target,x,y,raf,stopped=false;
  function locate(){
    const hit=doc.elementFromPoint(x,y);
    if(!hit||!root.contains(hit))return;
    const project=hit.closest('.bb-project');
    if(task&&project){
      const board=find(view.plugin.store.db.boards,project.dataset.board);
      if(board&&board.id!==item.board)return {node:project,board};
      return;
    }
    const slot=hit.closest('.bb-drop-target');
    if(slot&&task)return {node:slot,...dropZones.get(slot)};
    if(!grid.contains(hit))return;
    let lane=hit.closest('.bb-lane');
    if(!lane&&hit===grid)lane=lanes.find(l=>{
      const r=l.getBoundingClientRect();
      return list?y>=r.top-5&&y<=r.bottom+5:x>=r.left-5&&x<=r.right+5;
    });
    if(!lane)return;
    const {group}=dropZones.get(lane);
    if(!task){
      if(source===lane)return;
      const r=lane.getBoundingClientRect();
      return {node:lane,group,after:list?y>r.top+r.height/2:x>r.left+r.width/2};
    }
    const hovered=hit.closest('.bb-card');
    if(hovered===source)return;
    let node=hovered;
    if(!node&&lane.contains(hit)&&!hit.closest('.bb-add')){
      // Между карточками и над первой тоже есть точное место вставки.
      node=[...lane.querySelectorAll('.bb-card')].find(n=>n!==source&&n.getBoundingClientRect().bottom>=y);
    }
    if(!node)return {node:lane,group};
    const r=node.getBoundingClientRect();
    return {node,...dropZones.get(node),after:y>r.top+r.height/2};
  }
  function mark(){
    const next=locate();
    if(next?.node===target?.node&&next?.after===target?.after)return;
    view.unmark();target=next;guide.hidden=!target;
    if(!target)return;
    const {node,after,board,group}=target;
    guide.textContent=board?localized("На доску «","Move to board “")+board.name+localized("»","”"):!task?(after?localized("После «","After “"):localized("Перед «","Before “"))+group.name+localized("»","”"):group.name;
    if(task&&view.mode==='all'&&group&&group.id!==sourceGroup?.id){
      if(group.by==='createdBy')guide.textContent=localized("Постановщик · ","Requested by · ")+group.value;
      else if(group.by==='assignee')guide.textContent=group.value?localized("Назначить · ","Assign · ")+group.value:localized("Снять исполнителя","Clear assignee");
      else if(group.by==='tags')guide.textContent=!group.value?(item.tags.length>1?localized("Другие теги снимаются в карточке","Remove other tags in the task editor"):localized("Снять тег","Remove tag")):
        sourceGroup?.value?localized("Заменить «","Replace “")+sourceGroup.value+localized("» на «","” with “")+group.value+localized("»","”"):localized("Добавить тег «","Add tag “")+group.value+localized("»","”");
      else if(group.by==='status'&&!group.boards.has(item.board)){
        guide.textContent=localized("На исходной доске нет такой колонки","The original board has no matching column");target.blocked=true;return;
      }else if(!group.by&&!group.done)guide.textContent=periodDropLabel(group,item);
      if(sourceGroup?.done&&group.by&&group.by!=='status')guide.textContent=localized("Вернуть в работу · ","Reopen · ")+guide.textContent;
      if(group.by==='tags'&&!group.value&&item.tags.length>1||group.id==='late'||
          group.dateField==='start'&&item.due&&group.from>day(item.due)){
        target.blocked=true;return;
      }
    }
    node.classList.add(after===undefined?'is-target':after?'is-after':'is-before');
    if(task)node.closest('.bb-lane')?.classList.add('bb-receiving');
  }
  function scroll(){
    raf=null;
    if(stopped||!grid.isConnected||target?.node.classList.contains('bb-drop-target'))return;
    const r=grid.getBoundingClientRect();
    if(x<r.left-4||x>r.right+4||y<r.top-4||y>r.bottom+4)return;
    const speed=(v,a,b)=>Math.round(Math.max(0,42-(b-v))*.38-Math.max(0,42-(v-a))*.38);
    const stack=task&&!list&&doc.elementFromPoint(x,y)?.closest('.bb-lane')?.querySelector('.bb-stack');
    const vertical=stack&&grid.contains(stack)?stack:grid;
    const bounds=vertical.getBoundingClientRect();
    const left=grid.scrollLeft,top=vertical.scrollTop;
    grid.scrollLeft+=speed(x,r.left,r.right);
    const bar=dock.getBoundingClientRect();
    const edge=task&&bar.width&&x>=bar.left&&x<=bar.right?Math.min(r.bottom,bar.top):r.bottom;
    if((task||list)&&y<=edge)vertical.scrollTop+=speed(y,bounds.top,Math.min(edge,bounds.bottom));
    if(left!==grid.scrollLeft||top!==vertical.scrollTop){mark();raf=w.requestAnimationFrame(scroll)}
  }
  function move(cx,cy){
    x=cx;y=cy;
    const clamp=(pos,max)=>Math.max(6,Math.min(pos,max-6));
    const left=clamp(x-ox,w.innerWidth-rect.width*scale),top=clamp(y-oy,w.innerHeight-heldHeight);
    flight.style.transform=transform(left,top,scale);
    mark();
    if(!guide.hidden){
      const gx=left+(rect.width*scale-guide.offsetWidth)/2,gy=top-guide.offsetHeight-8;
      const below=top+rect.height*scale+8;
      guide.style.left=clamp(gx-bounds.left,bounds.width-guide.offsetWidth)+'px';
      guide.style.top=clamp((gy>bounds.top?gy:below)-bounds.top,bounds.height-guide.offsetHeight)+'px';
    }
    if(!raf)raf=w.requestAnimationFrame(scroll);
  }
  function finish(commit){
    stopped=true;
    if(raf)w.cancelAnimationFrame(raf);
    guide.remove();source.classList.remove('bb-origin');root.classList.remove('bb-moving','bb-transferring');view.unmark();
    const accepted=commit&&target&&!target.blocked;
    if(accepted){
      view.landing={kind,id:item.id};
      try{saveMove(view,kind,item,{...target,sourceGroup})}finally{view.landing=null}
    }
    const dest=source.isConnected?source:target?.board?
      [...root.querySelectorAll('.bb-project')].find(n=>n.dataset.board===target.board.id):
      [...root.querySelectorAll(task?'.bb-grid .bb-card':'.bb-grid .bb-lane')].find(n=>task?
        n.dataset.id===item.id&&(!target?.group?.by||n.closest('.bb-lane').dataset.lane===target.group.id):n.dataset.lane===item.id);
    if(!dest||!motion||!flight.animate){flight.remove();return}
    const end=dest.getBoundingClientRect(),shrink=dest.classList.contains('bb-project');
    const size=shrink?Math.min(end.width/rect.width,end.height/rect.height):end.width/rect.width;
    const animation=flight.animate([{transform:flight.style.transform},{transform:transform(end.left,end.top,size),opacity:1}],
      {duration:180,easing:glide,fill:'forwards'});
    if(!shrink)dest.animate([{opacity:0},{opacity:0}],{duration:175});
    else dest.animate([{backgroundColor:'var(--bb-wash)'},{backgroundColor:'transparent'}],{duration:500});
    animation.finished.then(()=>flight.remove(),()=>flight.remove());
  }
  return {move,finish};
}

function parseQuick(t,known=[]){
  // Только явно помеченные команды на конце. Названия и артикулы не разбираем как даты.
  const parts=t.title.trim().split(/\s+/),out={...t,tags:[...t.tags]},extra=[];
  while(parts.length>1){
    const k=parts.at(-1),s=norm(k);
    if(/^![123]$/.test(s))out.priority=Number(k.slice(1));
    else if(/^#[\p{L}\p{N}_-]+$/u.test(s)){
      const tag=known.find(x=>norm(x)===s.slice(1))||k.slice(1);
      if(!out.tags.some(x=>norm(x)===norm(tag)))out.tags.unshift(tag);
    }
    else if(['@сегодня','@завтра','@today','@tomorrow'].includes(s))out.due=plus(day(clock()),s==='@завтра'||s==='@tomorrow'?1:0);
    else break;
    extra.unshift(parts.pop());
  }
  if(extra.length)out.title=parts.join(' ');
  return out;
}
function quickBox(parent,view,b,q){
  const db=view.plugin.store.db,t=q.task,known=allTags(db);
  const box=div(parent,'bb-compose');
  const name=noteField(box,localized("Название задачи","Task title"),t.title,'bb-quick-input',localized("Что нужно сделать?","What needs to be done?"));
  const tokens=div(box,'bb-chips'),tools=div(box,'bb-quick-tools');
  const error=div(box,'bb-error');error.setAttribute('role','alert');
  function changed(){
    const parsed=parseQuick(t,known);
    tokens.replaceChildren();
    if(view.mode==='all')span(tokens,'bb-routine',b.name);
    if(parsed.start)span(tokens,'bb-routine',localized("Начало · ","Starts · ")+shortDate(parsed.start));
    taskPeople(tokens,parsed);
    if(parsed.due)newButton(tokens,shortDate(parsed.due),'calendar-days',a=>when(a,parsed.due,value=>{
      t.title=parsed.title;t.priority=parsed.priority;t.tags=parsed.tags;name.value=t.title;t.due=value;changed();
    }),'bb-minor '+dueTone(parsed.due,isDone(db,t)),localized("Изменить срок","Change due date"));
    if(parsed.priority)button(tokens,priorities[parsed.priority],()=>{
      Object.assign(t,parsed,{priority:0});name.value=t.title;changed();
    },'bb-priority is-p'+parsed.priority,'flag',localized("Снять приоритет","Clear priority"));
    for(const tag of parsed.tags)tagChip(tokens,tag,tagColor(db,tag,q.edits),()=>{
      Object.assign(t,parsed,{tags:parsed.tags.filter(s=>s!==tag)});name.value=t.title;changed();
    },true);
    submit.disabled=!t.title.trim();error.textContent='';
  }
  function adopt(){Object.assign(t,parseQuick(t,known));name.value=t.title;changed()}
  function save(){
    if(!t.title.trim())return;
    try{
      const item=parseQuick(t,known);
      if(view.mode==='day'&&!item.due)item.plan=day(clock());
      const id=view.plugin.store.update(data=>commitTask(data,null,item,q.edits,q.base,view.plugin.profile));
      view.saved(item,id,q,true);
    }catch(e){error.textContent=fileMessage(e);name.focus()}
  }
  function cancel(){view.drafts.delete(view.draftKey);view.draw()}
  function more(){adopt();editTask(view.plugin,view,b,null,q)}
  tool(tools,'calendar-days',localized("Срок","Due date"),e=>{adopt();when(e.currentTarget,t.due,v=>{t.due=v;changed();name.focus()})});
  tool(tools,'flag',localized("Приоритет","Priority"),e=>{adopt();priorityMenu(e.currentTarget,t.priority,v=>{t.priority=v;changed();name.focus()})});
  tool(tools,'tags',localized("Теги","Tags"),e=>{adopt();tagsMenu(e.currentTarget,db,t,q.edits,(tags,edits)=>{t.tags=tags;q.edits=edits;changed();name.focus()})});
  tool(tools,'user',localized("Постановщик","Requester"),e=>assigneeMenu(e.currentTarget,view.plugin,t.createdBy,value=>{
    t.createdBy=value;changed();name.focus();
  },true));
  tool(tools,'user-plus',localized("Исполнитель","Assignee"),e=>assigneeMenu(e.currentTarget,view.plugin,t.assignee,value=>{
    setAssignee(t,value);changed();name.focus();
  }));
  tool(tools,'maximize-2',localized("Развернуть задачу · Ctrl+Enter","Expand task · Ctrl+Enter"),more);
  div(tools,'bb-spacer');
  tool(tools,'x',localized("Отменить · Esc","Cancel · Esc"),cancel);
  const submit=button(tools,'',save,'bb-primary bb-icon','corner-down-left',localized("Сохранить · Enter","Save · Enter"));
  name.oninput=()=>{t.title=name.value;changed()};
  name.onkeydown=e=>{
    if(e.isComposing)return;
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();cancel()}
    else if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();e.stopPropagation();if(e.ctrlKey||e.metaKey)more();else save()}
  };
  autoGrow(name);changed();return name;
}

// Дата начала без времени и срок с часами могут обозначать один и тот же день.
const spansDays=t=>!!t.start&&!!t.due&&t.start<day(t.due);
function timeline(parent,view,db,tasks){
  const now=clock(),today=day(now);
  const month=view.month=validDate((view.month||'')+'-01')?view.month:today.slice(0,7);
  const first=month+'-01',end=new Date(first);
  end.setUTCMonth(end.getUTCMonth()+1,0);
  const last=day(end.toISOString()),count=end.getUTCDate();
  const days=Array.from({length:count},(_,i)=>plus(first,i));
  const months=[localized("Январь","January"),localized("Февраль","February"),localized("Март","March"),localized("Апрель","April"),localized("Май","May"),localized("Июнь","June"),localized("Июль","July"),localized("Август","August"),localized("Сентябрь","September"),localized("Октябрь","October"),localized("Ноябрь","November"),localized("Декабрь","December")];
  const calendar=db.calendar||defaultCalendar(),bands=[];
  const byDate=(a,b)=>a<b?-1:a>b?1:0;
  const within=d=>d>=first&&d<=last;
  const inMonth=t=>{
    const a=t.start,b=day(t.due);
    return within(a)||within(b)||(a&&a<first&&b>last);
  };
  const activeFirst=(a,b)=>Number(isDone(db,a))-Number(isDone(db,b));
  const dated=tasks.filter(inMonth).sort((a,b)=>activeFirst(a,b)||byDate(a.start||a.due,b.start||b.due));
  const undated=tasks.filter(t=>!t.start&&!t.due).sort(activeFirst);
  // У срока без времени есть весь день. Закрытые карточки в переходе не учитываются.
  const deadline=t=>t.due.length===10?t.due+'T23:59':t.due;
  const due=tasks.filter(t=>t.due&&!isDone(db,t)).sort((a,b)=>byDate(deadline(a),deadline(b)));
  const nearest=due.find(t=>deadline(t)>=now)||due.at(-1);
  function go(d,id){
    if(!validDate(d)||!d)return;
    view.month=d.slice(0,7);view.gtJump={date:d,id};view.gtUndated=false;view.draw(true);
  }
  const root=div(parent,'bb-gt');
  const tools=div(root,'bb-flex bb-gt-tools');
  const nav=div(tools,'bb-flex bb-gt-nav');
  tool(nav,'chevron-left',localized("Предыдущий месяц","Previous month"),()=>go(plus(first,-1).slice(0,7)+'-01')).disabled=first==='0000-01-01';
  span(nav,'bb-gt-month',months[end.getUTCMonth()]+' '+month.slice(0,4)).setAttribute('aria-live','polite');
  tool(nav,'chevron-right',localized("Следующий месяц","Next month"),()=>go(plus(last,1))).disabled=last==='9999-12-31';
  button(tools,localized("Сегодня","Today"),()=>go(today),'bb-gt-today');
  if(nearest){
    const label=deadline(nearest)<now?localized("Последний срок","Latest due date"):localized("Ближайший срок","Next due date");
    button(tools,label+' · '+shortDate(nearest.due),()=>go(day(nearest.due),nearest.id),
      'bb-gt-nearest','crosshair',nearest.title+' · '+dateLabel(nearest.due,false));
  }
  div(tools,'bb-spacer');
  const toggleList=button(tools,localized("Без дат","No dates"),()=>showList(!view.gtUndated),'bb-gt-toggle','list');
  span(toggleList,'bb-gt-count',undated.length);
  toggleList.disabled=!undated.length;
  const body=div(root,'bb-gt-body'),scroll=div(body,'bb-gt-scroll');
  scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label',localized("Диаграмма Ганта","Gantt chart"));
  const sheet=div(scroll,'bb-gt-sheet');
  sheet.style.setProperty('--gt-count',String(count));
  const under=div(sheet,'bb-gt-grid bb-gt-under'),head=div(sheet,'bb-gt-grid bb-gt-head');
  under.setAttribute('aria-hidden','true');span(under,'');
  const corner=div(head,'bb-flex bb-gt-corner',localized("Задачи","Tasks"));
  span(corner,'bb-gt-count',dated.length);
  let hasVacation=false,hasOff=false;
  const headers=days.map((d,i)=>{
    const dow=new Date(d).getUTCDay()||7;
    const away=holiday(calendar,d),off=!away&&!calendar.weekdays.includes(dow);
    hasOff||=off;hasVacation||=away;
    const cls=(away?' bb-gt-away':off?' bb-gt-off':'')+(d===today?' bb-gt-now':'');
    bands.push(span(under,'bb-gt-band'+cls));
    const cell=div(head,'bb-gt-day'+cls);
    cell.dataset.day=d;
    hint(cell,dateLabel(d,false)+(away?localized(" · Отпуск"," · Vacation"):off?localized(" · Выходной"," · Day off"):'')+(d===today?localized(" · Сегодня"," · Today"):''));
    if(d===today)cell.setAttribute('aria-current','date');
    span(cell,'',weekNames[dow-1]);
    el(cell,'strong','',i+1);
    return cell;
  });
  const jump=view.gtJump;delete view.gtJump;
  let target;
  function captionDates(t,format=shortDate){
    if(spansDays(t))return format(t.start)+' – '+format(t.due);
    if(t.start&&t.due)return format(t.due);
    return t.start?localized("С ","From ")+format(t.start):localized("До ","Until ")+format(t.due);
  }
  function position(mark,t){
    const from=t.start||day(t.due),to=day(t.due)||t.start;
    mark.hidden=to<first||from>last;
    const left=from<first?1:Number(from.slice(8)),right=to>last?count:Number(to.slice(8));
    mark.style.gridColumn=(left+1)+' / '+(right+2);
    mark.classList.toggle('bb-gt-before',from<first);
    mark.classList.toggle('bb-gt-after',to>last);
    mark.classList.toggle('bb-gt-period',spansDays(t));
    mark.classList.toggle('bb-gt-start',!!t.start&&!t.due);
    mark.classList.toggle('bb-gt-due',!!t.due&&!spansDays(t));
  }
  function save(t,next,requested){
    if(!next||t===next)return;
    try{
      view.plugin.store.update(data=>{
        ensureCurrent(data,t);
        assert(same(data.calendar,db.calendar)&&day(clock())===today&&isDone(data,t)===isDone(db,t),
          localized("Дата или расписание изменились. Повторите перенос.","The date or schedule changed. Try moving again."));
        data.tasks[data.tasks.findIndex(x=>x.id===t.id)]=next;
      });
      const date=day(next.due)||next.start;
      if(!inMonth(t)||!inMonth(next)){
        view.month=date.slice(0,7);view.gtJump={date,id:t.id};
      }else{
        view.gtPosition={month,x:scroll.scrollLeft,y:scroll.scrollTop};
      }
      view.plugin.afterChange();
      if(requested!==next.due)new Notice(localized("Срок по графику · ","Scheduled due date · ")+dateLabel(next.due,false));
    }catch(e){new Notice(fileMessage(e))}
  }
  function gesture(t,handle,e,mode){
    trackGesture(view,handle,e,()=>{
      const win=root.ownerDocument.defaultView;
      const assigning=mode==='assign';
      const origin=e.clientX-headers[0].getBoundingClientRect().left;
      const preview=assigning?null:div(handle.parentElement,'bb-gt-mark bb-gt-preview');
      const tip=div(body,'bb-gt-tip');
      tip.setAttribute('role','status');
      handle.classList.add('is-gt-source');
      root.classList.add('is-gt-drag');
      let frame,index=-1,next,requested,lastDelta;
      function highlight(i){
        if(index===i)return;
        for(const j of [index,i]){
          headers[j]?.classList.toggle('is-gt-target',j===i);
          bands[j]?.classList.toggle('is-gt-target',j===i);
        }
        index=i;
      }
      function move(x,y){
        if(frame!=null)win.cancelAnimationFrame(frame);
        const pane=scroll.getBoundingClientRect(),a=headers[0].getBoundingClientRect().left;
        const left=corner.getBoundingClientRect().right,right=pane.left+scroll.clientWidth;
        const step=(headers.at(-1).getBoundingClientRect().right-a)/count;
        const i=step>0?Math.floor((x-a)/step):-1;
        if(x<left||x>=right||y<pane.top||y>=pane.top+scroll.clientHeight||!days[i]){
          highlight(-1);
          next=null;
          if(preview)preview.hidden=true;
          tip.textContent=assigning?localized("Перетащите на день в календаре","Drag to a day on the calendar"):localized("За пределами календаря · отмена","Outside calendar · cancel");
        }else{
          const delta=Math.round((x-a-origin)/step);
          if(i!==index||mode==='move'&&lastDelta!==delta){
            highlight(i);lastDelta=delta;
            const [start,due]=ganttSpan(t,mode,days[i],delta);
            requested=due;
            try{
              next=ganttDates(db,t,start,due,today);
              if(preview)position(preview,next);
              const dates=captionDates(next,v=>dateLabel(v,false));
              const note=(due!==next.due?localized(" · по графику"," · on schedule"):'')+(t.repeat&&!t.due&&due?localized(" · запустить повтор"," · start recurrence"):'');
              const name=t.title.length>50?t.title.slice(0,50)+'…':t.title;
              tip.textContent=(assigning?name+' · ':'')+dates+note;
            }catch(err){
              next=null;
              if(preview)preview.hidden=true;
              tip.textContent=err.message;
            }
          }
          // У края видимой области прокручиваем календарь, даже если рука остановилась.
          const vx=x<left+24?-8:x>right-24?8:0;
          if(vx&&(vx<0?scroll.scrollLeft>0:scroll.scrollLeft+scroll.clientWidth<scroll.scrollWidth-1)){
            frame=win.requestAnimationFrame(()=>{
              const before=scroll.scrollLeft;scroll.scrollLeft+=vx;
              if(scroll.scrollLeft!==before)move(x,y);
            });
          }
        }
        tip.classList.toggle('is-invalid',!next);
        const wrap=body.getBoundingClientRect();
        tip.style.left=Math.max(0,Math.min(x-wrap.left-tip.offsetWidth/2,wrap.width-tip.offsetWidth))+'px';
        const above=y-wrap.top-tip.offsetHeight-18;
        tip.style.top=Math.max(0,Math.min(above<0?y-wrap.top+20:above,wrap.height-tip.offsetHeight))+'px';
      }
      return {move,finish(commit){
        if(frame!=null)win.cancelAnimationFrame(frame);
        highlight(-1);preview?.remove();tip.remove();
        root.classList.remove('is-gt-drag');handle.classList.remove('is-gt-source');
        if(commit)save(t,next,requested);
      }};
    });
  }
  function row(p,t,plot){
    const b=find(db.boards,t.board),lane=find(b.lanes,t.lane);
    const open=()=>editTask(view.plugin,view,b,t);
    const progress=t.steps?.length?stepCount(t.steps):'';
    const date=plot?captionDates(t):t.repeat?localized("Повтор на паузе","Recurrence paused"):lane.name;
    const detail=[b.name,lane.name,progress,plot&&date].filter(Boolean).join(' · ')+'\n'+peopleText(t);
    const r=div(p,'bb-gt-row'+(plot?' bb-gt-grid':'')+(lane.done?' bb-gt-done':''));
    r.dataset.id=t.id;
    tint(r,t.color||lane.color||'#8292a9');
    const label=button(r,'',open,'bb-gt-task','',t.title+'\n'+detail+(plot?'':localized("\nПеретащите на день, чтобы назначить срок","\nDrag to a day to set a due date")));
    if(!plot)icon(label,'grip-vertical');
    span(label,'bb-gt-dot');
    const text=span(label,'bb-gt-text');
    span(text,'bb-gt-title',t.title);
    const info=span(text,'bb-gt-info');
    span(info,plot?dueTone(t.due,lane.done):'',date);
    const extra=[progress,[t.createdBy,t.assignee].filter(Boolean).join(' → '),view.mode!=='board'&&b.name].filter(Boolean).join(' · ');
    if(extra)span(info,'',' · '+extra);
    if(lane.done)icon(label,'check',localized("Завершено","Completed"));
    if(!plot){
      label.onpointerdown=e=>gesture(t,label,e,'assign');
      tool(r,'calendar-plus',(t.repeat?localized("Задать первую дату повтора","Set first occurrence"):localized("Назначить срок","Set due date"))+' · '+t.title,e=>{
        when(e.currentTarget,'',value=>{
          if(!value)return;
          try{save(t,ganttDates(db,t,'',value,today),value)}
          catch(err){new Notice(fileMessage(err))}
        });
      });
      return;
    }
    if(t.id===jump?.id){target=r;r.classList.add('bb-gt-found')}
    const range=spansDays(t);
    const help=range?localized("Тяните за край, чтобы изменить даты, за середину, чтобы перенести период","Drag an edge to adjust the dates or the middle to move the entire range"):
      localized("Тяните метку влево или вправо, чтобы задать период. За точки под меткой можно перенести дату.","Drag the marker left or right to set a date range. Drag the dots below it to move the date.");
    const m=button(r,'',open,'bb-gt-mark','',t.title+'\n'+detail+'\n'+help);
    m.tabIndex=-1;
    position(m,t);
    if(range){
      if(t.start>=first)hint(span(m,'bb-gt-edge bb-gt-left'),localized("Изменить начало","Change start date"));
      if(day(t.due)<=last)hint(span(m,'bb-gt-edge bb-gt-right'),localized("Изменить срок","Change due date"));
    }else{
      hint(span(m,'bb-gt-grip'),localized("Перенести дату без растягивания","Move date without resizing"));
    }
    m.onpointerdown=e=>{
      const c=e.target.classList;
      const mode=c.contains('bb-gt-left')?'left':c.contains('bb-gt-right')?'right':
        range||c.contains('bb-gt-grip')?'move':'stretch';
      gesture(t,m,e,mode);
    };
  }
  for(const task of dated)row(sheet,task,true);
  if(!dated.length)div(sheet,'bb-gt-empty',localized("На этот месяц задач нет","No tasks this month"));
  const queue=el(body,'aside','bb-gt-queue');queue.dataset.scroll='gt-queue';
  const qhead=div(queue,'bb-flex bb-gt-qhead',localized("Перетащите на день","Drag to a day"));
  div(qhead,'bb-spacer');
  tool(qhead,'x',localized("Закрыть список","Close list"),()=>{showList(false);toggleList.focus()});
  function showList(show,initial=false){
    if(!undated.length){queue.hidden=true;toggleList.setAttribute('aria-expanded','false');return}
    view.gtUndated=!!show;
    queue.hidden=!view.gtUndated;
    toggleList.setAttribute('aria-expanded',String(view.gtUndated));
    if(view.gtUndated&&queue.children.length===1)for(const task of undated)row(queue,task,false);
    if(!initial&&!view.gtUndated&&!placed)place();
  }
  showList(view.gtUndated??true,true);
  const legend=div(root,'bb-flex bb-gt-legend');
  for(const [kind,text] of [['start',localized("Начало","Start date")],['period',localized("Период","Date range")],['due',localized("Срок","Due date")]]){
    const key=span(legend,'bb-flex bb-gt-key');
    span(key,'bb-gt-'+kind);key.append(text);
  }
  if(hasOff){
    const samples=span(legend,'bb-gt-key bb-gt-day-samples');
    // Отсчёт от первого рабочего дня сохраняет соседство воскресенья и понедельника.
    const firstWork=Math.min(...calendar.weekdays);
    const off=weekNames.map((_,i)=>(firstWork+i-1)%7+1).filter(n=>!calendar.weekdays.includes(n));
    span(samples,'bb-gt-workday',localized("Рабочий день","Workday"));
    span(samples,'bb-gt-off',localized("Выходной · ","Day off · ")+off.map(n=>weekNames[n-1]).join(', '));
  }
  if(hasVacation){
    const key=span(legend,'bb-flex bb-gt-key');
    span(key,'bb-gt-away');key.append(localized("Отпуск","Vacation"));
  }
  div(legend,'bb-spacer');
  const help=span(legend,'bb-flex bb-gt-help',localized("Потяните метку или край полосы, чтобы задать период.","Drag the marker or the edge of the bar to set a date range."));
  span(help,'bb-gt-grip');help.append(localized("Перенос даты","Move date"));
  // На узком экране сразу виден нужный день, при обновлении сохраняем место.
  const saved=view.gtPosition;
  const focusDate=jump?.date||(within(today)?today:days[0]);
  const focus=headers[days.indexOf(focusDate)];
  let placed=false;
  const place=()=>{
    if(placed||!scroll.clientWidth)return;
    placed=true;
    if(!jump&&saved?.month===month){
      scroll.scrollLeft=saved.x;scroll.scrollTop=saved.y;
    }else if(focus){
      scroll.scrollLeft=focus.offsetLeft+(focus.offsetWidth-scroll.clientWidth-corner.offsetWidth)/2;
      if(target)scroll.scrollTop=target.offsetTop-(scroll.clientHeight+head.offsetHeight-target.offsetHeight)/2;
    }
  };
  scroll.onscroll=()=>{if(root.isConnected)view.gtPosition={month,x:scroll.scrollLeft,y:scroll.scrollTop}};
  place();
  if(!placed)root.ownerDocument.defaultView?.requestAnimationFrame(place);
}

// Считаем даты на отдельной карточке. Ни наведение, ни отмена не затрагивают
// историю и расписание. За одни и те же даты отвечает и предпросмотр, и запись.
function ganttDates(db,t,start,due,today){
  if(start===(t.start||'')&&due===t.due)return t;
  assert((!start||isDay(start))&&validDate(due)&&(!start||!due||start<=due),localized("Проверьте границы периода.","Check the date range."));
  const next={...t};
  delete next.start;
  reschedule(next,due);
  if(start)next.start=start;
  if(!t.due&&t.start&&start!==t.start&&t.alarm){
    next.alarm=plus(day(t.alarm),daysBetween(t.start,start))+t.alarm.slice(10);
    delete next.notified;
  }
  if(t.repeat&&due){
    assert(day(due)>=today,localized("Для повтора выберите сегодня или будущий день.","Choose today or a future date for a recurring task."));
    advance({tasks:[next],boards:db.boards,calendar:db.calendar},today);
  }
  assert(validDate(next.alarm),localized("Напоминание выходит за границы календаря.","Reminder outside the calendar range."));
  return next;
}

function ganttSpan(t,mode,date,delta){
  const start=t.start||'',finish=day(t.due),time=t.due.slice(10);
  if(mode==='assign')return ['',date];
  if(mode==='move')return [start&&plus(start,delta),finish&&plus(finish,delta)+time];
  // У одиночной метки исходный день остаётся закреплённым с любой стороны.
  const fixed=mode==='left'?finish:mode==='right'?start:start||finish;
  if(mode==='stretch'&&date===fixed)return [start,t.due];
  return date<fixed?[date,fixed+time]:[fixed,date+time];
}


const layouts=[['kanban',localized("Канбан","Kanban"),'columns-3'],['gantt',localized("Гант","Gantt"),'gantt-chart'],['list',localized("Список","List"),'list']];
const parameters=[['priority',localized("По приоритету","By priority"),'flag'],['createdBy',localized("По постановщику","By requester"),'user'],['assignee',localized("По исполнителю","By assignee"),'user-check'],['tags',localized("По тегам","By tag"),'tags']];
const prefKey='doski-ui-2';

class BoardView extends ItemView {
  constructor(leaf,plugin){
    super(leaf);this.plugin=plugin;
    const prefs=plugin.app.loadLocalStorage?.(prefKey)||{};
    this.home=prefs.home||null;
    const page=this.home||{};
    this.mode=['board','day'].includes(page.mode)?page.mode:'all';
    this.boardId=page.board||prefs.board;
    this.layout=layouts.some(([key])=>key===page.layout)?page.layout:'kanban';
    this.by=page.by==='dates'||parameters.some(([key])=>key===page.by)?page.by:'status';
    this.dateField=page.dateField==='start'?'start':'due';
    this.orders=prefs.orders||{};
    this.visibility=prefs.visibility||{};
    this.mine=false;
    this.railHidden=!!prefs.railHidden;this.boardQuery='';this.expandedSteps=new Set();
    this.compact=!!prefs.compact;this.openNotes=new Set();this.folds=new Map();this.drafts=new Map();
    this.showImages=prefs.showImages!==false;
    this.clearFilter(false);
  }
  get draftKey(){return this.mode==='board'?'board:'+this.boardId:this.mode==='day'?'day':this.by==='dates'?'dates:'+this.dateField:this.by}
  get draft(){return this.drafts.get(this.draftKey)}
  get options(){return this.visibility[this.draftKey]??={}}
  get fold(){return !!this.options.hide}
  set fold(value){this.options.hide=value}
  get emptyLast(){return !!this.options.last}
  get page(){
    const page={mode:this.mode,layout:this.layout};
    if(this.mode==='board')page.board=this.boardId;
    if(this.mode==='all'){
      page.by=this.by;
      if(this.by==='dates')page.dateField=this.dateField;
    }
    return page;
  }
  getViewType(){return TYPE}
  getDisplayText(){return localized("Задачи","Tasks")}
  getIcon(){return 'columns-3'}
  savePrefs(){
    this.plugin.app.saveLocalStorage?.(prefKey,{home:this.home,board:this.boardId,orders:this.orders,
      visibility:this.visibility,compact:this.compact,showImages:this.showImages,railHidden:this.railHidden});
  }
  async onOpen(){
    this.contentEl.classList.add('bb-root');this.draw(true);
    const Observer=this.contentEl.ownerDocument.defaultView.ResizeObserver;
    if(Observer){
      this.railObserver=new Observer(()=>this.syncRail());
      this.railObserver.observe(this.contentEl);
    }
  }
  async onClose(){
    this.railObserver?.disconnect();this.cancelGesture?.();
    dismiss(this.contentEl);this.contentEl.replaceChildren();
  }
  act(fn){try{this.plugin.change(fn)}catch(e){new Notice(fileMessage(e))}}
  unmark(){
    for(const n of this.contentEl.querySelectorAll('.is-target,.is-before,.is-after,.bb-receiving'))
      n.classList.remove('is-target','is-before','is-after','bb-receiving');
  }
  update(t,fn){
    this.act(db=>{ensureCurrent(db,t);fn(find(db.tasks,t.id),db)});
  }
  choose(id){this.boardId=id;this.switchTo('board')}
  switchTo(mode,by='status'){
    this.railOverlay=false;
    this.mode=mode;this.by=by;this.dateField='due';this.gtUndated=true;
    this.layout='kanban';
    this.clearFilter();this.savePrefs();this.draw(true);
  }
  clearFilter(clearMine=true){
    this.filter=null;this.query='';this.tag='';this.author='';this.assignee=null;
    if(clearMine)this.mine=false;
  }
  get authorFilter(){return this.mine?this.plugin.profile:this.author}
  get filtering(){return this.filter!==null||this.query||this.tag||this.authorFilter||this.assignee!==null}
  filteredTasks(db){
    const author=norm(this.authorFilter),assignee=this.assignee===null?null:norm(this.assignee);
    const tokens=norm(this.query).split(/\s+/).filter(Boolean);
    return db.tasks.filter(t=>{
      if(this.mode!=='board'&&t.repeat&&isDone(db,t))return false;
      if(this.mode==='board'&&t.board!==this.boardId||author&&norm(t.createdBy)!==author||
          assignee!==null&&norm(t.assignee||'')!==assignee||
          this.filter!==null&&t.priority!==this.filter||this.tag&&!t.tags.includes(this.tag))return false;
      if(!tokens.length)return true;
      const text=norm([t.title,t.note,t.createdBy,t.assignee,...(t.steps||[]).map(s=>s.title),...t.tags.map(s=>'#'+s),...t.files,...(t.comments||[]).map(c=>c.text)].join(' '));
      return tokens.every(k=>text.includes(k));
    });
  }
  get activeBoard(){
    const boards=this.plugin.store.db.boards;
    if(this.mode==='board')return find(boards,this.boardId)||boards[0];
    return find(boards,this.draft?.task.board)||
      (this.by==='status'&&this.mode==='all'&&find(boards,this.boardId))||
      boards.find(b=>['основная','main'].includes(norm(b.name)))||boards[0];
  }
  newTask(group){
    let b=this.activeBoard;
    if(group?.by==='status'&&!group.boards.has(b?.id))b=find(this.plugin.store.db.boards,group.boards.keys().next().value);
    if(!b)return;
    const prior=this.draft;
    const t=prior?.task||blank(b,this.plugin.profile);
    if(!prior){
      if(this.filter!==null)t.priority=this.filter;
      if(this.tag)t.tags=[this.tag];
      if(this.assignee)t.assignee=this.assignee;
      this.drafts.set(this.draftKey,{task:t,edits:{},base:this.plugin.store.db.tagColors});
    }
    if(this.mode==='board'&&group)t.lane=group.id;
    if(this.mode==='day'&&!prior)t.due=day(clock());
    if(this.mode==='all'&&group){
      this.draft.column=group.id;
      if(group.by==='status'){t.board=b.id;t.lane=group.boards.get(b.id)}
      else if(group.by){
        if(find(b.lanes,t.lane)?.done)t.lane=active(b).id;
        if(group.by==='createdBy')t.createdBy=group.value;
        else if(group.by==='priority')t.priority=group.value;
        else if(group.by==='assignee')setAssignee(t,group.value);
        else if(group.by==='tags'){
          if(!group.value)t.tags=[];
          else if(!t.tags.includes(group.value))t.tags.push(group.value);
        }
      }else{
        if(group.done)t.lane=completed(b).id;
        else {t.lane=active(b).id;dateDrop(t,group)}
      }
    }
    this.draw();
    const box=this.contentEl.querySelector('.bb-quick-input');
    box?.scrollIntoView({block:'nearest',inline:'nearest'});box?.focus();
    if(box)box.setSelectionRange(box.value.length,box.value.length);
  }
  saved(t,id,q,isNew){
    if(q&&q===this.draft)this.drafts.delete(this.draftKey);
    if(this.mode==='board'&&this.boardId!==t.board)this.boardId=t.board;
    if(isNew)this.clearFilter(false);
    this.latest=id;this.savePrefs();this.plugin.afterChange();
    const node=[...this.contentEl.querySelectorAll('[data-id]')].find(n=>n.dataset.id===id);
    if(isNew&&node)node.scrollIntoView({block:'nearest',inline:'nearest'});
    if(isNew&&!node)new Notice(localized("Сохранено · ","Saved · ")+(t.due?shortDate(t.due):localized("Без срока","No due date")));
    this.latest='';
  }
  boardMenu(a){
    const p=this.plugin,db=p.store.db;
    pop(a,localized("Доски","Boards"),(box,close)=>{
      caption(box,localized("Доски","Boards"));
      for(const b of db.boards){
        const row=div(box,'bb-flex');
        const item=menuItem(row,b.name,'columns-3',()=>{close();this.choose(b.id)},this.mode==='board'&&b.id===this.boardId,b.color);
        span(item,'bb-count',db.tasks.filter(t=>t.board===b.id&&!isDone(db,t)).length);
        tool(row,'settings-2',localized("Настроить «","Edit “")+b.name+localized("»","”"),()=>{close();structure(p,this,b)});
      }
      sep(box);menuItem(box,localized("Создать доску","Create board"),'plus',()=>{close();structure(p,this)});
    },290);
  }
  sidebar(root,db){
    const p=this.plugin,shade=div(root,'bb-rail-shade'),slot=div(root,'bb-rail-slot'),nav=el(slot,'nav','bb-rail');
    shade.setAttribute('aria-hidden','true');
    shade.onclick=()=>this.setRail(false);
    nav.onkeydown=e=>{
      if(e.key==='Escape'&&!e.defaultPrevented){
        e.preventDefault();e.stopPropagation();this.setRail(false);
      }
    };
    nav.setAttribute('aria-label',localized("Разделы и доски","Views and boards"));nav.dataset.scroll='rail';
    const brand=div(nav,'bb-brand');
    icon(brand,'columns-3').className='bb-logo';span(brand,'',localized("Задачи","Tasks"));
    div(brand,'bb-spacer');
    tool(brand,'panel-left-close',localized("Свернуть панель","Collapse sidebar"),()=>this.setRail(false));
    const search=div(nav,'bb-rail-search');icon(search,'search');
    const field=input(search,'',this.boardQuery,'search');
    field.placeholder=localized("Поиск досок","Search boards");hint(field,localized("Поиск досок","Search boards"));
    const links=div(nav,'bb-nav-links');
    const link=(title,symbol,fn,active)=>pressed(button(links,title,fn,'bb-nav-link',symbol),active);
    const overview=this.mode==='all';
    link(localized("Все задачи","All tasks"),'panels-top-left',()=>this.switchTo('all'),overview&&this.by==='status');
    link(localized("По срокам","By date"),'calendar-days',()=>this.switchTo('all','dates'),overview&&this.by==='dates');
    link(localized("По параметрам","By field"),'list-filter',()=>this.switchTo('all','priority'),overview&&!['status','dates'].includes(this.by));
    button(links,localized("История","History"),()=>new History(this).open(),'bb-nav-link','history');
    const heading=div(nav,'bb-rail-title');
    span(heading,'',localized("Мои доски","My boards"));div(heading,'bb-spacer');
    tool(heading,'plus',localized("Создать доску","Create board"),()=>structure(p,this));
    const list=div(nav,'bb-projects');
    const paint=()=>{
      list.replaceChildren();
      for(const b of db.boards.filter(x=>norm(x.name).includes(norm(field.value)))){
        const row=div(list,'bb-project');
        row.dataset.board=b.id;
        const item=pressed(button(row,'',()=>{this.boardQuery='';this.choose(b.id)},'bb-nav-link','',b.name),this.mode==='board'&&b.id===this.boardId);
        const initial=span(item,'bb-initial',Array.from(b.name)[0].toUpperCase());
        if(b.color)tint(initial,b.color);
        span(item,'bb-project-name',b.name);
        span(item,'bb-nav-count',db.tasks.filter(t=>t.board===b.id&&!isDone(db,t)).length);
        tool(row,'ellipsis',localized("Настроить «","Edit “")+b.name+localized("»","”"),()=>structure(p,this,b));
      }
      if(!list.children.length)div(list,'bb-hint',field.value?localized("Досок не найдено","No boards found"):localized("Пока нет досок","No boards yet"));
    }
    field.oninput=()=>{this.boardQuery=field.value;paint()};
    field.onkeydown=e=>{
      if(e.key==='Escape'&&field.value){e.preventDefault();e.stopPropagation();field.value='';field.oninput()}
      if(e.key==='Enter')list.querySelector('.bb-nav-link')?.click();
    };
    paint();
    div(nav,'bb-spacer');
    button(nav,localized("Файл и подсказки","File and tips"),()=>storageInfo(p),'bb-nav-link bb-nav-help','circle-help');
  }
  // В Obsidian имя navigation занято логическим полем View.
  syncRail(){
    const root=this.contentEl,slot=root.querySelector('.bb-rail-slot');
    if(!slot)return;
    const small=root.clientWidth<=960;
    if(!small)this.railOverlay=false;
    const visible=small?!!this.railOverlay:!this.railHidden;
    const losingFocus=!visible&&slot.contains(root.ownerDocument.activeElement);
    root.classList.toggle('bb-overlay',small);
    root.classList.toggle('bb-collapsed',!visible);
    slot.inert=!visible;
    root.querySelector('.bb-work').inert=small&&visible;
    root.querySelector('.bb-show-nav').setAttribute('aria-expanded',String(visible));
    if(losingFocus)root.querySelector('.bb-show-nav').focus({preventScroll:true});
  }
  setRail(show){
    const root=this.contentEl;
    if(root.clientWidth<=960)this.railOverlay=show;
    else {this.railHidden=!show;this.savePrefs()}
    this.syncRail();
    root.querySelector(show?'.bb-rail-search input':'.bb-show-nav')?.focus({preventScroll:true});
  }
  filters(a){
    const db=this.plugin.store.db;
    pop(a,localized("Фильтры","Filters"),(box,close)=>{
      const apply=fn=>{close();fn();this.savePrefs();this.draw(true)};
      const role=(title,symbol,current,choices,set)=>{
        const label=current===null?localized("Все","All"):current||localized("Без исполнителя","Unassigned");
        const btn=menuItem(box,title+' · '+label,symbol,()=>{
          close();
          chooseOne(a,title,[[null,localized("Все","All")],...choices.map(n=>[n,n||localized("Без исполнителя","Unassigned"),null,n?personIcon(n):'user-minus'])],current,
            value=>apply(()=>set(value)));
        },current!==null);
        if(current===null)icon(btn,'chevron-right');
      };
      const me=this.plugin.profile;
      role(localized("Постановщик","Requester"),'user',this.authorFilter||null,knownPeople([me,...db.tasks.map(t=>t.createdBy)]),name=>{
        this.mine=name===me;this.author=this.mine?'':name||'';
      });
      role(localized("Исполнитель","Assignee"),'user-check',this.assignee,['',...knownPeople([me,...db.tasks.map(t=>t.assignee)])],name=>this.assignee=name);
      sep(box);caption(box,localized("Приоритет","Priority"));
      for(const n of [1,2,3,0]){
        const btn=menuItem(box,priorities[n],n?'flag':'minus',()=>apply(()=>this.filter=this.filter===n?null:n),this.filter===n);
        btn.classList.add('is-p'+n);
      }
      const tags=allTags(db);
      if(tags.length){
        sep(box);caption(box,localized("Теги","Tags"));
        const list=div(box,'bb-chips');
        for(const name of tags)pressed(tagChip(list,name,tagColor(db,name),()=>apply(()=>this.tag=this.tag===name?'':name)),this.tag===name);
      }
      if(this.filtering){sep(box);menuItem(box,localized("Сбросить фильтры","Reset filters"),'x',()=>apply(()=>this.clearFilter()))}
    },272);
  }
  more(a){
    const p=this.plugin;
    pop(a,localized("Параметры","Settings"),(box,close)=>{
      caption(box,localized("Доски · ","Boards · ")+(p.manifest?.version||'2.7.1'));
      const option=(s,id,fn,check)=>menuItem(box,s,id,()=>{close();fn()},check);
      option(localized("Мой день","My day"),'sun',()=>this.switchTo('day'));
      option(localized("Мой профиль · ","My profile · ")+p.profile,'user',()=>profileDialog(p));
      option(localized("Люди и теги","People and tags"),'users',()=>directoryDialog(p));
      option(localized("Расписание и отпуск","Schedule and vacation"),'calendar-days',()=>scheduleDialog(p));
      option(localized("История","History"),'history',()=>new History(this).open());
      const autosave=option(localized("Сохранять при закрытии","Autosave on close"),'save',()=>{
        p.app.saveLocalStorage(TYPE+'-autosave',!p.autoSave);
        p.autoSave=!p.autoSave;
      },p.autoSave);
      autosave.setAttribute('role','menuitemcheckbox');
      autosave.setAttribute('aria-checked',String(p.autoSave));
      option(localized("Компактные карточки","Compact cards"),'list',()=>{this.compact=!this.compact;this.savePrefs();this.draw()},this.compact);
      const images=option(localized("Показывать изображения на карточках","Show images on cards"),'image',()=>{
        this.showImages=!this.showImages;this.savePrefs();this.draw();
      },this.showImages);
      images.setAttribute('role','menuitemcheckbox');
      images.setAttribute('aria-checked',String(this.showImages));
      if(this.mode==='board'&&this.activeBoard){
        option(localized("Настроить доску","Board settings"),'settings-2',()=>structure(p,this,this.activeBoard));
        option(localized("Добавить колонку","Add column"),'list-plus',()=>structure(p,this,this.activeBoard,null,true));
      }
      sep(box);
      option(localized("Файл досок и подсказки","Boards file and tips"),'file-json',()=>storageInfo(p));
    },284);
  }
  grouping(work){
    const row=div(work,'bb-grouping');
    const control=label=>{
      const group=div(row,'bb-switch');
      group.setAttribute('role','group');group.setAttribute('aria-label',label);
      return group;
    };
    const dates=this.by==='dates';
    const choice=control(dates?localized("Дата группировки","Group by date"):localized("Параметр группировки","Group by field"));
    const options=dates?[['due',localized("По сроку","By due date"),'calendar-check'],['start',localized("По дате начала","By start date"),'calendar-days']]:parameters;
    const field=dates?'dateField':'by';
    for(const [key,label,symbol] of options){
      const btn=pressed(button(choice,label,()=>{
        if(this[field]===key)return;
        this[field]=key;this.draw(true);
        this.contentEl.querySelector('[data-grouping="'+key+'"]')?.focus({preventScroll:true});
      },'bb-tab',symbol),this[field]===key);
      btn.dataset.grouping=key;
    }
    if(dates)button(row,localized("Добавить колонку","Add column"),()=>periodDialog(this),'bb-minor bb-add-period','plus',localized("Создать колонку по дате","Create date column"));
  }
  draw(reset=false){
    this.cancelGesture?.();
    const p=this.plugin,db=p.store.db,root=this.contentEl,doc=root.ownerDocument;
    const prior=doc.activeElement,searching=prior===this.search&&!!prior;
    const composing=!!prior&&root.contains(prior)&&prior.classList.contains('bb-quick-input');
    if(this.mode==='board'&&p.store.raw&&!p.error&&!find(db.boards,this.boardId)){
      this.mode='all';this.by='status';this.layout='kanban';
      if(this.home?.mode==='board'&&!find(db.boards,this.home.board)){this.home=null;this.savePrefs()}
    }
    const b=this.activeBoard;
    const positions=new Map(),offsets=new Map();
    const movingLanes=this.landing?.kind==='lane';
    const movable=movingLanes?'.bb-grid .bb-lane':this.layout==='gantt'?'.bb-gt-sheet .bb-gt-row':'.bb-card';
    const motionId=n=>movingLanes?n.dataset.lane:this.mode==='all'&&this.by==='tags'&&n.classList.contains('bb-card')?
      JSON.stringify([n.closest('.bb-lane')?.dataset.lane,n.dataset.id]):n.dataset.id;
    if(!reset){
      for(const e of root.querySelectorAll('[data-scroll]'))offsets.set(e.dataset.scroll,[e.scrollLeft,e.scrollTop]);
      for(const e of root.querySelectorAll(movable))positions.set(motionId(e),e.getBoundingClientRect());
    }
    dismiss(root);root.replaceChildren();
    root.classList.toggle('bb-compact',this.compact);
    if(!p.store.raw){
      if(p.error)div(root,'bb-error',p.error);
      if(!fs.existsSync(p.store.file))button(root,localized("Создать файл досок","Create boards file"),()=>createFile(p),'bb-primary','plus');
      return;
    }
    this.sidebar(root,db);
    const work=div(root,'bb-work');
    if(p.error)div(work,'bb-error',p.error);
    const title=this.mode==='board'?b?.name||localized("Доски","Boards"):this.mode==='day'?localized("Мой день","My day"):
      this.by==='status'?localized("Все задачи","All tasks"):this.by==='dates'?localized("По срокам","By date"):localized("По параметрам","By field");
    const sub=div(work,'bb-sub');
    tool(sub,'panel-left',localized("Разделы и доски","Views and boards"),()=>this.setRail(true)).classList.add('bb-show-nav');
    this.syncRail();
    span(sub,'bb-crumb',title);
    div(sub,'bb-spacer');
    if(this.mode!=='day'&&this.layout!=='gantt'){
      const toggle=button(sub,this.fold?localized("Показать пустые","Show empty"):localized("Скрыть пустые","Hide empty"),()=>{this.fold=!this.fold;this.savePrefs();this.draw()},'bb-minor bb-fold',this.fold?'unfold-horizontal':'fold-horizontal');
      toggle.hidden=true;
      if(!this.fold)pressed(button(sub,localized("Пустые в конец","Empty last"),()=>{
        this.options.last=!this.emptyLast;this.savePrefs();this.draw();
      },'bb-minor bb-empty-last',this.emptyLast?'check-square':'square',localized("Пустые колонки в конец","Move empty columns to the end")),this.emptyLast);

    }
    const pinned=same(this.page,this.home);
    pressed(tool(sub,'star',pinned?localized("Снять стартовую страницу","Clear startup page"):localized("Открывать эту страницу при запуске","Open this page at startup"),()=>{
      this.home=pinned?null:this.page;
      for(const view of p.openViews){view.home=this.home;view.draw()}
      this.savePrefs();
      new Notice(pinned?localized("При запуске откроются «Все задачи»","All tasks will open at startup"):localized("Стартовая страница · ","Startup page · ")+title);
    }),pinned).classList.add('bb-home');
    tool(sub,'history',localized("История","History"),()=>new History(this).open());
    tool(sub,'settings',localized("Параметры","Settings"),e=>this.more(e.currentTarget));
    const top=div(work,'bb-top'),id=div(top,'bb-identity');
    const tasks=this.filteredTasks(db);
    const sel=newButton(id,'','',a=>this.boardMenu(a),'bb-board-select',localized("Сменить доску","Switch board"));
    if(this.mode==='board'&&b?.color)band(sel,b.color);
    span(sel,'bb-heading',title);
    if(this.mode!=='day')span(sel,'bb-count',tasks.filter(t=>!isDone(db,t)).length);
    icon(sel,'chevron-down');
    if(this.mode==='day'){
      span(id,'bb-today-date',new Intl.DateTimeFormat(localized('ru-RU','en-GB'),{weekday:'short',day:'numeric',month:'long'}).format(new Date()));
      tool(id,'circle-help',localized("Что попадает в мой день","What appears in My day"),e=>pop(e.currentTarget,localized("Мой день","My day"),(box,close)=>{
        caption(box,localized("Как собирается день","How My day works"));
        div(box,'bb-hint',localized("На сегодня · задачи со сроком сегодня, активные периоды и выбранные вручную.","Today · Tasks due today, active date ranges and tasks you add manually."));
        div(box,'bb-hint',localized("Можно начать · наступила дата начала, но срока нет. Солнце добавляет задачу в план до конца дня.","Ready to start · The start date has arrived and no due date is set. Click the sun to add a task to your plan until the day ends."));
        div(box,'bb-hint',localized("Просрочено · срок прошёл. Пропуски повторов хранятся по датам в истории.","Overdue · The due date has passed. Missed recurring tasks are recorded by date in history."));
        sep(box);menuItem(box,localized("Расписание и отпуск","Schedule and vacation"),'calendar-days',()=>{close();scheduleDialog(p)});
      },315)).classList.add('bb-day-help');
    }else{
      const sw=div(top,'bb-switch');
      for(const [layout,label,symbol] of layouts){
        const btn=button(sw,label,()=>{this.layout=layout;this.savePrefs();this.draw(true)},'bb-tab',symbol);
        pressed(btn,this.layout===layout);
      }
    }
    div(top,'bb-spacer');
    const actions=div(top,'bb-actions-small');
    if(this.mode==='board'&&b&&db.tasks.some(t=>t.board===b.id&&t.repeat))
      button(actions,localized("Выполнения","Completions"),()=>new History(this,true).open(),'bb-minor','history');
    const search=div(actions,'bb-search');icon(search,'search');
    this.search=input(search,'',this.query,'search');this.search.placeholder=localized("Поиск","Search");hint(this.search,localized("Найти задачу, этап, текст, тег, постановщика или исполнителя","Find a task, step, text, tag, requester or assignee"));
    this.search.oninput=()=>{this.query=this.search.value;this.draw(true)};
    this.search.onkeydown=e=>{if(e.key==='Escape'&&this.query){e.preventDefault();this.query='';this.draw(true)}};
    const filter=newButton(actions,localized("Фильтр","Filter"),'list-filter',a=>this.filters(a),'bb-filter',localized("Фильтры","Filters"));
    pressed(filter,this.filtering);
    const add=div(actions,'bb-create-group');
    button(add,localized("Задача","Task"),()=>this.newTask(),'bb-primary bb-create','circle-plus',localized("Добавить задачу","Add task")).disabled=!b;
    button(add,'',()=>{
      if(this.draft){editTask(p,this,b,null,this.draft);return}
      const t=blank(b,p.profile);
      if(this.mode==='day')t.due=day(clock());
      if(this.filter!==null)t.priority=this.filter;
      if(this.tag)t.tags=[this.tag];
      if(this.assignee)t.assignee=this.assignee;
      editTask(p,this,b,null,{task:t,edits:{},base:db.tagColors});
    },'bb-primary bb-create-full','chevron-down',localized("Создать задачу с этапами","Create task with steps")).disabled=!b;
    if(this.mode==='all'&&this.by!=='status'&&this.layout!=='gantt')this.grouping(work);
    if(this.filtering){
      const tags=div(work,'bb-applied');
      if(this.authorFilter)span(tags,'',localized("Постановщик · ","Requested by · ")+this.authorFilter);
      if(this.assignee!==null)span(tags,'',this.assignee?localized("Исполнитель · ","Assigned to · ")+this.assignee:localized("Без исполнителя","Unassigned"));
      if(this.filter!==null)span(tags,'',priorities[this.filter]);
      if(this.tag)span(tags,'','#'+this.tag);
      button(tags,localized("Сбросить","Reset"),()=>{this.clearFilter();this.savePrefs();this.draw(true)},'bb-minor','x');
    }
    const area=div(work,'bb-content');
    if(reset&&!searching)area.classList.add('bb-arrive');
    if(!tasks.length&&this.filtering)div(area,'bb-empty-line',localized("Нет задач по выбранным условиям","No tasks match these filters"));
    if(this.mode==='day')this.dayView(area,db,tasks);
    else if(this.layout==='gantt'){
      if(this.draft)quickBox(area,this,b,this.draft);
      timeline(area,this,db,tasks);
    }
    else if(b)this.kanban(area,db,b,tasks);
    else button(area,localized("Создать доску","Create board"),()=>structure(p,this),'bb-primary','plus');
    for(const e of root.querySelectorAll('[data-scroll]')){
      const xy=offsets.get(e.dataset.scroll);
      if(xy){e.scrollLeft=xy[0];e.scrollTop=xy[1]}
    }
    const target=searching?this.search:composing?root.querySelector('.bb-quick-input'):null;
    if(target){target.focus({preventScroll:true});target.setSelectionRange(prior.selectionStart,prior.selectionEnd)}
    if(!reset&&!reducedMotion(doc.defaultView)){
      for(const el of root.querySelectorAll(movable)){
        const id=motionId(el),prev=positions.get(id);
        if(this.landing&&(movingLanes?id:el.dataset.id)===this.landing.id)continue;
        if(!prev)continue;
        const rect=el.getBoundingClientRect(),dx=prev.left-rect.left,dy=prev.top-rect.top;
        if(Math.abs(dx)+Math.abs(dy)>2&&Math.abs(dx)<doc.defaultView.innerWidth)
          el.animate?.([{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'translate(0,0)'}],{duration:215,easing:glide});
      }
    }
  }


  dayView(area,db,tasks){
    const now=clock(),today=day(now),cal=db.calendar||defaultCalendar();
    const groups={};for(const t of tasks)(groups[dayGroup(db,t,now)]??=[]).push(t);
    const rows=k=>groups[k]||[];
    const ids=new Set(tasks.map(t=>t.id));
    const logs=(db.missed||[]).filter(x=>(!this.filtering||ids.has(x.id))&&missedDates(db,x,true).length);
    const dayPanel=div(area,'bb-day');dayPanel.dataset.scroll='day';
    const live=div(dayPanel,'bb-live');
    const open=rows('today').length+rows('late').length,done=rows('done').length;
    const hero=div(live,'bb-day-progress');
    const progress=div(hero,'bb-flex');
    const away=holiday(cal,today),off=!cal.weekdays.includes(new Date(today).getUTCDay()||7);
    icon(progress,away?'tree-palm':off?'coffee':'circle-check');
    span(progress,'',away?localized("Отпуск","Vacation"):off?localized("Выходной","Day off"):localized("Сегодня","Today"));
    div(progress,'bb-spacer');
    if(open+done){
      span(progress,'bb-tally',localized("Выполнено ","Completed ")+done+localized(" из "," of ")+(open+done));
      const meter=div(hero,'bb-meter');
      div(meter,'').style.width=(100*done/(done+open))+'%';
    }else if(!away&&!off)span(progress,'bb-count',0);
    const add=()=>this.newTask();
    if(this.draft)quickBox(live,this,this.activeBoard,this.draft);
    else button(live,localized("Добавить задачу на сегодня","Add task for today"),add,'bb-start','plus');
    const section=(key,label,symbol,color)=>{
      const items=rows(key);
      if(!items.length)return;
      const group=el(live,'section','bb-section');
      const head=tint(div(group,'bb-section-title'),color);
      icon(head,symbol);span(head,'',label);span(head,'bb-count',items.length);
      if(key==='today')tool(head,'plus',localized("Добавить задачу на сегодня","Add task for today"),add);
      const cards=div(group,'bb-day-cards');
      const rank=t=>t.priority||4;
      items.sort((a,b)=>rank(a)-rank(b)||(a.due||'z').localeCompare(b.due||'z'));
      for(const t of items)this.card(cards,find(db.boards,t.board),t);
    };
    section('late',localized("Просрочено","Overdue"),'circle-alert',hues[7]);
    if(logs.length){
      const past=div(live,'bb-overdue');
      for(const entry of logs){
        const panel=archiveMenu(past,db,entry,true);
        const review=button(panel.parentElement,localized("Оставить в истории","Keep in history"),()=>this.act(data=>{
          const x=find(data.missed,entry.id);
          assert(same(x,entry),localized("Пропуски изменились. Проверьте даты заново.","Missed dates changed. Check the dates again."));
          x.seen=x.dates.at(-1);
        }),'bb-minor','archive',localized("Убрать пропуски с экрана дня без отметки о выполнении","Hide missed tasks from My day without marking them complete"));
        review.classList.add('bb-review');
      }
    }
    section('today',localized("На сегодня","Today"),'sun',hues[5]);
    section('done',localized("Сделано","Done"),'circle-check',hues[3]);
    if(!open&&!this.draft&&!this.filtering&&!logs.length){
      const status=div(live,'bb-day-message');icon(status,done?'check-check':'sun');
      span(status,'',done?localized("Все задачи на сегодня выполнены","All tasks for today are complete"):localized("На сегодня задач нет","No tasks for today"));
    }
    const side=el(dayPanel,'aside','bb-later');
    if(rows('paused').length){
      const panel=div(dayPanel,'bb-paused');
      const h=div(panel,'bb-section-title');icon(h,'pause-circle');
      span(h,'',localized("Повторы на паузе","Paused recurring tasks"));span(h,'bb-count',rows('paused').length);
      tool(h,'sliders-horizontal',localized("Настроить повторы","Edit recurrence"),()=>scheduleDialog(this.plugin));
      for(const t of rows('paused'))this.compactRow(panel,db,t,'paused');
    }
    for(const [key,label] of [['available',localized("Можно начать","Ready to start")],['upcoming',localized("Предстоящие","Upcoming")],['none',localized("Без срока","No due date")],['past',localized("Выполнено ранее","Previously completed")]]){
      const items=rows(key);
      if(!items.length)continue;
      const folder=el(side,'details','bb-agenda');
      folder.open=!!this.query||(this.folds.get(key)??true);
      folder.ontoggle=()=>{if(folder.isConnected&&!this.query)this.folds.set(key,folder.open)};
      const head=el(folder,'summary','bb-section-title');
      span(head,'',label);span(head,'bb-count',items.length);icon(head,'chevron-down');
      const order=t=>t.start||t.due||'';
      for(const t of items.sort((a,b)=>order(a).localeCompare(order(b))))this.compactRow(folder,db,t,key);
    }
    if(!side.children.length)side.hidden=true;
  }
  compactRow(parent,db,t,kind){
    const b=find(db.boards,t.board),lane=find(b.lanes,t.lane);
    const item=div(parent,'bb-agenda-item');item.dataset.id=t.id;
    const row=div(item,'bb-agenda-row');
    const open=button(row,'',()=>editTask(this.plugin,this,b,t),'bb-row-task','',t.title+'\n'+peopleText(t));
    if(t.color||lane.color)dot(open,t.color||lane.color);
    const text=span(open,'bb-row-name');
    span(text,'',t.title);
    taskPeople(text,t);
    if(t.priority)icon(open,'flag',priorities[t.priority]).className='is-p'+t.priority;
    if(kind==='paused'){
      newButton(row,'','calendar-plus',a=>when(a,'',d=>{if(d)this.update(t,(x,data)=>{reschedule(x,d);advance(data)})}),
        'bb-icon',localized("Задать первую дату · ","Set first due date · ")+t.title);
    }else if(kind!=='past'){
      if(t.due||t.start)span(open,'bb-agenda-date',(t.start?localized("С ","From "):'')+shortDate(t.start||t.due));
      tool(row,'sun',localized("Взять на сегодня · ","Plan for today · ")+t.title,()=>this.plan(t));
    }
    if(t.steps?.length){
      const expanded=this.expandedSteps.has(t.id);
      const btn=button(item,stepCount(t.steps),()=>{
        if(this.expandedSteps.has(t.id))this.expandedSteps.delete(t.id);else this.expandedSteps.add(t.id);
        const show=this.expandedSteps.has(t.id);
        list.hidden=!show;btn.setAttribute('aria-expanded',String(show));
      },'bb-step-summary','list-checks',localized("Показать или скрыть этапы","Show or hide steps"));
      const list=this.stepList(item,t);
      list.hidden=!expanded;btn.setAttribute('aria-expanded',String(expanded));
    }
  }
  plan(t){
    this.update(t,x=>{const now=day(clock());if(x.plan===now)delete x.plan;else x.plan=now});
  }
  stepList(parent,t){
    const list=div(parent,'bb-steps');
    for(const s of t.steps){
      const row=div(list,'bb-step'+(s.done?' is-done':''));
      const toggle=()=>{
        const prev=parent.querySelector('.bb-step-track > div')?.style.width;
        this.update(t,(x,data)=>{const step=find(x.steps,s.id);step.done=!step.done;finishChecklist(data,x,t.steps)});
        const lane=parent.closest('.bb-lane')?.dataset.lane;
        const item=[...this.contentEl.querySelectorAll('[data-id]')].find(n=>n.dataset.id===t.id&&(!lane||n.closest('.bb-lane')?.dataset.lane===lane));
        const target=[...item?.querySelectorAll('.bb-step-check')||[]].find(n=>n.dataset.step===s.id);
        target?.focus({preventScroll:true});
        if(!reducedMotion(parent.ownerDocument.defaultView)){
          const track=item?.querySelector('.bb-step-track > div');
          if(prev&&track&&prev!==track.style.width)
            track.animate?.([{width:prev},{width:track.style.width}],{duration:230,easing:glide});
          target?.animate?.([{transform:'scale(.86)'},{transform:'scale(1.1)'},{transform:'scale(1)'}],{duration:185,easing:glide});
        }
      };
      const btn=stepButton(row,s,toggle);
      span(row,'bb-step-title',s.title);
      row.onclick=e=>{e.stopPropagation();btn.click()};
    }
    return list;
  }
  kanban(area,db,b,tasks){
    const all=this.mode==='all',dates=all&&this.by==='dates',draft=this.draft?.task;
    const groups=taskColumns(this,db,b,tasks,this.draft);
    const list=this.layout==='list',host=list?div(area,'bb-list-layout'):area;
    const grid=div(host,'bb-grid'+(list?' bb-list':''));grid.dataset.scroll='grid';
    const drops=div(host,'bb-drops');
    let empty=0;
    for(const {group,items,composing} of groups){
      const vacant=!items.length&&!composing;

      const target=div(drops,'bb-drop-target');target.dataset.lane=group.id;
      if(group.color)dot(target,group.color);
      span(target,'',group.name);
      drop(this,target,group);
      if(vacant){

        empty++;
        if(this.fold&&(tasks.length||draft))continue;
      }
      const lane=el(grid,'section','bb-lane');
      lane.dataset.lane=group.id;
      const head=div(lane,'bb-head');
      columnHeader(head,group,all,dates);
      const label=span(head,'bb-lane-name',group.name);
      hint(label,dates?group.name+' · '+periodHint(group):group.name);
      span(head,'bb-count',items.length);
      div(head,'bb-spacer');
      if(!dates)drag(this,head,'lane',group);
      if(!all){
        tool(head,'ellipsis',localized("Настроить колонку «","Edit column “")+group.name+localized("»","”"),()=>structure(this.plugin,this,b,group,true));
      }else if(dates){
        hint(head,periodHint(group));
        tool(head,'ellipsis',localized("Настроить колонку «","Edit column “")+group.name+localized("»","”"),()=>periodDialog(this,group.id));
      }
      const canAdd=!dates||group.id!=='late';
      const add=()=>this.newTask(group);
      if(canAdd)tool(head,'plus',localized("Добавить в «","Add to “")+group.name+localized("»","”"),add);
      const stack=div(lane,'bb-stack');stack.dataset.scroll=group.id;
      if(composing)quickBox(stack,this,b,this.draft);
      for(const t of items)this.card(stack,find(db.boards,t.board),t,group);
      if(canAdd&&!composing)button(stack,localized("Добавить задачу","Add task"),add,'bb-add','circle-plus');
      drop(this,lane,group);
    }
    if(!all)button(grid,localized("Добавить колонку","Add column"),()=>structure(this.plugin,this,b,null,true),'bb-add-lane','circle-plus');
    if(list&&tasks.length)this.listDetails(host,grid,db);
    const fold=this.contentEl.querySelector('.bb-fold');
    if(fold){fold.hidden=!empty||!tasks.length;if(this.fold)span(fold,'bb-count',empty)}
    if(draft&&!grid.querySelector('.bb-compose'))quickBox(area,this,b,this.draft);
  }
  listDetails(host,grid,db){
    const panel=el(host,'aside','bb-inspector');
    panel.setAttribute('aria-label',localized("Выбранная задача","Selected task"));
    const entries=[...grid.querySelectorAll('.bb-entry')];
    let selected;
    const select=entry=>{
      if(!entry||entry===selected)return;
      selected?.removeAttribute('aria-current');
      selected=entry;entry.setAttribute('aria-current','true');
      this.selectedId=entry.dataset.id;
      const t=find(db.tasks,this.selectedId);
      panel.dataset.scroll='info-'+t.id;panel.replaceChildren();panel.scrollTop=0;
      this.taskDetails(panel,db,t);
    };
    for(const [i,entry] of entries.entries()){
      const open=entry.onclick;
      entry.onclick=()=>panel.getClientRects().length?select(entry):open();
      entry.ondblclick=e=>{
        if(!e.target.closest('button,.bb-step,.bb-desc'))open();
      };
      entry.addEventListener('click',e=>{
        if(e.target.closest('button,.bb-step'))select(entry);
      },true);
      entry.onkeydown=e=>{
        if(e.target!==entry)return;
        if(e.key==='Enter'){e.preventDefault();open();return}
        if(![' ','ArrowUp','ArrowDown'].includes(e.key))return;
        e.preventDefault();
        const next=entries[i+(e.key==='ArrowUp'?-1:e.key==='ArrowDown'?1:0)];
        if(next){select(next);next.focus();next.scrollIntoView({block:'nearest'})}
      };
    }
    select(entries.find(n=>n.dataset.id===(this.latest||this.selectedId))||entries[0]);
  }
  taskDetails(panel,db,t){
    const b=find(db.boards,t.board),lane=find(b.lanes,t.lane);
    const open=focus=>editTask(this.plugin,this,b,t,null,focus);
    const body=div(panel,'bb-inspector-body');
    const top=div(body,'bb-flex bb-detail-head');
    if(b.color)band(body,b.color);
    span(top,'bb-detail-board',b.name);div(top,'bb-spacer');
    button(top,localized("Изменить","Edit"),()=>open(),'bb-minor','pencil',localized("Открыть редактор задачи","Open task editor"));
    div(body,'bb-detail-title',t.title);
    if(t.note)div(body,'bb-detail-note',t.note);
    else button(body,localized("Описание","Description"),()=>open('note'),'bb-minor','plus',localized("Добавить описание","Add description"));
    const props=div(body,'bb-detail-props');
    const field=(label,id)=>{
      const wrap=div(props,'bb-detail-field'),caption=span(wrap,'bb-flex');
      icon(caption,id);span(caption,'',label);return wrap;
    };
    const status=newButton(field(localized("Статус","Status"),'circle-dot'),lane.name,'',a=>
      chooseOne(a,localized("Переместить в колонку","Move to column"),b.lanes.map(l=>[l.id,l.name,l.color]),t.lane,id=>{
        if(id!==t.lane)this.update(t,(x,data)=>transition(data,x,find(data.boards,x.board),id));
      }),'bb-property',localized("Сменить статус","Change status"));
    if(lane.color)status.prepend(dot(status,lane.color));
    icon(status,'chevron-down');
    newButton(field(localized("Приоритет","Priority"),'flag'),priorities[t.priority],'',a=>this.priority(a,t),
      'bb-property is-p'+t.priority,localized("Изменить приоритет","Change priority"));
    newButton(field(localized("Постановщик","Requester"),personIcon(t.createdBy)),t.createdBy,'',a=>
      assigneeMenu(a,this.plugin,t.createdBy,name=>this.update(t,x=>{x.createdBy=name}),true),
      'bb-property',localized("Постановщик · ","Requested by · ")+t.createdBy);
    newButton(field(localized("Исполнитель","Assignee"),'user-check'),t.assignee||localized("Назначить","Assign"),'',a=>
      assigneeMenu(a,this.plugin,t.assignee,name=>this.update(t,x=>setAssignee(x,name))),
      'bb-property',localized("Исполнитель · ","Assigned to · ")+(t.assignee||localized("Не назначен","Unassigned")));
    newButton(field(localized("Начало","Start date"),'calendar-days'),t.start?shortDate(t.start):localized("Указать","Set"),'',a=>
      when(a,t.start||'',v=>this.update(t,x=>{
        assert(!v||!x.due||v<=x.due,localized("Начало позже срока. Сначала измените срок.","The start date is after the due date. Change the due date first."));
        if(v)x.start=v;else delete x.start;
      }),'start'),'bb-property',localized("Указать начало","Set start date"));
    newButton(field(localized("Срок","Due date"),'calendar-check'),t.due?shortDate(t.due):localized("Указать","Set"),'',a=>
      when(a,t.due,v=>this.update(t,(x,data)=>{reschedule(x,v);advance(data)})),
      'bb-property '+dueTone(t.due,lane.done),localized("Изменить срок","Change due date"));
    if(t.repeat)button(field(localized("Повтор","Repeat"),'repeat-2'),t.due?repeatLabel(t,db):localized("На паузе","Paused"),()=>open(),'bb-property');
    if(t.alarm)button(field(localized("Напомнить","Remind me"),'bell'),shortDate(t.alarm),()=>open(),'bb-property');
    const tags=div(field(localized("Теги","Tags"),'tags'),'bb-chips');
    for(const name of t.tags)tagChip(tags,name,tagColor(db,name),()=>{this.tag=this.tag===name?'':name;this.draw(true)});
    newButton(tags,t.tags.length?'':localized("Добавить","Add"),t.tags.length?'plus':'',a=>tagsMenu(a,db,t,{},(names,edits)=>{
      this.update(t,(x,data)=>{applyColors(data,edits,db.tagColors);x.tags=names});
    }),t.tags.length?'bb-icon':'bb-property',localized("Изменить теги","Edit tags"));
    const actions=div(body,'bb-flex bb-detail-actions');
    if(!lane.done&&(!t.repeat||t.due)&&(t.plan===day(clock())||!['today','late'].includes(dayGroup(db,t))))
      button(actions,t.plan===day(clock())?localized("Убрать из плана","Remove from plan"):localized("Взять на сегодня","Plan for today"),()=>this.plan(t),'bb-minor','sun');
    button(actions,t.steps?.length?localized("Этапы · ","Steps · ")+stepCount(t.steps):localized("Добавить этап","Add step"),()=>open('steps'),'bb-minor','list-checks');
    if(t.files.length)button(actions,localized("Вложения · ","Attachments · ")+t.files.length,()=>open(),'bb-minor','paperclip');
    button(actions,localized("Комментарий","Comment"),()=>open('comments'),'bb-minor','message-square-plus');
    for(const c of (t.comments||[]).slice(-3).reverse()){
      const comment=div(body,'bb-detail-comment');
      span(comment,'bb-hint',dateLabel(c.at));div(comment,'bb-detail-note',c.text);
    }
  }
  card(stack,b,t,group){
    const p=this.plugin,db=p.store.db,done=isDone(db,t),lane=find(b.lanes,t.lane);
    const card=el(stack,'article','bb-card'+(done?' is-done':'')+(this.latest===t.id?' bb-fresh':''));
    card.tabIndex=0;card.setAttribute('aria-label',t.title+'\n'+peopleText(t));card.dataset.id=t.id;
    const open=focus=>editTask(p,this,b,t,null,focus);
    card.onclick=()=>open();
    card.onkeydown=e=>{if(e.target===card&&['Enter',' '].includes(e.key)){e.preventDefault();card.click()}};
    if(this.showImages){
      for(const file of t.files){
        if(!imageFile(file))continue;
        const src=savedImageURL(p,file);
        if(!src)continue;
        const cover=el(card,'img','bb-cover');
        imageMenu(cover,p,file);
        cover.loading='lazy';cover.draggable=false;cover.alt=localized("Вложение","Attachment");
        cover.onerror=()=>cover.remove();
        cover.src=src;
        break;
      }
    }
    if(t.color)tint(div(card,'bb-marker'),t.color);
    const line=div(card,'bb-line');
    if(this.justDone===t.id)card.classList.add('bb-just-done');
    span(line,'bb-title',t.title);
    const check=button(line,'',()=>{
      this.justDone=t.id;
      this.update(t,(x,data)=>{toggle(find(data.boards,x.board),x);record(data,x,isDone(data,x))});
      this.justDone=null;
    },'bb-check'+(done?' is-done':''),done?'check':'',done?localized("Вернуть в работу","Reopen"):localized("Выполнить","Complete"));
    check.setAttribute('role','checkbox');check.setAttribute('aria-checked',String(done));
    tool(line,'ellipsis',localized("Действия с задачей","Task actions"),e=>pop(e.currentTarget,localized("Задача","Task"),(box,close)=>{
      const option=(s,id,fn)=>menuItem(box,s,id,()=>{close();fn()});
      option(localized("Открыть задачу","Open task"),'maximize-2',()=>open());
      option(localized("Добавить этап","Add step"),'list-checks',()=>open('steps'));
      if(!done&&(!t.repeat||t.due)&&(t.plan===day(clock())||!['today','late'].includes(dayGroup(db,t))))option(t.plan===day(clock())?localized("Убрать из плана на сегодня","Remove from today's plan"):localized("Взять на сегодня","Plan for today"),'sun',()=>this.plan(t));
      option(localized("Добавить комментарий","Add comment"),'message-square',()=>open('comments'));
      sep(box);caption(box,localized("Цвет карточки","Card color"));
      swatches(box,t.color,c=>{close();this.update(t,x=>{if(c)x.color=c;else delete x.color})},true);
      sep(box);caption(box,localized("Переместить в колонку","Move to column"));
      for(const l of b.lanes)menuItem(box,l.name,'',()=>{
        close();this.update(t,(x,data)=>transition(data,x,find(data.boards,x.board),l.id));
      },l===lane,l.color);
    },280));
    const details=div(card,'bb-desc',t.note);details.onclick=e=>e.stopPropagation();details.hidden=!t.note||!this.openNotes.has(t.id);
    const chips=div(card,'bb-chips');
    if(this.mode!=='board')button(chips,b.name,()=>this.choose(b.id),'bb-routine','folder',localized("Открыть доску «","Open board “")+b.name+localized("»","”"));
    for(const tag of t.tags)tagChip(chips,tag,tagColor(db,tag),()=>{this.tag=this.tag===tag?'':tag;this.draw(true)});
    const dateText=spansDays(t)?shortDate(t.start)+' – '+shortDate(t.due):shortDate(t.due||t.start);
    const dateMenu=a=>when(a,t.due,v=>this.update(t,(x,data)=>{reschedule(x,v);advance(data)}));
    if(dateText)newButton(chips,dateText,'calendar-days',dateMenu,'bb-routine bb-date '+dueTone(t.due,done),
      t.due?localized("Срок · ","Due · ")+dateLabel(t.due,false):localized("Начало · ","Starts · ")+dateLabel(t.start,false)+localized(". Установить срок",". Set due date"));
    if(t.priority)newButton(chips,priorities[t.priority],'flag',a=>this.priority(a,t),'bb-priority is-p'+t.priority,localized("Приоритет · ","Priority · ")+priorities[t.priority]);
    if(t.repeat){
      const label=t.due?repeatLabel(t,db):localized("На паузе","Paused");
      button(chips,label,()=>open(),'bb-routine','repeat-2',localized("Повтор · ","Repeat · ")+label);
    }
    if(t.plan===day(clock()))button(chips,localized("Мой день","My day"),()=>this.plan(t),'bb-routine','sun',localized("Убрать из плана на сегодня","Remove from today's plan"));
    taskPeople(chips,t);
    if(t.steps?.length){
      card.classList.add('bb-has-steps');
      this.stepList(card,t);
      const track=div(card,'bb-step-track'),n=t.steps.filter(s=>s.done).length;
      hint(track,localized("Выполнено этапов · ","Steps completed · ")+stepCount(t.steps));
      div(track,'').style.width=100*n/t.steps.length+'%';
      if(n===t.steps.length)track.classList.add('is-complete');
    }
    const meta=div(card,'bb-meta');
    if(t.steps?.length)button(meta,stepCount(t.steps),()=>open('steps'),'bb-stat bb-step-total','list-checks',localized("Редактировать этапы","Edit steps"));
    const tools=div(meta,'bb-card-tools');
    if(!t.steps?.length)tool(tools,'list-checks',localized("Добавить этап","Add step"),()=>open('steps'));
    if(!t.priority)tool(tools,'flag',localized("Приоритет","Priority"),e=>this.priority(e.currentTarget,t));
    tool(tools,'tags',localized("Теги","Tags"),e=>tagsMenu(e.currentTarget,db,t,{},(tags,edits)=>{
      this.update(t,(x,data)=>{applyColors(data,edits,db.tagColors);x.tags=tags});
    }));
    if(!dateText)tool(tools,'calendar-days',localized("Задать срок","Set due date"),e=>dateMenu(e.currentTarget));
    div(meta,'bb-spacer');
    if(t.alarm)icon(meta,'bell',dateLabel(t.alarm,false));
    if(t.note){
      const toggle=tool(meta,'align-left',localized("Показать или скрыть описание","Show or hide description"),()=>{
        details.hidden=!details.hidden;
        if(details.hidden)this.openNotes.delete(t.id);else this.openNotes.add(t.id);
        toggle.setAttribute('aria-expanded',String(!details.hidden));
      });
      toggle.setAttribute('aria-expanded',String(!details.hidden));
    }
    if(t.comments?.length)button(meta,String(t.comments.length),()=>open('comments'),'bb-stat','message-square',localized("Комментарии","Comments"));
    if(t.files.length)button(meta,String(t.files.length),()=>open(),'bb-stat','paperclip',localized("Вложения","Attachments"));
    if(group&&this.layout==='list'){
      card.classList.add('bb-entry');
      const badges=div(card,'bb-entry-badges');
      badges.append(chips,meta);
    }
    if(group){drag(this,card,'task',t);drop(this,card,group,t)}
  }
  priority(a,t){priorityMenu(a,t.priority,v=>this.update(t,x=>{x.priority=v}))}
}

function dueAlarm(db,t,now){
  if(!t.alarm||t.alarm>now||t.notified===t.alarm||isDone(db,t))return false;
  if(!t.repeat)return true;
  const cal=db.calendar||defaultCalendar();
  return !!t.due&&permitted(t,day(now),cal)&&!holiday(cal,day(t.alarm));
}
module.exports=class DoskiPlugin extends Plugin {
  async onload(){
    const root=this.app.vault.adapter.getBasePath();
    this.periods=readPeriods(this.app);
    this.autoSave=this.app.loadLocalStorage?.(TYPE+'-autosave')!==false;
    const name=this.app.loadLocalStorage?.(profileKey);
    this.profile=validProfile(name)?cleanName(name):defaultProfile;
    this.store=new Store(root);
    this.registerView(TYPE,leaf=>new BoardView(leaf,this));
    this.addRibbonIcon('columns-3',localized("Открыть доски","Open boards"),()=>this.showBoard());
    this.addCommand({id:'open',name:localized("Открыть доски","Open boards"),callback:()=>this.showBoard()});
    // Включать обработчик для всех .json было бы небезопасно для других файлов.
    const wire=doc=>this.registerDomEvent(doc,'click',e=>{
      const row=e.target?.closest?.('.workspace-leaf-content[data-type="file-explorer"] .nav-file-title[data-path="'+FILE+'"]');
      if(!row||row.classList.contains('is-being-renamed')||e.target.isContentEditable||e.target.closest('input,textarea')||
         e.defaultPrevented||e.button!==0||e.shiftKey||e.ctrlKey||e.metaKey||e.altKey)return;
      e.preventDefault();e.stopPropagation();this.showBoard();
    },true);
    wire(document);
    this.registerEvent(this.app.workspace.on('window-open',(_,win)=>wire(win.document)));
    this.registerEvent(this.app.workspace.on('file-menu',(menu,file)=>{
      if(file.path===FILE)menu.addItem(i=>i.setTitle(localized("Открыть доски","Open boards")).setIcon('columns-3').onClick(()=>this.showBoard()));
    }));
    this.poll();
    if(this.app.loadLocalStorage?.(prefKey)?.home){
      this.app.workspace.onLayoutReady(()=>this.showBoard());
    }
    this.registerInterval(window.setInterval(()=>this.poll(),1500));
    this.registerDomEvent(window,'focus',()=>this.poll());
  }
  get openViews(){
    return this.app.workspace.getLeavesOfType(TYPE).map(leaf=>leaf.view).filter(view=>view instanceof BoardView);
  }
  async showBoard(){
    try{
      const w=this.app.workspace;
      let [leaf]=w.getLeavesOfType(TYPE);
      if(!leaf){
        leaf=w.getLeaf('tab');
        await leaf.setViewState({type:TYPE,active:true});
      }
      await w.revealLeaf(leaf);
    }catch(e){new Notice(localized("Не удалось открыть доски. ","Could not open boards. ")+fileMessage(e))}
  }
  draw(){for(const v of this.openViews)v.draw()}
  change(fn){
    const result=this.store.update(fn);
    this.afterChange();
    return result;
  }
  afterChange(){this.error='';this.draw();this.lastMinute=null}
  poll(){
    if([...this.openViews].some(v=>v.drag))return;
    try{
      const changed=this.store.refresh(),now=clock();
      if(!changed&&!this.error&&now===this.lastMinute)return;
      const db=this.store.db;
      const pending=db.tasks.some(t=>dueAlarm(db,t,now)||needsAdvance(db,t,day(now)));
      if(pending){
        const alarms=this.store.update(fresh=>{
          advance(fresh,day(now));
          const ready=fresh.tasks.filter(t=>dueAlarm(fresh,t,now));
          for(const t of ready)t.notified=t.alarm;
          return ready;
        });
        if(alarms.length){
          const body=alarms.slice(0,4).map(t=>t.title).join('\n')+(alarms.length>4?localized("\nЕщё ","\nMore · ")+(alarms.length-4):'');
          new Notice(localized("Напоминание\n","Reminder\n")+body,15000);
          try{
            if(window.Notification?.permission==='granted'){
              const alert=new window.Notification(localized("Доски · ","Boards · ")+now.slice(11),{body});
              alert.onclick=()=>{window.focus();this.showBoard()};
            }
          }catch{}
        }
      }
      const old=this.renderedAt;
      const redraw=changed||this.error||pending||!old||day(old)!==day(now)||db.tasks.some(t=>t.due&&bucket(t.due,old)!==bucket(t.due,now));
      this.error='';this.renderedAt=this.lastMinute=now;
      if(redraw)this.draw();
    }catch(e){
      const msg=e.code==='ENOENT'&&!this.store.raw?'':fileMessage(e);
      if(this.error!==msg){this.error=msg;this.draw()}
    }
  }
};
