import{h,add,uid,clone,fmt,parseTime,showTime,byName,norm}from'./util.js';
import{all,get,put,db,settings}from'./store.js';
import{toast,modal,form,field,sel,pick,pickPose,pickPlaylist,pickTheme,confirmBox}from'./ui.js';
import{newItem,newBlock,newSection,itemSec,blockSec,sectionSec,totals,overUnder,detail,itemName,stampChunk,unstamp,refreshChunk,applyOption,copyBlocks}from'./model.js';
import{render,route}from'./app.js';
import{editTheme,editPose,editText}from'./library.js';
// The thing being edited: a class, or a library chunk shown as a one-section class.
let cur=null,kind='',dirty=false,timer=null,undo=[],redo=[],before=null,moveId=null;
const closed=new Set();
export const editorHasFocus=()=>!!cur;
export function flushEditor(){if(cur&&dirty){clearTimeout(timer);dirty=false;saveNow()}}
function saveNow(){
  if(kind==='class')put('classes',cur);
  else{const s=cur.sections[0];put('chunks',{...get('chunks',cur.id),id:cur.id,name:cur.name,section:s.name,unit:s.unit,reps:s.reps,blocks:unstamp(s.blocks),notes:s.notes||''})}
}
export function editorRemote(ids){ // another device saved. Returns whether to redraw.
  if(kind!=='class'||!cur||!ids.includes(cur.id))return true;
  if(dirty)return false;
  const n=get('classes',cur.id);if(n&&n.updatedAt===cur.updatedAt)return false;
  if(n&&JSON.stringify({...n,updatedAt:0})===JSON.stringify({...cur,updatedAt:0})){cur.updatedAt=n.updatedAt;return false}
  cur=n?clone(n):null;undo=[];redo=[];before=JSON.stringify(cur);return true;
}
function changed(redraw=true){
  const now=JSON.stringify(cur);
  if(before!==now){undo.push(before);if(undo.length>60)undo.shift();redo=[];before=now}
  dirty=true;clearTimeout(timer);timer=setTimeout(flushEditor,700);
  if(redraw)render();
}
function step(from,to){if(!from.length)return;to.push(JSON.stringify(cur));cur=JSON.parse(from.pop());before=JSON.stringify(cur);dirty=true;flushEditor();render()}
export function editorView(r){
  const k=r[2]==='chunk'?'chunk':'class';
  if(!cur||cur.id!==r[1]||kind!==k){
    flushEditor();kind=k;undo=[];redo=[];moveId=null;
    if(k==='class')cur=get('classes',r[1])?clone(get('classes',r[1])):null;
    else{const c=get('chunks',r[1]);cur=c?{id:c.id,name:c.name,type:'Chunk',length:0,sections:[newSection({id:'s',name:c.section,unit:c.unit||'breaths',reps:!!c.reps,blocks:clone(c.blocks),notes:c.notes||''})]}:null}
    before=JSON.stringify(cur);
  }
  if(!cur)return h('p',{},'This class isn’t here any more.');
  const st=settings(),t=totals(cur,st,db.poses),chunk=kind==='chunk';
  const pl=get('playlists',cur.playlistId),th=get('themes',cur.themeId);
  return h('div',{class:'editor'},
    h('div',{class:'row wrap'},h('input',{class:'title grow',value:cur.name,'aria-label':'Name',oninput:e=>{cur.name=e.target.value;changed(false)}}),
      h('button',{onclick:()=>step(undo,redo),disabled:!undo.length},'Undo'),h('button',{onclick:()=>step(redo,undo),disabled:!redo.length},'Redo'),
      chunk?h('a',{class:'btn',href:'#/library/chunks'},'Done'):[h('a',{class:'btn',href:'#/teach/class/'+cur.id},'Teach view'),h('a',{class:'btn primary',href:'#/print/class/'+cur.id},'Print / PDF')]),
    !chunk&&h('div',{class:'slots'},
      btn('Type and length',cur.type+' · '+cur.length+' min'+(cur.template?' · template':''),editDetails),
      btn('Playlist',pl?.name,async()=>{const x=await pickPlaylist(cur.type);if(x){cur.playlistId=x.none?null:x.id;changed()}}),
      btn('Theme / Dharma Talk',th?.name,async()=>{const x=await pickTheme();if(!x)return;if(x.create){const n=await editTheme({id:uid(),name:x.create});if(n)cur.themeId=n.id}else cur.themeId=x.none?null:x.id;changed()})),
    !chunk&&h('div',{class:'totals'},h('b',{class:Math.abs(t.total-t.target)>90?'off':'good'},'Est. '+fmt(t.total)+' of '+fmt(t.target)+' · '+overUnder(t.total,t.target)),
      t.parts.map(p=>h('button',{class:'chip',onclick:()=>editTarget(p),title:'Change target'},p.name+' '+fmt(p.sec)+(p.target?' / '+fmt(p.target)+' ('+overUnder(p.sec,p.target)+')':'')+(p.buffer?' + '+fmt(p.buffer)+' setup':'')))),
    !chunk&&field('Class notes',h('textarea',{rows:2,value:cur.notes||'',oninput:e=>{cur.notes=e.target.value;changed(false)}})),
    cur.sections.map((s,i)=>sectionEl(s,i,st,chunk)),
    !chunk&&h('button',{class:'wide',onclick:async()=>{const r=await form('Add section',{name:'',unit:'breaths'},secFields());if(r){cur.sections.push(newSection(r));changed()}}},'+ Section'));
}
const btn=(l,v,fn)=>h('button',{class:'slot',onclick:fn},h('small',{},l),v||h('i',{},'Choose…'));
const secFields=()=>[{k:'name',label:'Name',required:true},{k:'part',label:'Part of class (groups the time, e.g. Yang, Yin)'},{k:'unit',label:'Holds are usually in',type:'select',options:[['breaths','Breaths'],['time','Minutes and seconds']]},{k:'reps',label:'Show reps',type:'checkbox'}];
async function editDetails(){
  const r=await form('Class details',{type:cur.type,length:cur.length,template:cur.template},[{k:'type',label:'Class type',list:'types',required:true},{k:'length',label:'Length (minutes)',type:'number',min:1},{k:'template',label:'This is a template for new classes',type:'checkbox'}]);
  if(r){Object.assign(cur,r);changed()}
}
async function editTarget(p){
  const r=await form(p.name+' target',{t:showTime(p.target)||'',b:showTime(p.buffer)||''},[{k:'t',label:'Planned time',ph:'24m',hint:'Like 24m, 90s or 1:30. Includes rebounds.'},{k:'b',label:'Extra for setup and transitions',ph:'6m'}]);
  if(!r)return;cur.targets={...cur.targets,[p.name]:{target:parseTime(r.t)||0,buffer:parseTime(r.b)||0}};changed();
}
function sectionEl(s,si,st,chunk){
  const open=!closed.has(s.id);
  return h('section',{class:'section',dataset:{sec:s.id}},
    h('header',{class:'row'},h('button',{class:'icon','aria-label':open?'Collapse':'Expand',onclick:()=>{open?closed.add(s.id):closed.delete(s.id);render()}},open?'▾':'▸'),h('h2',{class:'grow'},s.name,s.part&&h('small',{},' '+s.part)),h('span',{class:'time'},fmt(sectionSec(s,st,db.poses))),
      h('button',{class:'icon','aria-label':'Section menu',onclick:()=>sectionMenu(s,si,chunk)},'⋯')),
    open&&[s.notes&&h('p',{class:'note'},s.notes),
      s.blocks.map((b,bi)=>blockEl(s,b,bi,st)),
      h('div',{class:'row wrap addbar'},h('button',{onclick:()=>addPose(s)},'+ Pose'),h('button',{onclick:()=>addOther(s)},'+ Other'),h('button',{onclick:()=>addChunk(s)},'+ Chunk'),h('button',{onclick:()=>{s.blocks.push(newBlock({title:'New group'}));changed()}},'+ Group'),
        moveId&&h('button',{class:'primary',onclick:()=>{moveTo(s.id,s.blocks.at(-1)?.id,null)}},'Move here')),
      s.options?.length?h('div',{class:'chips'},h('small',{},'Options:'),s.options.map(o=>h('button',{class:'chip',onclick:()=>{const x=applyOption(s,o);changed();toast(o.label+' '+x)}},'+ '+o.label))):null]);
}
function blockEl(s,b,bi,st){
  const first=b.inst&&s.blocks[bi-1]?.inst!==b.inst,ch=get('chunks',b.chunkId);
  const head=b.title||b.otherSide||b.rounds>1||s.blocks.length>1;
  return[first&&h('div',{class:'inst row'},h('span',{class:'grow'},'▣ '+b.chunkName),ch&&(ch.updatedAt||0)>(b.chunkAt||0)&&h('button',{onclick:()=>{refreshChunk(s,b.inst,ch);changed();toast('Updated from library','Undo',()=>step(undo,redo))}},'Update from library'),
      h('button',{onclick:()=>swapChunk(s,b.inst)},'Swap'),h('button',{onclick:()=>{s.blocks=s.blocks.filter(x=>x.inst!==b.inst);if(!s.blocks.length)s.blocks.push(newBlock());changed()}},'Remove')),
    h('div',{class:'block'+(b.inst?' inchunk':'')+(b.otherSide?' other':''),dataset:{block:b.id,sec:s.id}},
      head?h('div',{class:'bhead row'},h('b',{class:'grow'},b.title||(b.otherSide?'Flow':'')),b.rounds>1&&h('span',{class:'tag'},'×'+b.rounds),h('span',{class:'time'},fmt(blockSec(b,s,st,db.poses))),h('button',{class:'icon','aria-label':'Group menu',onclick:()=>blockMenu(s,b)},'⋯')):null,
      b.items.map(it=>itemEl(s,b,it,st)),
      !b.items.length&&h('p',{class:'muted empty'},'Empty. Add a pose or drag one here.'),
      b.otherSide&&h('div',{class:'repeat'},'↻ Repeat other side'))];
}
function itemEl(s,b,it,st){
  const p=get('poses',it.poseId),tx=get('texts',it.textId),sec=itemSec(it,s,st,p);
  const missing=s.unit==='time'&&it.type==='pose'&&!sec;
  return h('div',{class:'item '+it.type+(it.counter?' counter':'')+(moveId===it.id?' moving':''),dataset:{item:it.id}},
    h('span',{class:'handle',title:'Drag to move','aria-hidden':'true',onpointerdown:e=>drag(e,it.id)},'⠿'),
    h('button',{class:'ibody grow',onclick:()=>editItem(s,b,it)},h('span',{class:'iname'},it.type==='rebound'?'Rebound'+(it.name?': ':''):it.type==='transition'?'Transition'+(it.name?': ':''):'',itemName(it)),
      h('span',{class:'idet'},detail(it).join(' · '),missing&&h('em',{},' set a time')),it.note&&h('span',{class:'inote'},it.note),tx&&h('span',{class:'inote'},'“'+tx.name+'”'+(it.textAt?' at '+showTime(it.textAt)+' in':''))),
    h('span',{class:'time'},sec?fmt(sec):''),
    moveId&&moveId!==it.id&&h('button',{onclick:()=>moveTo(s.id,b.id,it.id)},'Here'),
    h('button',{class:'icon','aria-label':'Options for '+it.name,onclick:()=>itemMenu(s,b,it)},'⋯'));
}
const menu=(title,acts)=>modal(title,c=>h('div',{class:'menu'},acts.filter(Boolean).map(([l,fn,cls])=>h('button',{class:cls||'',onclick:()=>{c();fn()}},l))));
function itemMenu(s,b,it){
  const i=b.items.indexOf(it);
  menu(itemName(it)||'Item',[['Edit',()=>editItem(s,b,it)],it.type!=='note'&&['Swap pose',()=>swap(it)],['Duplicate',()=>{b.items.splice(i+1,0,{...clone(it),id:uid()});changed()}],
    i>0&&['Move up',()=>{b.items.splice(i,1);b.items.splice(i-1,0,it);changed()}],i<b.items.length-1&&['Move down',()=>{b.items.splice(i,1);b.items.splice(i+1,0,it);changed()}],
    ['Move somewhere else…',()=>{moveId=it.id;render();toast('Now tap “Here” next to a pose, or “Move here” in a section','Cancel',()=>{moveId=null;render()})}],
    ['Remove',()=>{b.items.splice(i,1);changed();toast('Removed','Undo',()=>step(undo,redo))},'danger']]);
}
function blockMenu(s,b){
  const i=s.blocks.indexOf(b);
  menu(b.title||'Group',[['Name, rounds and repeat',async()=>{const r=await form('Group',{title:b.title,rounds:b.rounds||1,otherSide:b.otherSide},[{k:'title',label:'Name'},{k:'rounds',label:'Rounds',type:'number',min:1},{k:'otherSide',label:'Repeat other side',type:'checkbox'}]);if(r){Object.assign(b,r);changed()}}],
    ['Save as a chunk',()=>saveChunk(s,[b],b.title)],['Duplicate',()=>{s.blocks.splice(i+1,0,copyBlocks([b])[0]);changed()}],i>0&&['Move up',()=>{s.blocks.splice(i,1);s.blocks.splice(i-1,0,b);changed()}],i<s.blocks.length-1&&['Move down',()=>{s.blocks.splice(i,1);s.blocks.splice(i+1,0,b);changed()}],
    ['Remove group',()=>{s.blocks.splice(i,1);if(!s.blocks.length)s.blocks.push(newBlock());changed();toast('Removed','Undo',()=>step(undo,redo))},'danger']]);
}
function sectionMenu(s,i,chunk){
  const L=cur.sections;
  menu(s.name,[['Section settings',async()=>{const r=await form('Section',{...s},secFields());if(r){for(const k of['name','part','unit','reps'])s[k]=r[k];changed()}}],
    ['Section note',async()=>{const r=await form('Section note',{notes:s.notes},[{k:'notes',label:'Note',type:'area'}]);if(r){s.notes=r.notes;changed()}}],
    ['Replace everything with a chunk',()=>addChunk(s,true)],['Save section as a chunk',()=>saveChunk(s,s.blocks,s.name)],['Add an option button',()=>addOption(s)],s.options?.length&&['Remove an option button',async()=>{const r=await pick('Remove option',s.options.map((o,k)=>({id:k,name:o.label})));if(r){s.options.splice(r.id,1);changed()}}],
    !chunk&&i>0&&['Move up',()=>{L.splice(i,1);L.splice(i-1,0,s);changed()}],!chunk&&i<L.length-1&&['Move down',()=>{L.splice(i,1);L.splice(i+1,0,s);changed()}],
    !chunk&&['Duplicate section',()=>{const n=clone(s);n.id=uid();n.blocks=copyBlocks(n.blocks);L.splice(i+1,0,n);changed()}],
    !chunk&&['Remove section',()=>{L.splice(i,1);changed();toast(s.name+' removed','Undo',()=>step(undo,redo))},'danger']]);
}
async function choose(title){const r=await pickPose(title);if(!r)return null;if(r.create){const p=await editPose({id:uid(),name:r.create,styles:['Yang']});return p||null}return get('poses',r.id)}
async function addPose(s){const p=await choose();if(!p)return;s.blocks.at(-1).items.push(newItem({poseId:p.id,name:p.name,side:p.sided&&s.unit==='time'?'Both':''}));changed()}
async function swap(it){const p=await choose('Swap '+it.name+' for…');if(!p)return;it.poseId=p.id;it.name=p.name;it.variation='';changed()}
function addOther(s){
  const push=o=>{s.blocks.at(-1).items.push(newItem(o));changed()};
  menu('Add',[['Rebound',async()=>{const r=await form('Rebound',{},[{k:'name',label:'What happens?',ph:'Windshield wipers'}]);if(r)push({type:'rebound',name:r.name||''})}],['Transition',async()=>{const r=await form('Transition',{},[{k:'name',label:'What happens?'}]);if(r)push({type:'transition',name:r.name||''})}],
    ['Poem, meditation or breathwork script',async()=>{const t=await chooseText();if(t)push({type:'script',name:t.name,textId:t.id,hold:t.sec||null,unit:'time'})}],['Note',async()=>{const r=await form('Note',{},[{k:'name',label:'Note',type:'area'}]);if(r?.name)push({type:'note',name:r.name})}]]);
}
async function chooseText(){const r=await pick('Choose a script',all('texts').sort(byName).map(t=>({id:t.id,name:t.name,sub:t.kind,tags:[t.kind]})),{create:'New script',filters:['Poem','Meditation','Breathwork']});if(!r)return null;return r.create?editText({id:uid(),name:r.create,kind:'Poem'}):get('texts',r.id)}
const chunkRows=s=>all('chunks').sort((a,b)=>((b.section===s.name)-(a.section===s.name))||(a.section||'').localeCompare(b.section||'')||byName(a,b)).map(c=>({id:c.id,name:c.name,sub:c.section+' · '+c.blocks.flatMap(b=>b.items.map(i=>i.name)).slice(0,5).join(', '),tags:[c.section]}));
const pickChunk=async s=>{const r=await pick('Choose a chunk',chunkRows(s),{filters:[...new Set(all('chunks').map(c=>c.section))]});return r&&get('chunks',r.id)};
async function addChunk(s,replace){const c=await pickChunk(s);if(!c)return;const nb=stampChunk(c);s.blocks=replace||!s.blocks.some(b=>b.items.length)?nb:[...s.blocks,...nb];changed()}
async function swapChunk(s,inst){const c=await pickChunk(s);if(c){refreshChunk(s,inst,c);changed()}}
async function saveChunk(s,blocks,name){
  const r=await form('Save as a chunk',{name:name||'',section:s.name},[{k:'name',label:'Chunk name',required:true},{k:'section',label:'For section',list:'sections'}]);
  if(!r)return;put('chunks',{id:uid(),name:r.name,section:r.section,unit:s.unit,reps:s.reps,blocks:unstamp(blocks)});toast('Saved to the library');
}
async function addOption(s){
  const p=await choose('Which pose is the option?');if(!p)return;
  const r=await form('Option: '+p.name,{replaces:''},[{k:'replaces',label:'When used…',type:'select',options:[['','Add at the end of the section'],...s.blocks.flatMap(b=>b.items).filter(i=>i.type==='pose').map(i=>[i.name,'Replace '+i.name])]}]);
  if(r){(s.options??=[]).push({label:p.name,replaces:r.replaces,items:[newItem({poseId:p.id,name:p.name})]});changed()}
}
function editItem(s,b,it){
  const p=get('poses',it.poseId),o=clone(it);
  if(it.type==='note')return form('Note',{name:it.name},[{k:'name',label:'Note',type:'area'}]).then(r=>{if(r){it.name=r.name;changed()}});
  o.unit=o.hold!=null?o.unit||'breaths':o.unit||s.unit;
  modal(o.type==='rebound'?'Rebound':o.type==='transition'?'Transition':o.name,(close,body)=>{
    const num=h('input',{value:o.hold==null?'':o.unit==='time'?showTime(+o.hold):o.hold,inputmode:o.unit==='time'?'text':'decimal','aria-label':'Hold'}),max=h('input',{value:o.holdMax?(o.unit==='time'?showTime(+o.holdMax):o.holdMax):'','aria-label':'Up to'}),
      quick=h('div',{class:'chips'}),err=h('p',{class:'err'});
    const q=()=>quick.replaceChildren(...(o.unit==='time'?['30s','1m','2m','3m','4m','5m']:['1','3','5','8','10']).map(v=>h('button',{type:'button',class:'chip',onclick:()=>{num.value=v;max.value=''}},v)));q();
    const unit=sel([['breaths','breaths'],['time','min/sec']],o.unit,v=>{o.unit=v;num.value='';max.value='';q()});
    const txt=h('span');const showTxt=()=>txt.replaceChildren(h('button',{type:'button',onclick:async()=>{const t=await chooseText();if(t){o.textId=t.id;showTxt()}}},get('texts',o.textId)?.name||'Attach poem or script'),o.textId?h('button',{type:'button',onclick:()=>{o.textId=null;showTxt()}},'Remove'):'');showTxt();
    const at=h('input',{value:o.textAt?showTime(o.textAt):'',placeholder:'1m'});
    const bind=k=>e=>{o[k]=e.target.value};
    const done=e=>{
      e.preventDefault();
      const v=x=>x.trim()===''?null:o.unit==='time'?parseTime(x):(isFinite(+x)&&+x>0?+x:NaN);
      const a=v(num.value),m=v(max.value);
      if((num.value.trim()&&!a)||(max.value.trim()&&!m)){err.textContent=o.unit==='time'?'Write time like 2m, 90s or 1:30.':'Write breaths as a number.';return}
      o.hold=a;o.holdMax=m&&m>a?m:null;o.textAt=parseTime(at.value);o.count=o.count?+o.count:null;
      Object.assign(it,o);close();changed();
    };
    return h('form',{onsubmit:done},
      o.type==='pose'?h('div',{class:'row wrap'},h('button',{type:'button',onclick:()=>{close();swap(it)}},'Swap pose'),p&&h('button',{type:'button',onclick:()=>{close();editPose(p)}},'Open in library')):field(o.type==='script'?'Title':'What happens?',h('input',{value:o.name,oninput:bind('name')})),
      o.type==='pose'&&field('Variation',h('input',{value:o.variation||'',list:'vars',oninput:bind('variation')})),p&&h('datalist',{id:'vars'},(p.variations||[]).map(v=>h('option',{value:v.name}))),
      h('div',{class:'row holdrow'},field('Hold',num),field('up to',max),field('in',unit)),quick,
      (s.reps||o.count||p?.repSec)&&field(p?.repSec>10?'Rounds':'Reps',h('input',{type:'number',min:1,value:o.count||'',oninput:bind('count')})),
      o.type==='pose'&&field('Side',sel([['','—'],['Both','Both sides'],['Right','Right'],['Left','Left']],o.side||'',v=>o.side=v)),
      o.type==='pose'&&s.unit!=='time'&&field('Breath cue',sel([['','—'],['inhale','Inhale'],['exhale','Exhale']],o.cue||'',v=>o.cue=v)),
      o.type==='pose'&&field('Alternative students can take',h('input',{value:o.alt||'',oninput:bind('alt')})),
      o.type==='pose'&&h('label',{class:'check'},h('input',{type:'checkbox',checked:o.counter,onchange:e=>o.counter=e.target.checked}),'Counter pose'),
      field('Note',h('textarea',{rows:2,value:o.note||'',oninput:bind('note')})),
      o.type!=='script'&&field('Script',txt),o.type!=='script'&&field('Start script after',at),
      p?.counters?.length?h('div',{class:'chips'},h('small',{},'Add a counter pose after:'),p.counters.map(id=>get('poses',id)).filter(Boolean).map(c=>h('button',{type:'button',class:'chip',onclick:()=>{b.items.splice(b.items.indexOf(it)+1,0,newItem({poseId:c.id,name:c.name,counter:true}));close();changed()}},'+ '+c.name))):null,
      p&&(p.cues||p.cautions)&&h('p',{class:'muted small'},[p.cues,p.cautions&&'Caution: '+p.cautions].filter(Boolean).join(' ')),err,
      h('div',{class:'row end'},h('button',{type:'button',onclick:()=>close()},'Cancel'),h('button',{class:'primary'},'Done')));
  });
}
function findItem(id){for(const s of cur.sections)for(const b of s.blocks){const i=b.items.findIndex(x=>x.id===id);if(i>=0)return{s,b,i}}}
function moveTo(secId,blockId,beforeId){
  const f=findItem(moveId);moveId=null;if(!f)return render();
  place(f,secId,blockId,beforeId);
}
function place(f,secId,blockId,beforeId){
  const[it]=f.b.items.splice(f.i,1);
  const b=cur.sections.find(x=>x.id===secId)?.blocks.find(x=>x.id===blockId);
  if(!b){f.b.items.splice(f.i,0,it);return render()}
  const k=beforeId?b.items.findIndex(x=>x.id===beforeId):-1;
  k<0?b.items.push(it):b.items.splice(k,0,it);changed();
}
function drag(e,id){
  e.preventDefault();
  const el=e.target.closest('.item'),line=h('div',{class:'dropline'});let spot=null,y=e.clientY,x=e.clientX,raf;
  el.classList.add('dragging');e.target.setPointerCapture(e.pointerId);
  const loop=()=>{if(y<90)scrollBy(0,-12);else if(y>innerHeight-90)scrollBy(0,12);look();raf=requestAnimationFrame(loop)};
  const look=()=>{
    const blk=document.elementsFromPoint(Math.min(Math.max(x,20),innerWidth-20),y).map(n=>n.closest?.('.block')).find(Boolean);if(!blk)return;
    const items=[...blk.querySelectorAll('.item')];
    const nx=items.find(n=>{const r=n.getBoundingClientRect();return y<r.top+r.height/2});
    const s={sec:blk.dataset.sec,block:blk.dataset.block,before:nx?.dataset.item||null};
    if(spot&&s.block===spot.block&&s.before===spot.before)return;
    spot=s;nx?blk.insertBefore(line,nx):blk.insertBefore(line,blk.querySelector('.repeat'));
  };
  const move=v=>{y=v.clientY;x=v.clientX};
  const end=v=>{cancelAnimationFrame(raf);e.target.removeEventListener('pointermove',move);e.target.removeEventListener('pointerup',end);e.target.removeEventListener('pointercancel',end);line.remove();el.classList.remove('dragging');
    if(v.type==='pointerup'&&spot&&spot.before!==id){const f=findItem(id);if(f)place(f,spot.sec,spot.block,spot.before)}};
  e.target.addEventListener('pointermove',move);e.target.addEventListener('pointerup',end);e.target.addEventListener('pointercancel',end);loop();
}
