// Find partners: "looking for" posts on the map, follow requests and messages. The database decides who may see and write what.
(()=>{
const el=(t,c,...k)=>{const e=document.createElement(t);if(c)e.className=c;e.append(...k.filter(x=>x!=null));return e};
const btn=(c,t,fn)=>{const b=el('button',c,t);b.onclick=fn;return b};
const rpc=(n,b={})=>api('POST','rpc/'+n,b);
const LEVEL=['Beginner','Intermediate','Advanced','Pro'];
const OPT={run:{dist:['1 to 3 km','3 to 5 km','5 to 10 km','10 to 20 km','Marathon'],pace:['Over 7:00','6:00 to 7:00','5:00 to 6:00','4:00 to 5:00','Under 4:00'],unit:'min/km'},
  bike:{dist:['10 to 20 km','20 to 40 km','40 to 60 km','60 to 100 km','Over 100 km'],pace:['Under 18','18 to 22','22 to 26','26 to 30','Over 30'],unit:'km/h'}};
const known=id=>SPORTS.some(s=>s[0]===id);
const wantText=w=>OPT[w.s]&&w.dist==null?'Distance and speed not set yet':OPT[w.s]?`${OPT[w.s].dist[w.dist]??''}, ${(OPT[w.s].pace[w.pace]??'').toLowerCase()} ${OPT[w.s].unit}`:LEVEL[w.level]??'Level not set yet';
const svgOf=id=>{const e=el('span','ic');e.innerHTML=look(id).svg;return e};
const avatar=p=>{const f=el('div','face');face(f,{name:p.name||'?',photo:p.photo||p.thumb});return f};
// Photos are downloaded once and kept on this phone. Lists carry only a short code (v) per photo; a new code means a new photo.
const pics=(()=>{const mem=new Map(),asked=new Map();let db=null;
  const open=new Promise(ok=>{try{const r=indexedDB.open('pics',1);r.onupgradeneeded=()=>r.result.createObjectStore('p');r.onsuccess=()=>{db=r.result;ok()};r.onerror=r.onblocked=()=>ok()}catch{ok()}});
  const run=(mode,f)=>open.then(()=>new Promise(ok=>{if(!db)return ok();try{const t=db.transaction('p',mode),q=f(t.objectStore('p'));t.oncomplete=()=>ok(q?.result);t.onerror=t.onabort=()=>ok()}catch{ok()}}));
  const keep=(k,x)=>run('readwrite',s=>s.put({...x,t:Date.now()},k));
  // read the small photos into memory; forget what was not refreshed for 60 days
  const ready=run('readwrite',s=>{s.openCursor().onsuccess=e=>{const c=e.target.result;if(!c)return;if(Date.now()-c.value.t>60*864e5)c.delete();else if(c.key.startsWith('t:'))mem.set(c.key.slice(2),c.value);c.continue()}});
  async function fill(list,redraw,get=ids=>rpc('thumbs',{ids})){await ready;const need=[];for(const x of list){const m=mem.get(x.id);if(!x.v){x.thumb='';continue}x.thumb=m?.d||'';if(m?.v!==x.v&&!(asked.get(x.id+x.v)>Date.now()-60000)){asked.set(x.id+x.v,Date.now());need.push(x)}}
    for(let i=0;i<need.length;i+=50){const part=need.slice(i,i+50);get(part.map(x=>x.id)).then(a=>{for(const r of a){const m={v:r.v,d:r.thumb};mem.set(r.id,m);keep('t:'+r.id,m);for(const x of list)if(x.id===r.id)x.thumb=r.thumb}if(a.length)redraw()},()=>{for(const x of part)asked.delete(x.id+x.v)})}}
  return{fill,photo:id=>run('readonly',s=>s.get('p:'+id)),keepPhoto:(id,v,d)=>keep('p:'+id,{v,d}),clear(){mem.clear();asked.clear();return run('readwrite',s=>s.clear())}}})();
const redraw=()=>{if(isOn('home'))drawMap();if(isOn('group'))drawGroup();if(isOn('people'))paintPeople();if(isOn('profile')||isOn('buds'))paintBuds()};
const oops=e=>toast(!e?.status?'No internet. Try again.':/today/.test(e.msg||'')?'That is the limit for today.':/slow/.test(e.msg||'')?'Slow down a little.':'That didn\'t work. Try again.');
const round=n=>Math.round(n*100)/100; // about 1 km: the exact place is never sent
const place=()=>{const n=JSON.parse(Native.here()),p=here&&(!n||here.t>=n[3])?here.p:n?[n[0],n[1]]:null;return p?p.map(round):null};
const joined=()=>!!(sess()&&me()?.uid&&me().social),isOn=id=>$(id).classList.contains('on');
const mineUntil=()=>{const l=store.get('looking',null);return l&&l.uid===me()?.uid&&l.until>Date.now()?l:null};
let after=null;
// Signed in, and agreed to be visible to others? Only then go on.
function gate(next){if(!sess()||!me()?.uid){toast('Sign in first to find partners.');openReg(me()?{...EMPTY,...me()}:draft,1);return}if(!me().social){after=next;go('join');return}next()}
$('jAge').onchange=$('jOk').onchange=()=>$('jGo').disabled=!($('jAge').checked&&$('jOk').checked);
$('jGo').onclick=async()=>{const now=new Date().toISOString();try{await api('PATCH',`profiles?id=eq.${sess().uid}`,{social_at:now,stats_on:true},'return=minimal');store.set('profile',{...me(),social:now,stats:true});history.back();const f=after;after=null;setTimeout(()=>{changed=true;load(true);f?.()},250)}catch(e){oops(e)}};

// ---- the map
// Your sports decide both sides: whom you see, and who sees you. Until you change them they are the sports in your profile. At most 3.
const F=()=>{const x=store.get('search',{}),l=mineUntil(),det={...Object.fromEntries((l?.wants||[]).map(w=>[w.s,w])),...x.det};
  return{km:x.km||store.get('filter',{}).km||20,sports:(x.sports||l?.wants.map(w=>w.s)||me()?.sports||[]).filter(known).slice(0,3),det,note:x.note??l?.note??''}};
const saveF=c=>store.set('search',{...store.get('search',{}),...c});
const wantsOf=f=>f.sports.map(s=>{const d=f.det[s]||{};return OPT[s]?(d.dist!=null&&d.pace!=null?{s,dist:d.dist,pace:d.pace}:{s}):d.level!=null?{s,level:d.level}:{s}});
// Puts you on the map for others, moves you when you open the app somewhere else, and takes you off when no sport is picked.
let posting=false;
async function publish(force){if(!joined()||tr||posting)return;const f=F(),l=mineUntil(),p=place();posting=true;
  try{if(!f.sports.length){if(l||store.get('looking',null)){await rpc('stop_looking');store.del('looking')}return}
    if(!p)return;const wants=wantsOf(f),key=JSON.stringify([wants,f.note]),at=p.join(),age=Date.now()-(l?.at||0);
    if(l&&l.key===key&&age<12*3600000&&(l.place===at||(!force&&age<600000)))return;
    const send=w=>rpc('set_looking',{p_lat:p[0],p_lon:p[1],p_note:f.note,p_days:30,p_wants:w});
    // A database without the 'sports_make_you_visible' change refuses sports with no level: then show the ones that have it.
    const u=await send(wants).catch(e=>{const full=wants.filter(w=>Object.keys(w).length>1);if(e.status===400&&full.length&&full.length<wants.length)return send(full);throw e});store.set('looking',{uid:me().uid,wants,note:f.note,until:Date.parse(u),key,place:at,at:Date.now()})}
  catch(e){if(e.status)console.warn('publish',e.status,e.msg)}finally{posting=false;pLook.classList.toggle('live',!!mineUntil())}}
const pills=el('div','pills'),pLook=$('tLook');
const fb=btn('pill','Feedback',()=>{if(!sess()||!me()?.uid){toast('Sign in first to send feedback.');openReg(me()?{...EMPTY,...me()}:draft,1);return}go('feedback')});fb.id='fbBtn';
const none=btn('empty','',()=>gate(()=>go('look')));none.append(el('b','','No sport picked'),el('span','','Pick a sport in Search. Then you see people on the map, and they see you.'));
const evN=$('evN');pLook.onclick=()=>gate(()=>toTab('look'));$('tRoute').onclick=()=>gate(()=>{toTab('home','route');showRoutes()});$('tEv').onclick=()=>gate(()=>toTab('events'));
const pRts=el('div','pills2');
pills.append(pRts);$('m1').append(pills,fb,none);for(const x of[pills,fb,none])L.DomEvent.disableClickPropagation(x);
const layer=L.layerGroup().addTo(home.m);let ring=null,people=[],busy=false,lastLoad=0,group=null;
async function load(force){if(!joined()||busy||tr||(!force&&(document.hidden||!isOn('home')||Date.now()-lastLoad<60000)))return;const p=place();if(!p)return;const f=F();await publish(force);loadEv(p,f);if(!f.sports.length){people=[];lastLoad=Date.now();ring?.remove();ring=null;drawMap();return}busy=true;lastLoad=Date.now();
  try{const got=await rpc('nearby2',{p_lat:p[0],p_lon:p[1],p_km:f.km,p_sports:f.sports});await pics.fill(got,redraw);people=got;if(ring)ring.remove();ring=L.circle(p,{radius:f.km*1000,color:'#1b1d1c',weight:2,dashArray:'6 8',fill:false,interactive:false}).addTo(home.m)}
  catch(e){if(e.status&&force)oops(e)}finally{busy=false;drawMap()}}
const PACK={2:[33,10,-Math.PI/4],3:[28,12.5,0],4:[26,14,-Math.PI/4]}; // photo size, distance from the middle, turn: the photos partly overlap
// Zoomed out, photos and event icons shrink step by step to half the width (a quarter of the area). The part you can tap stays at least 36 px.
const sizeK=()=>Math.min(1,Math.max(.5,.5+(home.m.getZoom()-8)/12));
const scaled=(w,k,bw,bh,low,up=0)=>{const W=Math.max(36,bw*k),H=Math.max(36,bh*k);w.classList.add('zk');w.classList.toggle('sm',k<.8);w.style.cssText+=`;left:${(W-bw)/2}px;top:${low?H-bh:(H-bh)/2}px;transform:scale(${k});transform-origin:50% ${low?100:50}%`;return L.divIcon({className:'',html:w,iconSize:[W,H],iconAnchor:[W/2,(low?H:H/2)+up]})};
function drawMap(){const f=F();pLook.classList.toggle('live',!!mineUntil());none.style.display=joined()&&!rtOn&&!f.sports.length?'':'none';
  if(rtOn&&!pRts.children.length)rtChips();pRts.style.display=rtOn?'':'none';layer.clearLayers();if(!joined()){if(ring){ring.remove();ring=null}return}if(rtOn)return;
  const zk=sizeK(),sets=[];for(const p of people){const q=home.m.latLngToLayerPoint([+p.lat,+p.lon]),s=sets.find(s=>Math.hypot(s.q.x-q.x,s.q.y-q.y)<54*zk);s?s.a.push(p):sets.push({q,a:[p]})}
  for(const s of sets){const n=s.a.length,many=n>1,w=el('div',many?'many':'pinw');
    if(many){const k=Math.min(n,4),[d,r,turn]=PACK[k];for(let i=0;i<k;i++){const f=n>4&&i===3?el('i','more','+'+(n-3)):avatar(s.a[i]),t=turn+i*2*Math.PI/k;f.style.cssText+=`;--d:${d}px;left:${29+r*Math.sin(t)-d/2}px;top:${29-r*Math.cos(t)-d/2}px`;w.append(f)}}else{const f=avatar(s.a[0]);f.classList.add('pin');w.append(f)} // several people close together: one circle with their small photos
    const at=k=>s.a.reduce((t,p)=>t+ +p[k],0)/n,z=many?58:52;
    L.marker([at('lat'),at('lon')],{icon:scaled(w,zk,z,z),title:s.a.map(p=>p.name).join(', '),alt:many?`${n} people`:s.a[0].name}).on('click',()=>{if(many){group=s.a;go('group')}else openPerson(s.a[0])}).addTo(layer)}}
home.m.on('zoomend',()=>{drawMap();drawPins();drawRoutes()});
function fit(){if(ring){follow(home,false);home.m.fitBounds(ring.getBounds(),{paddingTopLeft:[8,64],paddingBottomRight:[8,8]})}}
const line=(p,sub,...right)=>{const d=el('div','',el('b','',p.name),el('span','',sub)),b=btn('user','',null);b.append(avatar(p),d,...right);return b};
// everyone in the circle, each with the sports you both look for
function drawGroup(){const mine=F().sports,l=[...group||[]].sort((a,b)=>a.km-b.km);$('groupList').textContent='';$('groupN').textContent=`${l.length} people here`;
  for(const p of l){const b=line(p,`About ${p.km} km away`);for(const w of p.wants.filter(w=>known(w.s)&&mine.includes(w.s)))b.children[1].append(el('div','gw',svgOf(w.s),el('span','',el('b','',look(w.s).name),wantText(w))));b.onclick=()=>openPerson(p);$('groupList').append(b)}}

// ---- looking for: every change is saved at once
let changed=false;
const keepTop=f=>{const y=$('lookBody').scrollTop;f();$('lookBody').scrollTop=y};
function drawLook(){const f=F();if(document.activeElement!==$('lNote'))$('lNote').value=f.note;$('fKm').value=f.km;$('fKmT').textContent=`${f.km} km`;$('lSports').innerHTML='';const save=c=>{changed=true;saveF(c);keepTop(drawLook)};
  for(const[id,name]of SPORTS){const on=f.sports.includes(id),b=btn('sport small'+(on?' on':''),'',()=>{if(!on&&f.sports.length>=3){toast('You can pick up to 3 sports.');return}save({sports:on?f.sports.filter(x=>x!==id):[...f.sports,id]})});b.append(svgOf(id),el('span','',name));b.ariaPressed=on;$('lSports').append(b)}
  $('lSet').textContent='';const set=(id,k,names,title)=>{const c=el('div','chips wrap'),d=f.det[id]||{};names.forEach((n,i)=>{const b=btn(d[k]===i?'on':'',n,()=>save({det:{...f.det,[id]:{...d,[k]:i}}}));b.ariaPressed=d[k]===i;c.append(b)});return el('div','',el('p','note',title),c)};
  for(const id of f.sports){const o=OPT[id];$('lSet').append(el('div','setcard',el('h2','',svgOf(id),look(id).name),...(o?[set(id,'dist',o.dist,'Distance'),set(id,'pace',o.pace,id==='run'?'Speed, min per km':'Speed, km per hour')]:[set(id,'level',LEVEL,'My level')])))}
  const miss=wantsOf(f).filter(w=>Object.keys(w).length===1).map(w=>look(w.s).name);
  $('lNow').textContent=f.sports.length?'You see people who picked one of your sports, and they see you.':'No sport picked: you see nobody, and nobody sees you.';
  $('lHead').style.display=$('lMore').style.display=f.sports.length?'':'none';$('lMiss').textContent=miss.length?`Still missing: ${miss.join(', ')}. Pick your ${miss.length>1?'levels':'level'} so others know if you fit.`:''}
$('fKm').oninput=e=>{changed=true;saveF({km:+e.target.value});$('fKmT').textContent=`${e.target.value} km`};
$('lNote').oninput=e=>{changed=true;saveF({note:e.target.value.trim()})};
$('lGo').onclick=()=>toTab('home');
window.socialOff=()=>joined()&&store.get('looking',null)?rpc('stop_looking').catch(()=>{}):Promise.resolve();

// ---- feedback
$('fbGo').onclick=async e=>{const t=$('fbText').value.trim();if(!t){toast('Write something first.');$('fbText').focus();return}e.target.disabled=true;try{await rpc('send_feedback',{p_message:t,p_app:`${VERSION} ${Native.web?'web':Native.ios?'iPhone':'Android'}`});$('fbText').value='';history.back();toast('Thank you for your feedback.')}catch(x){oops(x)}finally{e.target.disabled=false}};
async function drawFeeds(){const c=$('feeds');c.textContent='';try{const a=await api('GET','feedback?select=name,email,message,app,created_at&order=id.desc&limit=100');if(!a.length)return;const d=el('details','',el('summary','',`Feedback (${a.length})`));for(const f of a)d.append(el('div','setcard',el('b','',f.name),el('p','note',`${f.email||''}, ${when(f.created_at)}, ${f.app}`),el('p','',f.message)));c.append(d)}catch{}}

// ---- totals on a profile: per sport the icon, the distance so far, and a bar for how many days a week
const TRACKED=['run','walk','bike','hike'],WK=6048e5;
const often=w=>{const n=Math.round(w*2)/2;return!w?'Not in the last 4 weeks':w<1?'Less than 1 a week':`${n} a week`};
function weekBar(s,w,set){const b=el('div','wk');b.style.setProperty('--c',look(s).color);for(let i=1;i<=7;i++){const f=el('i');f.style.width=`${Math.round(Math.min(1,Math.max(0,w-i+1))*100)}%`;const c=el(set?'button':'span','',f);if(set){c.onclick=()=>set(i);c.ariaLabel=`${look(s).name}: ${i} a week`;c.ariaPressed=i===w}b.append(c)}return b}
function statRow(x,set){const t=x.d!=null,top=el('div','',el('b','',t?`${x.d<99950?(x.d/1000).toFixed(1):Math.round(x.d/1000)} km`:x.w?often(x.w):'How often?'),t?el('span','',often(x.w)):'');const r=el('div','stat',svgOf(x.s),el('div','',top,weekBar(x.s,x.w,set)));r.role='group';r.ariaLabel=look(x.s).name;return r}
// the same numbers as the server works out for others
function myStats(){const now=Date.now(),by={};for(const r of myRuns()){const s=sp(r),t=by[s]??={s,d:0,t0:now,days:new Set()};t.d+=r.dist;t.t0=Math.min(t.t0,+r.id);if(+r.id>now-4*WK)t.days.add(Math.floor(r.id/864e5))}
  return Object.values(by).map(t=>({s:t.s,d:t.d,w:t.days.size/Math.min(4,Math.max(1,Math.ceil((now-t.t0)/WK)))})).sort((a,b)=>b.d-a.d)}
const saveMine=async c=>{const old=me();store.set('profile',{...old,...c});drawMine();try{await api('PATCH',`profiles?id=eq.${sess().uid}`,{...'stats'in c?{stats_on:c.stats}:{},...'week'in c?{weekly:c.week}:{}},'return=minimal')}catch(e){store.set('profile',{...me(),stats:old.stats,week:old.week});drawMine();oops(e)}};
window.drawMine=()=>{const p=me(),c=$('pStats');c.style.display=joined()?'':'none';if(!joined())return;c.textContent='';const other=p.sports.filter(s=>!TRACKED.includes(s)),wk=p.week||{},a=myStats();
  const i=el('input');i.type='checkbox';i.id='pShow';i.checked=!!p.stats;i.onchange=()=>saveMine({stats:i.checked});const l=el('label','sw1',el('b','','Others see this on my profile'),i);l.htmlFor='pShow';
  c.append(l,...a.map(x=>statRow(x)),...other.map(s=>statRow({s,w:wk[s]||0},n=>saveMine({week:{...wk,[s]:n}}))));if(other.length)c.append(el('p','note','Tap a bar to say how many days a week you train.'));if(!a.length&&!other.length)c.append(el('p','note','Record an activity and it shows up here.'))};
// people who joined before this existed are asked once; until they say yes, others see nothing
function askStats(){if($('askS')||!joined()||me().stats!=null||tr)return;const done=v=>{d.remove();saveMine({stats:v})},d=el('div','',el('div','sheet',el('h1','','Show your totals?'),el('p','note','Others can see your total distance and how many days a week you train. They do not see where or when. You can change this in your profile.'),btn('main','Show my totals',()=>done(true)),btn('text','Not now',()=>done(false))));d.id='askS';document.body.append(d)}

// ---- a person
let P=null;
function openPerson(p){P={...P?.id===p.id?P:{},...p};go('person')}
async function drawPerson(){const id=P.id;paint();try{const c=await pics.photo(id),d=await rpc('person2',{who:id,have:c?.v??null});if(d?.photo)pics.keepPhoto(id,d.v,d.photo);else if(d&&c&&d.v===c.v)d.photo=c.d;if(P?.id!==id)return;if(!d){P={...P,wants:[],note:'',rel:P.rel==='blocked'?'blocked':'gone'}}else P={...P,...d};paint()}catch(e){oops(e)}
  function paint(){face($('oFace'),{name:P.name,photo:P.photo||P.thumb});$('oName').textContent=P.name;$('oBio').textContent=P.bio||'';const st=(P.stats||[]).filter(x=>known(x.s));$('oStats').textContent='';$('oStats').style.display=st.length?'':'none';$('oStats').append(...st.map(x=>statRow(x)));$('oKm').textContent=P.km?`About ${P.km} km away`:'';$('oNoteT').textContent=P.note||'';$('oNoteT').style.display=P.note?'':'none';
    $('oWants').textContent='';for(const w of (P.wants||[]).filter(w=>known(w.s)))$('oWants').append(el('div','want',svgOf(w.s),el('div','',el('b','',look(w.s).name),el('span','',wantText(w)))));$('oHead').style.display=P.wants?.length?'':'none';
    const a=$('oAct');a.textContent='';const act=(f,t)=>async()=>{try{const r=await f();if(t)toast(t);if(typeof r==='string')P.rel=r;drawPerson();inbox()}catch(e){oops(e)}};
    if(P.rel==='accepted')a.append(btn('main','Message',()=>openChat(P)),btn('','Remove buddy',act(async()=>{await rpc('unfollow',{who:id});return'none'},'Removed from your buddies.')));
    else if(P.rel==='asked')a.append(el('p','note','Request sent. You can write when they accept.'),btn('','Take back request',act(async()=>{await rpc('unfollow',{who:id});return'none'})));
    else if(P.rel==='asks')a.append(el('p','note',`${P.name} wants to be your buddy. If you accept, you can write to each other.`),btn('main','Accept',act(async()=>{await rpc('answer',{who:id,yes:true});return'accepted'},`You and ${P.name} are buddies now.`)),btn('','Decline',act(async()=>{await rpc('answer',{who:id,yes:false});return'gone'})));
    else if(P.rel==='blocked')a.append(btn('','Unblock',act(async()=>{await rpc('set_block',{who:id,yes:false});return'none'},'Unblocked.')));
    else if(P.rel==='gone')a.append(el('p','note','This person is not looking for partners now.'));
    else a.append(btn('main','Add buddy',act(()=>rpc('follow',{who:id}),'Request sent.')));
    $('oBlock').style.display=P.rel==='blocked'?'none':'';$('oBlock').textContent='Block';$('oBlock').dataset.sure=''}}
$('oBlock').onclick=async e=>{const b=e.target;if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Sure? Tap again to block';return}try{await rpc('set_block',{who:P.id,yes:true});people=people.filter(p=>p.id!==P.id);toast('Blocked. You will not see each other.');P.rel='blocked';drawPerson();inbox()}catch(x){oops(x)}};
$('oReport').onclick=()=>go('report');

// ---- report
let R0=null;const WHY={rude:'Rude or harassing',unsafe:'I feel unsafe',fake:'Fake person',spam:'Spam or ads',other:'Something else'};
function drawReport(){R0??={why:''};$('repWho').textContent=`Report ${P.name}`;$('repWhy').textContent='';for(const k in WHY)$('repWhy').append(btn(R0.why===k?'on':'',WHY[k],()=>{R0.why=k;drawReport()}));$('repGo').disabled=!R0.why}
$('repGo').onclick=async()=>{try{await rpc('report',{who:P.id,p_reason:R0.why,p_note:$('repNote').value.trim().slice(0,500),with_messages:$('repMsg').checked});R0=null;$('repNote').value='';history.back();toast('Thank you. The admin will look at it.')}catch(e){oops(e)}};

// ---- people and messages
// Who accepted me? This phone remembers whom I asked; when one of them turns up as a buddy, that is news until it was seen.
const newsGet=()=>{const n=store.get('news',{});return n.uid===me()?.uid?n:{uid:me()?.uid,asked:[],a:[]}};
function news(){const n=newsGet(),ok=new Set(box.filter(x=>x.rel==='accepted').map(x=>x.id)),fresh=box.filter(x=>x.rel==='accepted'&&n.asked.includes(x.id));
  n.a=[...fresh.map(x=>({id:x.id,at:Date.now()})),...n.a.filter(y=>ok.has(y.id)&&!fresh.some(x=>x.id===y.id))].slice(0,20);n.asked=box.filter(x=>x.rel==='asked').map(x=>x.id);store.set('news',n);
  if(fresh.length&&!isOn('people'))toast(fresh.length>1?`${fresh.length} people accepted you.`:`${fresh[0].name} accepted you. You can write now.`)}
let box=[];const when=t=>{const d=new Date(t);return d.toDateString()===new Date().toDateString()?hm(d):d.toLocaleDateString('en-GB',{day:'numeric',month:'short'})};
async function inbox(){if(!joined())return badge(0);myEvents();try{const got=await rpc('inbox2');await pics.fill(got,redraw);box=got;news();count();if(isOn('people'))paintPeople();if(isOn('profile')||isOn('buds'))paintBuds()}catch{}}
const count=()=>badge(box.reduce((n,x)=>n+(x.unread||0)+(x.rel==='asks'?1:0),0)+newsGet().a.filter(y=>!y.seen).length);
function badge(n){$('msgN').textContent=n>9?'9+':n||'';$('msgN').style.display=n?'':'none'}
function paintPeople(){const c=$('peopleList');c.textContent='';const part=(t,a,f)=>{if(a.length){c.append(el('h2','',t));a.forEach(x=>c.append(f(x)))}},of=r=>box.filter(x=>x.rel===r);
  const nw=newsGet();part('New',nw.a.map(y=>box.find(x=>x.id===y.id&&x.rel==='accepted')).filter(Boolean),x=>{const b=line(x,'Accepted you. Say hello!',el('i','cnt in ok','✓'));b.onclick=()=>openChat(x);return b});
  if(nw.a.some(y=>!y.seen)){nw.a.forEach(y=>y.seen=1);store.set('news',nw);count()}
  part('Requests',of('asks'),x=>{const b=line(x,'Wants to be your buddy');b.onclick=()=>openPerson(x);return b});
  part('Messages',of('accepted').filter(x=>x.last||!nw.a.some(y=>y.id===x.id)),x=>{const b=line(x,x.last?(x.last_mine?'You: ':'')+x.last:'Say hello',x.unread?el('i','cnt in',String(x.unread)):el('span','at',x.last?when(x.last_at):''));b.onclick=()=>openChat(x);return b});
  part('Waiting for an answer',of('asked'),x=>{const b=line(x,'Request sent');b.onclick=()=>openPerson(x);return b});
  part('Blocked',of('blocked'),x=>{const b=line(x,'Tap to unblock');b.onclick=()=>openPerson(x);return b});
  if(!box.length)c.append(el('p','note','No one here yet. Find people on the map and add them as buddies.'))}
// buddies: both sides said yes. Only you see this list.
function paintBuds(){const a=box.filter(x=>x.rel==='accepted').sort((p,q)=>p.name.localeCompare(q.name)),b=$('pBuds');b.style.display=joined()?'':'none';b.textContent='';
  b.append(el('b','','Buddies'),el('span','stack',...a.slice(0,4).map(avatar)),el('i','num',String(a.length)));
  const c=$('budList');c.textContent='';$('budN').textContent=a.length?`Buddies (${a.length})`:'Buddies';for(const x of a){const l=line(x,'Tap to see the profile');l.onclick=()=>openPerson(x);const m=btn('write','Message',()=>openChat(x));c.append(el('div','bud',l,m))}
  if(!a.length)c.append(el('p','note','No buddies yet. Tap someone on the map and choose "Add buddy". When they accept, they appear here.'))}
$('pBuds').onclick=()=>go('buds');
$('msgBtn').onclick=()=>gate(()=>toTab('people'));
let C=null,msgs=[];
function openChat(p){C=p;msgs=[];go('chat')}
async function pull(){if(!C||!isOn('chat')||document.hidden)return;const id=C.id,my=sess()?.uid;if(!my)return;const last=msgs.at(-1)?.id||0;
  if(C.ev){const c=C;try{const n=(await rpc('event_msgs',{p_id:c.ev,p_after:last})).filter(m=>m.id>(msgs.at(-1)?.id||0));if(C!==c)return;if(n.length){msgs.push(...n);myEvents()}if(n.length||!msgs.length)paintChat()}catch(e){if(e.status===403){toast('You are not in this event any more.');if(isOn('chat')&&C===c)history.back()}else if(!msgs.length)oops(e)}return}
  try{const q=`messages?select=id,sender,body,created_at&or=(and(sender.eq.${id},receiver.eq.${my}),and(sender.eq.${my},receiver.eq.${id}))&id=gt.${last}&order=id.desc&limit=200`,n=(await api('GET',q)).reverse().filter(m=>m.id>(msgs.at(-1)?.id||0));if(C?.id!==id)return;
    if(n.length){msgs.push(...n);paintChat();if(n.some(m=>m.sender===id))rpc('seen',{who:id}).then(inbox,()=>{})}else if(!msgs.length)paintChat()}catch(e){if(!msgs.length)oops(e)}}
function paintChat(){const c=$('msgs');c.textContent='';if(!msgs.length)c.append(el('p','note',C.ev?'Say hello to everyone who is coming.':'Say hello and agree on a time and place.'));let d='';for(const m of msgs){const k=new Date(m.created_at).toDateString();if(k!==d){d=k;c.append(el('p','day',new Date(m.created_at).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})))}if(C.ev&&m.body==null){c.append(el('p','day',`${m.sender===sess()?.uid?'You':m.name} joined`));continue}
    const mine=C.ev?m.sender===sess()?.uid:m.sender!==C.id;c.append(el('div','msg'+(mine?' me':''),C.ev&&!mine?el('b','by',m.name):null,el('span','',m.body),el('small','',hm(m.created_at))))}c.scrollTop=c.scrollHeight}
$('cForm').onsubmit=async e=>{e.preventDefault();const t=$('cText').value.trim();if(!t)return;$('cSend').disabled=true;try{await(C.ev?rpc('event_send',{p_id:C.ev,p_body:t}):rpc('send_message',{who:C.id,p_body:t}));$('cText').value='';await pull();inbox()}catch(x){if(x.status===403||/connected/.test(x.msg||''))toast(C.ev?'You are not in this event any more.':'You can\'t write to this person now.');else oops(x)}finally{$('cSend').disabled=false}};
$('cWho').onclick=()=>C.ev?history.back():openPerson(C);
setInterval(pull,4000);setInterval(()=>{if(!document.hidden&&!tr)inbox()},30000);setInterval(load,5000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){inbox();pull();load()}});

// ---- events: a sport, a place, a time. "Every week" makes it a group: the same people stay in, with one chat.
let near=[],mine=[],EV=null,N=null;const evLayer=L.layerGroup().addTo(home.m),DAY=864e5;
const dayGap=t=>{const a=new Date(t),b=new Date();a.setHours(0,0,0,0);b.setHours(0,0,0,0);return Math.round((a-b)/DAY)};
const dayName=(t,long)=>{const g=dayGap(t),d=new Date(t);return g===0?'Today':g===1?'Tomorrow':d.toLocaleDateString('en-GB',long?{weekday:'long',day:'numeric',month:'long'}:{weekday:'short',day:'numeric',month:'short'})};
const tag=t=>{const g=dayGap(t),d=new Date(t);return g===0?hm(d):g>0&&g<7?`${d.toLocaleDateString('en-GB',{weekday:'short'})} ${hm(d)}`:d.toLocaleDateString('en-GB',{day:'numeric',month:'short'})};
async function loadEv(p,f){const sports=[...new Set([...f.sports,...mine.map(e=>e.sport)])];if(!sports.length){near=[];drawPins();return}
  try{const a=await rpc('events_near',{p_lat:p[0],p_lon:p[1],p_km:f.km,p_sports:sports});near=a.filter(e=>known(e.sport)&&(e.joined||f.sports.includes(e.sport)));drawPins();if(isOn('events'))drawEvents()}catch{}}
async function myEvents(){if(!joined())return;try{mine=(await rpc('my_events')).filter(e=>known(e.sport));evBadge();if(isOn('events'))drawEvents()}catch{}}
function evBadge(){const n=mine.reduce((t,e)=>t+e.unread,0);evN.textContent=n>9?'9+':n||'';evN.style.display=n?'':'none'}
const evPin=(e,more)=>{const w=el('div','evpin'+(e.joined?' in':''),svgOf(e.sport),el('b','',more?`${more} events`:tag(e.at)),more?el('i','evn',String(more)):null);return w};
function drawPins(){evLayer.clearLayers();if(!joined()||rtOn)return;const zk=sizeK(),sets=[];
  for(const e of near){const q=home.m.latLngToLayerPoint([+e.lat,+e.lon]),s=sets.find(s=>Math.hypot(s.q.x-q.x,s.q.y-q.y)<50*zk);s?s.a.push(e):sets.push({q,a:[e]})}
  for(const s of sets){const e=s.a[0],n=s.a.length;L.marker([+e.lat,+e.lon],{icon:zk<.8?scaled(evPin(e,n>1?n:0),zk,46,46,true,24*zk):scaled(evPin(e,n>1?n:0),zk,84,70,true),zIndexOffset:500,alt:n>1?`${n} events`:`${look(e.sport).name} event`}).on('click',()=>n>1?go('events'):openEvent(e)).addTo(evLayer)}}
const openEvent=e=>{EV=e;go('event')};
const far=e=>{const n=place(),m=n&&e.lat!=null?L.latLng(n).distanceTo([+e.lat,+e.lon])/1000:null;return m==null?'':m<1.5?'near you':`about ${Math.round(m)} km away`};
function drawEvents(){const c=$('evList');c.textContent='';const ids=new Set(mine.map(e=>e.id)),row=(e,sub,right)=>{const b=btn('user ev','',()=>openEvent(e));b.append(svgOf(e.sport),el('div','',el('b','',look(e.sport).name),el('span','',`${dayName(e.at)}, ${hm(e.at)}${e.weekly?', every week':''}`),el('span','',sub)),right||'');return b};
  if(mine.length)c.append(el('h2','','You are going'),...mine.map(e=>row(e,e.mine?`Your event, ${e.going} going`:`${e.going} going`,e.unread?el('i','cnt in',String(e.unread)):null)));
  const o=near.filter(e=>!ids.has(e.id));if(o.length)c.append(el('h2','','Near you'),...o.map(e=>row(e,[left(e),far(e)].filter(Boolean).join(', '))));
  if(!mine.length&&!o.length)c.append(el('div','evnone',svgOf(F().sports[0]||'run'),el('b','','No events near you yet'),el('p','note',F().sports.length?'Make the first one. People who look for this sport see it on the map.':'Pick a sport in Search to see events, or make your own.')))}
const left=e=>e.spots==null?`${e.going} going`:e.going>=e.spots?'Full':`${e.spots-e.going} ${e.spots-e.going===1?'place':'places'} left`;
$('evNew').onclick=()=>{N=null;go('newev')};
// a small map inside a screen
const small=id=>{const m=L.map(id,{zoomControl:false}).setView([51.483,11.97],15);L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(m);m.attributionControl.setPrefix('');return m};
let eMap=null,ePin=null,nMap=null;
async function drawEvent(){const e0=EV,get=()=>rpc('event_get',{p_id:e0.id});let busy=false;$('eBody').style.visibility=EV.people?'':'hidden';$('eAct').textContent='';if(EV.people)paint();
  const again=async()=>{const e=await get();if(EV?.id!==e0.id||!isOn('event'))return;if(!e){toast('This event is over or was cancelled.');near=near.filter(x=>x.id!==e0.id);mine=mine.filter(x=>x.id!==e0.id);history.back();return}EV=e;await pics.fill(e.people.slice(0,50),()=>{if(isOn('event')&&EV===e)paint()},()=>rpc('event_thumbs',{p_id:e.id}));if(EV===e&&isOn('event'))paint()};
  try{await again()}catch(x){oops(x)}
  function paint(){const e=EV,my=sess()?.uid,host=e.host===my;$('eBody').style.visibility='';$('eIc').innerHTML=look(e.sport).svg;$('eName').textContent=look(e.sport).name;$('eWhen').textContent=`${dayName(e.at,true)}, ${hm(e.at)}`;$('eWeek').style.display=e.weekly?'':'none';
    $('eNote').textContent=e.note;$('eNote').style.display=e.note?'':'none';$('eGo').textContent=`${e.going} going`;$('eLeft').textContent=e.spots==null?'':left(e);
    $('eFaces').textContent='';for(const p of e.people){const b=btn('who1','',()=>{if(p.id!==my)openPerson({id:p.id,name:p.name,thumb:p.thumb})});b.append(avatar(p),el('span','',p.id===my?'You':p.name.split(' ')[0]),p.id===e.host?el('small','','Host'):'');$('eFaces').append(b)}
    eMap??=small('m4');for(const h of['dragging','touchZoom','doubleClickZoom','scrollWheelZoom','boxZoom','keyboard'])eMap[h].disable();eMap.invalidateSize();eMap.setView([+e.lat,+e.lon],15,{animate:false});ePin?.remove();ePin=L.marker([+e.lat,+e.lon],{interactive:false,icon:L.divIcon({className:'',html:'<i class="spot"></i>',iconSize:[30,38],iconAnchor:[15,38]})}).addTo(eMap);
    const a=$('eAct');a.textContent='';const act=f=>async ev=>{if(busy)return;busy=true;try{await f(ev)}catch(x){if(/full/.test(x.msg||'')){toast('Someone took the last place.');again().catch(()=>{})}else if(/over/.test(x.msg||'')){toast('This event is over.');again().catch(()=>{})}else oops(x)}finally{busy=false}};
    if(!e.joined){const full=e.spots!=null&&e.going>=e.spots,b=btn('main',full?'Full':'Join',act(async()=>{await rpc('event_join',{p_id:e.id});toast('You are in. Say hello in the chat.');await again();myEvents()}));b.disabled=full;a.append(b);return}
    const out=btn('',host?'Cancel event':'Leave',act(async ev=>{const b=ev.currentTarget||out;if(!out.dataset.sure){out.dataset.sure=1;out.textContent=host?'Sure? Cancel for all':'Sure? Tap again';return}await rpc('event_leave',{p_id:e.id});near=host?near.filter(x=>x.id!==e.id):near.map(x=>x.id===e.id?{...x,joined:false,going:x.going-1}:x);mine=mine.filter(x=>x.id!==e.id);evBadge();toast(host?'Event cancelled.':'You left the event.');EV=null;history.back()}));
    a.append(el('div','row',btn('main','Chat',()=>openChat({ev:e.id,id:'ev'+e.id,sport:e.sport,name:`${look(e.sport).name}, ${tag(e.at)}`})),out))}}
$('eDir').onclick=()=>Native.open(`https://www.google.com/maps/search/?api=1&query=${+EV.lat},${+EV.lon}`);

// ---- new event
const atOf=()=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()+N.day);d.setHours(Math.floor(N.min/60),N.min%60);return d};
function drawNew(fresh){const f=F();N??={sport:f.sports[0]||me()?.sports?.[0]||'run',day:1,min:600,spots:21,weekly:false};
  if(fresh){$('nNote').value=N.note||'';$('nMin').value=N.min;$('nSpots').value=N.spots;$('nWeek').checked=N.weekly;nMap??=small('m5');nMap.invalidateSize();if(!N.at){const n=JSON.parse(Native.here()),p=here?.p||(n?[n[0],n[1]]:null);nMap.setView(p||home.m.getCenter(),15,{animate:false});N.at=1}
    const s=$('nSports'),own=[...new Set([...f.sports,...me()?.sports||[]])];s.textContent='';for(const[id,name]of[...SPORTS].sort((a,b)=>own.includes(b[0])-own.includes(a[0]))){const b=btn('sport small','',()=>{N.sport=id;drawNew()});b.dataset.s=id;b.append(svgOf(id),el('span','',name));s.append(b)}
    const d=$('nDays');d.textContent='';for(let i=0;i<14;i++){const t=new Date();t.setDate(t.getDate()+i);const b=btn('',dayName(t),()=>{N.day=i;drawNew()});b.dataset.d=i;d.append(b)}s.scrollLeft=d.scrollLeft=0}
  for(const b of $('nSports').children){b.classList.toggle('on',b.dataset.s===N.sport);b.ariaPressed=b.dataset.s===N.sport}for(const b of $('nDays').children){b.classList.toggle('on',+b.dataset.d===N.day);b.ariaPressed=+b.dataset.d===N.day}
  const t=atOf(),past=t<Date.now();$('nMinT').textContent=hm(t);$('nSpotsT').textContent=N.spots>20?'No limit':`${N.spots} with you`;$('nPast').style.display=past?'':'none';$('nGo').disabled=past}
$('nMin').oninput=e=>{N.min=+e.target.value;drawNew()};$('nSpots').oninput=e=>{N.spots=+e.target.value;drawNew()};$('nWeek').onchange=e=>{N.weekly=e.target.checked};$('nNote').oninput=e=>{N.note=e.target.value};
$('nGo').onclick=async()=>{const b=$('nGo'),c=nMap.getCenter().wrap(),n=N;b.disabled=true;try{const id=await rpc('event_create',{p_sport:n.sport,p_lat:c.lat,p_lon:c.lng,p_at:atOf().toISOString(),p_tz:Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC',p_weekly:n.weekly,p_spots:n.spots>20?null:n.spots,p_note:(n.note||'').trim()});
    N=null;EV={id,sport:n.sport};toast('Your event is on the map.');await myEvents();lastLoad=0;if(isOn('newev')){history.replaceState({id:'event'},'');show('event')}}catch(x){oops(x);b.disabled=false}};

// ---- routes: only what people chose to share. The button "Route" shows them on the map instead of people and events.
const RT=['run','walk','bike','hike'],rtLayer=L.layerGroup().addTo(home.m),lines=new Map();let rNear=[],rView=[],rMine=[],RV=null,RN=null,rAt=0,rGroup=null;
// a line as short text (the usual "encoded polyline", about 1 m exact)
const enc=a=>{let o='',y=0,x=0;const n=v=>{v=v<0?~(v<<1):v<<1;while(v>=32){o+=String.fromCharCode((32|v&31)+63);v>>=5}o+=String.fromCharCode(v+63)};for(const p of a){const Y=Math.round(p[0]*1e5),X=Math.round(p[1]*1e5);n(Y-y);n(X-x);y=Y;x=X}return o};
const dec=s=>{const a=[];let i=0,y=0,x=0;const n=()=>{let r=0,k=0,c;do{c=s.charCodeAt(i++)-63;r|=(c&31)<<k;k+=5}while(c>=32&&i<s.length);return r&1?~(r>>1):r>>1};while(i<s.length){y+=n();x+=n();a.push([y/1e5,x/1e5])}return a};
const official=r=>r.osm>0?'Official':'Trail'; // minus: a trail drawn on OpenStreetMap, not a signed route
const kmT=m=>`${m<99950?(m/1000).toFixed(1):Math.round(m/1000)} km`,rate=r=>r.votes?`★ ${(+r.stars).toFixed(1)}`:r.osm?official(r):'New',votes=r=>r.votes?`${(+r.stars).toFixed(1)} from ${r.votes} ${r.votes===1?'rating':'ratings'}`:'Not rated yet';
async function needLines(a){const need=a.map(r=>r.id).filter(i=>!lines.has(i));for(let i=0;i<need.length;i+=50)for(const x of await rpc('route_lines',{ids:need.slice(i,i+50)}))lines.set(x.id,dec(x.line))}
// moving the map to another place shows the routes there
let vAt=null,vT=0;home.m.on('moveend',()=>{clearTimeout(vT);if(rtOn&&joined())vT=setTimeout(viewRoutes,500)});
async function viewRoutes(){if(!rtOn||!joined())return;const c=home.m.getCenter().wrap(),b=home.m.getBounds(),km=Math.min(200,Math.max(5,c.distanceTo(b.getNorthEast())/1000)),p=place();
  if(home.m.getZoom()<7||(vAt&&c.distanceTo(vAt.c)/1000<vAt.km*.35&&km<vAt.km*1.5)||(!vAt&&p&&c.distanceTo(p)/1000+km<F().km&&rNear.length<120))return;const was=vAt;vAt={c,km};
  try{const a=(await rpc('routes_near',{p_lat:round(c.lat),p_lon:round(c.lng),p_km:km})).filter(r=>RT.includes(r.sport));await needLines(a);rView=a;if(rtOn&&isOn('home'))drawRoutes()}catch{vAt=was}}
let rBusy=null;const loadRoutes=()=>rBusy??=readRoutes().finally(()=>rBusy=null);
async function readRoutes(){const p=place();if(!joined())return;rAt=Date.now();try{const[a,b]=await Promise.all([p?rpc('routes_near',{p_lat:p[0],p_lon:p[1],p_km:F().km}):[],rpc('my_routes')]);const ok=r=>RT.includes(r.sport);rNear=a.filter(ok);rMine=b.filter(ok);rtNews();
    await needLines(rNear)}catch(e){rAt=0;if(isOn('home')||isOn('rts'))oops(e)}
  drawRoutes();if(isOn('rts'))drawRts();if(isOn('profile'))paintSaved()}
function paintSaved(){const n=rMine.length,b=$('pRoutes');b.style.display=joined()&&n?'':'none';b.lastChild.textContent=n}
$('pRoutes').onclick=()=>{rGroup=null;go('rts')};
function drawRoutes(){rtLayer.clearLayers();if(!rtOn||!joined())return;const zk=sizeK(),sets=[],w=zk<.8?3:5;
  for(const r of rtShown()){const a=lines.get(r.id);if(a)rtLayer.addLayer(L.polyline(a,{color:'#fff',weight:w+4,opacity:.9,interactive:false})).addLayer(L.polyline(a,{color:look(r.sport).color,weight:w}).on('click',()=>openRoute(r)))}
  for(const r of rtShown()){const q=home.m.latLngToLayerPoint([+r.lat,+r.lon]),s=sets.find(s=>Math.hypot(s.q.x-q.x,s.q.y-q.y)<50*zk);s?s.a.push(r):sets.push({q,a:[r]})}
  for(const s of sets){const r=s.a[0],n=s.a.length,e=el('div','evpin rt',svgOf(r.sport),el('b','',n>1?`${n} routes`:rate(r)),n>1?el('i','evn',String(n)):'');
    L.marker([+r.lat,+r.lon],{icon:zk<.8?scaled(e,zk,46,46,true):scaled(e,zk,84,70,true),zIndexOffset:500,alt:n>1?`${n} routes`:r.name}).on('click',()=>{if(n>1){rGroup=s.a;go('rts')}else openRoute(r)}).addTo(rtLayer)}}
const rtFor=()=>{const s=store.get('rtSport',null);return RT.includes(s)?s:null},rtAll=()=>[...rNear,...rView.filter(r=>!rNear.some(x=>x.id===r.id))],rtShown=()=>rtAll().filter(r=>!rtFor()||r.sport===rtFor());
// the buttons stay the same ones, so the picked one can grow smoothly
function rtChips(){if(!pRts.children.length)for(const s of RT){const b=btn('pill rs','',()=>{store.set('rtSport',rtFor()===s?null:s);rtChips();drawRoutes();if(!rtShown().length)noRoutes()});b.dataset.s=s;b.append(svgOf(s));b.ariaLabel=look(s).name;pRts.append(b)}
  for(const b of pRts.children){const on=rtFor()===b.dataset.s;b.classList.toggle('on',on);b.ariaPressed=on}}
const noRoutes=()=>toast(`No ${rtFor()?look(rtFor()).name.toLowerCase()+' ':''}routes near you yet. Record one and share it on the map.`);
async function showRoutes(){if(!rtOn)return;rtChips();await loadRoutes();await viewRoutes();if(!rtOn||!rAt)return;
  const a=rtShown();if(!a.length){noRoutes();return}
  const b=home.m.getBounds();if(!a.some(r=>b.contains([+r.lat,+r.lon]))){follow(home,false);home.m.fitBounds(L.latLngBounds(a.slice(0,8).map(r=>[+r.lat,+r.lon])).extend(place()),{padding:[60,110],maxZoom:14})}}
const openRoute=r=>{RV=r;go('rt')};
function drawRts(){const c=$('rtsList');c.textContent='';const row=(r,sub)=>{const b=btn('user ev','',()=>openRoute(r));b.append(svgOf(r.sport),el('div','',el('b','',r.name),el('span','',`${kmT(r.dist)}, ${look(r.sport).name.toLowerCase()}`),el('span','',sub)),el('span','star1',r.votes?rate(r):''));return b},part=(t,a,f)=>{if(a.length)c.append(el('h2','',t),...a.map(r=>row(r,f(r))))};
  const dst=r=>[r.osm?official(r):'',votes(r),far(r)].filter(Boolean).join(', ');if(rGroup){const ids=rGroup.map(r=>r.id);part('Here, best first',rtAll().filter(r=>ids.includes(r.id)).sort((a,b)=>(b.stars||0)-(a.stars||0)||b.votes-a.votes),dst);return}
  part('Saved',rMine.filter(r=>r.saved&&!r.mine),dst);part('Shared by you',rMine.filter(r=>r.mine),r=>votes(r)+(r.saves?`, ${savedBy(r.saves)}`:''));
  if(!c.children.length)c.append(el('div','evnone',svgOf('hike'),el('b','','No routes here yet'),el('p','note','Routes you save or share appear here.')))}
// one route
let vMap=null,vLay=null;
const lay=(m,old,a,color,stay)=>{old?.remove();const g=L.layerGroup([L.polyline(a,{color:'#fff',weight:9}),L.polyline(a,{color,weight:5})]);for(const[p,t]of[[a.at(-1),'F'],[a[0],'S']])g.addLayer(L.marker(p,{interactive:false,icon:L.divIcon({className:'mk '+t,html:t,iconSize:[24,24]})}));g.addTo(m);if(stay)return g;m.invalidateSize();m.fitBounds(L.latLngBounds(a),{padding:[26,26],maxZoom:17,animate:false});return g};
async function drawRoute(){const id=RV.id;$('vBody').style.visibility=RV.line?'':'hidden';$('vAct').textContent='';if(RV.line)paint();
  const again=async()=>{const r=await rpc('route_get',{p_id:id});if(RV?.id!==id||!isOn('rt'))return;if(!r){gone();toast('This route is not shared any more.');history.back();return}RV=r;if(!r.osm)await pics.fill([r.owner],()=>{if(isOn('rt')&&RV===r)paint()});if(isOn('rt')&&RV===r)paint()};
  const gone=()=>{rView=rView.filter(r=>r.id!==id);rNear=rNear.filter(r=>r.id!==id);rMine=rMine.filter(r=>r.id!==id);lines.delete(id);editRuns(r=>r.shared===id&&{...r,shared:undefined})};
  try{await again()}catch(e){oops(e)}
  function paint(){const r=RV,o=r.owner;$('vBody').style.visibility='';$('vIc').innerHTML=look(r.sport).svg;$('vName').textContent=r.name;$('vSub').textContent=`${kmT(r.dist)}, ${look(r.sport).name.toLowerCase()}${r.climb!=null?`, ${r.climb} m climb`:''}`;$('vNote').textContent=r.note;$('vNote').style.display=r.note?'':'none';
    vMap??=small('m6');vLay=lay(vMap,vLay,dec(r.line),look(r.sport).color);
    $('vVotes').textContent=votes(r);const st=$('vStars');st.textContent='';const on=r.mine?Math.round(r.stars||0):r.my_stars||0;for(let i=1;i<=5;i++){const b=btn('star'+(i<=on?' on':''),'★',async()=>{try{await rpc('route_rate',{p_id:id,p_stars:i});toast('Thank you for rating.');await again();rAt=0}catch(e){oops(e)}});b.ariaLabel=`${i} ${i===1?'star':'stars'}`;b.ariaPressed=i===on;b.disabled=r.mine;st.append(b)}
    $('vTip').textContent=r.mine?'Others can rate your route.':r.my_stars?'Your rating. Tap to change it.':'Did you try it? Tap to rate.';
    if(r.mine&&r.saves)$('vVotes').textContent+=`, ${savedBy(r.saves)}`;
    const w=$('vOwner');w.textContent='';if(r.osm){const b=btn('user','',()=>Native.open(`https://www.openstreetmap.org/${r.osm>0?'relation':'way'}/${Math.abs(r.osm)}`)),m=$('tMap').firstElementChild.cloneNode(true);m.innerHTML=m.innerHTML.replace(/\btm(?=[123]\b)/g,'to');m.classList.add('osm');b.append(m,el('div','',el('b','',r.osm>0?'Official route':'Trail on the map'),el('span','','Data from OpenStreetMap contributors')));w.append(b)}else{const b=line({...o,name:r.mine?'You':o.name},`Shared ${new Date(r.at).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'})}`);b.onclick=()=>{if(!r.mine)openPerson({id:o.id,name:o.name,thumb:o.thumb})};w.append(b)}
    const a=$('vAct');a.textContent='';const dir=btn(r.mine?'main':'','Directions',()=>Native.open(`https://www.google.com/maps/search/?api=1&query=${+r.lat},${+r.lon}`));
    a.append(r.mine?dir:el('div','row',btn(r.saved?'':'main',r.saved?'Saved ✓':'Save',async()=>{try{await rpc('route_save',{p_id:id,yes:!r.saved});toast(r.saved?'Removed from your saved routes.':'Saved. Find it in your profile.');await again();rAt=0}catch(e){oops(e)}}),dir));
    const d=$('vDel');d.style.display=r.can_remove?'':'none';d.textContent='Stop sharing this route';d.dataset.sure='';d.onclick=async()=>{if(!d.dataset.sure){d.dataset.sure=1;d.textContent='Sure? Tap again to remove it';return}try{await rpc('route_remove',{p_id:id});gone();RV=null;toast('Route removed.');history.back()}catch(e){oops(e)}}}}
// ---- good news for people who shared: a small note on the map when others save or rate their route
const savedBy=n=>`saved by ${n} ${n===1?'person':'people'}`,rNews=el('div','rnews');rNews.style.display='none';pills.prepend(rNews);let newsAt=0;
function rtNews(){newsAt=Date.now();const seen=store.get('rtSeen',{}),a=rMine.filter(r=>r.mine).map(r=>({r,s:(r.saves||0)-(seen[r.id]?.s||0),v:r.votes-(seen[r.id]?.v||0)})).filter(x=>x.s>0||x.v>0).sort((x,y)=>y.s+y.v-x.s-x.v);
  rNews.textContent='';rNews.style.display=a.length?'':'none';if(!a.length)return;const{r,s,v}=a[0],done=()=>{const m={};for(const x of rMine)if(x.mine)m[x.id]={s:x.saves||0,v:x.votes};store.set('rtSeen',m);rNews.style.display='none'};
  const t=s>0?`${s} ${s===1?'person':'people'} saved your route`:`${v} new ${v===1?'rating':'ratings'} for your route`,b=btn('','',()=>{done();openRoute(r)}),x=btn('nx','✕',done);x.ariaLabel='Close';b.append(svgOf(r.sport),el('div','',el('b','',t),el('span','',`${r.name}${r.votes?`, ${rate(r)}`:''}`)));rNews.append(b,x)}
setInterval(()=>{if(joined()&&!tr&&!document.hidden&&isOn('home')&&Date.now()-newsAt>6e5){newsAt=Date.now();rpc('my_routes').then(a=>{rMine=a.filter(r=>RT.includes(r.sport));rtNews()}).catch(()=>{})}},5000);

// ---- right after an activity: ask once whether to share the route. Not if it is already on the map, and less often after each "Not now"
function offLine(p,l){const k=Math.cos(p[0]*Math.PI/180)*111195;let m=1e9;for(let i=1;i<l.length;i++){const ax=(l[i-1][1]-p[1])*k,ay=(l[i-1][0]-p[0])*111195,dx=(l[i][1]-l[i-1][1])*k,dy=(l[i][0]-l[i-1][0])*111195,q=dx*dx+dy*dy,t=q?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/q)):0;m=Math.min(m,Math.hypot(ax+t*dx,ay+t*dy))}return m}
const onMap=a=>{const step=Math.max(1,Math.floor(a.length/40)),s=a.filter((_,i)=>i%step===0);return rNear.some(r=>{const l=lines.get(r.id);return l&&s.filter(p=>offLine(p,l)<60).length>s.length*.75})};
async function askShare(){const box=$('askR'),r=cur;box.style.display='none';if(justDone!==r.id||!joined()||!canShare(r)||r.dist<1000)return;const no=store.get('askNo',{n:0,at:0});if(no.n>=4||Date.now()-no.at<no.n*WK)return;
  await loadRoutes();if(!isOn('sum')||cur!==r||justDone!==r.id||!rAt)return;const a=r.segs.flat();if(onMap(a)){justDone=null;return}
  const k=sp(r),first=!rNear.some(x=>x.sport===k&&!x.osm&&metres([+x.lat,+x.lon],a[0])<5000),name=look(k).name.toLowerCase();box.textContent='';
  box.append(svgOf(k),el('div','',el('b','',first?'Be the first here':'Liked this route?'),el('p','note',first?`No one has shared a ${name} route here yet. Help others find a good one.`:'Share it, so others nearby can try it too.'),el('div','row',btn('main','Share on map',()=>{justDone=null;shareRun(r)}),btn('','Not now',()=>{justDone=null;store.set('askNo',{n:no.n+1,at:Date.now()});box.style.display='none';$('toShare').style.display=''}))));
  box.style.display='';$('toShare').style.display='none'}
// share one of your activities
const canShare=r=>r.segs.length&&r.dist>=300&&!r.shared;
const cutMax=r=>Math.min(3000,Math.floor(r.dist*.045)*10),shareRun=r=>{const c=Math.min(200,cutMax(r));RN={r,name:'',note:'',sport:sp(r),a:c,b:c};go('rtnew')};
// splits a line at m metres from its beginning: [the part before, the part after]
function splitAt(l,m){if(m<=0)return[[],l];let s=0;for(let i=1;i<l.length;i++){const d=metres(l[i-1],l[i]);if(d&&s+d>=m){const k=(m-s)/d,p=[l[i-1][0]+(l[i][0]-l[i-1][0])*k,l[i-1][1]+(l[i][1]-l[i-1][1])*k];return[[...l.slice(0,i),p],[p,...l.slice(i)]]}s+=d}return[l,l.slice(-2)]}
const len=a=>a.reduce((t,p,i)=>i?t+metres(a[i-1],p):0,0);
// Only the middle part is ever sent. The slider is in recorded metres; the line may be a bit longer or shorter.
function makeLine(){const all=RN.r.segs.flat(),L0=len(all),k=L0/RN.r.dist,[x,rest]=splitAt(all,RN.a*k),[z,m]=splitAt([...rest].reverse(),RN.b*k),a=m.reverse();let tol=3,s=simplify(a,tol);while(enc(s).length>6000){tol*=1.6;s=simplify(a,tol)}return{line:s,cut:[x,z],dist:Math.round(RN.r.dist*len(a)/L0)}}
let sMap=null,sLay=null,sCut=null;const mT=m=>m<1000?`${m} m`:`${(m/1000).toFixed(2)} km`;
function drawShare(fresh){const m=RN.m=makeLine(),k=RN.sport,l=look(k);if(fresh){$('rtnew').querySelector('.scr').scrollTop=0;$('nrName').value=RN.name;$('nrNote').value=RN.note;for(const i of['nrA','nrB'])$(i).max=cutMax(RN.r);$('nrA').value=RN.a;$('nrB').value=RN.b;
    const c=$('nrSports');c.textContent='';for(const s of RT){const b=btn('sport small','',()=>{RN.sport=s;drawShare()});b.dataset.s=s;b.append(svgOf(s),el('span','',look(s).name));c.append(b)}}
  for(const b of $('nrSports').children){b.classList.toggle('on',b.dataset.s===k);b.ariaPressed=b.dataset.s===k}
  $('nrT').textContent=`${kmT(m.dist)}, ${l.name.toLowerCase()}`;$('nrIc').innerHTML=l.svg;$('nrAT').textContent=RN.a?mT(RN.a):'Nothing';$('nrBT').textContent=RN.b?mT(RN.b):'Nothing';
  sMap??=small('m7');sCut?.remove();if(fresh){sMap.invalidateSize();sMap.fitBounds(L.latLngBounds(RN.r.segs.flat()),{padding:[26,26],maxZoom:17,animate:false})}
  sCut=L.layerGroup(m.cut.filter(c=>c.length>1).map(c=>L.polyline(c,{color:'#6c716e',weight:4,dashArray:'2 8'}))).addTo(sMap);sLay=lay(sMap,sLay,m.line,l.color,true)}
for(const[i,k]of[['nrA','a'],['nrB','b']])$(i).oninput=e=>{RN[k]=+e.target.value;drawShare()};
$('nrName').oninput=e=>{RN.name=e.target.value};$('nrNote').oninput=e=>{RN.note=e.target.value};
$('nrGo').onclick=async()=>{const n=RN.name.trim(),b=$('nrGo'),{line:a,dist}=RN.m,r=RN.r;if(!n){toast('Give your route a name.');$('nrName').focus();return}b.disabled=true;
  try{const id=await rpc('route_add',{p_sport:RN.sport,p_name:n,p_note:RN.note.trim(),p_dist:Math.max(100,dist),p_climb:RN.a+RN.b<r.dist*.1?r.d?.gain??null:null,p_lat:a[0][0],p_lon:a[0][1],p_line:enc(a)});editRuns(x=>x.id===r.id&&{...x,shared:id});store.del('askNo');if(cur?.id===r.id)cur={...cur,shared:id};RN=null;rAt=0;RV={id};toast('Your route is on the map.');loadRoutes();if(isOn('rtnew')){history.replaceState({id:'rt'},'');show('rt')}}catch(e){oops(e)}finally{b.disabled=false}};
$('toShare').onclick=()=>gate(()=>cur.shared?openRoute({id:cur.shared}):shareRun(cur));

// ---- admin: open reports
async function drawReports(){const c=$('reports');c.textContent='';try{const a=await rpc('admin_reports');if(!a.length)return;c.append(el('h2','',`Open reports (${a.length})`));
  for(const r of a){const d=el('div','setcard',el('b','',`${r.target_name}: ${WHY[r.reason]||r.reason}`),el('p','note',`From ${r.reporter_name||'a deleted user'}, ${when(r.created_at)}`),r.note?el('p','',r.note):null,...r.messages.map(m=>el('p','note',`${m.mine?r.reporter_name||'Reporter':r.target_name}: ${m.body}`)));d.append(btn('','Mark as done',async()=>{try{await rpc('close_report',{p_id:r.id});drawReports()}catch(e){oops(e)}}));c.append(d)}}catch{}}

window.onScreen=id=>{if(id!=='report')R0=null;
  if((id==='event'&&!EV)||(id==='rt'&&!RV)||(id==='rtnew'&&!RN)){show('home');return}if(id==='rts'){drawRts();loadRoutes()}if(id==='rt')drawRoute();if(id==='rtnew')drawShare(true);if(id==='sum'){$('toShare').style.display=cur.shared||canShare(cur)?'':'none';$('toShare').lastChild.data=cur.shared?'Shared route':'Share on map';askShare()}
  if(id==='events'){drawEvents();myEvents();const p=place();if(p)loadEv(p,F())}if(id==='event')drawEvent();if(id==='newev')drawNew(true);
  if(id==='home'){askStats();drawMap();drawPins();if(rtOn){if(changed||Date.now()-rAt>60000)loadRoutes();else drawRoutes()}else drawRoutes();if(changed){changed=false;people=[];setTimeout(async()=>{await load(true);fit()},300)}else setTimeout(()=>load(),50);inbox()}if(id==='look')drawLook();if(id==='group')drawGroup();if(id==='people'){paintPeople();inbox()}if(id!=='people'&&store.get('news',null)?.a?.some(y=>y.seen)){const n=newsGet();n.a=n.a.filter(y=>!y.seen);store.set('news',n)}if(id==='profile'){paintSaved();if(joined())loadRoutes()}if(id==='profile'||id==='buds'){paintBuds();inbox()}if(id==='admin'){drawReports();drawFeeds()}
  if(id==='person'||id==='report'||id==='chat'){if(!(id==='chat'?C:P)){show('home');return}}
  if(id==='person')drawPerson();if(id==='report')drawReport();if(id==='chat'){$('cName').textContent=C.name;$('cFace').classList.toggle('sq',!!C.ev);if(C.ev){face($('cFace'),null);$('cFace').innerHTML=look(C.sport).svg}else face($('cFace'),{name:C.name,photo:C.photo||C.thumb});$('msgs').textContent='';msgs=[];pull()}
  if(id==='join'){$('jAge').checked=$('jOk').checked=false;$('jGo').disabled=true}};
window.socialReset=()=>{$('askS')?.remove();pics.clear();people=[];box=[];near=[];mine=[];EV=null;N=null;rtOn=false;rNear=[];rView=[];vAt=null;rMine=[];rNews.style.display='none';store.del('rtSeen');store.del('askNo');RV=null;RN=null;lastLoad=0;badge(0);evBadge();drawMap();drawPins();drawRoutes()};
// after signing in on a new phone: am I still on the map?
window.socialRestore=async()=>{if(!joined()||store.get('looking',null)?.uid===me().uid)return;try{const l=(await api('GET',`looking?select=note,expires_at,looking_sports(sport,level,dist,pace)&user_id=eq.${me().uid}`))[0];if(l){store.set('looking',{uid:me().uid,note:l.note,until:Date.parse(l.expires_at),wants:l.looking_sports.map(w=>({s:w.sport,level:w.level??undefined,dist:w.dist??undefined,pace:w.pace??undefined}))});drawMap()}}catch{}};
})();
