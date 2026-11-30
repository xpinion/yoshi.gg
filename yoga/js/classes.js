import{h,uid,byName,norm,niceDate}from'./util.js';
import{all,get,put,del,settings,db}from'./store.js';
import{form,confirmBox,toast}from'./ui.js';
import{fresh,totals,newSection}from'./model.js';
import{fmt}from'./util.js';
import{render}from'./app.js';
let q='',f='';
export function classesView(){
  const box=h('div',{class:'grid'}),cs=all('classes');
  const last={};for(const s of all('sessions'))if(s.status==='taught'&&s.classId&&(!last[s.classId]||s.date>last[s.classId]))last[s.classId]=s.date;
  const draw=()=>{
    const n=norm(q).split(' ').filter(Boolean);
    const l=cs.filter(c=>(!f||(f==='Templates'?c.template:c.type===f))&&n.every(w=>norm([c.name,c.type,c.notes,get('themes',c.themeId)?.name,...(c.sections||[]).flatMap(s=>s.blocks.flatMap(b=>b.items.map(i=>i.name)))].join(' ')).includes(w))).sort((a,b)=>(!!b.template-!!a.template)||byName(a,b));
    box.replaceChildren(...l.map(c=>{const t=totals(c,settings(),db.poses);return h('article',{class:'card'},h('a',{class:'ctitle',href:'#/class/'+c.id},c.name),h('div',{class:'muted'},c.type+(c.template?' · template':'')+' · about '+fmt(t.total)),h('small',{},last[c.id]?'Last taught '+niceDate(last[c.id],true):''),
      h('div',{class:'row wrap'},h('a',{class:'btn',href:'#/print/class/'+c.id},'Print'),h('button',{onclick:()=>copy(c)},c.template?'New from this':'Duplicate'),h('button',{class:'danger',onclick:async()=>{if(await confirmBox('Delete “'+c.name+'”?','History keeps its own copy of any class already taught.')){del('classes',c.id);render();toast('Deleted','Undo',()=>{put('classes',c);render()})}}},'Delete')))}));
  };
  draw();
  return[h('div',{class:'row'},h('h1',{class:'grow'},'Classes'),h('button',{class:'primary',onclick:create},'+ New class')),
    h('input',{type:'search',placeholder:'Search by name, pose or theme…',value:q,oninput:e=>{q=e.target.value;draw()}}),
    h('div',{class:'chips'},['',...new Set(cs.map(c=>c.type)),'Templates'].map(x=>h('button',{class:'chip'+(x===f?' on':''),onclick:()=>{f=x;render()}},x||'All'))),box];
}
async function create(){
  const ts=all('classes').sort((a,b)=>(!!b.template-!!a.template)||byName(a,b));
  const r=await form('New class',{from:ts[0]?.id||''},[{k:'name',label:'Name',required:true,ph:'Power Down 05'},{k:'from',label:'Start from',type:'select',options:[...ts.map(c=>[c.id,c.name+(c.template?' (template)':'')]),['','Blank class']]}],{save:'Create'});
  if(!r)return;
  const base=get('classes',r.from);
  const c=base?fresh(base):{type:settings().types[0],length:60,sections:[newSection()],targets:{}};
  Object.assign(c,{id:uid(),name:r.name,template:false});put('classes',c);location.hash='#/class/'+c.id;
}
function copy(c){const n=fresh(c);Object.assign(n,{id:uid(),name:c.name+(c.template?'':' (copy)'),template:false});put('classes',n);location.hash='#/class/'+n.id}
