// ---- boot: a run cut off by a closed app is saved up to its last moment
document.fonts.load('750 expanded 40px Archivo').then(()=>cur&&compose());
history.replaceState({id:'home'},'');
const left=store.get('live',null);
if(left&&Native.recording()){tr=new Tracker(left.tr);startAt=left.startAt;used=left.used;go('rec');rec.m.invalidateSize();tick();rec.line.setLatLngs(tr.segs)}
else{if(me()?.uid||store.get('later'))show('home');else if(sess())openReg({...EMPTY,...(me()||{}),...store.get('draft',{}),email:sess().email},2);else openReg({...EMPTY,...(me()||{})},1);if(left){tr=new Tracker(left.tr);used=left.used;drain();const t=tr;tr=null;const end=Math.max(left.at,here?here.t:0),r=saveRun(t,left.startAt,end);
  if(r!==false){store.del('live');Native.clear()}if(r)toast('Your last activity was cut off, so it was saved.')}else if(Native.recording())Native.stop()}
gpsNote();Native.ready();sync();
