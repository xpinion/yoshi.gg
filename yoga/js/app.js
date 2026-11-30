import{h,add}from'./util.js';
import{start,status,signIn,signOut,settings,all}from'./store.js';
import{toast}from'./ui.js';
import{scheduleView,historyView}from'./schedule.js';
import{classesView}from'./classes.js';
import{editorView,editorHasFocus,editorRemote,flushEditor}from'./editor.js';
import{libraryView}from'./library.js';
import{settingsView}from'./settings.js';
import{printView,teachView}from'./print.js';
const root=document.getElementById('app');
const NAV=[['schedule','Schedule'],['classes','Classes'],['library','Library'],['history','History'],['settings','Settings']];
export const route=()=>(location.hash.replace(/^#\/?/,'')||'schedule').split('/').map(decodeURIComponent);
let queued=false,lastHash=null;
export function render(){
  if(!status.user)return root.replaceChildren(login());
  if(status.denied)return root.replaceChildren(h('div',{class:'login'},h('h1',{},'No access'),h('p',{},(status.user.email||'This account')+' isn’t on the list for this site. If it should be, check the Rules tab in Firebase.'),h('button',{class:'primary',onclick:signOut},'Use another account')));
  if(!status.ready)return root.replaceChildren(h('p',{class:'boot'},'Loading your classes…'));
  const r=route(),moved=lastHash!==location.hash,y=scrollY;lastHash=location.hash;
  const views={schedule:scheduleView,classes:classesView,class:editorView,library:libraryView,history:historyView,settings:settingsView,print:printView,teach:teachView};
  let body;try{body=(views[r[0]]||scheduleView)(r)}catch(e){console.error(e);body=h('p',{class:'card'},'Something went wrong showing this page: '+e.message)}
  if(r[0]==='teach'||r[0]==='print'){root.replaceChildren(body);document.body.className=r[0]}
  else{
    document.body.className='';
    const here=r[0]==='class'?'classes':r[0];
    root.replaceChildren(h('header',{class:'top'},h('a',{class:'brand',href:'#/schedule'},'Yoga Builder'),h('nav',{},NAV.map(([k,l])=>h('a',{href:'#/'+k,class:k===here?'on':'','aria-current':k===here?'page':null},l))),h('span',{id:'sync'})),h('main',{},body));
    // shared suggestion lists for the forms
    const dl=(id,v)=>h('datalist',{id},[...new Set(v.filter(Boolean))].map(x=>h('option',{value:x})));
    root.append(dl('types',settings().types),dl('sections',all('chunks').map(c=>c.section)),dl('groups',['Power Down',...all('playlists').map(p=>p.group)]));
    showStatus();
  }
  scrollTo(0,moved?0:y);
}
function login(){
  const err=h('p',{class:'err'});
  return h('div',{class:'login'},h('img',{src:'icons/icon.svg',width:96,height:96,alt:''}),h('h1',{},'Yoga Builder'),h('p',{},'Private. Sign in with an approved Google account.'),
    h('button',{class:'primary big',onclick:async()=>{err.textContent='';try{await signIn()}catch(e){err.textContent=e.code==='auth/popup-blocked'?'Your browser blocked the sign-in window. Allow popups for this site and try again.':/closed|cancelled/.test(e.code||'')?'Sign-in was closed before it finished.':'Sign-in failed: '+(e.code||e.message)}}},'Sign in with Google'),err);
}
function showStatus(){
  const s=document.getElementById('sync');if(!s)return;
  s.textContent=!status.online?(status.pending?'Offline · will sync':'Offline'):status.pending?'Saving…':'Saved';
  s.className=status.online&&!status.pending?'ok':'wait';
}
const busy=()=>document.querySelector('dialog[open]')||document.querySelector('.dragging')||/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName||'');
function tryRender(){if(busy())queued=true;else{queued=false;render()}}
setInterval(()=>{if(queued)tryRender()},700);
addEventListener('hashchange',()=>{flushEditor();render()});
addEventListener('pagehide',()=>flushEditor());
addEventListener('visibilitychange',()=>{if(document.hidden)flushEditor()});
start({auth:render,status:showStatus,error:e=>{console.error(e);toast('Could not save or load: '+(e.code||e.message))},
  change:(c,ids)=>{if(route()[0]==='class'&&c==='classes'&&!editorRemote(ids))return;tryRender()}}).catch(e=>{root.replaceChildren(h('p',{class:'boot'},'Could not start: '+e.message))});
if('serviceWorker'in navigator&&(location.protocol==='https:'||new URLSearchParams(location.search).has('sw')))navigator.serviceWorker.register('sw.js').then(reg=>{
  const offer=w=>toast('A new version is ready.','Update',()=>{flushEditor();navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload());w.postMessage('update')});
  if(reg.waiting&&navigator.serviceWorker.controller)offer(reg.waiting);
  reg.addEventListener('updatefound',()=>{const w=reg.installing;w.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller)offer(w)})});
});
