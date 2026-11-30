// Class structure: class → sections → blocks → items. Pure logic, no page code.
import{uid,clone,fmt,showTime,ymd,addDays,dow,norm}from'./util.js';
export const newItem=(o={})=>({id:uid(),type:'pose',name:'',...o});
export const newBlock=(o={})=>({id:uid(),title:'',otherSide:false,rounds:1,items:[],...o});
export const newSection=(o={})=>({id:uid(),name:'New section',part:'',unit:'breaths',reps:false,options:[],notes:'',blocks:[newBlock()],...o});
export function fresh(o){ // deep copy with new ids so copies never share identity
  o=clone(o);
  for(const s of o.sections||[o]){if(s.id)s.id=uid();for(const b of s.blocks||[]){b.id=uid();for(const i of b.items||[])i.id=uid()}}
  return o;
}
export const copyBlocks=bs=>clone(bs).map(b=>({...b,id:uid(),items:b.items.map(i=>({...i,id:uid()}))}));
export function itemSec(it,sec,st,pose){
  if(it.type==='note')return 0;
  let per;
  if(it.hold!=null&&it.hold!=='') {const v=it.holdMax?(+it.hold+ +it.holdMax)/2:+it.hold;per=it.unit==='time'?v:v*st.breathSec}
  else if(it.cue)per=st.breathSec/2;
  else if(it.type==='rebound')per=st.reboundSec;
  else if(it.type==='transition')per=0;
  else if(it.count)per=pose?.repSec||2*st.breathSec;
  else if(pose?.repSec>10)per=pose.repSec; // flows only: a bare ab exercise has no length until one is set
  else per=sec.unit==='time'?0:st.defaultBreaths*st.breathSec;
  return per*(+it.count||1)*(it.side==='Both'?2:1);
}
export const blockSec=(b,sec,st,poses)=>b.items.reduce((t,i)=>t+itemSec(i,sec,st,poses.get(i.poseId)),0)*(+b.rounds||1)*(b.otherSide?2:1);
export const sectionSec=(s,st,poses)=>s.targetSec&&s.fixed?s.targetSec:s.blocks.reduce((t,b)=>t+blockSec(b,s,st,poses),0);
export function totals(c,st,poses){
  const parts=[];let total=0;
  for(const s of c.sections){
    const t=sectionSec(s,st,poses);total+=t;
    if(s.part){let p=parts.find(x=>x.name===s.part);if(!p)parts.push(p={name:s.part,sec:0,target:0,buffer:0,...(c.targets?.[s.part]||{})});p.sec+=t}
  }
  const buffer=parts.reduce((t,p)=>t+(+p.buffer||0),0);
  return{parts,total:total+buffer,buffer,target:(c.length||0)*60};
}
export const overUnder=(sec,target)=>{const d=Math.round(sec-target);return Math.abs(d)<1?'on target':fmt(Math.abs(d))+(d>0?' over':' under')};
export function holdText(it){
  if(it.hold==null||it.hold==='')return'';
  if(it.unit==='time')return(it.holdMax?showTime(+it.hold)+'–'+showTime(+it.holdMax):showTime(+it.hold));
  return it.hold+(it.holdMax?'–'+it.holdMax:'')+' breath'+(+it.hold===1&&!it.holdMax?'':'s');
}
export function sideText(it){return it.side==='Both'?'Both sides (R, L)':it.side==='Left'||it.side==='Right'?it.side:''}
export function itemName(it){return(it.name||'')+(it.variation?' – '+it.variation:'')}
export function detail(it){
  const a=[];
  if(it.count)a.push('×'+it.count);
  const h=holdText(it);if(h)a.push(h+(it.side==='Both'?' each side':''));
  if(it.cue)a.push(it.cue);
  if(it.side&&!(h&&it.side==='Both'))a.push(sideText(it));else if(it.side==='Both')a.push('R, L');
  if(it.alt)a.push('or '+it.alt);
  if(it.counter)a.push('counter pose');
  return a;
}
// Swap every block of a chunk instance for the library's current version.
export function refreshChunk(sec,inst,chunk){
  const i=sec.blocks.findIndex(b=>b.inst===inst);if(i<0)return;
  const nb=stampChunk(chunk,inst);
  const keep=sec.blocks.filter(b=>b.inst!==inst);
  keep.splice(sec.blocks.slice(0,i).filter(b=>b.inst!==inst).length,0,...nb);
  sec.blocks=keep;
}
export const stampChunk=(chunk,inst=uid())=>copyBlocks(chunk.blocks).map(b=>({...b,inst,chunkId:chunk.id,chunkName:chunk.name,chunkAt:chunk.updatedAt||0}));
export const unstamp=bs=>copyBlocks(bs).map(({inst,chunkId,chunkName,chunkAt,...b})=>b);
export function applyOption(sec,opt){
  const its=opt.items.map(i=>({...clone(i),id:uid()}));
  if(opt.replaces)for(const b of sec.blocks){
    const k=b.items.findIndex(i=>norm(i.name)===norm(opt.replaces));
    if(k>=0){b.items.splice(k,1,...its);return'replaced'}
  }
  (sec.blocks[sec.blocks.length-1]||(sec.blocks.push(newBlock()),sec.blocks[0])).items.push(...its);
  return'added';
}
export const sessionId=(date,time,type)=>(date+'_'+time+'_'+type).replace(/[^A-Za-z0-9_-]+/g,'-');
// Recurring slots and saved records merged into one list.
export function sessionsBetween(from,to,st,saved){
  const out=[],seen=new Set();
  for(const s of saved)if(s.date>=from&&s.date<=to){if(!s.removed)out.push(s);seen.add(s.id)}
  for(let d=from;d<=to;d=addDays(d,1))for(const r of st.schedule||[]){
    if(r.dow!==dow(d)||(r.start&&d<r.start)||(r.end&&d>r.end))continue;
    const id=sessionId(d,r.time,r.type);if(seen.has(id))continue;
    out.push({id,date:d,time:r.time,type:r.type,length:r.length,status:'planned',virtual:true});
  }
  return out.sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
}
export function freeze(c,pl,theme,texts){ // everything a past class needs, independent of later edits
  const used={};
  for(const s of c?.sections||[])for(const b of s.blocks)for(const i of b.items)if(i.textId&&texts.get(i.textId))used[i.textId]=clone(texts.get(i.textId));
  return{class:c?clone(c):null,playlist:pl?{name:pl.name,url:pl.url,group:pl.group}:null,theme:theme?clone(theme):null,texts:used,at:Date.now()};
}
