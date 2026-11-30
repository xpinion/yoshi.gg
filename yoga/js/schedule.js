import{h,uid,today,addDays,niceDate,niceTime,spotifyId,safeUrl,byName,norm}from'./util.js';
import{all,get,put,del,db,settings}from'./store.js';
import{toast,modal,form,field,sel,pickClass,pickPlaylist,pickTheme,confirmBox}from'./ui.js';
import{sessionsBetween,freeze}from'./model.js';
import{render}from'./app.js';
import{editTheme}from'./library.js';
const STAT={planned:'Planned',taught:'Taught',skipped:'Took off',cancelled:'Cancelled'};
const GROUP={'Beats Power Flow':'Beats Power Flow','Power Down':'Power Down'};
const real=s=>{const{virtual,...x}=s;return x};
export function scheduleView(){
  const st=settings(),t=today();
  if(!all('poses').length&&!all('classes').length)return h('div',{class:'card'},h('h1',{},'Welcome'),h('p',{},'There is nothing here yet. Open Settings and use Import to load the starter file.'),h('a',{class:'btn primary',href:'#/settings'},'Open Settings'));
  const first=(st.schedule||[]).map(r=>r.start).filter(Boolean).sort()[0]||t;
  const list=sessionsBetween(first<addDays(t,-365)?addDays(t,-365):first,addDays(t,28),st,all('sessions'));
  const due=list.filter(s=>s.status==='planned'&&s.date<t),next=list.filter(s=>s.date>=t);
  return[h('div',{class:'row'},h('h1',{class:'grow'},'Schedule'),h('button',{class:'primary',onclick:()=>addSession()},'+ Sub or other class'),h('button',{onclick:vacation},'Vacation')),
    due.length?[h('h2',{},'Did these happen?'),due.map(card)]:null,
    h('h2',{},'Next four weeks'),next.length?next.map(card):h('p',{class:'muted'},'Nothing scheduled. Add weekly classes in Settings.')];
}
function card(s){
  const c=get('classes',s.classId),p=get('playlists',s.playlistId),th=get('themes',s.themeId);
  const set=(patch,msg)=>{put('sessions',{...real(s),...patch});if(msg)toast(msg);render()};
  const off=s.status==='skipped'||s.status==='cancelled';
  return h('article',{class:'card sess '+s.status+(s.date===today()?' today':'')},
    h('div',{class:'row'},h('div',{class:'grow'},h('b',{},niceDate(s.date)),' · ',niceTime(s.time),h('div',{class:'stype'},s.type+(s.length?' · '+s.length+' min':''))),
      s.sub&&h('span',{class:'tag'},'Sub'+(s.subFor?' for '+s.subFor:'')),s.status!=='planned'&&h('span',{class:'tag'},STAT[s.status])),
    !off&&h('div',{class:'slots'},
      slot('Class',c?.name,async()=>{const r=await pickClass(s.type);if(r)set({classId:r.none?null:r.id,...(!s.playlistId&&get('classes',r.id)?.playlistId?{playlistId:get('classes',r.id).playlistId}:{}),...(!s.themeId&&get('classes',r.id)?.themeId?{themeId:get('classes',r.id).themeId}:{})})}),
      slot('Playlist',p?.name,async()=>{const r=await pickPlaylist(GROUP[s.type]);if(r)set({playlistId:r.none?null:r.id})}),
      slot('Theme',th?.name,async()=>{const r=await pickTheme();if(!r)return;if(r.create){const n=await editTheme({id:uid(),name:r.create});if(n)set({themeId:n.id})}else set({themeId:r.none?null:r.id})})),
    s.notes&&h('p',{class:'note'},s.notes),
    h('div',{class:'row wrap'},
      !off&&s.status==='planned'&&h('button',{class:s.date<=today()?'primary':'',onclick:()=>taught(s)},'Taught'),
      off?h('button',{onclick:()=>set({status:'planned'})},'Put back'):h('button',{onclick:()=>takeOff(s)},'Skip / cancelled'),
      c&&!off&&h('a',{class:'btn',href:'#/teach/class/'+c.id},'Teach view'),
      c&&!off&&h('a',{class:'btn',href:'#/print/class/'+c.id+'/'+encodeURIComponent(s.id)},'Print'),
      c&&!off&&h('a',{class:'btn',href:'#/class/'+c.id},'Edit class'),
      p&&safeUrl(p.url)&&h('a',{class:'btn',href:safeUrl(p.url),target:'_blank',rel:'noopener'},'Spotify'),
      !s.virtual&&h('button',{onclick:()=>addSession(s)},'Details')));
}
const slot=(l,v,fn)=>h('button',{class:'slot',onclick:fn},h('small',{},l),v||h('i',{},'Choose…'));
async function taught(s){
  const r=await form('Mark as taught',{notes:s.notes},[{k:'notes',label:'How did it go? (optional)',type:'area'}],{save:'Taught'});
  if(!r)return;
  put('sessions',{...real(s),notes:r.notes||'',status:'taught',frozen:freeze(get('classes',s.classId),get('playlists',s.playlistId),get('themes',s.themeId),db.texts)});
  toast('Saved to history');render();
}
async function takeOff(s){
  const r=await form('Skip this class',{status:'skipped',notes:s.notes},[{k:'status',label:'What happened?',type:'select',options:[['skipped','I took it off'],['cancelled','Class was cancelled']]},{k:'notes',label:'Note',type:'area',rows:2}]);
  if(r){put('sessions',{...real(s),...r});render()}
}
async function vacation(){
  const r=await form('Vacation',{from:today(),to:addDays(today(),7)},[{k:'from',label:'First day off',type:'date',required:true},{k:'to',label:'Last day off',type:'date',required:true},{k:'notes',label:'Note',type:'area',rows:2}],{save:'Take these off'});
  if(!r)return;
  if(r.to<r.from)return toast('The last day is before the first day.');
  const l=sessionsBetween(r.from,r.to,settings(),all('sessions')).filter(s=>s.status==='planned');
  l.forEach(s=>put('sessions',{...real(s),status:'skipped',notes:r.notes||'Vacation'}));
  toast(l.length+' class'+(l.length===1?'':'es')+' marked as taken off');render();
}
export async function addSession(s){
  const st=settings(),isNew=!s;
  const o=s?real(s):{id:uid(),date:today(),time:'17:30',length:60,status:'planned',sub:true,type:st.types[0]};
  const r=await form(isNew?'Add a class':'Class details',o,[{k:'type',label:'Class type',list:'types',required:true,hint:'Pick one or type any other class'},{k:'date',label:'Date',type:'date',required:true,hint:isNew?'Past dates are fine':''},{k:'time',label:'Time',type:'time',required:true},{k:'length',label:'Length (minutes)',type:'number',min:1},
    {k:'sub',label:'I subbed this class',type:'checkbox'},{k:'subFor',label:'Subbed for'},{k:'notes',label:'Notes',type:'area',rows:2}],{remove:isNew?null:'Remove'});
  if(!r)return;
  if(r==='remove'){if(!await confirmBox('Remove this class?','It will be removed from the schedule and history.','Remove'))return;
    // a weekly slot needs a marker, or it would come straight back
    put('sessions',{id:o.id,date:o.date,removed:true});render();return}
  put('sessions',r);render();
}
let hq='',hf='';
export function historyView(r){
  if(r[1])return oneHistory(r[1]);
  const past=all('sessions').filter(s=>!s.removed&&s.status!=='planned').sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time));
  const box=h('div');
  const draw=()=>{
    const n=norm(hq).split(' ').filter(Boolean);
    const l=past.filter(s=>(!hf||(hf==='Subbed'?s.sub:hf==='Off'?s.status!=='taught':s.type===hf))&&n.every(w=>norm([s.date,s.type,s.notes,s.subFor,clsName(s),plName(s),thName(s)].join(' ')).includes(w)));
    box.replaceChildren(...(l.length?l.map(s=>h('a',{class:'card hist',href:'#/history/'+encodeURIComponent(s.id)},h('div',{class:'row'},h('b',{class:'grow'},niceDate(s.date,true)+' · '+niceTime(s.time)),s.sub&&h('span',{class:'tag'},'Sub'),s.status!=='taught'&&h('span',{class:'tag'},STAT[s.status])),h('div',{},s.type+(clsName(s)?' · '+clsName(s):'')),h('small',{},[plName(s)&&'♫ '+plName(s),thName(s)&&'Theme: '+thName(s),s.notes].filter(Boolean).join(' · ')))):[h('p',{class:'muted'},'Nothing here yet. Classes appear once they’re marked as taught or taken off.')]));
  };
  draw();
  const taughtN=past.filter(s=>s.status==='taught');
  const use=(fn)=>{const m={};for(const s of taughtN){const k=fn(s);if(k){m[k]??={n:0,last:s.date};m[k].n++}}return Object.entries(m).sort((a,b)=>b[1].n-a[1].n)};
  const tbl=(t,e)=>e.length?h('details',{class:'card'},h('summary',{},t),h('table',{},h('tbody',{},e.map(([k,v])=>h('tr',{},h('td',{},k),h('td',{},v.n+'×'),h('td',{},'last '+niceDate(v.last,true))))))):null;
  return[h('div',{class:'row'},h('h1',{class:'grow'},'History'),h('button',{onclick:()=>addSession()},'+ Past class')),
    h('p',{class:'muted'},taughtN.length+' taught · '+past.filter(s=>s.status==='skipped').length+' taken off · '+past.filter(s=>s.status==='cancelled').length+' cancelled'),
    tbl('Playlist use',use(plName)),tbl('Class use',use(clsName)),tbl('Theme use',use(thName)),
    h('input',{type:'search',placeholder:'Search history…',value:hq,oninput:e=>{hq=e.target.value;draw()}}),
    h('div',{class:'chips'},['',...new Set(past.map(s=>s.type)),'Subbed','Off'].map(x=>h('button',{class:'chip'+(x===hf?' on':''),onclick:()=>{hf=x;render()}},x||'All'))),box];
}
const clsName=s=>s.frozen?s.frozen.class?.name:get('classes',s.classId)?.name;
const plName=s=>s.frozen?s.frozen.playlist?.name:get('playlists',s.playlistId)?.name;
const thName=s=>s.frozen?s.frozen.theme?.name:get('themes',s.themeId)?.name;
function oneHistory(id){
  const s=get('sessions',id);if(!s)return h('p',{},'Not found.');
  const f=s.frozen||{},url=safeUrl(f.playlist?.url);
  const refreeze=patch=>{const n={...s,...patch};put('sessions',n);render()};
  return[h('a',{href:'#/history'},'← History'),h('h1',{},s.type),h('p',{},niceDate(s.date,true)+' · '+niceTime(s.time)+(s.length?' · '+s.length+' min':'')+' · '+STAT[s.status]+(s.sub?' · Sub'+(s.subFor?' for '+s.subFor:''):'')),
    s.status==='taught'&&h('div',{class:'slots'},
      slot('Class (as taught)',f.class?.name,async()=>{const r=await pickClass(s.type);if(r)refreeze({classId:r.none?null:r.id,frozen:{...f,...(r.none?{class:null,texts:{}}:(({class:c,texts})=>({class:c,texts}))(freeze(get('classes',r.id),null,null,db.texts)))}})}),
      slot('Playlist',f.playlist?.name,async()=>{const r=await pickPlaylist(GROUP[s.type]);if(r)refreeze({playlistId:r.none?null:r.id,frozen:{...f,playlist:r.none?null:freeze(null,get('playlists',r.id),null,db.texts).playlist}})}),
      slot('Theme',f.theme?.name,async()=>{const r=await pickTheme();if(!r)return;let t=r.none?null:get('themes',r.id);if(r.create){t=await editTheme({id:uid(),name:r.create});if(!t)return}refreeze({themeId:t?.id||null,frozen:{...f,theme:t||null}})})),
    h('div',{class:'row wrap'},f.class&&h('a',{class:'btn primary',href:'#/print/session/'+encodeURIComponent(id)},'View / print as taught'),
      f.class&&h('button',{onclick:()=>{const c=JSON.parse(JSON.stringify(f.class));c.id=uid();c.template=false;c.name+=' (copy)';put('classes',c);location.hash='#/class/'+c.id}},'Reuse as a new class'),
      h('button',{onclick:()=>addSession(s)},'Edit details'),h('button',{onclick:()=>{const{frozen,...x}=s;put('sessions',{...x,status:'planned'});location.hash='#/schedule'}},'Not taught after all')),
    s.notes&&h('p',{class:'note'},s.notes),f.theme?.body&&h('div',{class:'card pre'},h('b',{},f.theme.name),'\n',f.theme.body),
    url&&h('p',{},h('a',{href:url,target:'_blank',rel:'noopener'},'Open playlist in Spotify')),embed(url)];
}
export function embed(url){const id=spotifyId(url);return id&&navigator.onLine?h('iframe',{class:'spot',src:'https://open.spotify.com/embed/playlist/'+id,loading:'lazy',title:'Spotify playlist',allow:'encrypted-media'}):null}
