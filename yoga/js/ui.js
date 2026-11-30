import{h,add,norm,byName}from'./util.js';
import{all,get}from'./store.js';
export function toast(msg,action,fn){
  const t=h('div',{class:'toast'},msg,action&&h('button',{onclick:()=>{t.remove();fn()}},action));
  document.getElementById('toasts').append(t);setTimeout(()=>t.remove(),action?8000:3500);
}
export function modal(title,build,opts={}){
  return new Promise(res=>{
    let result;
    const d=h('dialog',{class:'modal '+(opts.class||''),'aria-label':title});
    const close=v=>{result=v;d.close()};
    d.addEventListener('close',()=>{d.remove();res(result);opts.onclose?.()});
    d.addEventListener('click',e=>{if(e.target===d&&!opts.sticky)close()});
    const body=h('div',{class:'mbody'});
    add(d,[h('header',{},h('h2',{},title),h('button',{class:'icon',type:'button','aria-label':'Close',onclick:()=>close()},'✕')),body]);
    document.body.append(d);add(body,[build(close,body)]);d.showModal();
  });
}
export const confirmBox=(title,msg,yes='Delete')=>modal(title,c=>[h('p',{},msg),h('div',{class:'row end'},h('button',{onclick:()=>c(false)},'Cancel'),h('button',{class:'primary',onclick:()=>c(true)},yes))]);
export const field=(label,input,hint)=>h('label',{class:'field'},h('span',{},label),input,hint&&h('small',{},hint));
export const sel=(opts,val,onchange)=>{const s=h('select',{onchange:e=>onchange?.(e.target.value)},opts.map(o=>{const[v,l]=Array.isArray(o)?o:[o,o];return h('option',{value:v,selected:v===(val??'')},l)}));return s};
// One generic form: fields=[{k,label,type,options,hint}]
export function form(title,obj,fields,{save='Save',remove}={}){
  const o={...obj};
  return modal(title,close=>h('form',{onsubmit:e=>{e.preventDefault();close(o)}},
    fields.map(f=>{
      const up=e=>{o[f.k]=f.type==='checkbox'?e.target.checked:f.type==='number'?(e.target.value===''?null:+e.target.value):e.target.value};
      if(f.type==='checkbox')return h('label',{class:'check'},h('input',{type:'checkbox',checked:o[f.k],onchange:up}),f.label);
      if(f.type==='select'){if(o[f.k]==null)o[f.k]=Array.isArray(f.options[0])?f.options[0][0]:f.options[0];return field(f.label,sel(f.options,o[f.k],v=>o[f.k]=v),f.hint)}
      if(f.type==='area')return field(f.label,h('textarea',{rows:f.rows||4,value:o[f.k]||'',oninput:up}),f.hint);
      return field(f.label,h('input',{type:f.type||'text',value:o[f.k]??'',required:f.required,step:f.step,min:f.min,list:f.list,placeholder:f.ph,oninput:up}),f.hint);
    }),
    h('div',{class:'row end'},remove&&h('button',{type:'button',class:'danger',onclick:()=>close('remove')},remove),h('span',{class:'grow'}),h('button',{type:'button',onclick:()=>close()},'Cancel'),h('button',{class:'primary'},save))));
}
// Searchable chooser. rows=[{id,name,sub,tag}]
export function pick(title,rows,{none,create,filters}={}){
  let q='',f='';
  return modal(title,close=>{
    const list=h('div',{class:'picklist'});
    const draw=()=>{
      list.replaceChildren();
      const n=norm(q).split(' ').filter(Boolean);
      const m=rows.filter(r=>(!f||r.tags?.includes(f))&&n.every(w=>norm(r.name+' '+(r.sub||'')+' '+(r.find||'')).includes(w)));
      if(none&&!q)list.append(h('button',{class:'pickrow muted',onclick:()=>close({none:true})},none));
      for(const r of m.slice(0,300))list.append(h('button',{class:'pickrow',onclick:()=>close(r)},h('b',{},r.name),r.sub&&h('small',{},r.sub)));
      if(create&&q.trim())list.append(h('button',{class:'pickrow create',onclick:()=>close({create:q.trim()})},'+ '+create+' “'+q.trim()+'”'));
      if(!m.length&&!create)list.append(h('p',{class:'muted'},'Nothing found.'));
    };
    draw();
    return[h('input',{type:'search',placeholder:'Search…',autofocus:true,oninput:e=>{q=e.target.value;draw()}}),
      filters&&h('div',{class:'chips'},['',...filters].map(x=>h('button',{class:'chip'+(x===f?' on':''),onclick:e=>{f=x;for(const b of e.target.parentNode.children)b.classList.toggle('on',b===e.target);draw()}},x||'All'))),list];
  },{class:'tall'});
}
export const poseRows=()=>all('poses').sort(byName).map(p=>({id:p.id,name:p.name,sub:[p.sanskrit,p.category].filter(Boolean).join(' · '),find:(p.variations||[]).map(v=>v.name).join(' ')+' '+(p.aka||''),tags:[...(p.styles||[]),p.category]}));
export const pickPose=(title='Choose a pose')=>pick(title,poseRows(),{create:'Use a new pose',filters:['Yang','Yin',...new Set(all('poses').map(p=>p.category).filter(Boolean).sort())]});
export const playlistRows=group=>all('playlists').sort((a,b)=>((b.group===group)-(a.group===group))||(a.group||'').localeCompare(b.group||'')||byName(a,b)).map(p=>({id:p.id,name:p.name,sub:[p.group,p.notes].filter(Boolean).join(' · '),tags:[p.group]}));
export const pickPlaylist=group=>pick('Choose a playlist',playlistRows(group),{none:'No playlist',filters:[...new Set(all('playlists').map(p=>p.group).filter(Boolean))]});
export const pickTheme=()=>pick('Choose a theme or Dharma Talk',all('themes').sort(byName).map(t=>({id:t.id,name:t.name,sub:(t.body||'').slice(0,90)})),{none:'No theme',create:'New theme'});
export const pickClass=(type)=>pick('Choose a class',all('classes').sort((a,b)=>((b.type===type)-(a.type===type))||(!!b.template-!!a.template)||byName(a,b)).map(c=>({id:c.id,name:c.name,sub:c.type+(c.template?' · template':''),tags:[c.type]})),{none:'No class chosen',filters:[...new Set(all('classes').map(c=>c.type))]});
export const nameOf=(c,id)=>get(c,id)?.name||'';
