import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_PITCH,FORMATIONS,fitViewport,project,unproject,makeFormation,normalizeScene,interpolatePoint,frameAt,PitchEngine} from '../src/index.js';
test('pitch projection is aspect-preserving and invertible',()=>{
  const v=fitViewport(1000,500,DEFAULT_PITCH);
  assert.ok(Math.abs(v.width/v.height-105/68)<1e-10);
  const original={x:23,y:49};
  const result=unproject(project(original,v),v);
  assert.ok(Math.abs(original.x-result.x)<1e-9&&Math.abs(original.y-result.y)<1e-9);
  assert.deepEqual(unproject({x:-100,y:-100},v),{x:0,y:0});
});
test('all formations hold 11 players and mirror teams',()=>{
  for(const name of Object.keys(FORMATIONS)){
    const home=makeFormation(name,'home'),away=makeFormation(name,'away');
    assert.equal(home.length,11);assert.equal(away.length,11);
    assert.equal(new Set([...home,...away].map(p=>p.id)).size,22);
    for(let i=0;i<11;i++) assert.equal(home[i].x+away[i].x,105);
  }
});
test('invalid inputs and duplicate IDs are rejected',()=>{
  const player=makeFormation()[0];
  assert.throws(()=>normalizeScene({players:[player,player]}),/Duplicate/);
  assert.throws(()=>normalizeScene({players:[{...player,x:106}]}),/bounds/);
  assert.throws(()=>normalizeScene({heatmap:[{x:1,y:2,weight:2}]}),/bounds/);
});
test('player and ball interpolate, end keyframe wins',()=>{
  const player=makeFormation()[0];
  const a={players:[{...player,x:10,y:20}],ball:{x:10,y:20}};
  const b={players:[{...player,x:30,y:40}],ball:{x:50,y:40}};
  const frames=[{timeMs:0,scene:a},{timeMs:1000,scene:b}];
  assert.deepEqual(frameAt(frames,500).ball,{x:30,y:30});
  assert.equal(frameAt(frames,500).players[0].x,20);
  assert.equal(frameAt(frames,1200).players[0].x,30);
  assert.deepEqual(interpolatePoint({x:0,y:0},{x:2,y:4},2),{x:2,y:4});
  assert.throws(()=>frameAt([frames[1],frames[0]],100),/increase/);
});
test('canvas engine renders, handles drag, roundtrips data and cleans listeners',()=>{
  const events=new Map(), ctx=new Proxy({createRadialGradient:()=>({addColorStop(){}})},{get(obj,key){return obj[key]??(()=>{});}});
  const canvas={style:{},width:0,height:0,getContext:()=>ctx,getBoundingClientRect:()=>({x:0,y:0,left:0,top:0,width:900,height:600}),addEventListener:(k,v)=>events.set(k,v),removeEventListener:k=>events.delete(k),setPointerCapture(){},hasPointerCapture(){return true},releasePointerCapture(){}};
  const player=makeFormation()[0],engine=new PitchEngine(canvas,{scene:{players:[player],ball:{x:52,y:34}}});
  const viewport=fitViewport(900,600,DEFAULT_PITCH,24),start=project(player,viewport),end=project({x:30,y:20},viewport);
  events.get('pointerdown')({button:0,pointerId:1,clientX:start.x,clientY:start.y});
  events.get('pointermove')({pointerId:1,clientX:end.x,clientY:end.y});
  events.get('pointerup')({pointerId:1});
  assert.ok(Math.abs(engine.getScene().players[0].x-30)<1e-9);
  const json=engine.exportJSON();engine.setScene({});engine.importJSON(json);assert.equal(engine.getScene().players.length,1);
  engine.destroy();assert.equal(events.size,0);
});
