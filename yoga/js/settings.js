import{h,today,niceTime,fmt,parseTime,showTime}from'./util.js';
import{all,settings,saveSettings,bulk,exportAll,signOut,status,COLS}from'./store.js';
import{form,field,toast,confirmBox,sel}from'./ui.js';
import{render}from'./app.js';
const DAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
export function settingsView(){
  const st=settings();
  const num=(k,l,hint,step=1)=>field(l,h('input',{type:'number',min:0,step,value:st[k],onchange:e=>{if(+e.target.value>0){saveSettings({[k]:+e.target.value});toast('Saved')}}}),hint);
  const slot=async(r,i)=>{
    const n=await form(r?'Weekly class':'Add weekly class',r?{...r,dow:String(r.dow)}:{dow:'1',time:'19:00',length:60,start:today(),type:st.types[0]},[{k:'type',label:'Class type',list:'types',required:true},{k:'dow',label:'Day',type:'select',options:DAYS.map((d,j)=>[String(j),d])},{k:'time',label:'Time',type:'time',required:true},{k:'length',label:'Length (minutes)',type:'number',min:1},{k:'start',label:'First date',type:'date'},{k:'end',label:'Last date (optional)',type:'date',hint:'To change a class time, end the old one and add a new one, so past weeks stay as they were.'}],{remove:r?'Remove':null});
    if(!n)return;const s=[...st.schedule];
    if(n==='remove')s.splice(i,1);else{n.dow=+n.dow;r?s.splice(i,1,n):s.push(n)}
    saveSettings({schedule:s});render();
  };
  return[h('h1',{},'Settings'),
    h('section',{class:'card'},h('h2',{},'Weekly schedule'),st.schedule.map((r,i)=>h('div',{class:'row line'},h('span',{class:'grow'},DAYS[r.dow]+' '+niceTime(r.time)+' · '+r.type+(r.end?' (until '+r.end+')':'')),h('button',{onclick:()=>slot(r,i)},'Edit'))),h('button',{onclick:()=>slot()},'+ Weekly class')),
    h('section',{class:'card'},h('h2',{},'Timing estimates'),num('breathSec','Seconds per breath','',0.5),num('defaultBreaths','Breaths assumed when a pose has no hold',''),num('reboundSec','Seconds assumed for an untimed rebound','')),
    h('section',{class:'card'},h('h2',{},'Class types'),field('One per line',h('textarea',{rows:3,value:st.types.join('\n'),onchange:e=>{const t=e.target.value.split('\n').map(x=>x.trim()).filter(Boolean);if(t.length){saveSettings({types:t});toast('Saved')}}}))),
    h('section',{class:'card'},h('h2',{},'Look'),sel([['','Match my device'],['light','Light'],['dark','Dark']],localStorage.getItem('yoga-theme')||'',v=>{if(v){localStorage.setItem('yoga-theme',v);document.documentElement.dataset.theme=v}else{localStorage.removeItem('yoga-theme');delete document.documentElement.dataset.theme}})),
    h('section',{class:'card'},h('h2',{},'Import and backup'),h('p',{class:'muted'},COLS.filter(c=>c!=='settings').map(c=>all(c).length+' '+c).join(' · ')),
      h('div',{class:'row wrap'},h('label',{class:'btn primary'},'Import file',h('input',{type:'file',accept:'.json,application/json',hidden:true,onchange:e=>imp(e.target.files[0])})),
      h('button',{onclick:()=>{const a=h('a',{href:URL.createObjectURL(new Blob([JSON.stringify(exportAll())],{type:'application/json'})),download:'yoga-backup-'+today()+'.json'});a.click()}},'Download backup'))),
    h('section',{class:'card'},h('p',{},'Signed in as '+status.user.email),h('button',{onclick:async()=>{if(await confirmBox('Sign out?',status.pending?'Some changes have not synced yet and would be LOST. Connect to the internet and wait for “Saved” first.':'This also removes the offline copy from this device.',status.pending?'Sign out and lose them':'Sign out'))signOut()}},'Sign out'))];
}
async function imp(file){
  if(!file)return;
  let j;try{j=JSON.parse(await file.text())}catch{return toast('That file isn’t valid.')}
  if(j.app!=='yoga-builder'||!j.data)return toast('That isn’t a Yoga Builder file.');
  const n=COLS.reduce((t,c)=>t+(j.data[c]?.length||0),0);
  const r=await form('Import '+n+' records',{mode:'missing'},[{k:'mode',label:'If something already exists here',type:'select',options:[['missing','Keep what’s here, add only what’s missing'],['over','Replace it with the file’s version']]}],{save:'Import'});
  if(!r)return;
  try{toast('Importing…');const k=await bulk(j.data,r.mode==='over');toast(k+' records imported');render()}catch(e){toast('Import failed: '+(e.code||e.message))}
}
