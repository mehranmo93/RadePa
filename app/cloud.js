// Account and online copy (Supabase). The key below is public by design: the database's own rules decide who sees what.
const SB='https://equtnwxnvvezfhjuamhk.supabase.co',SBKEY='sb_publishable_f5C7LSBpcitE37GDNv_A8A_XEW5_fSk',BACK=Native.web?Native.back:'radepa://login';
const sess=()=>store.get('session',null);
const fail=(status,msg)=>Object.assign(new Error(msg),{status});
function keepSession(j){store.set('session',{a:j.access_token,r:j.refresh_token,x:Date.now()+j.expires_in*1000,uid:j.user.id,email:j.user.email||'',name:j.user.user_metadata?.full_name||''})}
async function auth(path,body){const r=await fetch(SB+'/auth/v1/'+path,{method:'POST',headers:{apikey:SBKEY,'Content-Type':'application/json'},body:JSON.stringify(body)});if(!r.ok)throw fail(r.status,path);return r.json()}
let refreshing=null;
async function bearer(){const s=sess();if(!s)throw fail(401,'signed out');if(s.x-Date.now()>60000)return s.a;
  refreshing??=auth('token?grant_type=refresh_token',{refresh_token:s.r}).then(keepSession).catch(e=>{if([400,401,403].includes(e.status))store.del('session');throw e}).finally(()=>refreshing=null);
  await refreshing;return sess().a}
async function api(method,path,body,prefer){const h={apikey:SBKEY,Authorization:'Bearer '+await bearer(),'Content-Type':'application/json'};if(prefer)h.Prefer=prefer;
  const r=await fetch(SB+'/rest/v1/'+path,{method,headers:h,body:body===undefined?undefined:JSON.stringify(body)});if(!r.ok)throw Object.assign(fail(r.status,path),{msg:await r.json().then(j=>j.message,()=>'')});const t=await r.text();return t?JSON.parse(t):null}

// ---- sign in: Google opens in the browser and comes back to the app through radepa://login
const b64=u=>btoa(String.fromCharCode(...u)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'');
async function signIn(){const v=b64(crypto.getRandomValues(new Uint8Array(48)));store.set('pkce',v);
  const c=b64(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v))));
  Native.login(`${SB}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(BACK)}&code_challenge=${c}&code_challenge_method=s256&prompt=select_account`)}
window.onLogin=async url=>{const q=new URL(url).searchParams,code=q.get('code'),v=store.get('pkce',null);
  if(!code||!v){toast(q.get('error')==='access_denied'?'Sign-in was cancelled.':'Sign-in didn\'t work. Try again.');return}
  store.del('pkce');toast('Signing in…');
  try{keepSession(await auth('token?grant_type=pkce',{auth_code:code,code_verifier:v}));const s=sess(),old=me(),mineOld=old&&(!old.uid||old.uid===s.uid);
    const p=(await api('GET',`profiles?select=*&id=eq.${s.uid}`))[0];
    if(p){store.set('profile',{uid:s.uid,email:s.email,name:p.name,bio:p.bio||'',photo:p.photo,sports:p.sports,agreed:p.agreed_at,thumb:p.thumb,social:p.social_at});claim();window.socialRestore?.();toast('Welcome, '+p.name);
      if($('reg').classList.contains('on'))history.back();else if($('profile').classList.contains('on'))drawProfile();else drawMe();sync()}
    else openReg({...(mineOld?old:EMPTY),email:s.email,name:(mineOld&&old.name)||s.name},2)}
  catch(e){toast(e.status?'Sign-in didn\'t work. Try again.':'No internet. Try again.')}};
const editRuns=f=>store.set('runs',store.get('runs',[]).map(r=>f(r)||r));
const claim=()=>editRuns(r=>r.owner?r:{...r,owner:me().uid}); // runs made before signing in become yours

// ---- keep the online copy up to date; works offline and catches up later
let syncing=false,again=false;
async function sync(){if(!sess()||me()?.uid!==sess().uid||tr)return;if(syncing){again=true;return}syncing=true;const id=sess().uid;
  try{let p=me();
    if(p.photo&&!p.thumb){const t=await mkThumb(p.photo);p=me();store.set('profile',p={...p,thumb:t,dirty:true})}
    if(p.dirty){await api('POST','profiles?on_conflict=id',{id,name:p.name,bio:p.bio||'',photo:p.photo,thumb:p.thumb||'',sports:p.sports,agreed_at:p.agreed},'resolution=merge-duplicates,return=minimal');
      const n=me();if(JSON.stringify(n)===JSON.stringify(p))store.set('profile',{...n,dirty:false});else again=true}
    for(const x of store.get('gone',[])){await api('DELETE',`runs?user_id=eq.${id}&id=eq.${x}`);store.set('gone',store.get('gone',[]).filter(y=>y!==x))}
    const mine=()=>store.get('runs',[]).filter(r=>r.owner===id),fresh=mine().filter(r=>!r.up);
    if(fresh.length){await api('POST','runs?on_conflict=user_id,id',fresh.map(r=>({user_id:id,id:+r.id,dist:r.dist,ms:r.ms,sport:sp(r)})),'resolution=merge-duplicates,return=minimal');const ids=new Set(fresh.map(r=>r.id));editRuns(r=>ids.has(r.id)&&{...r,up:true})}
    // runs from an earlier phone: numbers only, because exact routes never leave the phone they were made on
    const have=new Set([...mine().map(r=>r.id),...store.get('gone',[])]),lost=(await api('GET',`runs?select=id,dist,ms,sport&user_id=eq.${id}`)).filter(r=>!have.has(String(r.id)));
    if(lost.length){store.set('runs',[...store.get('runs',[]),...lost.map(r=>({id:String(r.id),start:r.id,sport:r.sport,dist:r.dist,ms:r.ms,segs:[],owner:id,up:true}))]);if($('list').classList.contains('on'))drawList()}
    const adm=await api('POST','rpc/am_i_admin',{});if(adm!==store.get('admin',false)){store.set('admin',adm);if($('profile').classList.contains('on'))drawProfile()}
  }catch(e){if(e.status)console.warn('sync',e.status,e.message)}
  finally{syncing=false;if(again){again=false;sync()}}}
addEventListener('online',()=>sync());document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
function forget(){for(const k of['profile','session','admin','draft','looking','search','filter'])store.del(k);window.socialReset?.();store.set('later',true);draft=structuredClone(EMPTY)}

// ---- admin
let seen=null;
async function drawAdmin(){$('users').textContent='';$('aNote').textContent='Loading…';
  try{const a=await api('POST','rpc/admin_people',{});$('aNote').textContent=`${a.length} ${a.length===1?'user':'users'}, ${a.reduce((s,u)=>s+u.runs,0)} activities, ${km(a.reduce((s,u)=>s+u.dist,0))} km`;
    for(const u of a){const b=document.createElement('button'),f=document.createElement('div'),d=document.createElement('div'),n=document.createElement('b'),m=document.createElement('span'),t=document.createElement('span');b.className='user';f.className='face';face(f,u);n.textContent=u.name;m.textContent=u.email;t.textContent=`${u.runs} activities, ${km(u.dist)} km`;d.append(n,m,t);b.append(f,d);b.onclick=()=>{seen=u;go('user')};$('users').append(b)}}
  catch(e){$('aNote').textContent=e.status?'Only the admin can open this.':'No internet. Try again.'}}
async function drawUser(){const u=seen;if(!u)return;face($('uFace'),u);$('uName').textContent=u.name;$('uMail').textContent=u.email;$('uBio').textContent=u.bio||'';sportsInto($('uSports'),u.sports);$('uRuns').textContent=u.runs;$('uKm').textContent=km(u.dist);$('uTime').textContent=clock(u.ms);
  $('uList').textContent='';$('uDel').textContent='Remove user';$('uDel').dataset.sure='';$('uDel').style.display=u.id===sess()?.uid?'none':'';
  try{const a=await api('GET',`runs?select=id,dist,ms,sport&user_id=eq.${u.id}&order=id.desc`);if(seen!==u)return;
    for(const r of a){const b=document.createElement('div');b.className='urun';b.innerHTML=`${look(sp(r)).svg}<b>${km(r.dist)} km</b><span>${day({start:+r.id})}, ${clock(r.ms)}</span>`;$('uList').append(b)}}
  catch{toast('No internet. Try again.')}}
$('uDel').onclick=async e=>{const b=e.target;if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Sure? This deletes the account and its online activities';return}
  try{await api('POST','rpc/delete_account',{who:seen.id});toast('User removed.');history.back()}catch{toast('Not removed. Try again.')}};
$('pAdmin').onclick=()=>go('admin');
