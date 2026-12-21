export interface Point { x:number; y:number }
export interface Dimensions { length:number; width:number }
export interface Player extends Point { id:string; team:'home'|'away'; number:string; name:string }
export interface Arrow { from:Point; to:Point; type:'run'|'pass'|'shot'; color:string }
export interface HeatPoint extends Point { weight:number }
export interface Scene {players:Player[]; arrows:Arrow[]; heatmap:HeatPoint[]; ball:Point|null}
export interface Viewport {x:number;y:number;width:number;height:number;scale:number}
export interface Keyframe {timeMs:number;scene:Partial<Scene>}
export interface PitchOptions {dimensions?:Dimensions;scene?:Partial<Scene>;grass?:string;stripe?:string;lines?:string;home?:string;away?:string}
export const DEFAULT_PITCH: Readonly<Dimensions>;
export const FORMATIONS: Readonly<Record<string,readonly number[]>>;
export function pitchDimensions(p?:Dimensions):Dimensions;
export function project(point:Point,viewport:Viewport,dimensions?:Dimensions):Point;
export function unproject(point:Point,viewport:Viewport,dimensions?:Dimensions):Point;
export function fitViewport(width:number,height:number,dimensions?:Dimensions,padding?:number):Viewport;
export function normalizeScene(scene?:Partial<Scene>,dimensions?:Dimensions):Scene;
export function makeFormation(name?:string,team?:'home'|'away',dimensions?:Dimensions):Player[];
export function interpolatePoint(a:Point,b:Point,t:number):Point;
export function frameAt(keyframes:Keyframe[],timeMs:number,dimensions?:Dimensions):Scene;
export class PitchEngine {
  constructor(canvas:HTMLCanvasElement,options?:PitchOptions);
  on(event:'select',callback:(data:Player|null)=>void):()=>void;
  on(event:'change',callback:(data:Scene)=>void):()=>void;
  on(event:'time',callback:(data:{timeMs:number;durationMs:number})=>void):()=>void;
  on(event:'finish',callback:(data:{timeMs:number})=>void):()=>void;
  getScene():Scene;
  setScene(scene:Partial<Scene>):void;
  exportJSON():string;
  importJSON(json:string):void;
  setKeyframes(frames:Keyframe[]):void;
  seek(ms:number):void;
  play():void;
  pause():void;
  render():void;
  destroy():void;
}
