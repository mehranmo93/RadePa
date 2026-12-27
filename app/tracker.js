// Run logic only, no page code, so it can be tested alone. Times in ms.
const metres=(a,b)=>{const r=Math.PI/180,h=Math.sin((b[0]-a[0])*r/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin((b[1]-a[1])*r/2)**2;return 2*6371008.8*Math.asin(Math.min(1,Math.sqrt(h)))};
class Tracker{
  constructor(o){Object.assign(this,{segs:[],dist:0,active:0,running:false,from:0,last:null,lastT:0,bad:0,fresh:true,win:[],log:[],max:10,sport:'run'},o)}
  resume(t){if(this.running)return;this.running=true;this.from=t;this.fresh=true;this.bad=0;this.win=[]}
  pause(t){if(!this.running)return;this.active+=Math.max(0,t-this.from);this.running=false;this.win=[]}
  elapsed(t){return this.active+(this.running?Math.max(0,t-this.from):0)}
  note(t,h,cut){this.log.push([Math.round(this.dist*10)/10,Math.round(this.elapsed(t)),h==null?null:h,cut])} // distance, active time, height, 1 after a gap
  seg(p,t,h){this.last=p;this.lastT=t;this.fresh=false;this.bad=0;this.segs.push([p]);this.win=[[this.elapsed(t),this.dist]];this.note(t,h,1)}
  fix(lat,lon,acc,t,h){
    if(!this.running||t<this.from-1500||acc>30)return false;
    const p=[+lat.toFixed(6),+lon.toFixed(6)];
    if(this.fresh){if(acc>15&&t-this.from<15000)return false;this.seg(p,t,h);return true}
    const d=metres(this.last,p),dt=Math.max(.5,(t-this.lastT)/1000);
    if(d/dt>this.max){if(++this.bad>=6)this.seg(p,t,h);return false}  // GPS jump
    this.bad=0;
    if(d<Math.max(4,acc*.6))return false;                      // standing still
    this.dist+=d;this.last=p;this.lastT=t;this.segs[this.segs.length-1].push(p);
    this.win.push([this.elapsed(t),this.dist]);this.note(t,h,0);return true}
  pace(t){ // seconds per km over the last 30 s, 0 when not moving
    if(!this.running)return 0;const n=this.elapsed(t),w=this.win;
    while(w.length>1&&n-w[0][0]>30000)w.shift();
    if(w.length<2)return 0;const a=w[0],b=w[w.length-1],d=b[1]-a[1],s=(Math.max(b[0],n-4000)-a[0])/1000;
    if(d<10||s<5)return 0;const p=s/d*1000;return p>1800?0:p}
}

// Splits, top speed, climb and a small profile, worked out once when an activity is saved.
function details(log,step){
  const n=log.length;if(n<3)return null;const total=log[n-1][0],splits=[];
  let next=step,t0=0;for(let i=1;i<n;i++){const a=log[i-1],b=log[i];while(b[0]>=next&&b[0]>a[0]){const t=a[1]+(b[1]-a[1])*(next-a[0])/(b[0]-a[0]);splits.push([step,Math.round(t-t0)]);t0=t;next+=step}}
  const rest=total-(next-step);if(rest>=20)splits.push([Math.round(rest),Math.round(log[n-1][1]-t0)]);
  let max=0;for(let i=0,j=1;j<n;j++){while(log[j][1]-log[i+1][1]>=10000)i++;const dt=log[j][1]-log[i][1];if(dt>=10000)max=Math.max(max,(log[j][0]-log[i][0])/dt*3600)}
  // GPS height jumps around: average it over a minute and ignore changes under 6 m
  const H=log.filter(p=>p[2]!=null),flat=[];let gain=null,loss=null;
  if(H.length>n*.7){let a=0,b=0,s=0;for(const p of H){while(b<H.length&&H[b][1]<=p[1]+30000)s+=H[b++][2];while(H[a][1]<p[1]-30000)s-=H[a++][2];flat.push([p[0],s/(b-a)])}
    gain=loss=0;let ref=flat[0][1];for(const[,h]of flat)if(h-ref>=6){gain+=h-ref;ref=h}else if(ref-h>=6){loss+=ref-h;ref=h}gain=Math.round(gain);loss=Math.round(loss)}
  const prof=[];if(total>=200){const N=60,w=Math.max(40,total/N),at=(arr,x,k)=>{let l=0,r=arr.length-1;while(l<r-1){const m=l+r>>1;if(arr[m][0]<=x)l=m;else r=m}const a=arr[l],b=arr[r];return b[0]>a[0]?a[k]+(b[k]-a[k])*Math.min(1,Math.max(0,(x-a[0])/(b[0]-a[0]))):a[k]};
    for(let i=0;i<=N;i++){const x=total*i/N,a=Math.max(0,x-w),b=Math.min(total,x+w),dt=at(log,b,1)-at(log,a,1);prof.push([Math.round(x),dt>0?+((b-a)/dt*3600).toFixed(1):0,flat.length?Math.round(at(flat,x,1)-flat[0][1]):null])}}
  return{splits,max:+max.toFixed(1),gain,loss,prof}}
// Drops points that lie within 2 m of the line, so long rides stay small in storage.
function simplify(seg,tol=2){if(seg.length<3)return seg;const k=111195,c=Math.cos(seg[0][0]*Math.PI/180),P=seg.map(p=>[(p[1]-seg[0][1])*k*c,(p[0]-seg[0][0])*k]),keep=new Set([0,seg.length-1]),st=[[0,seg.length-1]];
  while(st.length){const[a,b]=st.pop(),dx=P[b][0]-P[a][0],dy=P[b][1]-P[a][1],L=dx*dx+dy*dy;let far=0,at=-1;for(let i=a+1;i<b;i++){const u=L?Math.max(0,Math.min(1,((P[i][0]-P[a][0])*dx+(P[i][1]-P[a][1])*dy)/L)):0,d=Math.hypot(P[i][0]-P[a][0]-u*dx,P[i][1]-P[a][1]-u*dy);if(d>far){far=d;at=i}}
    if(far>tol){keep.add(at);st.push([a,at],[at,b])}}
  return seg.filter((_,i)=>keep.has(i)).map(p=>[+p[0].toFixed(5),+p[1].toFixed(5)])}
if(typeof module!=='undefined')module.exports={Tracker,metres,details,simplify};
