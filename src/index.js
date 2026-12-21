// Coordinates are metres, from the upper-left corner of a 105 x 68 m pitch.
export const DEFAULT_PITCH = Object.freeze({length:105,width:68});
export const FORMATIONS = Object.freeze({
  '4-3-3':[1,4,3,3], '4-4-2':[1,4,4,2], '4-2-3-1':[1,4,2,3,1], '3-5-2':[1,3,5,2]
});
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite=(n,name)=>{if(typeof n!=='number'||!Number.isFinite(n))throw TypeError(name+' must be finite');return n;};
const bounded=(n,min,max,name)=>{finite(n,name);if(n<min||n>max)throw RangeError(name+' outside bounds');return n;};
export function pitchDimensions(p=DEFAULT_PITCH){
  return {length:bounded(p.length,90,120,'length'),width:bounded(p.width,45,90,'width')};
}
export function project(point,viewport,dimensions=DEFAULT_PITCH){
  const p=pitchDimensions(dimensions);
  return {x:viewport.x+point.x/p.length*viewport.width,y:viewport.y+point.y/p.width*viewport.height};
}
export function unproject(point,viewport,dimensions=DEFAULT_PITCH){
  const p=pitchDimensions(dimensions);
  return {x:clamp((point.x-viewport.x)/viewport.width*p.length,0,p.length),y:clamp((point.y-viewport.y)/viewport.height*p.width,0,p.width)};
}
export function fitViewport(width,height,dimensions=DEFAULT_PITCH,padding=24){
  const p=pitchDimensions(dimensions), scale=Math.max(.01,Math.min(Math.max(1,width-padding*2)/p.length,Math.max(1,height-padding*2)/p.width));
  return {x:(width-p.length*scale)/2,y:(height-p.width*scale)/2,width:p.length*scale,height:p.width*scale,scale};
}
const point=(p,d)=>({x:bounded(p.x,0,d.length,'x'),y:bounded(p.y,0,d.width,'y')});
const id=(v)=>{if(typeof v!=='string'||!v.trim()||v.length>80)throw TypeError('Invalid ID');return v;};
const unique=(arr,name)=>{const set=new Set();for(const item of arr){if(set.has(item.id))throw Error('Duplicate '+name+' ID: '+item.id);set.add(item.id);}};
const color=(v,fallback)=>typeof v==='string'&&/^#[\da-f]{6}$/i.test(v)?v:fallback;
const copy=(v)=>JSON.parse(JSON.stringify(v));
export function normalizeScene(scene={},dimensions=DEFAULT_PITCH){
  const d=pitchDimensions(dimensions);
  if(!scene||typeof scene!=='object')throw TypeError('Invalid scene');
  const players=(scene.players??[]).map(p=>({id:id(p.id),team:p.team==='away'?'away':'home',number:String(p.number??'').slice(0,3),name:String(p.name??'').slice(0,80),...point(p,d)}));
  unique(players,'player');
  const arrows=(scene.arrows??[]).map(a=>({from:point(a.from,d),to:point(a.to,d),type:['run','pass','shot'].includes(a.type)?a.type:'pass',color:color(a.color,'#f8d66d')}));
  const heatmap=(scene.heatmap??[]).map(h=>({...point(h,d),weight:bounded(h.weight??1,0,1,'weight')}));
  const ball=scene.ball==null?null:point(scene.ball,d);
  return {players,arrows,heatmap,ball};
}
export function makeFormation(name='4-3-3',team='home',dimensions=DEFAULT_PITCH){
  const rows=FORMATIONS[name],d=pitchDimensions(dimensions);
  if(!rows)throw Error('Unknown formation '+name);
  let n=0;
  return rows.flatMap((count,line)=>{
    const x=line===0?d.length*.055:d.length*(.19+(line-1)*(.27/Math.max(1,rows.length-2)));
    return Array.from({length:count},(_,i)=>({
      id:team+'-'+(++n),team,number:String(n),
      name:'Player '+n,x:team==='away'?d.length-x:x,
      y:count===1?d.width/2:d.width*(i+1)/(count+1)
    }));
  });
}
export function interpolatePoint(a,b,t){
  const u=clamp(t,0,1);return {x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u};
}
export function frameAt(keyframes,timeMs,dimensions=DEFAULT_PITCH){
  if(!Array.isArray(keyframes)||!keyframes.length)throw Error('At least one keyframe is required');
  const frames=keyframes.map((f,i)=>{
    const time=finite(f.timeMs,'timeMs');
    if(time<0||(i&&time<=keyframes[i-1].timeMs))throw Error('Keyframe times must increase strictly');
    return {timeMs:time,scene:normalizeScene(f.scene,dimensions)};
  });
  let i=frames.findIndex(f=>f.timeMs>timeMs);
  if(i===0)return copy(frames[0].scene);
  if(i===-1)return copy(frames.at(-1).scene);
  const a=frames[i-1],b=frames[i],u=(timeMs-a.timeMs)/(b.timeMs-a.timeMs), next=new Map(b.scene.players.map(p=>[p.id,p]));
  return {...copy(a.scene),players:a.scene.players.map(p=>({...p,...(next.has(p.id)?interpolatePoint(p,next.get(p.id),u):{})})),ball:a.scene.ball&&b.scene.ball?interpolatePoint(a.scene.ball,b.scene.ball,u):copy(a.scene.ball)};
}
export class PitchEngine {
  #canvas; #ctx; #scene; #dim; #viewport; #theme; #observer; #listeners=new Map(); #pointer=null; #raf=null; #selected=null; #timeline=null; #destroyed=false;
  constructor(canvas,options={}){
    if(!canvas?.getContext)throw TypeError('A canvas is required');
    this.#canvas=canvas;this.#ctx=canvas.getContext('2d');if(!this.#ctx)throw Error('Canvas 2D is unavailable');
    this.#dim=pitchDimensions(options.dimensions??DEFAULT_PITCH);
    this.#theme={grass:color(options.grass,'#165540'),stripe:color(options.stripe,'#1b6148'),lines:color(options.lines,'#c1d6c8'),home:color(options.home,'#f5c54c'),away:color(options.away,'#5179e9')};
    this.#scene=normalizeScene(options.scene??{},this.#dim);
    this.#canvas.style.touchAction='none';
    this.#listen('pointerdown',this.#down);
    this.#listen('pointermove',this.#move);
    this.#listen('pointerup',this.#up);
    this.#listen('pointercancel',this.#up);
    this.#listen('lostpointercapture',this.#up);
    if(typeof ResizeObserver!=='undefined'){this.#observer=new ResizeObserver(()=>this.render());this.#observer.observe(canvas);}
    this.render();
  }
  #handlers=new Map();
  #listen(name,handler){this.#handlers.set(name,handler);this.#canvas.addEventListener(name,handler);}
  on(event,callback){if(typeof callback!=='function')throw TypeError('Callback required');if(!this.#listeners.has(event))this.#listeners.set(event,new Set());this.#listeners.get(event).add(callback);return ()=>this.#listeners.get(event)?.delete(callback);}
  #emit(event,data){for(const callback of this.#listeners.get(event)??[])callback(copy(data));}
  getScene(){return copy(this.#scene);}
  setScene(scene){this.pause();this.#timeline=null;this.#scene=normalizeScene(scene,this.#dim);this.#selected=null;this.render();this.#emit('change',this.#scene);}
  exportJSON(){return JSON.stringify({version:1,dimensions:this.#dim,scene:this.#scene},null,2);}
  importJSON(json){const data=JSON.parse(json);if(data.version!==1)throw Error('Unsupported scene version');const dimensions=pitchDimensions(data.dimensions);const scene=normalizeScene(data.scene,dimensions);this.#dim=dimensions;this.setScene(scene);}
  #xy(event){const r=this.#canvas.getBoundingClientRect();return {x:event.clientX-r.left,y:event.clientY-r.top};}
  #down=(event)=>{
    if(this.#destroyed||event.button!==0||this.#pointer)return;
    const p=this.#xy(event);
    const selection=[...this.#scene.players].reverse().find(player=>{const pos=project(player,this.#viewport,this.#dim);return Math.hypot(p.x-pos.x,p.y-pos.y)<=Math.max(15,this.#viewport.scale*1.9);});
    this.#selected=selection?.id??null;
    this.#emit('select',selection??null);
    if(selection){this.pause();this.#timeline=null;this.#pointer={id:event.pointerId,playerId:selection.id};this.#canvas.setPointerCapture?.(event.pointerId);}
    this.render();
  };
  #move=(event)=>{
    if(this.#pointer?.id!==event.pointerId)return;
    const player=this.#scene.players.find(p=>p.id===this.#pointer.playerId);if(!player)return;
    Object.assign(player,unproject(this.#xy(event),this.#viewport,this.#dim));this.render();this.#emit('change',this.#scene);
  };
  #up=(event)=>{if(this.#pointer?.id===event.pointerId){this.#pointer=null;if(this.#canvas.hasPointerCapture?.(event.pointerId))this.#canvas.releasePointerCapture(event.pointerId);}};
  setKeyframes(frames){
    this.pause();
    frameAt(frames,0,this.#dim);
    if(frames[0].timeMs!==0)throw Error('First keyframe must start at 0 ms');
    this.#timeline={frames:copy(frames),duration:frames.at(-1).timeMs,elapsed:0,playing:false,last:null};
    this.seek(0);
  }
  seek(ms){
    if(!this.#timeline)return;
    const t=this.#timeline;t.elapsed=clamp(finite(ms,'time'),0,t.duration);
    this.#scene=frameAt(t.frames,t.elapsed,this.#dim);this.render();this.#emit('time',{timeMs:t.elapsed,durationMs:t.duration});
  }
  play(){
    const t=this.#timeline;if(!t||t.playing||t.duration===0||this.#destroyed)return;
    if(t.elapsed>=t.duration)this.seek(0);
    t.playing=true;t.last=null;
    const tick=now=>{
      if(!t.playing||this.#destroyed)return;
      const delta=t.last==null?0:Math.max(0,now-t.last);t.last=now;
      this.seek(t.elapsed+delta);
      if(t.elapsed>=t.duration){t.playing=false;this.#raf=null;this.#emit('finish',{timeMs:t.elapsed});return;}
      if(t.playing)this.#raf=requestAnimationFrame(tick);
    };
    this.#raf=requestAnimationFrame(tick);
  }
  pause(){if(this.#timeline){this.#timeline.playing=false;this.#timeline.last=null;}if(this.#raf!==null){cancelAnimationFrame(this.#raf);this.#raf=null;}}
  render(){
    if(this.#destroyed)return;
    const canvas=this.#canvas,c=this.#ctx, rect=canvas.getBoundingClientRect(), w=rect.width,h=rect.height;
    if(w<=0||h<=0)return;
    const dpr=Math.min(3,globalThis.devicePixelRatio||1),cw=Math.round(w*dpr),ch=Math.round(h*dpr);
    if(canvas.width!==cw)canvas.width=cw;if(canvas.height!==ch)canvas.height=ch;
    c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);
    const v=this.#viewport=fitViewport(w,h,this.#dim,Math.min(30,w*.04,h*.04)), p=this.#dim;
    c.save();c.translate(v.x,v.y);c.scale(v.scale,v.scale);
    c.fillStyle=this.#theme.grass;c.fillRect(0,0,p.length,p.width);
    c.fillStyle=this.#theme.stripe;for(let i=1;i<10;i+=2)c.fillRect(i*p.length/10,0,p.length/10,p.width);
    c.save();c.beginPath();c.rect(0,0,p.length,p.width);c.clip();
    for(const heat of this.#scene.heatmap){
      const g=c.createRadialGradient(heat.x,heat.y,0,heat.x,heat.y,9);
      g.addColorStop(0,'rgba(255,74,36,'+(.7*heat.weight)+')');g.addColorStop(.5,'rgba(255,212,60,'+(.36*heat.weight)+')');g.addColorStop(1,'rgba(255,212,60,0)');
      c.fillStyle=g;c.fillRect(heat.x-9,heat.y-9,18,18);
    }c.restore();
    c.strokeStyle=this.#theme.lines;c.lineWidth=.18;
    c.strokeRect(0,0,p.length,p.width);c.beginPath();c.moveTo(p.length/2,0);c.lineTo(p.length/2,p.width);c.stroke();
    const circle=(x,y,r)=>{c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.stroke();};
    const dot=(x,y)=>{c.fillStyle=this.#theme.lines;c.beginPath();c.arc(x,y,.22,0,Math.PI*2);c.fill();};
    circle(p.length/2,p.width/2,9.15);dot(p.length/2,p.width/2);
    for(const side of [0,1]){
      const x=side?p.length:0,dir=side?-1:1,cy=p.width/2;
      c.strokeRect(side?x-16.5:x,cy-20.16,16.5,40.32);
      c.strokeRect(side?x-5.5:x,cy-9.16,5.5,18.32);
      c.strokeRect(side?x:x-1.7,cy-3.66,1.7,7.32);
      dot(x+dir*11,cy);
      const angle=Math.acos(5.5/9.15);
      c.beginPath();c.arc(x+dir*11,cy,9.15,side?Math.PI-angle:-angle,side?Math.PI+angle:angle);c.stroke();
    }
    for(const x of [0,p.length])for(const y of [0,p.width]){
      const a=x===0?(y===0?0:-Math.PI/2):(y===0?Math.PI/2:Math.PI);
      c.beginPath();c.arc(x,y,1,a,a+Math.PI/2);c.stroke();
    }
    c.restore();
    for(const a of this.#scene.arrows)this.#drawArrow(a,v);
    for(const player of this.#scene.players)this.#drawPlayer(player,v);
    if(this.#scene.ball){
      const b=project(this.#scene.ball,v,p);c.beginPath();c.arc(b.x,b.y,Math.max(3,v.scale*.62),0,Math.PI*2);c.fillStyle='#f8fafc';c.fill();c.strokeStyle='#16231d';c.lineWidth=1.5;c.stroke();
    }
  }
  #drawArrow(a,v){
    const c=this.#ctx,p=this.#dim,start=project(a.from,v,p),end=project(a.to,v,p),dx=end.x-start.x,dy=end.y-start.y,len=Math.hypot(dx,dy);
    if(len<1)return;
    const angle=Math.atan2(dy,dx),head=9;
    c.save();c.strokeStyle=a.color;c.fillStyle=a.color;c.lineWidth=2;c.lineCap='round';
    if(a.type==='run')c.setLineDash([6,5]);
    c.beginPath();c.moveTo(start.x,start.y);c.lineTo(end.x,end.y);c.stroke();c.setLineDash([]);
    c.beginPath();c.moveTo(end.x,end.y);c.lineTo(end.x-head*Math.cos(angle-.45),end.y-head*Math.sin(angle-.45));c.lineTo(end.x-head*Math.cos(angle+.45),end.y-head*Math.sin(angle+.45));c.closePath();c.fill();c.restore();
  }
  #drawPlayer(player,v){
    const c=this.#ctx,pos=project(player,v,this.#dim),r=Math.max(10,Math.min(16,v.scale*1.7));
    c.save();c.beginPath();c.arc(pos.x,pos.y,r,0,Math.PI*2);c.fillStyle=player.team==='away'?this.#theme.away:this.#theme.home;c.fill();c.lineWidth=player.id===this.#selected?3:1.5;c.strokeStyle=player.id===this.#selected?'#ffffff':'#182820';c.stroke();
    c.fillStyle=player.team==='away'?'#ffffff':'#172520';c.font='700 '+Math.max(10,r*.95)+'px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillText(player.number,pos.x,pos.y+.5);c.restore();
  }
  destroy(){this.pause();this.#destroyed=true;this.#observer?.disconnect();for(const [name,handler] of this.#handlers)this.#canvas.removeEventListener(name,handler);this.#listeners.clear();this.#handlers.clear();}
}
