import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=n=>fs.readFileSync('games/otthi/src/modules/'+n,'utf8');
const source=read('28b-multiplayer-core-v2.js');
const body=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b));
test('a stalled V2 stream cannot move a visible peer back to an unchanged legacy location',()=>{
 const target={x:1,y:0,z:2,r:0},ghost={userData:{target,v2Pose:{x:100,y:0,z:100}}},motion=new Map([['peer',{items:[{}],lastRecv:1000}]]),ctx=vm.createContext({world:{ghosts:new Map([['peer',ghost]])},multiplayerV2Runtime:{motion},performance:{now:()=>4000}});
 vm.runInContext(body('  function multiplayerV2PresencePositionKey','  function updateMultiplayerRenderV2'),ctx);
 ghost.userData.v2PresencePositionKey=ctx.multiplayerV2PresencePositionKey(target);
 assert.equal(ctx.multiplayerV2GhostControlled('peer'),true);
 motion.delete('peer');assert.equal(ctx.multiplayerV2GhostControlled('peer'),true);
 target.x=105;assert.equal(ctx.multiplayerV2GhostControlled('peer'),false);
 target.connectionUnstable=true;assert.equal(ctx.multiplayerV2GhostControlled('peer'),true);
});
test('a reconnect with fresh server timestamp resets an obsolete V2 sequence, but delayed packets do not',()=>{
 let now=1000;const motion=new Map(),runtime={motion,dropped:0,maxBuffer:0};
 const ctx=vm.createContext({multiplayerV2Runtime:runtime,multiplayerV2OwnUid:()=> 'self',performance:{now:()=>now},lerp:(a,b,t)=>a+(b-a)*t});
 vm.runInContext(body('  function multiplayerV2PushMotion','  function multiplayerV2MotionCoordinates'),ctx);
 ctx.multiplayerV2PushMotion('peer',{seq:99,updatedAt:10000});
 now=1100;ctx.multiplayerV2PushMotion('peer',{seq:1,updatedAt:10001});assert.equal(motion.get('peer').lastSeq,99);
 now=4000;ctx.multiplayerV2PushMotion('peer',{seq:1,updatedAt:9999});assert.equal(motion.get('peer').lastSeq,99);
 ctx.multiplayerV2PushMotion('peer',{seq:1,updatedAt:14000});assert.equal(motion.get('peer').lastSeq,1);assert.equal(motion.get('peer').items.length,1);
});
test('aircraft exit reanchors the camera at the actual disembark point and releases orbit input',()=>{
 const leave=read('42-ot-games-modes.js'),camera=read('27-npc-enemies-combat-camera-action.js'),vehicle=read('69-vehicle-camera-passengers.js');
 assert.match(leave,/if\(!options\.exitPoint\)\{camera\.position\.copy\(g\.entry\.camera\)/);
 assert.match(leave,/playerGroup\.position\.set\(player\.x,player\.y,player\.z\);cameraMode='openworld';cameraFollowSnap=true/);
 assert.match(camera,/const t=cameraFollowSnap\?1:1-Math\.exp\(-dt\*7\.5\);cameraFollowSnap=false/);
 assert.match(vehicle,/vehicleView\.manual=vehicleView\.inside=vehicleView\.snap=false;releaseVehicleViewPointers\(\)/);
});

test('releasing flight camera clears both vehicle and pedestrian pointer capture',()=>{
 const vehicle=read('69-vehicle-camera-passengers.js'),a=vehicle.indexOf(' function releaseVehicleViewPointers(){'),b=vehicle.indexOf('\n for(const type',a);assert(a>=0&&b>a);
 const released=[],input={cameraDrag:{id:8}},vehicleView={pointers:new Map([[7,{}],[8,{}]]),pinch:33},ctx=vm.createContext({input,vehicleView,els:{stage:{hasPointerCapture:()=>true,releasePointerCapture:id=>released.push(id)}}});
 vm.runInContext(vehicle.slice(a,b),ctx);ctx.releaseVehicleViewPointers();
 assert.equal(input.cameraDrag,null);assert.equal(vehicleView.pointers.size,0);assert.equal(vehicleView.pinch,0);assert.deepEqual(released,[7,8]);
});
test('walking camera handoff restores pedestrian projection only after vehicle ownership and family seating are released',()=>{
 const flight=read('42-ot-games-modes.js'),a=flight.indexOf('  function otGamesReanchorWalkingCamera('),b=flight.indexOf('  function otGamesLeave(',a);assert(a>=0&&b>a);
 const order=[],player={x:90,y:0,z:-167,facing:Math.PI/2},camera={near:1.5,far:2000,up:{set:()=>{}},updateProjectionMatrix:()=>{},updateMatrixWorld:()=>order.push('matrix')};
 const ctx=vm.createContext({player,camera,cameraMode:'flight',cameraYaw:0,cameraPitch:1.35,cameraZoom:35,cameraFollowSnap:false,state:{settings:{}},vehicleViewRestore:()=>order.push('restore'),releaseVehicleViewPointers:()=>order.push('release'),familyWorld:{portraitUntil:Infinity},document:{body:{classList:{remove:()=>{}}}},updateFamilyCarry:()=>order.push('family'),playerGroup:{position:{set:()=>order.push('position')},rotation:{}},clamp:(x,a,b)=>Math.min(b,Math.max(a,x)),updateCamera:()=>order.push('camera')});
 vm.runInContext(flight.slice(a,b),ctx);ctx.otGamesReanchorWalkingCamera({near:.05,far:600,cameraYaw:-2.17,cameraPitch:-.42,cameraZoom:7.4});
 assert.equal(ctx.cameraMode,'openworld');assert.equal(ctx.cameraFollowSnap,true);assert.equal(ctx.cameraYaw,-2.17);assert.equal(ctx.cameraPitch,-.42);assert.equal(ctx.cameraZoom,7.4);assert.equal(ctx.state.settings.cameraPitch,-.42);assert.equal(ctx.state.settings.cameraZoom,7.4);assert.equal(camera.near,.05);assert.equal(camera.far,600);assert.equal(ctx.familyWorld.portraitUntil,0);assert.deepEqual(order,['restore','release','family','position','camera','matrix']);
});

test('aircraft exit does not introduce an alternate walking camera or change its original framing',()=>{
 const camera=read('27-npc-enemies-combat-camera-action.js');
 assert.doesNotMatch(camera,/cameraWalkCentered|walkingCameraFocus/);
 assert.match(camera,/const forwardLook=player\.vehicle\?lerp\(3\.4,1,normalized\):lerp\(7\.0,1\.6,normalized\)/);
 assert.match(camera,/camera\.position\.lerp\(desiredPos,t\);camera\.lookAt\(look\)/);
});

test('native walking camera keeps the original look ray even when a slow frame rotates by ninety or one hundred eighty degrees',()=>{
 const source=read('27-npc-enemies-combat-camera-action.js'),a=source.indexOf('  function easeWalkingCameraOrbit('),b=source.indexOf('  function updateCamera(',a);assert(a>=0&&b>a);
 const ctx=vm.createContext({lerp:(a,b,t)=>a+(b-a)*t});vm.runInContext(source.slice(a,b),ctx);
 const actor={x:100,y:0,z:-50},position=(x,y,z)=>({x,y,z,set(x,y,z){Object.assign(this,{x,y,z});},copy(p){this.set(p.x,p.y,p.z);}}),t=1-Math.exp(-7.5/60);
 for(const angle of [Math.PI/2,Math.PI,Math.PI*1.5]){
   const desired={x:actor.x-12*Math.sin(angle),y:6,z:actor.z+12*Math.cos(angle)};
   const old=position(actor.x,6,actor.z+12);
   const legacy={x:old.x+(desired.x-old.x)*t,z:old.z+(desired.z-old.z)*t};
   const lateral=p=>Math.abs((p.x-actor.x)*Math.cos(angle)+(p.z-actor.z)*Math.sin(angle));
   if(Math.abs(Math.sin(angle))>.9)assert(lateral(legacy)>10,'old interpolation really leaves the requested orbit');
   ctx.easeWalkingCameraOrbit(old,desired,actor,t);
   assert(lateral(old)<1e-9);assert(Math.hypot(old.x-actor.x,old.z-actor.z)<=12+1e-9);
 }
 const p=position(100,9,-38),near={x:100,y:4,z:-47};
 ctx.easeWalkingCameraOrbit(p,near,actor,.1);assert.equal(p.z,-47,'obstacle radius must not be exceeded');
 ctx.easeWalkingCameraOrbit(p,{x:105,y:7,z:-50},actor,1);assert.equal(p.x,105);assert.equal(p.y,7);assert.equal(p.z,-50);
});
