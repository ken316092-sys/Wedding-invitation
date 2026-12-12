import {receptionDesk} from './checkin.js';
export function startHandbook(seed,api,initialEditor){

const $ = selector => document.querySelector(selector);
const {data,specs,phases}=seed;
const canonicalNameText=text=>text.replace(/\bNeal\b/gi,'New');
const events=new AbortController();
const on=(el,type,fn,capture=false)=>el.addEventListener(type,fn,{capture,signal:events.signal});
const baseline = Object.fromEntries(Object.values(data).flat().map(row => [row.id,row]));
const roleByName = Object.fromEntries(data.role.map(r => [r.name,r.id]));
let changes={}, revisions={}, lastEdit='', cached=false;
const linkedTabs=['checkin','floorplan'];
const initialTab=location.hash.slice(1);
const ui={tab:linkedTabs.includes(initialTab)?initialTab:'timeline',phase:'all',person:'*',category:'item',group:'all',search:'',limit:45,staff:initialEditor,only:'all',open:new Set()};
const icons={
 timeline:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18M7 14h3m3 0h4M7 17h3"/>',
 person:'<circle cx="9" cy="8" r="3.3"/><path d="M2 21v-2a7 7 0 0 1 14 0v2m1-16a3.5 3.5 0 0 1 0 7m2 3a6 6 0 0 1 3 5"/>',
 kit:'<rect x="3" y="6" width="18" height="15" rx="2.5"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M7 13l3 3 7-7"/>',
 contact:'<rect x="5" y="3" width="15" height="18" rx="2"/><path d="M3 7h4m-4 5h4m-4 5h4"/><circle cx="13" cy="9" r="2.2"/><path d="M9 17c.5-4.3 7.5-4.3 8 0"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v2"/>',
 search:'<circle cx="10" cy="10" r="6.5"/><path d="m15 15 5 5"/>',
 pin:'<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 14 0Z"/><circle cx="12" cy="10" r="2"/>'};
const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[k]+'</svg>';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const raw=id=>({...baseline[id],...changes[id]});
const change=(id,k)=>Object.hasOwn(changes[id] || {},k);
const slots = r => ['p1','p2','p3'].slice(0,r.slots || 3);
const unresolved=v=>!v || /待定|待確認|待核實/.test(v);
const valRole=(role,index)=>raw(roleByName[role])['p'+(index+1)] || '待定';
const tokens=s=>String(s || '').split(/[／/、,，\n]+/).map(x=>x.trim()).filter(Boolean);
const contactLabel=key=>{const c=data.contact.find(r=>r.key===key); return c ? raw(c.id).name : key};
const displayNames=s=>tokens(s).map(contactLabel).join('／');
const normalizeName=s=>tokens(s).map(n=>data.contact.find(c=>raw(c.id).name.toLowerCase()===n.toLowerCase())?.key || n).join('／');
const textMatch=(values,query=ui.search)=>!query || values.some(s=>String(s??'').toLowerCase().includes(query.toLowerCase()));
const isPending=s=>/待|未分配|未開始|未確認|未填|差異/.test(s||'');
function parts(time) {return String(time || '').split(/\s*[-–—~～]\s*/)}
function minutes(time){const m=String(time||'').match(/(\d{1,2}):(\d\d)/);return m?Number(m[1])*60+Number(m[2]):null}
const eventTime=id=>raw(id).time || '';
function eventStart(row){return minutes(row.time) ?? (row.id==='e3-8' ? minutes(eventTime('e3-7')) : 9999) ?? 9999}
function sourceTask(id){
  const t=raw(id), base=baseline[id], role=t.roleId ? raw(t.roleId) : null;
  const shared=role && (t.linked || t.followRole || (base.dispute && role.verified));
  const names=shared && !t.override ? slots(role).map(k=>role[k] || '待定') : ['p1','p2','p3'].map(k=>t[k]).filter(Boolean);
  const disputed=Boolean(base.dispute && !t.verified && !(role?.verified && !t.override));
  const primary=base.links[0];
  if(primary && !(base.links.length>1 && (id==='task-56'||id==='task-91'))){
    const origin=baseline[primary],current=raw(primary),before=parts(origin.time),after=parts(current.time);
    if(!change(id,'start') && base.start===before[0]) t.start=after[0];
    if(!change(id,'end') && before[1] && base.end===before[1] && after[1]) t.end=after[1];
    if(!change(id,'place') && base.place===origin.place)t.place=current.place;
  }
  if(id==='task-56'){
    const branch=raw('settings').plan;
    if(branch==='A'||branch==='B'){
      const first=raw(branch==='A'?'e4-8':'e4-11'),final=raw(branch==='A'?'e4-10':'e4-11');
      if(!change(id,'start'))t.start=parts(first.time)[0];
      if(!change(id,'end'))t.end=parts(final.time).at(-1);
      if(!change(id,'place'))t.place=raw(branch==='A'?'e4-9':'e4-11').place;
    }
  }
  if(disputed)t.status='待核實';
  else if(!change(id,'status') && ((shared && (role.verified || slots(role).some(f=>change(role.id,f))))||t.override))
    t.status=!names.length || names.some(unresolved) ? '未分配' : base.filledStatus;
  t.names=names;t.disputed=disputed;t.roleName=role?.name || t.role;
  return t;
}
const eventTaskOwners={
 'trip-11':{'接送MUA兄弟':'task-34'},'trip-14':{'兄弟2':'task-42'},'trip-15':{'兄弟3':'task-43'},'trip-16':{'剩餘3位兄弟':'task-45'},
 'photo-19':{'接待兄弟1':'task-69','接待姊妹1':'task-70'},'photo-21':{'彩排兄弟':'task-83','花女陪同':'task-84'},'photo-28':{'大合照兄弟':'task-98','大合照姊妹':'task-99'}
};
function lookupPerson(r,name,index){
 const taskId=eventTaskOwners[r.id]?.[name];
 if(taskId){
  const t=sourceTask(taskId);
  if(t.disputed)return '待核實';
  if(t.override)return t.names[index] || '待定';
 }
 return valRole(name,index);
}
function record(kind,id){
  if(kind==='task')return sourceTask(id);
  const r=raw(id);
  if(r.lookup && !change(id,r.lookup.field)){const ref=r.lookup;r[ref.field]=ref.prefix+ref.links.map(([name,index])=>lookupPerson(r,name,index)).join('／')}
  return r;
}
const branchOff=r=>r.branch && ['A','B'].includes(raw('settings').plan) && raw('settings').plan!==r.branch;
const planText=()=>({A:'Plan A · 主教山',B:'Plan B · 雨天留 MGM','待決定':'待決定'}[raw('settings').plan] || '待決定');
function taskOrder(t){
  const m=minutes(t.start);if(m!==null)return m;
  if(t.id==='task-39')return (minutes(raw('e3-11').time)??655)-1;
  if(t.id==='task-67')return minutes(t.end)??1080;
  if(t.id==='task-75')return minutes(eventTime('e4-19'))??1085;
  const e=t.links[0]; return e ? eventStart(raw(e)) : 9999;
}
function memberType(t,name){
  if(!name)return '';
  const contact=data.contact.find(c=>c.key===name);
  const names=t.names.flatMap(tokens);
  if(t.disputed && (names.includes(name)||t.candidates.includes(name)))return '待核實';
  if(names.includes(name))return '個人任務';
  const group=contact?.team;
  if(group && names.some(n=>n==='兄弟姊妹'||n===group||n==='全體'+group))return '團隊任務';
  if(['Ken','Vanessa'].includes(name) && names.includes('新人'))return '團隊任務';
  const alias={'Fifi':'MUA','Eden Photography':'攝影攝錄','Gloria':'場地','Marcelino':'司儀','Table 小天':'佈置'};
  if(alias[name] && names.includes(alias[name]))return '團隊任務';
  return '';
}
const catNames={item:'物資點算',trip:'車輛安排',av:'AV 提示',photo:'必拍清單',todo:'待辦事項',role:'崗位指派',handoff:'金器及人情',meta:'當日安排'};
const desk=receptionDesk(api,esc,notify);
icons.checkin='<path d="M4 12l5 5L20 6"/>';
icons.floorplan='<path d="M3 21V3h18v18H3zm0-10h8m0-8v8m10 4h-8v6"/>';
const navs=[['timeline','全日流程'],['person','人員分工'],['kit','執行清單'],['contact','聯絡人'],['checkin','簽到表'],['floorplan','席位圖']];
const specialKinds={crew:'人員名冊',car:'逐車配客',song:'背景歌單',event:'流程',task:'任務',contact:'聯絡人'};
const kindName=k=>catNames[k]||specialKinds[k]||k;
const phaseLabel=i=>phases[Number(i)-1]?.slice(3)||'';

function button(action,label,attrs='',cls='secondary'){return '<button class="'+cls+'" data-act="'+action+'" '+attrs+'>'+esc(label)+'</button>'}
function edit(kind,id,label='編輯'){return ui.staff ? button('edit',label,'data-kind="'+esc(kind)+'" data-id="'+esc(id)+'"','edit') : ''}
function badge(label){
 if(!label)return '';
 const tone=/差異|待核實/.test(label)?'alert':/不適用|未採用/.test(label)?'off':isPending(label)||label==='☐'||label==='否'?'warn':/已|相符|☑|^是$/.test(label)?'good':'';
 return '<span class="flag '+tone+'">'+esc(label)+'</span>';
}
const defs=pairs=>'<dl class="dl">'+pairs.filter(([k,v])=>k&&v!=='').map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl>';
const empty=s=>'<div class="empty">'+esc(s)+'</div>';
const board=rows=>rows.length?'<div class="board">'+rows.join('')+'</div>':empty('呢個篩選暫時冇項目。');
const title=(s,meta)=>'<div class="sectionHead"><h2>'+esc(s)+'</h2><span class="count">'+esc(meta)+'</span></div>';
const blockTitle=(s,n='')=>'<div class="blockTitle"><strong>'+esc(s)+'</strong><span class="count">'+esc(n)+'</span></div>';
const search=(hint)=>'<label class="search">'+icon('search')+'<input id="find" aria-label="'+esc(hint)+'" type="search" placeholder="'+esc(hint)+'" value="'+esc(ui.search)+'"></label>';
function chooser(id,opts,selected,label){
 return '<select class="filter" id="'+id+'" aria-label="'+esc(label)+'">'+opts.map(([v,s])=>'<option value="'+esc(v)+'"'+(v===selected?' selected':'')+'>'+esc(s)+'</option>').join('')+'</select>';
}
function chips(action,opts,selected){return '<div class="chips">'+opts.map(([v,label])=>button(action,label,'data-value="'+esc(v)+'" aria-pressed="'+(selected===v)+'"','chip'+(v===selected?' on':''))).join('')+'</div>'}
// Use the same people colours throughout the handbook, including after a display-name edit.
const contactsByKey = new Map(data.contact.map(c => [c.key.toLowerCase(), c]));
function personTag(label){
 const contact=contactsByKey.get(label.toLowerCase());
 const name=contact ? raw(contact.id).name : label;
 const category=contact ? raw(contact.id).category : label;
 let tone='other';
 if(/新人|新郎$|新娘$/.test(category))tone='couple';
 else if(/兄弟姊妹/.test(category))tone='team';
 else if(/兄弟/.test(category))tone='brothers';
 else if(/姊妹/.test(category))tone='sisters';
 else if(/MUA|攝影|錄影|場地|AV|司儀|佈置|公證員/i.test(category))tone='staff';
 else if(/父母|家人|長輩|花仔|花女|媽媽|爸爸/.test(category))tone='family';
 return '<span class="personTag tone-'+tone+'">'+esc(name)+'</span>';
}
function peopleLine(label,values){
 const names=[...new Set(values.flatMap(tokens))];
 if(!names.length)return '';
 return '<span class="peopleLine"><span class="peopleLabel">'+esc(label)+'</span>'+names.map(personTag).join('')+'</span>';
}
function timeLabel(value){
 const match=String(value).match(/^(\d{1,2}:\d{2})(\s*[-–—~～]\s*)(.+)$/);
 if(!match)return esc(value);
 return '<b>'+esc(match[1])+'</b><span class="timeEnd">'+esc(match[2]+match[3])+'</span>';
}
function card(r,lead,name,sub,body,people='',isTime=false){
 const time=isTime ? '<span class="time clockTime">'+timeLabel(lead)+'</span>' : '<span class="time">'+esc(lead)+'</span>';
 return '<details class="row" data-row="'+esc(r.id)+'" '+(ui.open.has(r.id)?'open':'')+'><summary>'+time+'<span class="rowInfo"><span class="rowTitle">'+esc(name)+'</span><span class="under">'+sub+'</span>'+people+'</span></summary><div class="rowBody">'+body+'</div></details>';
}
function rowPeople(t){return t.names.map(displayNames).join('／') || '待定'}
const neutralEventNotes={
 'e3-5':'主持同計時分工見上方。遊戲限時 20 分鐘，兄弟姊妹共同參與及收拾；09:25 接新人愛的宣言，其後敬茶。',
 'e3-8':'敬茶期間接化妝師去男家，出發時間、司機及車輛要再核實。',
 'e3-10':'車隊由 MGM 大堂回男家；出發前確認同行名單、路線及上落客點。',
 'e4-5':'出門後逐件清點衣物及物資，三位搬運兄弟配合姊妹，交去可鎖門嘅新娘房。',
 'e4-19':'新人迎賓合照。接待1負責指紋樹、枱號、人情交收同出席記錄；接待2負責伴手禮。司儀到場後同場地及 AV 核對流程。',
 'e5-25':'按新人提供嘅組別名單，預早通知下一組到舞台旁等候。'
};
function eventRow(e){
 const ts=data.task.filter(t=>t.links.includes(e.id)).map(t=>sourceTask(t.id));
 const actions=ts.map(t=>'<div class="subItem"><div><b>'+esc(t.title)+'</b><div class="note">'+peopleLine('',t.names)+' '+badge(t.status)+'</div></div>'+edit('task',t.id,'改任務')+'</div>').join('');
 const srcWarn=ts.some(t=>t.disputed)?'<div class="helpBox">人選有出入，請睇下方「當前分工」核實。</div>':'';
 const status=branchOff(e)?'未採用':e.status||'未列狀態';
 let body=srcWarn+(actions?'<div><b>當前分工</b>'+actions+'</div>':'');
 const historical=!e.useWorkbookDetail && neutralEventNotes[e.id] && !change(e.id,'detail');
 body+=defs([['地點',e.place],['確認狀態',e.status],['參與／已填名單',historical && !change(e.id,'who') ? '' : e.who],['流程做法',historical ? neutralEventNotes[e.id] : e.detail],['備註',e.note]]);
 if(historical)body+='<details class="inner"><summary>對照 Excel 原列參與及做法</summary>'+defs([['原列參與',baseline[e.id].who],['原列做法',baseline[e.id].detail]])+'</details>';
 if(e.id==='e3-11')body+='<div class="helpBox">'+esc(raw('settings').deadline)+'</div>';
 if(e.id==='e4-7')body+='<div class="panel"><strong>外拍方案　'+esc(planText())+'</strong> '+edit('meta','settings','揀外拍方案')+'</div>';
 body+=edit('event',e.id,'編輯流程');
 const namedTasks=ts.filter(t=>!t.disputed).flatMap(t=>t.names).filter(n=>!unresolved(n));
 return card(e,e.time,e.title,'<span class="phaseName phase-'+esc(e.phase)+'">'+esc(phaseLabel(e.phase))+'</span><span>'+esc(e.place)+'</span>'+badge(status),body,peopleLine('參與',[...namedTasks,e.who]),true);
}
function dashboard(){
 const settings=raw('settings');
 const facts=[['婚期',settings.weddingDate],['女家出門',settings.female],['男家',settings.male],['晚宴',settings.venue]];
 const times=[
  ['迎親開始',parts(eventTime('e3-4'))[0],'e3-4'],
  ['硬性時間',settings.deadline,'e3-11'],
  ['新人進場',parts(eventTime('e5-5'))[0],'e5-5'],
  ['開席目標',parts(eventTime('e5-13'))[0],'e5-13']
 ];
 function group(rows){
  return '<dl>'+rows.map(([label,value,eventId])=>{
   const content=eventId ? button('jump',value,'data-id="'+eventId+'" aria-label="'+esc(label+' '+value+'，查看流程')+'"','dashboardJump') : esc(value);
   return '<div><dt>'+esc(label)+'</dt><dd>'+content+'</dd></div>';
  }).join('')+'</dl>';
 }
 return '<section class="dashboard" aria-labelledby="dashboardTitle"><h2 id="dashboardTitle">婚禮總覽</h2><div class="dashboardFacts">'+group(facts)+group(times)+'</div></section>';
}
function timeline(){
 let events=data.event.map(e=>raw(e.id)).filter(e=>(ui.phase==='all'||e.phase===ui.phase)&&textMatch([e.title,e.time,e.place,e.detail,e.who,e.status,e.note,phaseLabel(e.phase),...data.task.filter(t=>t.links.includes(e.id)).map(t=>rowPeople(sourceTask(t.id)))]));
 events.sort((a,b)=>eventStart(a)-eventStart(b));
 return dashboard()+title('全日流程',data.event.length+' 個流程')+
 '<div class="tools">'+search('搜尋流程、姓名或地點')+button('plan','外拍方案 · '+planText(),'','quiet')+'</div>'+
 chips('phase',[['all','全日'],...phases.map((s,i)=>[String(i+1),s.slice(3)])],ui.phase)+
 blockTitle(ui.phase==='all'?'按時間排列':phaseLabel(ui.phase),events.length+' 項')+'<div class="colourKey" aria-label="參與者顏色">'+['新人','兄弟','姊妹','場地／AV','家人'].map(personTag).join('')+'</div>'+board(events.map(eventRow));
}
function taskCard(t,tag){
 let body=defs([['地點',t.place],['崗位',t.roleName],['指派人員',rowPeople(t)],['要做嘅事',t.detail],['狀態',t.status]]);
 if(t.disputed)body+='<div class="helpBox">'+esc(t.dispute)+'</div>';
 if(t.note)body+='<details class="inner"><summary>Excel 來源及原有備註</summary><p class="note rLine">'+esc(t.note)+'</p></details>';
 if(t.links.length)body+='<div class="editActions">'+t.links.map(id=>button('jump','查看「'+raw(id).title+'」','data-id="'+id+'"','linkBtn')).join('')+'</div>';
 body+='<div class="editActions">'+edit('task',t.id,'只改今次任務')+(t.roleId?edit('role',t.roleId,'改整個崗位'):'')+'</div>';
 return card(t,[t.start,t.end].filter(Boolean).join('–'),t.title,esc(t.place)+' '+badge(t.status)+(tag?'<span class="tag">'+esc(tag)+'</span>':''),body,peopleLine(t.disputed?'待核實':'分工',t.names),true);
}
function person(){
 const tasks=data.task.map(t=>sourceTask(t.id));
 const staffCategories=['MUA','攝影攝錄','佈置','場地','司儀'];
 const people=[...data.contact.filter(c=>c.team),...data.contact.filter(c=>staffCategories.includes(c.category))];
 const opts=[['*','全體分工'],...people.map(c=>[c.key,raw(c.id).name])];
 const matches=tasks.map(t=>[t,ui.person==='*'?'':memberType(t,ui.person)]).filter(([t,tag])=>(tag||ui.person==='*')&&(ui.only==='all'||(ui.only==='pending'?isPending(t.status):tag===ui.only))&&textMatch([t.title,t.place,t.detail,t.roleName,rowPeople(t),t.status]));
 matches.sort(([a],[b])=>taskOrder(a)-taskOrder(b));
 const selected=data.crew.find(c=>c.name===ui.person);
 let top=title('人員分工','全日 '+tasks.length+' 項任務')+'<div class="personPanel panel"><label for="personSelect">按姓名篩選</label>'+chooser('personSelect',opts,ui.person,'按姓名篩選')+'</div>';
 if(selected){
  const c=raw(data.contact.find(c=>c.key===ui.person).id);
  const labels=data.role.map(r=>raw(r.id)).filter(r=>slots(r).some(k=>tokens(r[k]).includes(ui.person))).map(r=>r.name);
  top+='<div class="panel"><strong>'+personTag(ui.person)+'</strong>　<span class="mini">'+esc(c.category)+'</span><p class="note">'+esc(c.detail)+'</p><p class="note">'+esc(labels.join(' · '))+'</p></div>';
 }
 if(selected && !ui.search && ui.only==='all'){
  const namedEvents=data.event.map(e=>raw(e.id)).filter(e=>tokens(e.who).includes(ui.person));
  if(namedEvents.length)top+='<details class="panel"><summary>流程列名參與（'+namedEvents.length+'）</summary><div class="editActions">'+namedEvents.map(e=>button('jump',e.time+' '+e.title,'data-id="'+esc(e.id)+'"','linkBtn')).join('')+'</div></details>';
 }
 if(['New','Hang'].includes(ui.person) && raw('e3-10').status!=='已確認' && raw('e3-10').who.includes(ui.person))top+='<div class="helpBox">回男家同行名單亦列有你，對應崗位同分車仍待核實。 '+button('jump','查看車程','data-id="e3-10"','linkBtn')+'</div>';
 return top+'<div class="block tools">'+search('搜尋任務、崗位')+chooser('only',[['all','所有分工'],...(ui.person==='*'?[]:[['個人任務','個人任務'],['團隊任務','團隊任務']]),['pending','待確認／未分配']],ui.only,'分工篩選')+'</div>'+blockTitle('當日任務',matches.length+' 項')+board(matches.map(([t,l])=>taskCard(t,l)));
}
function contactPage(){
 const cs=data.contact.map(c=>raw(c.id)).filter(c=>textMatch([c.name,c.category,c.detail,c.phone,c.marginNote]));
 return title('聯絡人','共 '+data.contact.length+' 個聯絡項目')+'<div class="tools">'+search('搜尋姓名、電話、職責')+'</div><div class="contactGrid">'+cs.map(c=>{
 const number=c.phone.replace(/[^+\d]/g,'');
 return '<article class="panel"><span class="typeTag">'+esc(c.category)+'</span><strong>'+personTag(c.key)+'</strong><p class="note">'+esc(c.detail||'職責未填')+'</p>'+(c.marginNote?'<details><summary>Excel 旁註（無欄名）</summary><p>'+esc(c.marginNote)+'</p></details>':'')+(number?'<a class="tel" href="tel:'+number+'">'+esc(c.phone)+'</a>':'<span class="mini">電話未填</span>')+edit('contact',c.id)+'</article>';
 }).join('')+'</div>'+(!cs.length?empty('搵唔到相符聯絡人。'):'');
}
const fieldsForSummary={
 crew:['group','name','detail'],
 item:['time','title','when','checker'],trip:['code','dest','time','origin'],car:['code','number','driver','passengers'],av:['time','title','action','owner'],song:['order','title','artist','phase'],
 photo:['time','title','place','owner'],todo:['priority','title','owner','category'],role:['','name','p1','p2','p3'],handoff:['','title'],meta:['','venue']};
const importantLong=new Set(['detail','note','source','remark','remarks','result','dispute','action','items','passengers','options','backup']);
function kitCard(k,r){
 const spec=specs[k], [lead,titleKey,...subKeys]=fieldsForSummary[k];
 let name=r[titleKey]||({song:'待填歌曲',car:'待配車輛'}[k]||'待填');
 let status=r.status;if(k==='item')status={'☐':'未點算','☑':'已點算'}[r.status]||r.status;
 if(k==='role')status=slots(r).some(f=>unresolved(r[f]))?'人選待定':'已列人選';
 if(k==='av')status=r.status==='是'?'AV 已驗收':'AV 待驗收';
 if(k==='photo')status=r.status==='是'?'已拍攝':r.status==='否'?'待拍攝':r.status;
 if(branchOff(r))status='不適用 · '+planText();
 const fields=Object.entries(spec).filter(([f])=>f!=='source').map(([f,l])=>[l,r[f]||'']);
 const branch=r.branch?' <span class="tag">Plan '+r.branch+'</span>':'';
 let body=defs(fields);
 if(r.source)body+='<details class="inner"><summary>Excel 來源及原有備註</summary><p class="note rLine">'+esc(r.source)+'</p></details>';
 if(k==='handoff')body+=defs(r.roles.map(role=>[role,slots(raw(roleByName[role])).map(f=>contactLabel(raw(roleByName[role])[f])).join('／')]));
 if(k==='trip'){
  const cars=data.car.map(c=>raw(c.id)).filter(c=>c.code===r.code);
  body+='<div class="inner"><b>逐車配客</b>'+cars.map(c=>'<div class="subItem"><div>'+esc([c.number||'車號待填',c.driver||'司機待填',c.passengers||'乘客待填'].join(' · '))+'</div>'+edit('car',c.id,'編輯配車')+'</div>').join('')+'</div>';
 }
 body+=edit(k,r.id,k==='role'?'編輯崗位':k==='item'?'點算／編輯':'編輯');
 const peopleFields={item:['checker'],trip:['owner'],car:['driver'],photo:['owner'],av:['owner'],todo:['owner'],role:['p1','p2','p3'],crew:['name']}[k]||[];
 const label=({item:'點算',car:'司機',crew:'人員'})[k]||'負責';
 const otherPeople=k==='item' && r.owner!==r.checker ? peopleLine('負責',[r.owner]) : k==='photo' ? peopleLine('入鏡',[r.people]) : '';
 const people=k==='handoff' ? peopleLine('交收',r.roles.flatMap(role=>{const assigned=raw(roleByName[role]);return slots(assigned).map(key=>assigned[key])})) : peopleLine(label,peopleFields.map(f=>r[f]));
 const other=subKeys.filter(f=>!peopleFields.includes(f)).map(f=>esc(r[f])).filter(Boolean).join(' · ');
 const schedule=k==='trip' && r.time ? '<span class="inlineTime">'+esc(r.time)+'</span>' : '';
 return card(r,r[lead]||kindName(k),name,(schedule ? schedule+' '+esc(r.origin) : other)+' '+badge(status)+branch,body,otherPeople+people,lead==='time');
}
function kit(){
 const k=ui.category, opts=Object.keys(catNames);
 const countFor=key=>key==='meta'?'外拍方案及地點':key==='handoff'?'金器及人情責任':data[key].length+(key==='item'?' 筆清點':' 項');
 let html=title('執行清單','按工作需要查閱')+'<div class="categoryGrid">'+opts.map(v=>'<button data-act="category" data-value="'+v+'" class="'+(v===k?'on':'')+'" aria-pressed="'+(v===k)+'">'+catNames[v]+'<small>'+esc(countFor(v))+'</small></button>').join('')+'</div>';
 let current=k;if(k==='role'&&ui.group==='crew')current='crew';if(k==='trip'&&ui.group==='cars')current='car';if(k==='av'&&ui.group==='songs')current='song';
 let rows=data[current].map(r=>record(current,r.id));
 if(k==='item'){
  const checked=rows.filter(x=>x.status==='☑').length,delta=rows.filter(x=>x.status==='差異').length;
  html+=blockTitle('物資點算','已點 '+checked+' ／ '+rows.length+' · 差異 '+delta);
 }else html+=blockTitle(kindName(current));
 let choices=k==='role'?[['all','崗位指派'],['crew','人員名冊']]:k==='item'?[['all','所有環節'],...Array.from(new Set(rows.map(r=>r.section))).map(s=>[s,s])]:k==='trip'?[['all','全日車程'],['cars','逐車配客']]:k==='av'?[['all','主 Cue'],['songs','背景歌單']]:null;
 html+='<div class="tools">'+search('搜尋清單內容')+(choices?chooser('group',choices,ui.group,'清單篩選'):'')+'</div>';
 if(k==='item'&&ui.group!=='all')rows=rows.filter(r=>r.section===ui.group);
 rows=rows.filter(r=>textMatch(Object.keys(specs[current]).map(f=>r[f])));
 const n=rows.length;html+=board(rows.slice(0,ui.limit).map(r=>kitCard(current,r)));
 if(ui.limit<n)html+=button('more','顯示更多（餘下 '+(n-ui.limit)+' 項）','','secondary more');
 return html;
}
function floorplan(){
 return '<section class="floorplan" aria-labelledby="floorplanTitle"><div class="floorplanHead"><h2 id="floorplanTitle">婚宴席位圖</h2><a href="./seating-plan.pdf" target="_blank" rel="noopener">開啟原版 PDF</a></div>'+
   '<img src="./seating-plan.webp" width="1698" height="2400" alt="美高梅 Fantasy Box 婚宴席位圖，包括舞台、各枱位置、新人進場路線，以及男家同女家嘅枱號對照。"></section>';
}
function niceDate(iso){return new Date(iso).toLocaleString('zh-HK',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})}
function render(){
 $('#heroVenue').textContent=raw('settings').venue;
 $('#nav').innerHTML=navs.map(([k,s])=>'<button data-act="tab" data-value="'+k+'" class="'+(ui.tab===k?'on':'')+'" '+(ui.tab===k?'aria-current="page"':'')+'>'+icon(k)+esc(s)+'</button>').join('');
 document.querySelectorAll('.lockIcon').forEach(el=>el.innerHTML=icon('lock'));
 document.querySelectorAll('.staffLabel').forEach(el=>el.textContent=ui.staff?'工作人員選單':'工作人員入口');
 $('#mode').innerHTML=(ui.staff?'<div class="modeBar"><span>工作人員模式</span>'+button('logout','鎖定','','quiet')+'</div>':'')+(cached?'<div class="notice">正在重新連線，畫面保留上次收到嘅流程。</div>':'');
 if(ui.tab==='checkin')desk.mount($('#main'));
 else {desk.detach();$('#main').innerHTML=({timeline,person,kit,contact:contactPage,floorplan}[ui.tab])()}
 $('#localState').textContent=lastEdit?'最近更新 · '+niceDate(lastEdit):'已連接 · 婚禮當日流程';
}

const dialog=$('#dialog');let activeEdit=null,toastTimer;
function notify(msg){$('#toast').textContent=msg;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').textContent='',3700)}
function showDialog(head,kicker,body){
 $('#dialogTitle').textContent=head;$('#dialogKicker').textContent=kicker;$('#dialogBody').innerHTML=body;
 if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
}
function closeDialog(){if(dialog.open)dialog.close();activeEdit=null}
function staffDialog(){
 if(ui.staff){
  showDialog('工作人員選單','婚禮手冊','<div class="dialogContent"><div class="actions">'+button('gotoRoles','管理崗位')+button('edit','當日安排','data-kind="meta" data-id="settings"')+button('logout','鎖定編輯')+'</div></div>');return;
 }
 showDialog('工作人員解鎖','','<form id="loginForm"><div class="dialogContent login"><label>工作人員密碼<input class="field" id="pin" type="password" autocomplete="current-password" required></label><div class="formError" id="loginError" role="alert"></div></div><div class="formFoot">'+button('closeDialog','取消')+'<button class="primary" type="submit">解鎖編輯</button></div></form>');
 $('#pin').focus();
}
const optionsByField={
 'meta.plan':['待決定','A','B'],'event.status':['','待確認','已確認','已完成','不適用'],'task.status':['已指派','未分配','待確認','待核實','已完成','不適用'],
 'item.status':['☐','☑','差異','不適用'],'av.status':['否','是'],'photo.status':['否','是','不適用'],'todo.status':['未開始','進行中','已完成'],'todo.priority':['高','中','低'],'car.status':['未填','待確認','已確認','不適用'],'song.status':['未確認','已確認','不使用']};
const optionLabel=v=>({'':'未列狀態','☐':'☐ 未點算','☑':'☑ 已點算',A:'Plan A · 主教山',B:'Plan B · 雨天留 MGM'}[v]??v);
function formField(k,f,label,value){
 const options=optionsByField[k+'.'+f];const attrs=' class="field" name="'+esc(f)+'"';
 let control;
 if(options){
  const all=options.includes(value)?options:[value,...options];
  control='<select'+attrs+'>'+all.map(s=>'<option value="'+esc(s)+'"'+(s===value?' selected':'')+'>'+esc(optionLabel(s))+'</option>').join('')+'</select>';
 }else if(importantLong.has(f)||value.length>85){control='<textarea'+attrs+' rows="3">'+esc(value)+'</textarea>'}
 else{control='<input'+attrs+(/^p[123]$/.test(f)?' list="peopleSuggestions"':'')+' value="'+esc(value)+'">'}
 return '<label class="'+(importantLong.has(f)||value.length>85?'full':'')+'">'+esc(label)+control+'</label>';
}
function editDialog(k,id){
 if(!ui.staff||!baseline[id]||!specs[k])return;
 const r=record(k,id), fields={...specs[k]};
 if(k==='task'){
  delete fields.phase;delete fields.role;
  if(r.roleId)delete fields.note;
 } 
 if(k==='role'){for(const p of ['p1','p2','p3'].slice(r.slots))delete fields[p]}
 if(k==='contact')fields.name='姓名／公司（顯示名稱）';
 for(const readOnly of ({trip:['code','source'],photo:['code','source'],av:['code','source'],todo:['source'],item:['source']}[k]||[]))delete fields[readOnly];
 const initial={};
 for(const f of Object.keys(fields)){
  initial[f]=String(r[f]??'');
  if(k==='task'&&/^p[123]$/.test(f))initial[f]=r.names[Number(f[1])-1]||'';
 }
 activeEdit={k,id,initial,rev:revisions[id]||0};
 const people=[...new Set(data.contact.map(c=>raw(c.id).name).concat(data.task.flatMap(t=>[t.p1,t.p2,t.p3]).filter(Boolean)))];
 let text='';
 if(k==='role')text='儲存後，沿用呢個崗位嘅任務同清單會一齊更新。已另設嘅單次頂替會保留。';
 if(k==='task')text='呢度嘅指派只套用於今次任務。';
 if(k==='event')text='同步沿用呢個流程時間或地點嘅任務。原本另有集合時間嘅任務會保留各自安排。';
 if(k==='meta')text='選擇外拍方案後，流程、外拍任務、車程同必拍項目會跟住更新。';
 const dispute=k==='task' && baseline[id].dispute;
 let extras=dispute?'<p class="helpBox">'+esc(baseline[id].dispute)+'</p><label><input type="checkbox" name="_verified" '+(!r.disputed?'checked':'')+'> 已核實今次任務人選</label>':'';
 if(k==='task'&&r.roleId)extras+='<p>'+button('edit','轉去改整個「'+r.roleName+'」崗位','data-kind="role" data-id="'+r.roleId+'"','linkBtn')+'</p>';
 if(k==='task'&&r.roleId&&r.override)extras+='<label><input type="checkbox" name="_follow"> 取消今次獨立指派，重新跟隨崗位</label>';
 if(k==='role' && !r.verified)extras+='<label><input type="checkbox" name="_roleVerified"> 核實目前已填人選</label>';
 const human=r.title||r.name||r.dest||r.code||kindName(k);
 showDialog('編輯'+kindName(k),human,'<form id="editForm"><div class="dialogContent">'+(text?'<p class="help" style="margin-bottom:12px">'+esc(text)+'</p>':'')+'<datalist id="peopleSuggestions">'+people.map(p=>'<option value="'+esc(p)+'"></option>').join('')+'</datalist><div class="formGrid">'+Object.entries(fields).map(([f,l])=>formField(k,f,l,initial[f])).join('')+'</div><div class="panel" style="margin-top:12px" '+(extras?'':'hidden')+'>'+extras+'</div><p class="formError" id="editError" role="alert"></p></div><div class="formFoot">'+button('closeDialog','取消')+'<button class="primary" type="submit">儲存並同步</button></div></form>');
}
async function saveForm(form){
 if(!ui.staff||!activeEdit)return;
 const {k,id,initial,rev}=activeEdit, input=new FormData(form), vals={},delta={};
 for(const f of Object.keys(initial)){
  let v=canonicalNameText(String(input.get(f)??'').trim());
  if(/^p[123]$/.test(f))v=normalizeName(v);
  vals[f]=v;if(v!==initial[f])delta[f]=v;
 }
 const error=s=>{const field=form.querySelector('#editError');if(field && form.isConnected){field.textContent=s;field.scrollIntoView({block:'nearest'})}};
 if(('title' in vals && !vals.title && k!=='song')||('name' in vals&&!vals.name))return error('請填寫名稱。');
 if(k==='event'&&!vals.time)return error('請填寫流程時間或現場提示。');
 if(k==='car' && /^\d+$/.test(vals.seats) && /^\d+$/.test(vals.count) && Number(vals.count)>Number(vals.seats))return error('乘客人數多過可用座位，請核對。');
 if(k==='item'&&vals.status==='☑'&&!vals.actual && initial.status!=='☑')return error('請先填實點數量或核對記錄，再標示已點算。');
 if(k==='task'){
  const namesChanged=['p1','p2','p3'].some(f=>f in delta);
  const atOpen=sourceTask(id);
  const confirm=baseline[id].dispute && input.has('_verified');
  if(input.has('_follow')){
   delta.override=false;delta.verified=false;delta.followRole=true;
   for(const f of ['p1','p2','p3'])delete delta[f];
  }else if(namesChanged || (confirm && atOpen.disputed)){
   if(confirm && (!vals.p1||unresolved(vals.p1)))return error('請填寫核實後嘅人選。');
   delta.override=true;delta.followRole=false;
   for(const f of ['p1','p2','p3'])delta[f]=vals[f];
  }
  if(baseline[id].dispute && !input.has('_follow') && (namesChanged||confirm===atOpen.disputed))delta.verified=Boolean(confirm);
 }
 if(k==='role'&&(Object.keys(delta).some(f=>/^p[123]$/.test(f))||input.has('_roleVerified'))){
  if(input.has('_roleVerified')&&slots(raw(id)).some(f=>unresolved(vals[f])))return error('仲有人選待定，請先填妥相關位置。');
  delta.verified=slots(raw(id)).every(f=>!unresolved(vals[f]));
 }
 if(!Object.keys(delta).length){closeDialog();notify('內容冇改動');return}
 const submit=form.querySelector('button[type="submit"]');
 if(submit.disabled)return;
 submit.disabled=true;
 try{
  await api.save(id,delta,rev);
  if(form.isConnected)closeDialog();notify('已同步到全隊手冊');
 }catch(e){
  error(e.code?'未能儲存。請檢查網絡同編輯權限，再試一次。':e.message);
 }finally{submit.disabled=false}
}
function switchTab(tab){
 const url=new URL(location.href);
 if(linkedTabs.includes(tab))url.hash=tab;else if(linkedTabs.includes(url.hash.slice(1)))url.hash='';
 if(url.href!==location.href)history.replaceState(null,'',url);
 if(tab==='person' && ui.tab!=='person'){ui.person='*';ui.only='all'}ui.tab=tab;ui.search='';ui.limit=45;ui.open.clear();render();window.scrollTo({top:0,behavior:'instant'})}
function showPlan(){
 showDialog('外拍方案',planText(),'<div class="dialogContent panel"><p>'+esc(eventTime('e4-7'))+' 由新人同團隊決定當日安排。</p>'+defs([['Plan A','去主教山外拍，之後返 MGM。'],['Plan B','雨天留喺 MGM 天幕廣場及宴會廳拍攝。'],['目前方案',planText()]])+'<div class="actions">'+edit('meta','settings','更改方案')+button('jump','睇決定方案嘅流程','data-id="e4-7"')+'</div></div>');
}
on(document,'click',async e=>{
 const b=e.target.closest('button[data-act]');if(!b)return;
 e.preventDefault();
 const {act,value,id,kind}=b.dataset;
 switch(act){
 case 'staff':staffDialog();break;
 case 'logout':try{await api.logout();closeDialog();notify('已鎖定編輯')}catch{notify('未能登出，請再試一次。')}break;
 case 'closeDialog':closeDialog();break;
 case 'tab':switchTab(value);break;
 case 'phase':ui.phase=value;ui.open.clear();render();break;
 case 'category':ui.category=value;ui.group='all';ui.search='';ui.limit=45;ui.open.clear();render();break;
 case 'more':ui.limit+=50;render();break;
 case 'edit':editDialog(kind,id);break;
 case 'plan':showPlan();break;
 case 'gotoRoles':closeDialog();ui.category='role';ui.group='all';switchTab('kit');break;
 case 'jump':
  closeDialog();ui.tab='timeline';ui.phase=baseline[id].phase;ui.search='';ui.open.clear();ui.open.add(id);render();
  requestAnimationFrame(()=>{const d=document.querySelector('[data-row="'+id+'"]');if(d){d.style.scrollMarginTop='72px';d.scrollIntoView({block:'start'})}});break;
 }
});
on(document,'input',e=>{
 if(e.target.id!=='find'||e.isComposing)return;ui.search=e.target.value;ui.limit=45;
 const start=e.target.selectionStart;render();const next=$('#find');next.focus({preventScroll:true});try{next.setSelectionRange(start,start)}catch{}
});
on(document,'change',e=>{
 const k={personSelect:'person',only:'only',group:'group'}[e.target.id];if(!k)return;
 ui[k]=e.target.value;ui.open.clear();ui.limit=45;if(k==='person'){ui.only='all';ui.search=''}render();
});
on(document,'toggle',e=>{const el=e.target;if(!el.isConnected||!el.matches('details[data-row]'))return;if(el.open)ui.open.add(el.dataset.row);else ui.open.delete(el.dataset.row)},true);
on(document,'submit',async e=>{
 e.preventDefault();
 if(e.target.id==='editForm'){saveForm(e.target);return}
 if(e.target.id!=='loginForm')return;
 const form=e.target;const submit=form.querySelector('button[type="submit"]');
 if(submit.disabled)return;submit.disabled=true;
 try{await api.login(form.querySelector('#pin').value);if(form.isConnected)closeDialog();notify('已解鎖編輯')}
 catch(error){if(form.isConnected)form.querySelector('#loginError').textContent=error.code==='auth/network-request-failed'?'網絡未能連線，請再試。':'未能解鎖，請核對密碼同編輯權限。'}
 finally{submit.disabled=false}
});
return {
 sync(patch,versions,latest,fromCache){
  changes=patch;revisions=versions;lastEdit=latest;cached=fromCache;
  const searchActive=document.activeElement?.id==='find';
  const caret=searchActive?document.activeElement.selectionStart:null;
  render();if(searchActive && $('#find')){$('#find').focus({preventScroll:true});if(caret!==null)$('#find').setSelectionRange(caret,caret)}
 },
 setEditor(value){ui.staff=value;if(!value && dialog.open)closeDialog();render()},
 dispose(){desk.detach();events.abort();closeDialog();$('#dialogBody').replaceChildren();$('#nav').replaceChildren();$('#mode').replaceChildren();$('#heroVenue').textContent='MGM Macau';clearTimeout(toastTimer);$('#toast').textContent=''}
};
}
