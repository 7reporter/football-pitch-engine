import { PitchEngine, makeFormation } from '../src/index.js';
const $=id=>document.getElementById(id);
const heatmap=[{x:78,y:25,weight:1},{x:84,y:34,weight:.75},{x:68,y:40,weight:.8},{x:44,y:19,weight:.5}];
const create=()=>({players:[...makeFormation($('homeFormation').value,'home'),...makeFormation($('awayFormation').value,'away')],arrows:[],heatmap:$('heat').checked?heatmap:[],ball:{x:52.5,y:34}});
const engine=new PitchEngine($('pitch'),{scene:create()});
let selected=null,keyframes=null,base=null;
const info=message=>{$('notice').textContent=message;};
function setOptions(){
  const players=engine.getScene().players;
  for(const id of ['player','target']){
    const select=$(id),prev=select.value;
    select.replaceChildren(new Option(id==='player'?'Select player':'Choose target',''));
    for(const player of players)select.add(new Option((player.team==='home'?'Home':'Away')+' · '+player.number+' '+player.name,player.id));
    if(players.some(p=>p.id===prev))select.value=prev;
  }
}
function refresh(){
  const player=engine.getScene().players.find(p=>p.id===selected);
  $('player').value=player?.id??'';
  $('px').disabled=$('py').disabled=$('position').disabled=!player;
  $('px').value=player?player.x.toFixed(1):'';$('py').value=player?player.y.toFixed(1):'';
  $('addArrow').disabled=!player||!$('target').value||$('target').value===selected;
}
function commit(scene,message){engine.setScene(scene);keyframes=null;base=null;$('seek').value=0;$('time').textContent='0.0 / 4.0 s';refresh();if(message)info(message);}
function regenerate(){selected=null;commit(create(),'Formation updated');setOptions();refresh();}
$('homeFormation').onchange=regenerate;$('awayFormation').onchange=regenerate;
$('heat').onchange=()=>{const scene=engine.getScene();scene.heatmap=$('heat').checked?heatmap:[];commit(scene);};
engine.on('select',p=>{selected=p?.id??null;refresh();});
engine.on('change',()=>{keyframes=null;base=null;refresh();});
$('player').onchange=()=>{selected=$('player').value||null;refresh();};
$('target').onchange=refresh;
$('position').onclick=()=>{
  const scene=engine.getScene(),p=scene.players.find(p=>p.id===selected),x=Number($('px').value),y=Number($('py').value);
  if(!p||!$('px').value||!$('py').value||!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>105||y<0||y>68){info('Enter X 0–105 and Y 0–68.');return;}
  p.x=x;p.y=y;commit(scene,'Position updated');
};
$('addArrow').onclick=()=>{
  const scene=engine.getScene(),a=scene.players.find(p=>p.id===selected),b=scene.players.find(p=>p.id===$('target').value);
  if(!a||!b||a.id===b.id)return;
  scene.arrows.push({from:{x:a.x,y:a.y},to:{x:b.x,y:b.y},type:$('type').value,color:$('type').value==='shot'?'#fb8072':'#f8d66d'});commit(scene,'Path added');
};
$('clear').onclick=()=>{const scene=engine.getScene();scene.arrows=[];commit(scene,'Paths cleared');};
function buildTimeline(){
  base=engine.getScene();
  const middle=structuredClone(base),end=structuredClone(base);
  const attackers=base.players.filter(p=>p.team==='home').sort((a,b)=>b.x-a.x).slice(0,3);
  if(!attackers.length){info('Add home players before playback.');return false;}
  const first=attackers[0];
  middle.ball={x:Math.min(90,first.x+12),y:first.y};
  end.ball={x:103,y:34};
  for(let i=0;i<attackers.length;i++){
    const a=attackers[i],b=middle.players.find(p=>p.id===a.id),c=end.players.find(p=>p.id===a.id);
    b.x=Math.min(85,a.x+15);c.x=Math.min(98,a.x+29);
  }
  middle.arrows=[...base.arrows,{from:base.ball??{x:first.x,y:first.y},to:middle.ball,type:'pass',color:'#f8d66d'}];
  end.arrows=[...middle.arrows,{from:middle.ball,to:end.ball,type:'shot',color:'#fb8072'}];
  keyframes=[{timeMs:0,scene:base},{timeMs:2000,scene:middle},{timeMs:4000,scene:end}];
  engine.setKeyframes(keyframes);
  return true;
}
$('play').onclick=()=>{if(!keyframes&&!buildTimeline())return;engine.play();};
$('pause').onclick=()=>engine.pause();
$('reset').onclick=()=>{const s=base??engine.getScene();selected=null;commit(s,'Playback reset');};
$('seek').oninput=()=>{const value=Number($('seek').value);if(!keyframes&&!buildTimeline())return;engine.pause();engine.seek(value);};
engine.on('time',({timeMs,durationMs})=>{$('seek').value=timeMs;$('seek').max=durationMs;$('time').textContent=(timeMs/1000).toFixed(1)+' / '+(durationMs/1000).toFixed(1)+' s';refresh();});
$('export').onclick=()=>{const blob=new Blob([engine.exportJSON()],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='football-scene.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);info('Scene exported');};
$('file').onchange=async()=>{const file=$('file').files[0];if(!file)return;try{
  if(file.size>2_000_000)throw Error('File exceeds 2 MB');
  const raw=await file.text(),data=JSON.parse(raw);
  if(data.dimensions?.length!==105||data.dimensions?.width!==68)throw Error('The demo accepts 105 × 68 m scenes only');
  selected=null;engine.importJSON(raw);setOptions();refresh();info('Scene imported');
}catch(e){info('Import failed: '+e.message);}finally{$('file').value='';}};
setOptions();refresh();
