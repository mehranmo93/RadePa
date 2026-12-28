const VERSION='3.8';
const $=i=>document.getElementById(i),txt=String;
const store={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}},del(k){try{localStorage.removeItem(k)}catch{}}};
const clock=ms=>{const s=Math.floor(ms/1000),h=Math.floor(s/3600),p=n=>String(n).padStart(2,'0');return(h?h+':':'')+p(Math.floor(s/60)%60)+':'+p(s%60)};
const paceStr=p=>{if(!p||!isFinite(p))return'-';p=Math.round(p);return Math.floor(p/60)+':'+String(p%60).padStart(2,'0')};
const km=m=>(Math.floor(m/10)/100).toFixed(2);
let tt;const toast=m=>{$('toast').textContent=m;$('toast').classList.add('on');clearTimeout(tt);tt=setTimeout(()=>$('toast').classList.remove('on'),3500)};
// What can be recorded. Names, colors and icons are in SPORTS (profile.js). max: m/s, anything faster is a GPS jump. step: length of a split.
const ACT={run:{go:'Start run',max:10,step:1000},walk:{go:'Start walk',max:6,step:1000},bike:{go:'Start ride',max:30,step:5000,speed:true},hike:{go:'Start hike',max:6,step:1000}};
const sp=r=>r&&ACT[r.sport]?r.sport:'run',look=id=>{const[,name,color,d]=SPORTS.find(s=>s[0]===id);return{name,color,svg:icon(d,color)}},kmh=r=>(r.dist/r.ms*3600).toFixed(1);
let pick=store.get('pick','run');if(!ACT[pick])pick='run';
let cur=null,tr=null,startAt=0,here=null,watch=null,lock=null,hiddenAt=0;

// ---- screens; the phone's back button works through history
function show(id){document.querySelectorAll('section').forEach(s=>s.classList.toggle('on',s.id===id));
  if(id==='list')drawList();if(id==='sum')drawSum();if(id==='photo'){panel();compose()}if(id==='profile'||id==='settings')drawProfile();if(id==='admin')drawAdmin();if(id==='user')drawUser();if(id==='home'){drawMe();listen();home.m.invalidateSize()}window.onScreen?.(id)}
function go(id){history.pushState({id},'');show(id)}
addEventListener('popstate',e=>{if(tr){history.pushState({id:'rec'},'');return}let id=e.state?.id||'home';if(id==='rec'||(['sum','photo'].includes(id)&&!cur)||(['profile','settings'].includes(id)&&!me()))id='home';show(id)});
document.querySelectorAll('[data-back]').forEach(b=>b.onclick=()=>history.back());

// ---- maps
function mk(id){const m=L.map(id,{zoomControl:false}).setView([51.483,11.97],14);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(m);m.attributionControl.setPrefix('');
  const o={m,line:L.polyline([],{color:'#b93a22',weight:6}).addTo(m),dot:null,follow:id!=='m3',marks:L.layerGroup().addTo(m)},b=o.btn=document.createElement('button');
  b.className='loc';b.ariaLabel='Show my location';b.innerHTML='<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2.8" fill="currentColor" stroke="none"/><path d="M12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22"/></svg>';
  L.DomEvent.disableClickPropagation(b);b.onclick=()=>locate(o);$(id).append(b);b.classList.toggle('on',o.follow);
  m.on('dragstart',()=>follow(o,false));return o}
const follow=(o,on)=>{o.follow=on;o.btn.classList.toggle('on',on)};
// Like Google Maps: tap to jump to your position and follow it; drag the map to stop following.
function locate(o){if(!Native.granted()){if(asked)Native.settings(false);else listen();return}if(!Native.gpsOn()){Native.settings(true);return}
  const h=JSON.parse(Native.here()),p=h&&(!here||h[3]>here.t)?{p:[h[0],h[1]],acc:h[2]}:here;follow(o,true);
  if(!p){toast('Still finding your location…');return}dot(o,p.p,false,p.acc);o.m.setView(p.p,Math.max(16,o.m.getZoom()))}
const home=mk('m1'),rec=mk('m2'),sum=mk('m3');
function dot(o,p,move,acc){const first=!o.dot;if(first){o.ring=L.circle(p,{radius:0,stroke:false,fillColor:'#1a73e8',fillOpacity:.16,interactive:false}).addTo(o.m);
    o.dot=L.circleMarker(p,{radius:9,color:'#fff',weight:3,fillColor:'#1a73e8',fillOpacity:1,interactive:false}).addTo(o.m)}
  o.dot.setLatLng(p);o.ring.setLatLng(p).setRadius(acc||0);if(move&&o.follow){if(first)o.m.setView(p,16,{animate:false});else o.m.panTo(p,{animate:false})}}

// ---- GPS: the Android service collects fixes, also with the screen locked; the page reads them here
let used=0,asked=false;
function drain(){for(const[a,b,c,t,h]of JSON.parse(Native.fixes(used))){used++;tr.fix(a,b,c,t,h);here={p:[a,b],acc:c,t}}}
function listen(){if(!Native.granted()&&!asked){asked=true;Native.ask()}}
window.onPermission=ok=>{if(!ok)toast('Without precise location, your route can\'t be recorded.')};
function gpsNote(){if(tr)return;const h=JSON.parse(Native.here());if(h){here={p:[h[0],h[1]],acc:h[2],t:h[3],gps:h[5]};if($('home').classList.contains('on'))dot(home,here.p,true,here.acc)}
  const a=here&&here.gps&&Date.now()-here.t<10000?Math.round(here.acc):null;
  $('gps').textContent=!Native.granted()?'Precise location access is needed.':!Native.gpsOn()?'Your phone\'s location is off.':a===null?'Finding GPS… Stand in the open.':a<=15?`GPS ready (within ${a} m)`:`GPS still weak (within ${a} m)`;
  $('start').textContent=!Native.granted()?'Allow location':!Native.gpsOn()?'Turn on location':ACT[pick].go}
function drawPick(){$('acts').innerHTML='';for(const id in ACT){const l=look(id),b=document.createElement('button');b.className='act'+(id===pick?' on':'');b.ariaPressed=id===pick;b.innerHTML=l.svg+`<span>${l.name}</span>`;b.onclick=()=>{pick=id;store.set('pick',id);drawPick();gpsNote()};$('acts').append(b)}}
setInterval(gpsNote,1000);

// ---- recording
const keep=()=>tr&&store.set('live',{tr:{...tr,win:[]},startAt,used,at:Date.now()});
document.addEventListener('visibilitychange',()=>{if(tr&&document.hidden)keep()});
function begin(){if(!Native.granted()){if(asked)Native.settings(false);else listen();return}if(!Native.gpsOn()){Native.settings(true);return}
  Native.clear();used=0;if(!Native.start()){toast('Recording didn\'t start. Try again.');return}tr=new Tracker({sport:pick,max:ACT[pick].max});startAt=Date.now();tr.resume(startAt);rec.line.setLatLngs([]);keep();go('rec');rec.m.invalidateSize();follow(rec,true);if(here)rec.m.setView(here.p,Math.max(16,home.m.getZoom()),{animate:false});if(here)dot(rec,here.p,true,here.acc);tick()}
function tick(){if(!tr)return;const n0=used;drain();if(used>n0){rec.line.setLatLngs(tr.segs);dot(rec,here.p,true,here.acc)}const t=Date.now(),d=txt(km(tr.dist)),c=txt(clock(tr.elapsed(t)));$('rDist').textContent=d;$('rTime').textContent=c;{const p=tr.pace(t),v=ACT[sp(tr)].speed;$('rPace').textContent=v?(p?(3600/p).toFixed(1):'-'):paceStr(p);$('rPaceL').textContent=v?'km per hour':'min per km'}
  $('runBtns').style.display=tr.running?'':'none';$('pauseBtns').style.display=tr.running?'none':'';
  const weak=!here||t-here.t>10000||here.acc>30;$('recNote').className='note'+(weak&&tr.running?' warn':'');$('recNote').textContent=!tr.running?'Paused':weak?'Weak GPS signal':look(sp(tr)).name+(Native.web?'. Keep the screen on.':'. You can lock the screen.')}
setInterval(tick,500);setInterval(keep,5000);
function saveRun(t,s,end){t.pause(end);if(t.dist<10)return null;const r={id:String(s),start:s,end,sport:sp(t),dist:Math.round(t.dist*10)/10,ms:t.elapsed(end),segs:t.segs.filter(x=>x.length>1).map(x=>simplify(x)),d:details(t.log,ACT[sp(t)].step)};if(me()?.uid)r.owner=me().uid;
  const a=store.get('runs',[]);a.push(r);return store.set('runs',a)?r:false}
$('start').onclick=begin;$('pause').onclick=()=>{drain();tr.pause(Date.now());keep();tick()};$('resume').onclick=()=>{drain();tr.resume(Date.now());keep();tick()};
$('finish').onclick=()=>{drain();const r=saveRun(tr,startAt,Date.now());if(r===false){toast('Storage is full. Delete an old activity.');return}
  tr=null;store.del('live');Native.stop();Native.clear();if(!r){toast('No route was recorded.');history.replaceState({id:'home'},'');show('home');return}cur=r;sync();history.replaceState({id:'sum'},'');show('sum')};

// ---- summary and list
const myRuns=()=>store.get('runs',[]).filter(r=>!r.owner||r.owner===me()?.uid);
const pace=r=>r.ms/1000/(r.dist/1000),day=r=>new Date(r.start).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'});
const hm=t=>new Date(t).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
function drawSum(){const r=cur,k=sp(r),l=look(k),d=r.d;follow(sum,false);if(sum.dot){sum.dot.remove();sum.ring.remove();sum.dot=null}
  $('sTitle').textContent=l.name;$('sIcon').innerHTML=l.svg;$('sWhen').textContent=`${day(r)}, ${hm(r.start)}${r.end?' to '+hm(r.end):''}`;$('sumBody').scrollTop=0;
  const cells=[[km(r.dist),'km'],[clock(r.ms),'Time'],[paceStr(pace(r)),'min per km'],[kmh(r),'km per hour']];if(ACT[k].speed)cells.push(cells.splice(2,1)[0]);
  if(d?.max)cells.push([d.max.toFixed(1),'Top speed, km/h']);if(d?.gain!=null)cells.push([`${d.gain} m`,'Climb, about'],[`${d.loss} m`,'Descent, about']);if(r.end&&r.end-r.start-r.ms>30000)cells.push([clock(r.end-r.start-r.ms),'Paused']);
  $('sStats').innerHTML=cells.map(([a,b])=>`<div class="st"><b>${a}</b>${b}</div>`).join('');
  $('sum').classList.toggle('noroute',!r.segs.length);sum.line.setLatLngs(r.segs);sum.marks.clearLayers();sum.m.invalidateSize();
  if(r.segs.length){sum.m.fitBounds(sum.line.getBounds(),{padding:[28,28],maxZoom:17,animate:false});const a=r.segs[0][0],b=r.segs.at(-1).at(-1);for(const[p,t]of[[a,'S'],[b,'F']])L.marker(p,{interactive:false,icon:L.divIcon({className:'mk '+t,html:t,iconSize:[24,24]})}).addTo(sum.marks)}
  $('sNone').style.display=d?'none':'';$('sNone').textContent=r.segs.length?'Splits and charts are saved for new activities only.':'The route and details are only on the phone that recorded them.';
  const sl=d?.splits||[],full=sl.length>1;$('sSplits').style.display=full?'':'none';
  if(full){const v=sl.map(([m,t])=>m/t*3600),top=Math.max(...v);$('sSplitsH').textContent=ACT[k].speed?'Splits, km per hour':'Splits, min per km';let at=0;
    $('sSplitRows').innerHTML=sl.map(([m,t],i)=>{at+=m;return`<div class="sp"><span>${(at/1000).toFixed(m%1000?1:0)} km</span><i><em style="width:${(v[i]/top*100).toFixed(1)}%"></em></i><b>${ACT[k].speed?v[i].toFixed(1):paceStr(t/m)}</b></div>`}).join('')}
  chart($('cSpeed'),d?.prof,1,'Speed','km/h');chart($('cHeight'),d?.gain!=null?d.prof:null,2,'Height from start','m');$('del').textContent='Delete activity';$('del').dataset.sure=''}
// One line over distance. Touch and slide to read a value.
function chart(el,p,k,name,unit){el.style.display=p?.length?'':'none';if(!p?.length)return;const W=el.clientWidth||340,H=150,l=36,b=22,t=8,v=p.map(q=>q[k]),X=p.at(-1)[0];
  let lo=Math.min(0,...v),hi=Math.max(...v,lo+(k===2?10:4));const raw=(hi-lo)/3,e=10**Math.floor(Math.log10(raw)),st=[1,2,5,10].map(m=>m*e).find(m=>m>=raw);lo=Math.floor(lo/st)*st;hi=Math.ceil(hi/st)*st;
  const x=d=>l+d/X*(W-l-10),y=n=>t+(hi-n)/(hi-lo)*(H-t-b),line=p.map(q=>x(q[0]).toFixed(1)+' '+y(q[k]).toFixed(1)).join('L'),ticks=[];for(let n=lo;n<=hi+1e-9;n+=st)ticks.push(+n.toFixed(6));
  el.innerHTML=`<div class="ch"><h2>${name}</h2><output>${unit}</output></div><svg width="${W}" height="${H}" role="img" aria-label="${name} over distance, from ${Math.min(...v)} to ${Math.max(...v)} ${unit}">${ticks.map(n=>`<path d="M${l} ${y(n)}H${W-10}" stroke="${n===0?'#a9a89f':'#dddcd5'}"/><text x="${l-7}" y="${y(n)+4}" text-anchor="end">${n}</text>`).join('')}<path d="M${x(0)} ${y(Math.max(0,lo))}L${line}L${x(X)} ${y(Math.max(0,lo))}Z" fill="#b93a22" opacity=".1"/><path d="M${line}" fill="none" stroke="#b93a22" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><text x="${l}" y="${H-5}">0</text><text x="${W-10}" y="${H-5}" text-anchor="end">${km(X)} km</text><g class="hair" visibility="hidden"><path d="M0 ${t}V${H-b}" stroke="#1b1d1c"/><circle r="5" fill="#b93a22" stroke="#f6f5f1" stroke-width="2"/></g></svg>`;
  const s=el.querySelector('svg'),g=el.querySelector('.hair'),o=el.querySelector('output');
  s.onpointerdown=s.onpointermove=ev=>{const q=p[Math.min(p.length-1,Math.max(0,Math.round((ev.clientX-s.getBoundingClientRect().left-l)/(W-l-10)*(p.length-1))))];g.setAttribute('visibility','visible');g.setAttribute('transform',`translate(${x(q[0])} 0)`);g.lastElementChild.setAttribute('cy',y(q[k]));o.textContent=`${q[k]} ${unit} at ${km(q[0])} km`}}
function shape(segs,w,h){const all=segs.flat(),k=Math.cos(all[0][0]*Math.PI/180),P=segs.map(s=>s.map(p=>[p[1]*k,-p[0]])),f=P.flat();let x0=1/0,x1=-1/0,y0=1/0,y1=-1/0;for(const[x,y]of f){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
  const s=Math.min(w/Math.max(x1-x0,1e-6),h/Math.max(y1-y0,1e-6));return P.map(a=>a.map(([x,y])=>[(x-(x0+x1)/2)*s+w/2,(y-(y0+y1)/2)*s+h/2]))}
function drawList(){const a=myRuns().sort((x,y)=>y.start-x.start);$('runs').innerHTML=a.length?'':'<p class="note">No activities yet.</p>';
  for(const r of a){const l=look(sp(r)),b=document.createElement('button');b.className='run';b.innerHTML=`<div class="tile">${l.svg}</div><div><b>${km(r.dist)} km</b><span>${l.name}, ${clock(r.ms)}</span><span>${day(r)}, ${hm(r.start)}</span></div><svg class="th" viewBox="-4 -4 72 72" fill="none" stroke="#b93a22" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${(r.segs.length?shape(r.segs,64,64):[]).map(s=>`<path d="M${s.map(p=>p.map(n=>n.toFixed(1)).join()).join('L')}"/>`).join('')}</svg>`;b.onclick=()=>{cur=r;go('sum')};$('runs').append(b)}}
$('toList').onclick=()=>go('list');$('toPhoto').onclick=()=>go('photo');
$('del').onclick=e=>{if(!e.target.dataset.sure){e.target.dataset.sure=1;e.target.textContent='Sure? Tap again to delete';return}store.set('runs',store.get('runs',[]).filter(r=>r.id!==cur.id));if(cur.owner)store.set('gone',[...store.get('gone',[]),cur.id]);sync();history.back()};
// Google Maps links accept few stops, so this is close to the route, not exact. The KML file is exact.
function gmapUrl(r){const p=r.segs.flat(),q=x=>x.map(n=>n.toFixed(5)).join(),w=[1,2,3].map(i=>p[Math.floor((p.length-1)*i/4)]);
  return'https://www.google.com/maps/dir/?api=1&travelmode='+(sp(r)==='bike'?'bicycling':'walking')+'&origin='+q(p[0])+'&destination='+q(p[p.length-1])+'&waypoints='+encodeURIComponent(w.map(q).join('|'))}
$('gmap').onclick=()=>Native.open(gmapUrl(cur));
const kmlText=r=>`<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${look(sp(r)).name} ${km(r.dist)} km</name>${r.segs.map(s=>`<Placemark><name>Route</name><Style><LineStyle><color>ff223ab9</color><width>5</width></LineStyle></Style><LineString><tessellate>1</tessellate><coordinates>${s.map(p=>p[1]+','+p[0]+',0').join(' ')}</coordinates></LineString></Placemark>`).join('')}</Document></kml>`;
const send=(blob,name,share)=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(Native.save(name,blob.type,f.result.split(',')[1],share));f.readAsDataURL(blob)});
$('kml').onclick=async()=>{const ok=await send(new Blob([kmlText(cur)],{type:'application/vnd.google-earth.kml+xml'}),`radepa-${cur.id}.kml`,true);if(!ok||!(Native.web||Native.ios))toast(ok?'Route file saved in Download/RadePa.':'Not saved.')};

// ---- photo: every part (distance, pace, time, map, name) has its own place, size and color
let img=null,sel='all',allK=1,boxes={};
// 'name' is only a color: the word Route and the small logo are part of the map and move with it
const IDS=['dist','pace','time','map'],PARTS=[...IDS,'name'],geo=()=>sel==='name'?'map':sel,LABEL={all:'All',dist:'Distance',pace:'Pace',time:'Time',map:'Map',name:'Route text'};
const SWATCH=['#ffffff','#111111','#ff5a1f','#ffd21f','#35c2ff','#39d98a','#ff4f8b','#8b5cf6'];
const PRESET={column:{dist:[0,-480,1],pace:[0,-275,1],time:[0,-70,1],map:[0,300,1]},row:{dist:[-335,75,.63],pace:[0,75,.63],time:[335,75,.63],map:[0,-265,1]}};
const o=store.get('style',null)||{fmt:'story',speed:false,items:null};
const asSpeed=r=>o.by?.[sp(r)]??(!!ACT[sp(r)].speed||(sp(r)==='run'&&!!o.speed)); // remembered for each activity type
const keepStyle=()=>store.set('style',o);
function size(){if(o.fmt==='orig'&&img){const k=1080/Math.min(img.width,img.height);return[Math.round(img.width*k),Math.round(img.height*k)]}return o.fmt==='post'?[1080,1350]:[1080,1920]}
const base=H=>Math.min(1,H/1500),clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function preset(name){const[W,H]=size(),b=base(H),old=o.items||{};o.items={};allK=1;
  for(const i of IDS){const[x,y,k]=PRESET[name][i];o.items[i]={x:.5+x*b/W,y:.5+y*b/H,k,color:old[i]?.color||(i==='map'?'#ff5a1f':'#ffffff'),off:!!old[i]?.off}}
  o.items.name={color:old.name?.color||'#ffffff'}}
if(!o.items)preset('column');
const isDark=c=>{const n=parseInt(c.slice(1),16);return(n>>16)*.3+(n>>8&255)*.59+(n&255)*.11<90};
const shade=c=>isDark(c)?'rgba(255,255,255,.45)':'rgba(0,0,0,.5)';
// The app icon, z wide
function logo(g,x,y,z){g.save();g.translate(x,y);g.fillStyle='#b93a22';g.beginPath();g.roundRect(0,0,z,z,z*.24);g.fill();g.shadowColor='transparent';g.scale(z/64,z/64);g.translate(-22,-22);
  g.strokeStyle=g.fillStyle='#fff';g.lineWidth=7;g.lineCap='round';g.stroke(new Path2D('M42 70C42 60 66 62 66 52S46 46 46 38'));g.beginPath();g.arc(61,70,5.5,0,7);g.fill();g.restore()}
function compose(edit=true){const c=$('cv'),[W,H]=size(),g=c.getContext('2d'),r=cur;if(!r)return;if(c.width!==W||c.height!==H){c.width=W;c.height=H}
  if(img){const s=Math.max(W/img.width,H/img.height),w=img.width*s,h=img.height*s;g.drawImage(img,(W-w)/2,(H-h)/2,w,h);g.fillStyle='rgba(0,0,0,.1)';g.fillRect(0,0,W,H)}else{g.fillStyle='#24302d';g.fillRect(0,0,W,H)}
  const text={dist:['Distance',km(r.dist)+' km'],pace:asSpeed(r)?['Speed',(r.dist/r.ms*3600).toFixed(1)+' km/h']:['Pace',paceStr(pace(r))+' /km'],time:['Time',clock(r.ms)]};boxes={};
  for(const i of IDS){const t=o.items[i];if(t.off||(i==='map'&&!r.segs.length))continue;const k=t.k*base(H);let w,h;g.save();g.translate(t.x*W,t.y*H);g.scale(k,k);
    g.textAlign='center';g.textBaseline='alphabetic';g.direction='ltr';g.fillStyle=g.strokeStyle=t.color;g.shadowColor=shade(t.color);g.shadowBlur=22;
    const T=(s,y,z,wt)=>{g.font=`${wt} expanded ${z}px Archivo, sans-serif`;g.fillText(s,0,y);return g.measureText(s).width};
    if(text[i]){w=Math.max(T(text[i][0],-40,36,600),T(text[i][1],55,92,750));h=150}
    else{const S=shape(r.segs,420,350),xs=S.flat().map(p=>p[0]-210),ys=S.flat().map(p=>p[1]-175),top=Math.min(...ys),bot=Math.max(...ys); // text and logo sit right against the line
      w=Math.max(150,Math.max(...xs)-Math.min(...xs)+13);h=bot-top+140;g.lineWidth=13;g.lineCap=g.lineJoin='round';g.beginPath();for(const a of S)a.forEach((p,n)=>n?g.lineTo(p[0]-210,p[1]-175):g.moveTo(p[0]-210,p[1]-175));g.stroke();
      const c=o.items.name.color;g.fillStyle=c;g.shadowColor=shade(c);T('Route',top-32,36,600);
      g.font='750 expanded 22px Archivo, sans-serif';const tw=g.measureText('RadePa').width,x0=-(tw+38)/2;g.textAlign='left';g.fillText('RadePa',x0+38,bot+53);logo(g,x0,bot+30,30)}
    g.restore();boxes[i]={x:t.x*W,y:t.y*H,w:w*k+36,h:h*k+36}}
  if(edit&&boxes[geo()]){const b=boxes[geo()];g.save();g.setLineDash([16,12]);g.lineWidth=5;g.strokeStyle='#111';g.strokeRect(b.x-b.w/2,b.y-b.h/2,b.w,b.h);g.lineDashOffset=14;g.strokeStyle='#fff';g.strokeRect(b.x-b.w/2,b.y-b.h/2,b.w,b.h);g.restore()}}

// controls
const targets=()=>sel==='all'?IDS:[geo()],painted=()=>sel==='all'?PARTS:[sel];
function chip(box,t,on,fn){const b=document.createElement('button');b.textContent=t;b.classList.toggle('on',on);b.ariaPressed=on;b.onclick=fn;$(box).append(b);return b}
function panel(){$('parts').innerHTML=$('colors').innerHTML=$('formats').innerHTML='';
  for(const i of['all',...PARTS]){const b=chip('parts',i==='pace'&&asSpeed(cur)?'Speed':LABEL[i],sel===i,()=>{sel=i;panel();compose()});if(i!=='all'&&o.items[i].off)b.style.textDecoration='line-through';if(sel===i)b.scrollIntoView({block:'nearest',inline:'nearest'})}
  const now=sel==='all'?null:o.items[sel].color;
  for(const c of SWATCH){const b=chip('colors','',now===c,()=>paint(c));b.className='sw'+(now===c?' on':'');b.style.setProperty('--c',c);b.ariaLabel='Color '+c}
  $('size').value=Math.log2(sel==='all'?allK:o.items[geo()].k);
  $('hide').style.visibility=sel==='all'||sel==='name'?'hidden':'';if(sel!=='all'&&sel!=='name')$('hide').textContent=o.items[sel].off?'Show':'Hide';
  for(const[t,v]of[['9:16','story'],['4:5','post'],['Photo size','orig']])chip('formats',t,o.fmt===v,()=>{o.fmt=v;done()});
  $('usePace').classList.toggle('on',!asSpeed(cur));$('useSpeed').classList.toggle('on',asSpeed(cur))}
const done=()=>{keepStyle();panel();compose()};
function paint(c){for(const i of painted())o.items[i].color=c;done()}
// Resizing "All" grows the whole group around its middle.
function scaleTo(from,f){const t=targets(),n=t.length,cx=t.reduce((s,i)=>s+from[i].x,0)/n,cy=t.reduce((s,i)=>s+from[i].y,0)/n;for(const i of t){const a=from[i],q=o.items[i];q.k=clamp(a.k*f,.2,4);if(n>1){q.x=cx+(a.x-cx)*f;q.y=cy+(a.y-cy)*f}}}
$('size').oninput=e=>{const v=2**e.target.value;if(sel==='all'){scaleTo(structuredClone(o.items),v/allK);allK=v}else o.items[geo()].k=v;compose()};$('size').onchange=keepStyle;
$('hue').oninput=e=>{const h=+e.target.value,f=n=>{const k=(n+h/30)%12;return Math.round(255*(.55-.45*Math.max(-1,Math.min(k-3,9-k,1)))).toString(16).padStart(2,'0')};const c='#'+f(0)+f(8)+f(4);for(const i of painted())o.items[i].color=c;compose()};$('hue').onchange=done;
$('hide').onclick=()=>{o.items[sel].off=!o.items[sel].off;done()};
$('asColumn').onclick=()=>{preset('column');done()};$('asRow').onclick=()=>{preset('row');done()};
for(const[i,v]of[['usePace',false],['useSpeed',true]])$(i).onclick=()=>{o.by={...o.by,[sp(cur)]:v};done()};
$('reset').onclick=()=>{o.items=null;sel='all';preset('column');done()};
function tab(n){for(const t of['Photo','Edit','Layout']){$('t'+t).classList.toggle('on',t===n);$('p'+t).style.display=t===n?'grid':'none'}}
for(const t of['Photo','Edit','Layout'])$('t'+t).onclick=()=>tab(t);
tab('Photo');panel();

for(const i of['cam','gal'])$(i).onclick=()=>{store.set('photoWant','run');store.set('photoFor',cur.id);Native.pick(i==='cam')};
window.onPhoto=async ok=>{try{if(!ok)throw 0;if(!cur){cur=store.get('runs',[]).find(r=>r.id===store.get('photoFor'));if(!cur)return;go('photo')}
  img=await createImageBitmap(await(await fetch(Native.photoUrl?.()||'photo.jpg?'+Date.now())).blob());tab('Edit');compose()}catch{toast('That photo didn\'t open. Try another one.')}};

// fingers: tap a part to pick it, drag to move it, pinch to resize it; tap an empty place to pick all
const pts=new Map,cv=$('cv');let g0=null,moved=false,hitOne=null;
const mid=()=>{const a=[...pts.values()],n=a.length;return{x:a.reduce((s,p)=>s+p[0],0)/n,y:a.reduce((s,p)=>s+p[1],0)/n,d:n>1?Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1]):0}};
const grab=()=>{g0=pts.size?{...mid(),items:structuredClone(o.items),allK}:null};
function hit(e){const b=cv.getBoundingClientRect(),x=(e.clientX-b.left)/b.width*cv.width,y=(e.clientY-b.top)/b.height*cv.height,pad=12*cv.width/b.width;let best=null,area=1/0;
  for(const i in boxes){const q=boxes[i];if(Math.abs(x-q.x)<q.w/2+pad&&Math.abs(y-q.y)<q.h/2+pad&&q.w*q.h<area){best=i;area=q.w*q.h}}return best}
cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);if(!pts.size){moved=false;hitOne=hit(e);if(hitOne&&hitOne!==geo()){sel=hitOne;panel();compose()}tab('Edit')}pts.set(e.pointerId,[e.clientX,e.clientY]);grab()};
cv.onpointermove=e=>{if(!pts.has(e.pointerId))return;pts.set(e.pointerId,[e.clientX,e.clientY]);const n=mid(),b=cv.getBoundingClientRect(),dx=(n.x-g0.x)/b.width,dy=(n.y-g0.y)/b.height;
  if(!moved&&pts.size<2&&Math.hypot(n.x-g0.x,n.y-g0.y)<6)return;moved=true;
  if(g0.d&&n.d){const f=n.d/g0.d;scaleTo(g0.items,f);if(sel==='all')allK=clamp(g0.allK*f,.25,4)}else for(const i of targets())Object.assign(o.items[i],{x:g0.items[i].x,y:g0.items[i].y});
  for(const i of targets()){const q=o.items[i];q.x+=dx;q.y+=dy;if(sel!=='all'){q.x=clamp(q.x,0,1);q.y=clamp(q.y,0,1);if(Math.abs(q.x-.5)<.012)q.x=.5}}
  $('size').value=Math.log2(sel==='all'?allK:o.items[geo()].k);compose()};
cv.onpointerup=cv.onpointercancel=e=>{pts.delete(e.pointerId);grab();if(!pts.size){if(!moved&&!hitOne)sel='all';keepStyle();panel();compose()}};
const file=()=>new Promise(r=>{compose(false);cv.toBlob(b=>{compose();r(b)},'image/jpeg',.93)});
for(const i of['save','share'])$(i).onclick=async()=>{const ok=await send(await file(),`radepa-${Date.now()}.jpg`,i==='share');if(!ok)toast('Not saved. Check your phone\'s storage.');else if(i==='save'&&!Native.web)toast('Photo saved to your gallery.')};
window.backKey=()=>{const id=document.querySelector('section.on').id;if(id==='home'||id==='rec')return false;history.back();return true};

