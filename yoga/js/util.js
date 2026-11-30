export const uid=()=>crypto.randomUUID().replace(/-/g,'').slice(0,12);
export const clone=o=>JSON.parse(JSON.stringify(o));
// Every string becomes a text node, so nothing typed by a person is ever parsed as HTML.
export function h(tag,props,...kids){
  const el=document.createElement(tag);
  for(const[k,v]of Object.entries(props||{})){
    if(v==null||v===false)continue;
    if(k.startsWith('on'))el.addEventListener(k.slice(2),v);
    else if(k==='class')el.className=v;
    else if(k==='value')el.value=v;
    else if(k==='checked'||k==='selected'||k==='disabled'||k==='open')el[k]=!!v;
    else if(k==='dataset')Object.assign(el.dataset,v);
    else el.setAttribute(k,v===true?'':v);
  }
  add(el,kids);
  if(tag==='select'&&props?.value!=null)el.value=props.value;
  return el;
}
export function add(el,kids){for(const k of kids.flat(9)){if(k==null||k===false||k===true)continue;el.append(k instanceof Node?k:document.createTextNode(String(k)))}return el}
export const fmt=s=>{s=Math.round(s||0);const n=s<0;s=Math.abs(s);return(n?'-':'')+Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
// "3m" "90s" "1:30" "2m 30s" "2" (minutes) → seconds
export function parseTime(t){
  t=String(t??'').trim().toLowerCase();if(!t)return null;
  let m=t.match(/^(\d+):(\d{1,2})$/);if(m)return+m[1]*60+ +m[2];
  m=t.match(/^(?:(\d*\.?\d+)\s*m(?:in(?:ute)?s?)?)?\s*(?:(\d+)\s*s(?:ec(?:ond)?s?)?)?$/);
  if(m&&(m[1]||m[2]))return Math.round((+m[1]||0)*60+(+m[2]||0));
  if(/^\d*\.?\d+$/.test(t))return Math.round(+t*60);
  return null;
}
export const showTime=s=>s==null?'':s%60===0?s/60+'m':s<60?s+'s':Math.floor(s/60)+'m '+s%60+'s';
export const pad=n=>String(n).padStart(2,'0');
export const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
export const today=()=>ymd(new Date());
export const addDays=(s,n)=>{const[y,m,d]=s.split('-').map(Number);return ymd(new Date(y,m-1,d+n))};
export const dow=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d).getDay()};
export const niceDate=(s,yr)=>{if(!s)return'';const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',...(yr?{year:'numeric'}:{})})};
export const niceTime=t=>{if(!t)return'';const[a,b]=t.split(':').map(Number);return(a%12||12)+':'+pad(b)+(a<12?' AM':' PM')};
export const byName=(a,b)=>(a.name||'').localeCompare(b.name||'',undefined,{numeric:true});
export const norm=s=>(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
export const spotifyId=u=>{try{const x=new URL(u);const m=x.hostname==='open.spotify.com'&&x.pathname.match(/\/playlist\/([A-Za-z0-9]+)/);return m?m[1]:null}catch{return null}};
export const safeUrl=u=>{try{const x=new URL(u);return x.protocol==='https:'?x.href:null}catch{return null}};
