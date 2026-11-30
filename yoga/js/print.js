import{h,fmt,niceDate,niceTime,showTime}from'./util.js';
import{get,db,settings}from'./store.js';
import{detail,itemName,holdText,totals,sectionSec}from'./model.js';
import{route,render}from'./app.js';
const opt={style:'cue',notes:true,theme:true,scripts:false,playlist:true,times:false};
function load(r){
  if(r[1]==='session'){const s=get('sessions',r[2]),f=s?.frozen;return f?.class&&{c:f.class,pl:f.playlist,th:f.theme,texts:new Map(Object.entries(f.texts||{})),when:s,notes:s.notes,back:'#/history/'+encodeURIComponent(s.id)}}
  const c=get('classes',r[2]);if(!c)return null;const s=r[3]&&get('sessions',r[3]);
  return{c,pl:get('playlists',s?.playlistId||c.playlistId),th:get('themes',s?.themeId||c.themeId),texts:db.texts,when:s,back:r[3]?'#/schedule':'#/class/'+c.id};
}
const prefix=it=>it.type==='rebound'?'Rebound':it.type==='transition'?'Transition':'';
function line(it,d,o){
  const full=o.style==='full',pre=prefix(it),n=itemName(it),tx=d.texts.get(it.textId),p=full&&get('poses',it.poseId);
  return h('li',{class:'it-'+it.type},pre&&h('i',{},pre+(n?': ':'')),it.type==='note'?h('i',{},n):n,' ',h('span',{class:'d'},detail(it).join(' · ')),
    o.notes&&it.note&&h('div',{class:'n'},it.note),tx&&it.type!=='script'&&h('div',{class:'n'},tx.kind+': “'+tx.name+'”'+(it.textAt?' '+showTime(it.textAt)+' in':'')),
    full&&p&&(p.cues||p.sanskrit)&&h('div',{class:'n'},[p.sanskrit,p.cues].filter(Boolean).join(' – ')),
    o.scripts&&tx?.body&&h('div',{class:'script'},tx.body));
}
export function sheet(d,o){
  const{c}=d,st=settings();
  return h('div',{class:'sheet '+o.style},
    h('h1',{},c.name),h('p',{class:'sub'},[c.type,c.length&&c.length+' min',d.when&&niceDate(d.when.date,true)+' '+niceTime(d.when.time),o.playlist&&d.pl&&'♫ '+d.pl.name].filter(Boolean).join('  ·  ')),
    o.theme&&d.th&&h('div',{class:'theme'},h('b',{},'Theme: '+d.th.name),(o.style==='full'||o.scripts)&&d.th.body&&h('div',{class:'script'},d.th.body)),
    o.notes&&(c.notes||d.notes)&&h('div',{class:'theme'},[c.notes,d.notes].filter(Boolean).join(' / ')),
    h('div',{class:'cols'},c.sections.map(s=>h('section',{},h('h2',{},s.name,o.times&&h('small',{},' ~'+fmt(sectionSec(s,st,db.poses)))),o.notes&&s.notes&&h('p',{class:'n'},s.notes),
      s.blocks.filter(b=>b.items.length).map(b=>h('div',{class:'pb'},(b.title||b.rounds>1)&&h('h3',{},b.title+(b.rounds>1?' ×'+b.rounds:'')),h('ul',{},b.items.map(i=>line(i,d,o))),b.otherSide&&h('p',{class:'rep'},'↻ Repeat other side')))))));
}
export function printView(r){
  const d=load(r);if(!d)return h('p',{},'Not found.');
  const page=h('div',{class:'page'});
  const draw=()=>{page.replaceChildren(sheet(d,opt));requestAnimationFrame(()=>fit(page))};
  const ck=(k,l)=>h('label',{class:'check'},h('input',{type:'checkbox',checked:opt[k],onchange:e=>{opt[k]=e.target.checked;draw()}}),l);
  draw();
  return h('div',{},h('div',{class:'printbar'},h('a',{class:'btn',href:d.back},'← Back'),h('select',{onchange:e=>{opt.style=e.target.value;draw()}},[['cue','Cue sheet'],['full','Full detail']].map(([v,l])=>h('option',{value:v,selected:v===opt.style},l))),ck('notes','Notes'),ck('theme','Theme'),ck('scripts','Scripts'),ck('playlist','Playlist'),ck('times','Times'),h('button',{class:'primary',onclick:()=>{const t=document.title;document.title=d.c.name+(d.when?' '+d.when.date:'');print();document.title=t}},'Print / Save PDF')),page);
}
// Cue sheets shrink to a single letter page while staying at least 9pt.
function fit(page){
  const s=page.firstChild;if(!s)return;
  if(!s.classList.contains('cue')){s.style.fontSize='11pt';return}
  let z=13;do{s.style.fontSize=z+'pt';z-=.25}while(s.scrollHeight>96*9.9&&z>=9);
}
let size=+(localStorage.getItem('yoga-teach')||24),lock=null;
export function teachView(r){
  const d=load(r);if(!d)return h('p',{},'Not found.');
  navigator.wakeLock?.request('screen').then(l=>{lock?.release?.();lock=l}).catch(()=>{});
  const body=h('div',{class:'tbody',style:'font-size:'+size+'px'},sheet(d,{style:'teach',notes:true,theme:true,scripts:true,playlist:true}));
  const z=n=>{size=Math.min(48,Math.max(14,size+n));body.style.fontSize=size+'px';localStorage.setItem('yoga-teach',size)};
  return h('div',{},h('div',{class:'printbar'},h('a',{class:'btn',href:d.back,onclick:()=>{lock?.release?.();lock=null}},'← Done'),h('button',{onclick:()=>z(-2),'aria-label':'Smaller text'},'A−'),h('button',{onclick:()=>z(2),'aria-label':'Larger text'},'A+'),
    h('select',{'aria-label':'Jump to section',onchange:e=>body.querySelectorAll('section')[+e.target.value]?.scrollIntoView({behavior:'smooth'})},d.c.sections.map((s,i)=>h('option',{value:i},s.name)))),body);
}
