// Web version: gives the page the same "Native" functions as the Android app, made from what the browser offers.
(()=>{
const get=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const live=get('live',null),on=get('webrec',false)&&live&&Date.now()-live.at<15*60000; // reopened soon after Safari closed the page: go on
let rec=on,base=on?live.used:0,list=[],pos=null,ok=false,denied=false,off=false,watch=null,lock=null,photo=null,hid=0,clip=null,film=null,made=null;
if(!on)set('webrec',false);
navigator.permissions?.query({name:'geolocation'}).then(p=>{if(p.state==='granted'){ok=true;look()}},()=>{});
function look(tell){if(watch!==null||!navigator.geolocation)return;
  watch=navigator.geolocation.watchPosition(p=>{const c=p.coords,first=!ok;ok=true;denied=off=false;pos=[c.latitude,c.longitude,Math.round(c.accuracy*10)/10,Math.min(p.timestamp,Date.now()),c.altitude==null?null:Math.round(c.altitude*10)/10];if(rec)list.push(pos);if(first&&tell)window.onPermission?.(true)},
    e=>{if(e.code===1){navigator.geolocation.clearWatch(watch);watch=null;denied=true;ok=false;if(tell)window.onPermission?.(false)}else off=e.code===2&&(!pos||Date.now()-pos[3]>20000)},{enableHighAccuracy:true,maximumAge:0,timeout:30000})}
// A short GPS error is normal: keep listening. Start again only after 20 silent seconds.
let since=Date.now();setInterval(()=>{if(document.hidden||watch===null)return;const last=Math.max(since,pos?pos[3]:0);if(Date.now()-last>20000){since=Date.now();navigator.geolocation.clearWatch(watch);watch=null;look()}},5000);
async function awake(){if(!rec||document.hidden)return;try{lock=await navigator.wakeLock.request('screen')}catch{lock=null;setTimeout(()=>toast('Your phone may turn the screen off. Set Auto-Lock to Never while you record.'),800)}}
document.addEventListener('visibilitychange',()=>{if(!rec)return;if(document.hidden){hid=Date.now();return}awake();if(watch!==null){navigator.geolocation.clearWatch(watch);watch=null}look();if(hid&&Date.now()-hid>15000)toast('Not recorded while the screen was off. That part is a straight line.')});
const file=(b64,name,mime)=>{const s=atob(b64),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return new File([u],name,{type:mime})};
function down(f){const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),20000)}
window.Native={web:true,back:new URL('./',location.href).href,
  ready(){const q=new URLSearchParams(location.search);if(q.has('code')||q.has('error')){const u=location.href;history.replaceState(history.state,'',location.pathname);onLogin(u)}},
  granted:()=>ok,gpsOn:()=>rec||!off,ask:()=>look(true),
  settings(){look(true);if(denied)toast('Location is blocked. Open Settings > Privacy & Security > Location Services > Safari Websites, allow it, then reopen RadePa.')},
  here:()=>pos?JSON.stringify([...pos,pos[2]<=50?1:0]):'null',
  start(){list=[];base=0;rec=true;set('webrec',true);look();awake();return true},recording:()=>rec,
  fixes:n=>JSON.stringify(list.slice(Math.max(0,n-base))),
  stop(){rec=false;set('webrec',false);lock?.release?.();lock=null},clear(){list=[];base=0},
  login(u){location.href=u},open(u){if(!window.open(u,'_blank'))location.href=u},
  photoUrl:()=>photo,
  videoUrl:()=>clip,
  media(how){choose(how)},pick(camera){choose(camera?'cam':'img')},film:makeFilm,filmStop(){film?.()},filmSend(){if(made)give(made)},
  save(name,mime,b64){give(file(b64,name,mime));return true}};
function give(f){if(navigator.canShare?.({files:[f]}))navigator.share({files:[f]}).catch(e=>{if(e.name!=='AbortError')down(f)});else down(f)}
function choose(how){{const i=document.createElement('input');i.type='file';i.accept={cam:'image/*',img:'image/*',film:'video/*',gal:'image/*,video/*'}[how];if(how==='cam'||how==='film')i.capture=how==='cam'?'user':'environment';i.style.cssText='position:fixed;left:-99px;opacity:0';document.body.append(i);
    i.onchange=async()=>{const f=i.files[0];i.remove();if(!f)return;if(f.type.startsWith('video/')||/\.(mp4|mov|m4v|webm)$/i.test(f.name))return useClip(f);const u=URL.createObjectURL(f);try{const m=new Image();m.src=u;await m.decode();const k=Math.min(1,2400/Math.max(m.naturalWidth,m.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(m.naturalWidth*k);c.height=Math.round(m.naturalHeight*k);c.getContext('2d').drawImage(m,0,0,c.width,c.height);
        const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.93));if(photo)URL.revokeObjectURL(photo);photo=URL.createObjectURL(b);onPhoto(true)}catch{onPhoto(false)}finally{URL.revokeObjectURL(u)}};i.click()}}
// ---- video: the browser plays it once into a canvas together with the stats and records that
const movie=u=>{const v=document.createElement('video');v.playsInline=true;v.preload='auto';v.src=u;v.style.cssText='position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none';document.body.append(v);return v};
const once=(v,e,ms)=>new Promise((r,x)=>{v.addEventListener(e,r,{once:true});v.addEventListener('error',x,{once:true});setTimeout(x,ms)});
async function useClip(f){const u=URL.createObjectURL(f),v=movie(u);v.muted=true;try{const seen=once(v,'loadeddata',15000);v.play().catch(()=>{});await seen;v.pause();
    let sec=v.duration;if(!isFinite(sec)){const t=once(v,'seeked',8000);v.currentTime=1e7;await t;sec=v.currentTime;v.currentTime=0;await once(v,'seeked',8000)}
    const c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;if(!c.width)throw 0;c.getContext('2d').drawImage(v,0,0);const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.9));
    if(photo)URL.revokeObjectURL(photo);if(clip)URL.revokeObjectURL(clip);photo=URL.createObjectURL(b);clip=u;onVideo(sec*1000)}catch{URL.revokeObjectURL(u);onVideo(0)}finally{v.remove()}}
async function makeFilm(name,b64,W,H){const type=['video/mp4;codecs=avc1.640028,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm'].find(t=>window.MediaRecorder?.isTypeSupported(t)),v=movie(clip);let ac=null,rec=null,raf=0,end=0,mute=false,wake=null,finish;made=null;
  const over=new Promise(r=>finish=r);film=()=>{end=2;finish()};
  try{if(!type)throw 0;try{ac=new (window.AudioContext||window.webkitAudioContext)();ac.resume()}catch{}
    const top=await createImageBitmap(file(b64,'a.png','image/png'));if(v.readyState<2)await once(v,'loadeddata',15000);
    const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d'),k=Math.max(W/v.videoWidth,H/v.videoHeight),w=v.videoWidth*k,h=v.videoHeight*k;
    const draw=()=>{g.drawImage(v,(W-w)/2,(H-h)/2,w,h);g.drawImage(top,0,0,W,H)};draw();
    const out=c.captureStream(30);if(ac)try{const d=ac.createMediaStreamDestination();ac.createMediaElementSource(v).connect(d);out.addTrack(d.stream.getAudioTracks()[0])}catch{mute=true}else mute=true;
    navigator.wakeLock?.request('screen').then(l=>wake=l,()=>{});
    rec=new MediaRecorder(out,{mimeType:type,videoBitsPerSecond:W*H*5});const parts=[];rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};const saved=new Promise(r=>rec.onstop=r);
    try{await v.play()}catch{v.muted=true;mute=true;await v.play()}if(end)throw 0;rec.start(1000);const len=Math.min(60,isFinite(v.duration)?v.duration:60);
    v.onended=()=>finish();const step=()=>{draw();onFilm(Math.min(1,v.currentTime/len));if(v.currentTime>=60)finish();else raf=requestAnimationFrame(step)};step();
    await over;cancelAnimationFrame(raf);v.pause();rec.stop();await saved;
    if(!end){const mp4=type.startsWith('video/mp4');made=new File(parts,mp4?name:name.replace(/mp4$/,'webm'),{type:mp4?'video/mp4':'video/webm'});end=made.size?mute?3:1:0}
  }catch{end=end===2?2:0;if(rec?.state==='recording')rec.stop()}finally{cancelAnimationFrame(raf);film=null;v.remove();ac?.close?.();wake?.release?.();onFilmDone(end,true)}}
if(on){look();addEventListener('load',awake)}

addEventListener('DOMContentLoaded',()=>{document.querySelectorAll('a[href^="https:"]').forEach(a=>{a.target='_blank';a.rel='noopener'});
  // the keyboard covers fixed pages on iPhone: fit them to the part that is visible
  const v=window.visualViewport;if(v){const fit=()=>{if(v.scale>1.01)return;document.documentElement.style.setProperty('--vh',v.height+'px');if(document.activeElement?.matches('input[type=text],textarea'))scrollTo(0,0)};v.addEventListener('resize',fit);v.addEventListener('scroll',fit);fit()}
  // dark screen for running with the phone in a pocket: ignores single touches
  const c=document.createElement('div');c.id='cover';c.innerHTML='<b></b><span></span><p>Tap twice to go back</p>';document.body.append(c);const d=document.createElement('button');d.textContent='Dark screen';d.onclick=()=>c.classList.add('on');$('runBtns').append(d);
  let t=0;c.onclick=()=>{const n=Date.now();if(n-t<450)c.classList.remove('on');t=n};setInterval(()=>{if(c.classList.contains('on')){c.children[0].textContent=$('rDist').textContent+' km';c.children[1].textContent=$('rTime').textContent}},500);
  // on iPhone the Home Screen app keeps its own data, so install first and sign in there
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(/Mac/.test(navigator.userAgent)&&navigator.maxTouchPoints>1);
  if(ios&&!navigator.standalone&&!/[?&](code|error)=/.test(location.search)&&!get('inbrowser',false)){const s=document.createElement('div');s.id='install';s.innerHTML='<div><img src="icon-192.png" alt="" width="84" height="84"><h1>Put RadePa on your Home Screen</h1><ol><li>Tap <b>Share</b> in Safari. <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2"/></svg></li><li>Tap <b>Add to Home Screen</b>.</li><li>Open RadePa from there and sign in.</li></ol><p>If you do not see Share, open this page in Safari.</p><button class="text">Use it in the browser instead</button></div>';s.querySelector('button').onclick=()=>{set('inbrowser',true);s.remove()};document.body.append(s)}});
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
