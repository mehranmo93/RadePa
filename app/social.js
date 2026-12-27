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
const oops=e=>toast(!e?.status?'No internet. Try again.':/today/.test(e.msg||'')?'That is the limit for today.':/slow/.test(e.msg||'')?'Slow down a little.':'That didn\'t work. Try again.');
const round=n=>Math.round(n*100)/100; // about 1 km: the exact place is never sent
const place=()=>{const n=JSON.parse(Native.here()),p=here&&(!n||here.t>=n[3])?here.p:n?[n[0],n[1]]:null;return p?p.map(round):null};
const joined=()=>!!(sess()&&me()?.uid&&me().social),isOn=id=>$(id).classList.contains('on');
const mineUntil=()=>{const l=store.get('looking',null);return l&&l.uid===me()?.uid&&l.until>Date.now()?l:null};
let after=null;
// Signed in, and agreed to be visible to others? Only then go on.
function gate(next){if(!sess()||!me()?.uid){toast('Sign in first to find partners.');openReg(me()?{...EMPTY,...me()}:draft,1);return}if(!me().social){after=next;go('join');return}next()}
$('jAge').onchange=$('jOk').onchange=()=>$('jGo').disabled=!($('jAge').checked&&$('jOk').checked);
$('jGo').onclick=async()=>{const now=new Date().toISOString();try{await api('PATCH',`profiles?id=eq.${sess().uid}`,{social_at:now},'return=minimal');store.set('profile',{...me(),social:now});history.back();const f=after;after=null;setTimeout(()=>{changed=true;load(true);f?.()},250)}catch(e){oops(e)}};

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
const pills=el('div','pills'),pLook=btn('pill','Looking for',()=>gate(()=>go('look'))),pCount=btn('pill','',()=>fit());
const fb=btn('pill','Feedback',()=>{if(!sess()||!me()?.uid){toast('Sign in first to send feedback.');openReg(me()?{...EMPTY,...me()}:draft,1);return}go('feedback')});fb.id='fbBtn';
const none=btn('empty','',()=>gate(()=>go('look')));none.append(el('b','','No sport picked'),el('span','','Pick a sport in "Looking for". Then you see people on the map, and they see you.'));
pills.append(pLook,pCount);$('m1').append(pills,fb,none);for(const x of[pills,fb,none])L.DomEvent.disableClickPropagation(x);
const layer=L.layerGroup().addTo(home.m);let ring=null,people=[],busy=false,lastLoad=0,group=null;
async function load(force){if(!joined()||busy||tr||(!force&&(document.hidden||!isOn('home')||Date.now()-lastLoad<60000)))return;const p=place();if(!p)return;const f=F();await publish(force);if(!f.sports.length){people=[];lastLoad=Date.now();ring?.remove();ring=null;drawMap();return}busy=true;lastLoad=Date.now();
  try{people=await rpc('nearby',{p_lat:p[0],p_lon:p[1],p_km:f.km,p_sports:f.sports});if(ring)ring.remove();ring=L.circle(p,{radius:f.km*1000,color:'#1b1d1c',weight:2,dashArray:'6 8',fill:false,interactive:false}).addTo(home.m)}
  catch(e){if(e.status&&force)oops(e)}finally{busy=false;drawMap()}}
function drawMap(){const f=F();pLook.classList.toggle('live',!!mineUntil());none.style.display=joined()&&!f.sports.length?'':'none';
  pCount.style.display=joined()&&lastLoad&&f.sports.length?'':'none';pCount.textContent=`${people.length} within ${f.km} km`;layer.clearLayers();if(!joined()){if(ring){ring.remove();ring=null}return}
  const sets=[];for(const p of people){const q=home.m.latLngToLayerPoint([+p.lat,+p.lon]),s=sets.find(s=>Math.hypot(s.q.x-q.x,s.q.y-q.y)<46);s?s.a.push(p):sets.push({q,a:[p]})}
  for(const s of sets){const f=avatar(s.a[0]);f.classList.add('pin');const w=el('div','pinw',f);if(s.a.length>1)w.append(el('i','cnt',String(s.a.length)));else if(s.a[0].wants[0]&&known(s.a[0].wants[0].s)){const i=svgOf(s.a[0].wants[0].s);i.classList.add('cnt','spo');w.append(i)}
    L.marker([+s.a[0].lat,+s.a[0].lon],{icon:L.divIcon({className:'',html:w,iconSize:[52,52]}),title:s.a.map(p=>p.name).join(', '),alt:s.a[0].name}).on('click',()=>{if(s.a.length>1){group=s.a;go('group')}else openPerson(s.a[0])}).addTo(layer)}}
home.m.on('zoomend',drawMap);
function fit(){if(ring){follow(home,false);home.m.fitBounds(ring.getBounds(),{paddingTopLeft:[8,64],paddingBottomRight:[8,8]})}}
const line=(p,sub,...right)=>{const d=el('div','',el('b','',p.name),el('span','',sub)),b=btn('user','',null);b.append(avatar(p),d,...right);return b};
function drawGroup(){$('groupList').textContent='';for(const p of group||[]){const b=line(p,`${p.wants.filter(w=>known(w.s)).map(w=>look(w.s).name).join(', ')}, about ${p.km} km away`);b.onclick=()=>openPerson(p);$('groupList').append(b)}}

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
$('lGo').onclick=()=>history.back();
window.socialOff=()=>joined()&&store.get('looking',null)?rpc('stop_looking').catch(()=>{}):Promise.resolve();

// ---- feedback
$('fbGo').onclick=async e=>{const t=$('fbText').value.trim();if(!t){toast('Write something first.');$('fbText').focus();return}e.target.disabled=true;try{await rpc('send_feedback',{p_message:t,p_app:`${VERSION} ${Native.web?'web':'Android'}`});$('fbText').value='';history.back();toast('Thank you for your feedback.')}catch(x){oops(x)}finally{e.target.disabled=false}};
async function drawFeeds(){const c=$('feeds');c.textContent='';try{const a=await api('GET','feedback?select=name,email,message,app,created_at&order=id.desc&limit=100');if(!a.length)return;const d=el('details','',el('summary','',`Feedback (${a.length})`));for(const f of a)d.append(el('div','setcard',el('b','',f.name),el('p','note',`${f.email||''}, ${when(f.created_at)}, ${f.app}`),el('p','',f.message)));c.append(d)}catch{}}

// ---- a person
let P=null;
function openPerson(p){P={...P?.id===p.id?P:{},...p};go('person')}
async function drawPerson(){const id=P.id;paint();try{const d=await rpc('person',{who:id});if(P?.id!==id)return;if(!d){P={...P,wants:[],note:'',rel:P.rel==='blocked'?'blocked':'gone'}}else P={...P,...d};paint()}catch(e){oops(e)}
  function paint(){face($('oFace'),{name:P.name,photo:P.photo||P.thumb});$('oName').textContent=P.name;$('oBio').textContent=P.bio||'';$('oKm').textContent=P.km?`About ${P.km} km away`:'';$('oNoteT').textContent=P.note||'';$('oNoteT').style.display=P.note?'':'none';
    $('oWants').textContent='';for(const w of (P.wants||[]).filter(w=>known(w.s)))$('oWants').append(el('div','want',svgOf(w.s),el('div','',el('b','',look(w.s).name),el('span','',wantText(w)))));$('oHead').style.display=P.wants?.length?'':'none';
    const a=$('oAct');a.textContent='';const act=(f,t)=>async()=>{try{const r=await f();if(t)toast(t);if(typeof r==='string')P.rel=r;drawPerson();inbox()}catch(e){oops(e)}};
    if(P.rel==='accepted')a.append(btn('main','Message',()=>openChat(P)),btn('','Stop following',act(async()=>{await rpc('unfollow',{who:id});return'none'},'You are no longer connected.')));
    else if(P.rel==='asked')a.append(el('p','note','Request sent. You can write when they accept.'),btn('','Take back request',act(async()=>{await rpc('unfollow',{who:id});return'none'})));
    else if(P.rel==='asks')a.append(el('p','note',`${P.name} wants to follow you. If you accept, you can write to each other.`),btn('main','Accept',act(async()=>{await rpc('answer',{who:id,yes:true});return'accepted'},'You can write to each other now.')),btn('','Decline',act(async()=>{await rpc('answer',{who:id,yes:false});return'gone'})));
    else if(P.rel==='blocked')a.append(btn('','Unblock',act(async()=>{await rpc('set_block',{who:id,yes:false});return'none'},'Unblocked.')));
    else if(P.rel==='gone')a.append(el('p','note','This person is not looking for partners now.'));
    else a.append(btn('main','Follow',act(()=>rpc('follow',{who:id}),'Request sent.')));
    $('oBlock').style.display=P.rel==='blocked'?'none':'';$('oBlock').textContent='Block';$('oBlock').dataset.sure=''}}
$('oBlock').onclick=async e=>{const b=e.target;if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Sure? Tap again to block';return}try{await rpc('set_block',{who:P.id,yes:true});people=people.filter(p=>p.id!==P.id);toast('Blocked. You will not see each other.');P.rel='blocked';drawPerson();inbox()}catch(x){oops(x)}};
$('oReport').onclick=()=>go('report');

// ---- report
let R0=null;const WHY={rude:'Rude or harassing',unsafe:'I feel unsafe',fake:'Fake person',spam:'Spam or ads',other:'Something else'};
function drawReport(){R0??={why:''};$('repWho').textContent=`Report ${P.name}`;$('repWhy').textContent='';for(const k in WHY)$('repWhy').append(btn(R0.why===k?'on':'',WHY[k],()=>{R0.why=k;drawReport()}));$('repGo').disabled=!R0.why}
$('repGo').onclick=async()=>{try{await rpc('report',{who:P.id,p_reason:R0.why,p_note:$('repNote').value.trim().slice(0,500),with_messages:$('repMsg').checked});R0=null;$('repNote').value='';history.back();toast('Thank you. The admin will look at it.')}catch(e){oops(e)}};

// ---- people and messages
let box=[];const when=t=>{const d=new Date(t);return d.toDateString()===new Date().toDateString()?hm(d):d.toLocaleDateString('en-GB',{day:'numeric',month:'short'})};
async function inbox(){if(!joined())return badge(0);try{box=await rpc('inbox');badge(box.reduce((n,x)=>n+(x.unread||0)+(x.rel==='asks'?1:0),0));if(isOn('people'))paintPeople()}catch{}}
function badge(n){$('msgN').textContent=n>9?'9+':n||'';$('msgN').style.display=n?'':'none'}
function paintPeople(){const c=$('peopleList');c.textContent='';const part=(t,a,f)=>{if(a.length){c.append(el('h2','',t));a.forEach(x=>c.append(f(x)))}},of=r=>box.filter(x=>x.rel===r);
  part('Requests',of('asks'),x=>{const b=line(x,'Wants to follow you');b.onclick=()=>openPerson(x);return b});
  part('Messages',of('accepted'),x=>{const b=line(x,x.last?(x.last_mine?'You: ':'')+x.last:'Say hello',x.unread?el('i','cnt in',String(x.unread)):el('span','at',x.last?when(x.last_at):''));b.onclick=()=>openChat(x);return b});
  part('Waiting for an answer',of('asked'),x=>{const b=line(x,'Request sent');b.onclick=()=>openPerson(x);return b});
  part('Blocked',of('blocked'),x=>{const b=line(x,'Tap to unblock');b.onclick=()=>openPerson(x);return b});
  if(!box.length)c.append(el('p','note','No one here yet. Find people on the map and follow them.'))}
$('msgBtn').onclick=()=>gate(()=>go('people'));
let C=null,msgs=[];
function openChat(p){C=p;msgs=[];go('chat')}
async function pull(){if(!C||!isOn('chat')||document.hidden)return;const id=C.id,my=sess()?.uid;if(!my)return;
  try{const last=msgs.at(-1)?.id||0,q=`messages?select=id,sender,body,created_at&or=(and(sender.eq.${id},receiver.eq.${my}),and(sender.eq.${my},receiver.eq.${id}))&id=gt.${last}&order=id.desc&limit=200`,n=(await api('GET',q)).reverse().filter(m=>m.id>(msgs.at(-1)?.id||0));if(C?.id!==id)return;
    if(n.length){msgs.push(...n);paintChat();if(n.some(m=>m.sender===id))rpc('seen',{who:id}).then(inbox,()=>{})}else if(!msgs.length)paintChat()}catch(e){if(!msgs.length)oops(e)}}
function paintChat(){const c=$('msgs');c.textContent='';if(!msgs.length)c.append(el('p','note','Say hello and agree on a time and place.'));let d='';for(const m of msgs){const k=new Date(m.created_at).toDateString();if(k!==d){d=k;c.append(el('p','day',new Date(m.created_at).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})))}c.append(el('div','msg'+(m.sender===C.id?'':' me'),el('span','',m.body),el('small','',hm(m.created_at))))}c.scrollTop=c.scrollHeight}
$('cForm').onsubmit=async e=>{e.preventDefault();const t=$('cText').value.trim();if(!t)return;$('cSend').disabled=true;try{await rpc('send_message',{who:C.id,p_body:t});$('cText').value='';await pull();inbox()}catch(x){if(x.status===403||/connected/.test(x.msg||''))toast('You can\'t write to this person now.');else oops(x)}finally{$('cSend').disabled=false}};
$('cWho').onclick=()=>openPerson(C);
setInterval(pull,4000);setInterval(()=>{if(!document.hidden&&!tr)inbox()},30000);setInterval(load,5000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){inbox();pull();load()}});

// ---- admin: open reports
async function drawReports(){const c=$('reports');c.textContent='';try{const a=await rpc('admin_reports');if(!a.length)return;c.append(el('h2','',`Open reports (${a.length})`));
  for(const r of a){const d=el('div','setcard',el('b','',`${r.target_name}: ${WHY[r.reason]||r.reason}`),el('p','note',`From ${r.reporter_name||'a deleted user'}, ${when(r.created_at)}`),r.note?el('p','',r.note):null,...r.messages.map(m=>el('p','note',`${m.mine?r.reporter_name||'Reporter':r.target_name}: ${m.body}`)));d.append(btn('','Mark as done',async()=>{try{await rpc('close_report',{p_id:r.id});drawReports()}catch(e){oops(e)}}));c.append(d)}}catch{}}

window.onScreen=id=>{if(id!=='report')R0=null;
  if(id==='home'){drawMap();if(changed){changed=false;people=[];setTimeout(async()=>{await load(true);fit()},300)}else setTimeout(()=>load(),50);inbox()}if(id==='look')drawLook();if(id==='group')drawGroup();if(id==='people'){paintPeople();inbox()}if(id==='admin'){drawReports();drawFeeds()}
  if(id==='person'||id==='report'||id==='chat'){if(!(id==='chat'?C:P)){show('home');return}}
  if(id==='person')drawPerson();if(id==='report')drawReport();if(id==='chat'){$('cName').textContent=C.name;face($('cFace'),{name:C.name,photo:C.photo||C.thumb});$('msgs').textContent='';msgs=[];pull()}
  if(id==='join'){$('jAge').checked=$('jOk').checked=false;$('jGo').disabled=true}};
window.socialReset=()=>{people=[];box=[];lastLoad=0;badge(0);drawMap()};
// after signing in on a new phone: am I still on the map?
window.socialRestore=async()=>{if(!joined()||store.get('looking',null)?.uid===me().uid)return;try{const l=(await api('GET',`looking?select=note,expires_at,looking_sports(sport,level,dist,pace)&user_id=eq.${me().uid}`))[0];if(l){store.set('looking',{uid:me().uid,note:l.note,until:Date.parse(l.expires_at),wants:l.looking_sports.map(w=>({s:w.sport,level:w.level??undefined,dist:w.dist??undefined,pace:w.pace??undefined}))});drawMap()}}catch{}};
})();
