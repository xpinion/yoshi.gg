// All data access. Firebase for real use; a throw-away browser copy for local tests (localhost + ?demo only).
import{clone}from'./util.js';
export const COLS=['poses','chunks','classes','texts','themes','playlists','sessions','settings'];
export const db=Object.fromEntries(COLS.map(c=>[c,new Map()]));
export const status={user:null,online:navigator.onLine,pending:false,ready:false};
const DEMO=['localhost','127.0.0.1'].includes(location.hostname)&&new URLSearchParams(location.search).has('demo');
const CONFIG={apiKey:'AIzaSyAnCVacGTT5mm8Z9wleJ-w4zUBDp3Xm5f8',authDomain:'yoga-builder-e6b23.firebaseapp.com',projectId:'yoga-builder-e6b23',storageBucket:'yoga-builder-e6b23.firebasestorage.app',messagingSenderId:'1071833153098',appId:'1:1071833153098:web:91a08a86dd634c9d7170b3'};
let cb={},fb=null,unsubs=[],pend={};
export const all=c=>[...db[c].values()];
export const get=(c,id)=>id?db[c].get(id):undefined;
export async function start(handlers){
  cb=handlers;
  addEventListener('online',()=>{status.online=true;cb.status()});
  addEventListener('offline',()=>{status.online=false;cb.status()});
  if(DEMO){
    const d=JSON.parse(localStorage.getItem('yoga-demo')||'{}');
    for(const c of COLS)for(const o of d[c]||[])db[c].set(o.id,o);
    status.user={email:'demo'};status.ready=true;cb.auth();return;
  }
  const[A,U,F]=await Promise.all([import('../vendor/firebase-app.js'),import('../vendor/firebase-auth.js'),import('../vendor/firebase-firestore.js')]);
  const app=A.initializeApp(CONFIG),auth=U.getAuth(app);
  const fs=F.initializeFirestore(app,{ignoreUndefinedProperties:true,localCache:F.persistentLocalCache({tabManager:F.persistentMultipleTabManager()})});
  fb={U,F,auth,fs};
  U.onAuthStateChanged(auth,u=>{
    unsubs.forEach(f=>f());unsubs=[];pend={};status.user=u;status.ready=false;status.denied=false;
    for(const c of COLS)db[c].clear();
    cb.auth();if(u)listen();
  });
}
function listen(){
  const got=new Set();
  for(const c of COLS)unsubs.push(fb.F.onSnapshot(fb.F.collection(fb.fs,c),{includeMetadataChanges:true},snap=>{
    const ch=snap.docChanges();
    for(const x of ch)x.type==='removed'?db[c].delete(x.doc.id):db[c].set(x.doc.id,{...x.doc.data(),id:x.doc.id});
    pend[c]=snap.metadata.hasPendingWrites;status.pending=Object.values(pend).some(Boolean);
    // An empty answer from the offline copy isn't a real answer while we are online: wait for the server.
    if(!(snap.empty&&snap.metadata.fromCache&&navigator.onLine))got.add(c);
    const was=status.ready;status.ready=got.size===COLS.length;
    if(status.ready&&!was)cb.auth();else if(status.ready&&ch.length)cb.change(c,ch.map(x=>x.doc.id));
    cb.status();
  },e=>{if(e.code==='permission-denied'){status.denied=true;cb.auth()}else cb.error(e)}));
}
export async function signIn(){
  const p=new fb.U.GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});
  await fb.U.signInWithPopup(fb.auth,p);
}
export async function signOut(){
  if(DEMO)return;
  unsubs.forEach(f=>f());unsubs=[];
  await fb.U.signOut(fb.auth);
  // Leave nothing behind on a shared device.
  try{await fb.F.terminate(fb.fs);await fb.F.clearIndexedDbPersistence(fb.fs)}catch(e){console.warn(e)}
  location.reload();
}
function saveDemo(){localStorage.setItem('yoga-demo',JSON.stringify(Object.fromEntries(COLS.map(c=>[c,all(c)]))))}
export function put(c,o){
  const x={...clone(o),updatedAt:Date.now()};
  db[c].set(x.id,x);
  if(DEMO)saveDemo();
  else fb.F.setDoc(fb.F.doc(fb.fs,c,x.id),x).catch(e=>cb.error(e)); // not awaited: offline saves finish later
  return x;
}
export function del(c,id){
  db[c].delete(id);
  if(DEMO)saveDemo();else fb.F.deleteDoc(fb.F.doc(fb.fs,c,id)).catch(e=>cb.error(e));
}
export async function bulk(data,overwrite){
  const list=[];
  for(const c of COLS)for(const o of data[c]||[])if(o&&typeof o.id==='string'&&o.id&&!o.id.includes('/')&&(overwrite||!db[c].has(o.id)))list.push([c,o]);
  if(DEMO){for(const[c,o]of list)db[c].set(o.id,o);saveDemo();return list.length}
  for(let i=0;i<list.length;i+=200){
    const b=fb.F.writeBatch(fb.fs);
    for(const[c,o]of list.slice(i,i+200))b.set(fb.F.doc(fb.fs,c,o.id),o);
    await b.commit();
  }
  return list.length;
}
export const exportAll=()=>({app:'yoga-builder',exported:new Date().toISOString(),data:Object.fromEntries(COLS.map(c=>[c,all(c)]))});
const DEF={id:'main',breathSec:5,defaultBreaths:3,reboundSec:30,schedule:[],types:['Beats Power Flow','Power Down']};
export const settings=()=>({...DEF,...(get('settings','main')||{})});
export const saveSettings=p=>put('settings',{...settings(),...p});
