const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {test}=require('node:test');
const base=process.env.OTTHI_TEST_BASE;
const root=path.resolve(__dirname,'..');
const read=(name)=>fs.readFileSync(base?path.join(base,name):path.join(root,'src/modules',name),'utf8');
const physics=read('26-input-player-physics.js');
const loop=read('29-game-loop-controls-gamepad.js');
function slice(src,start,end){const a=src.indexOf(start),b=src.indexOf(end,a);assert(a>=0&&b>a);return src.slice(a,b)}
function harness(){
  function target(){const callbacks={};return {callbacks,style:{},addEventListener(n,fn){(callbacks[n]??=[]).push(fn)},fire(n,props={}){for(const fn of callbacks[n]||[])fn({preventDefault(){},stopPropagation(){},...props})},getBoundingClientRect(){return {top:0,left:0,width:100,height:100}}}}
  const window=target(),els={modal:{hidden:true}};
  for(const key of ['joystick','joystickKnob','stage','jumpBtn','runBtn'])els[key]=target();
  let now=0,jumps=0;
  const env={window,els,performance:{now:()=>now},running:true,paused:false,document:{hidden:false},input:{keys:new Set(),joyId:null,joyX:0,joyZ:0},player:{transit:{}},fishingSession:null,fishingVisual:null,activeRace:null,
    derivePlayerMode(){return 'test'},normalizeControlIntent(x,z,mode){return mode==='disabled'?{x:0,z:0,mode,disabled:true}:{x,z,mode}},PLAYER_MODES:{DISABLED_DURING_MODAL:'disabled'},inRioMap:()=>false,rioCompactWorld:()=>false,safePointerCapture(){},doAction(){},doVehicleContextAction(){},firePower(){},spinPlayer(){},mobilityDriverActive:()=>!!env.player.vehicle,updateRunUI(){},updateMobilityControlLabels(){},requestJump(){jumps++}};
  vm.createContext(env);
  const start=physics.includes('  let pendingFootMovement=')?'  let pendingFootMovement=':'  function resolveMovementInput(';
  vm.runInContext(slice(physics,start,'  function sprintRequested(')+slice(loop,'  function setupControls(){','  let gamepadJump')+'setupControls()',env);
  function joystick(kind,x=80){els.joystick.fire(kind,{pointerId:1,clientX:x,clientY:50})}
  return {env,window,els,joystick,tick:()=>env.resolveMovementInput(1/60),jumps:()=>jumps,advance:(t)=>{now+=t},key:(type,code='KeyW')=>window.fire(type,{code})};
}
function tap(h){h.key('keydown');h.key('keyup')}
test('soltar W entre dois frames preserva três passos e depois para',()=>{
  const h=harness();tap(h);h.advance(143);assert.deepEqual([h.tick().z,h.tick().z,h.tick().z,h.tick().z],[1,1,1,0]);
});
test('joystick solto antes do frame preserva direção; perda de captura após soltar não cancela',()=>{
  const h=harness();h.joystick('pointerdown');h.joystick('pointerup');h.joystick('lostpointercapture');h.advance(143);assert(h.tick().x>.8);assert(h.tick().x>.8);assert(h.tick().x>.8);assert.equal(h.tick().x,0);
});
test('joystick cancelado ou iniciado no centro não move',()=>{
  const h=harness();h.joystick('pointerdown');h.joystick('pointercancel');assert.equal(h.tick().x,0);h.joystick('pointerdown',50);h.joystick('pointerup');assert.equal(h.tick().x,0);
});
test('tecla e joystick segurados conservam a resposta e não ganham pulso extra',()=>{
  const h=harness();h.key('keydown');assert.equal(h.tick().z,1);h.key('keyup');assert.equal(h.tick().z,0);h.joystick('pointerdown');assert(h.tick().x>.8);h.joystick('pointerup');assert.equal(h.tick().x,0);
});
test('comando expira após pausa de frame longa',()=>{
  const h=harness();tap(h);h.advance(241);assert.equal(h.tick().z,0);
});
test('blur, modal e entrada em veículo invalidam um pulso pendente',()=>{
  const h=harness();tap(h);h.window.fire('blur');assert.equal(h.tick().z,0);tap(h);h.els.modal.hidden=false;assert.equal(h.tick().z,0);h.els.modal.hidden=true;assert.equal(h.tick().z,0);tap(h);h.env.player.vehicle=true;assert.equal(h.tick().z,0);h.env.player.vehicle=false;assert.equal(h.tick().z,0);
});
test('pulo no botão e no teclado continua disparando; freio não pula',()=>{
  const h=harness();const b=h.els.jumpBtn;b.fire('pointerdown',{pointerId:9});b.fire('pointerup',{pointerId:9});h.key('keydown','Space');h.key('keyup','Space');assert.equal(h.jumps(),2);h.env.player.vehicle=true;b.fire('pointerdown',{pointerId:9});assert.equal(h.env.input.mobilityBrake,true);b.fire('pointerup',{pointerId:9});assert.equal(h.env.input.mobilityBrake,false);assert.equal(h.jumps(),2);
});
