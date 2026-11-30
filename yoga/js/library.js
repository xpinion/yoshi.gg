import{h,uid,byName,norm,niceDate,safeUrl,spotifyId,today}from'./util.js';
import{all,get,put,del,settings}from'./store.js';
import{form,confirmBox,toast,modal,field,sel,pickPose,pick}from'./ui.js';
import{newBlock}from'./model.js';
import{embed}from'./schedule.js';
import{render}from'./app.js';
const TABS=[['poses','Poses'],['chunks','Chunks'],['texts','Scripts'],['themes','Themes'],['playlists','Playlists']];
const ui={};
export function libraryView(r){
  const t=TABS.some(x=>x[0]===r[1])?r[1]:'poses',u=ui[t]??={q:'',f:''};
  const D={
    poses:{sub:p=>[p.sanskrit,p.category].filter(Boolean).join(' · '),more:p=>(p.variations||[]).map(v=>v.name).join(', '),tags:p=>[...(p.styles||[]),p.category],open:editPose,make:()=>editPose({id:uid(),name:'',styles:['Yang']})},
    chunks:{sub:c=>c.section,more:c=>c.blocks.flatMap(b=>b.items.map(i=>i.name)).join(', '),tags:c=>[c.section],open:chunkMenu,make:async()=>{const r=await form('New chunk',{},[{k:'name',label:'Name',required:true},{k:'section',label:'For section',list:'sections',required:true,ph:'Mini Flow'},{k:'unit',label:'Holds are in',type:'select',options:[['breaths','Breaths'],['time','Minutes and seconds']]},{k:'reps',label:'Show reps',type:'checkbox'}]);if(r){const id=uid();put('chunks',{...r,id,blocks:[newBlock()]});location.hash='#/class/'+id+'/chunk'}}},
    texts:{sub:x=>x.kind+(x.source?' · '+x.source:''),more:x=>(x.body||'').slice(0,120),tags:x=>[x.kind],open:editText,make:()=>editText({id:uid(),name:'',kind:'Poem'})},
    themes:{sub:x=>{const l=lastUse('themeId',x.id);return l?'Last used '+niceDate(l,true):'Not used yet'},more:x=>(x.body||'').slice(0,140),tags:()=>[],open:editTheme,make:()=>editTheme({id:uid(),name:''})},
    playlists:{sub:x=>{const l=lastUse('playlistId',x.id);return x.group+(l?' · last used '+niceDate(l,true):'')},more:x=>x.notes||'',tags:x=>[x.group],open:editPlaylist,make:()=>editPlaylist({id:uid(),name:'',group:'Power Down',url:''})}
  }[t];
  const rows=all(t).sort(t==='playlists'?(a,b)=>(a.group||'').localeCompare(b.group||'')||byName(a,b):byName),box=h('div',{class:'grid'});
  const draw=()=>{const n=norm(u.q).split(' ').filter(Boolean);const l=rows.filter(x=>(!u.f||D.tags(x).includes(u.f))&&n.every(w=>norm(x.name+' '+D.sub(x)+' '+D.more(x)+' '+(x.aka||'')).includes(w)));
    box.replaceChildren(...l.map(x=>h('button',{class:'card lib',onclick:async()=>{await D.open(x);render()}},h('b',{},x.name),h('div',{class:'muted'},D.sub(x)),h('small',{},D.more(x)))),...(l.length?[]:[h('p',{class:'muted'},'Nothing here yet.')]))};draw();
  const tags=[...new Set(rows.flatMap(D.tags).filter(Boolean))];
  if(t==='playlists'&&!tags.includes('Power Down'))tags.push('Power Down');
  return[h('div',{class:'row'},h('h1',{class:'grow'},'Library'),h('button',{class:'primary',onclick:async()=>{await D.make();render()}},'+ New')),
    h('div',{class:'tabs'},TABS.map(([k,l])=>h('a',{href:'#/library/'+k,class:k===t?'on':''},l+' ',h('small',{},all(k).length)))),
    h('input',{type:'search',placeholder:'Search…',value:u.q,oninput:e=>{u.q=e.target.value;draw()}}),
    tags.length?h('div',{class:'chips'},['',...tags].map(x=>h('button',{class:'chip'+(x===u.f?' on':''),onclick:()=>{u.f=x;render()}},x||'All'))):null,box];
}
const lastUse=(k,id)=>all('sessions').filter(s=>s.status==='taught'&&s[k]===id).map(s=>s.date).sort().at(-1);
async function generic(col,o,title,fields){
  const ex=get(col,o.id);
  const r=await form(title,o,fields,{remove:ex?'Delete':null});
  if(!r)return null;
  if(r==='remove'){if(await confirmBox('Delete “'+o.name+'”?','Past classes keep their own copy.')){del(col,o.id);toast('Deleted','Undo',()=>{put(col,ex);render()})}return null}
  return put(col,r);
}
export const editTheme=o=>generic('themes',o,'Theme / Dharma Talk',[{k:'name',label:'Title',required:true},{k:'body',label:'Talk and cueing',type:'area',rows:12}]);
export const editText=o=>generic('texts',{...o},'Script',[{k:'name',label:'Title',required:true},{k:'kind',label:'Kind',type:'select',options:['Poem','Meditation','Breathwork']},{k:'source',label:'Source (book, page, author)'},{k:'sec',label:'Length in seconds (optional)',type:'number',min:0},{k:'body',label:'Text',type:'area',rows:12}]);
async function editPlaylist(o){
  const groups=[...new Set([...all('playlists').map(p=>p.group),'Power Down'])];
  const f=[{k:'name',label:'Name',required:true},{k:'group',label:'Group',list:'groups',required:true},{k:'url',label:'Spotify link',ph:'https://open.spotify.com/playlist/…'},{k:'notes',label:'Notes',type:'area',rows:2}];
  if(!get('playlists',o.id))return generic('playlists',o,'New playlist',f);
  const u=safeUrl(o.url),uses=all('sessions').filter(s=>s.status==='taught'&&s.playlistId===o.id).sort((a,b)=>b.date.localeCompare(a.date));
  const go=await modal(o.name,c=>[h('p',{class:'muted'},o.group+(o.notes?' · '+o.notes:'')),u&&h('p',{},h('a',{href:u,target:'_blank',rel:'noopener'},'Open in Spotify')),embed(u),h('h3',{},'Used in class'),uses.length?uses.map(s=>h('div',{},niceDate(s.date,true)+' · '+s.type)):h('p',{class:'muted'},'Not yet'),h('div',{class:'row end'},h('button',{class:'primary',onclick:()=>c(true)},'Edit'))]);
  if(go)return generic('playlists',o,'Playlist',f);
}
async function chunkMenu(c){
  const r=await modal(c.name,x=>h('div',{class:'menu'},h('button',{class:'primary',onclick:()=>x('edit')},'Edit sequence'),h('button',{onclick:()=>x('dup')},'Duplicate'),h('button',{class:'danger',onclick:()=>x('del')},'Delete')));
  if(r==='edit')location.hash='#/class/'+c.id+'/chunk';
  if(r==='dup'){const id=uid();put('chunks',{...c,id,name:c.name+' (copy)'});location.hash='#/class/'+id+'/chunk'}
  if(r==='del'&&await confirmBox('Delete “'+c.name+'”?','Classes already using it keep their copy.')){del('chunks',c.id);toast('Deleted','Undo',()=>{put('chunks',c);render()})}
}
export async function editPose(o){
  const ex=get('poses',o.id),p=JSON.parse(JSON.stringify({variations:[],counters:[],styles:[],...o}));
  const cats=[...new Set(all('poses').map(x=>x.category).filter(Boolean))].sort();
  const r=await modal(ex?p.name:'New pose',close=>{
    const b=k=>e=>{p[k]=e.target.value};
    const vs=h('div'),cs=h('div',{class:'chips'});
    const drawV=()=>vs.replaceChildren(...p.variations.map((v,i)=>h('div',{class:'row'},h('input',{class:'grow',value:v.name,placeholder:'Variation',oninput:e=>v.name=e.target.value}),h('input',{class:'grow',value:v.note||'',placeholder:'Note',oninput:e=>v.note=e.target.value}),h('button',{type:'button',class:'icon','aria-label':'Remove variation',onclick:()=>{p.variations.splice(i,1);drawV()}},'✕'))),h('button',{type:'button',onclick:()=>{p.variations.push({name:'',note:''});drawV()}},'+ Variation'));
    const drawC=()=>cs.replaceChildren(...p.counters.map((id,i)=>h('button',{type:'button',class:'chip on',title:'Remove',onclick:()=>{p.counters.splice(i,1);drawC()}},(get('poses',id)?.name||'?')+' ✕')),h('button',{type:'button',class:'chip',onclick:async()=>{const r=await pickPose('Counter pose');if(r?.id&&!p.counters.includes(r.id)){p.counters.push(r.id);drawC()}}},'+ Counter pose'));
    drawV();drawC();
    const style=s=>h('label',{class:'check'},h('input',{type:'checkbox',checked:p.styles.includes(s),onchange:e=>{p.styles=e.target.checked?[...p.styles,s]:p.styles.filter(x=>x!==s)}}),s);
    return h('form',{onsubmit:e=>{e.preventDefault();p.variations=p.variations.filter(v=>v.name.trim());close(p)}},
      field('Name',h('input',{value:p.name,required:true,oninput:b('name')})),field('Sanskrit',h('input',{value:p.sanskrit||'',oninput:b('sanskrit')})),field('Also called',h('input',{value:p.aka||'',oninput:b('aka')})),
      h('div',{class:'row'},style('Yang'),style('Yin'),h('label',{class:'check'},h('input',{type:'checkbox',checked:p.sided,onchange:e=>p.sided=e.target.checked}),'Has two sides')),
      field('Category',h('input',{value:p.category||'',list:'cats',oninput:b('category')})),h('datalist',{id:'cats'},cats.map(c=>h('option',{value:c}))),
      h('fieldset',{},h('legend',{},'Variations'),vs),h('fieldset',{},h('legend',{},'Counter poses'),cs),
      field('Props',h('input',{value:p.props||'',oninput:b('props')})),field('Cues',h('textarea',{rows:3,value:p.cues||'',oninput:b('cues')})),field('Cautions',h('textarea',{rows:2,value:p.cautions||'',oninput:b('cautions')})),field('My notes',h('textarea',{rows:3,value:p.notes||'',oninput:b('notes')})),
      field('Seconds per round or rep (optional)',h('input',{type:'number',min:0,value:p.repSec||'',oninput:e=>p.repSec=+e.target.value||null}),'Used for estimates, e.g. one Sun Salutation A'),
      h('div',{class:'row end'},ex&&h('button',{type:'button',class:'danger',onclick:()=>close('remove')},'Delete'),h('span',{class:'grow'}),h('button',{type:'button',onclick:()=>close()},'Cancel'),h('button',{class:'primary'},'Save')));
  },{class:'tall',sticky:true});
  if(!r)return null;
  if(r==='remove'){if(await confirmBox('Delete “'+p.name+'”?','Classes keep its name.')){del('poses',p.id);toast('Deleted','Undo',()=>{put('poses',ex);render()})}return null}
  return put('poses',r);
}
