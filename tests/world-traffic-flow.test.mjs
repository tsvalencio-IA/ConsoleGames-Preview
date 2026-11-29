import test from'node:test';import assert from'node:assert/strict';import vm from'node:vm';import fs from'node:fs';
const nav=fs.readFileSync('games/otthi/src/modules/07-navigation-traffic-routes.js','utf8'),emergency=fs.readFileSync('games/otthi/src/modules/16-emergency-services.js','utf8'),phone=fs.readFileSync('games/otthi/src/modules/73-world-phone-dispatch.js','utf8');
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function actor(id,x,z,yaw=0){return{id,type:'car',speed:7,currentSpeed:0,group:{position:{x,z},rotation:{y:yaw},userData:{}}};}
function fn(source,name){const start=source.indexOf('  function '+name+'(');assert(start>=0,name);const end=source.indexOf('\n  function ',start+3);return source.slice(start,end<0?undefined:end);}
function context(){let now=10000;const c=vm.createContext({window:{},performance:{now:()=>now},world:{},player:{},Math,clamp});vm.runInContext(nav.slice(0,nav.indexOf('  function graphAdd(')),c);c.now=n=>now=n;return c;}
test('a responder open path has no invented last-to-first segment across buildings',()=>{const c=context(),points=[{x:0,z:0},{x:0,z:20},{x:20,z:20}];assert.equal(c.projectPointToPolyline({x:10,z:10},points,false).distance,10);assert.equal(c.projectPointToPolyline({x:10,z:10},points,true).distance,0);});
test('four queued approaches eventually have a unique oldest priority instead of a cycle of yielding to the right',()=>{const c=context();const cars=[actor('a',0,-7,0),actor('b',-7,0,Math.PI/2),actor('c',0,7,Math.PI),actor('d',7,0,-Math.PI/2)];cars.forEach((a,i)=>a.trafficQueuedAt=4000+i*100);for(let i=1;i<cars.length;i++){assert.equal(c.trafficYields(cars[0],{...cars[i],ref:cars[i]},0),false);assert.equal(c.trafficYields(cars[i],{...cars[0],ref:cars[0]},cars[i].group.rotation.y),true);}});
test('collision resolution never reprojects unrelated cars or teleports a queue backwards by several metres',()=>{const c=context(),a=actor('a',0,0),b=actor('b',0,2),list=[{...a,ref:a},{...b,ref:b}];let snaps=0;c.trafficActorList=()=>list;c.nearbyTrafficActors=()=>list;c.pointOnRoad=()=>true;c.snapTrafficToRoad=()=>{snaps++;};c.resolveTrafficOverlaps(new Map());assert.equal(snaps,0);assert(Math.abs(b.group.position.z-2)<=.221);assert(Math.abs(a.group.position.z)<=.221);});
test('response controller replaces its patrol path before moving along the actual incident route',()=>{
 const c=context(),v=actor('police',0,0);v.speed=6;v.wheels=[];
 v.group.userData.roadPath=[{x:500,z:500},{x:501,z:500}];
 v.group.position.set=(x,y,z)=>{v.group.position.x=x;v.group.position.z=z;};
 const path=[{x:0,z:0},{x:0,z:25}];
 c.buildRoutePoints=()=>path;c.incidentResponderDeparture=()=>null;c.compactRoute=p=>p;c.groundHeightAt=()=>0;c.trafficSpeedFactor=()=>1;
 c.incidentResponderPoseClear=()=>true;c.routeLength=points=>points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-points[i].x,p.z-points[i].z),0);c.recoverIncidentResponder=()=>false;
 const classSource=phone.slice(phone.indexOf(' class PhoneDriveRoute {'),phone.indexOf('\n // Bounded local A*'));
 vm.runInContext(classSource+'\n'+fn(emergency,'incidentResponderTravelClear')+'\n'+fn(emergency,'incidentResponderRoute')+'\n'+fn(emergency,'setIncidentResponderRoute')+'\n'+fn(emergency,'moveIncidentResponder'),c);
 c.moveIncidentResponder(v,{x:0,z:25},.1);
 assert(v.group.position.z>0,'vehicle must really move on the new route');
 assert.deepEqual(JSON.parse(JSON.stringify(v.group.userData.roadPath)),path,'old patrol route must not remain');
 assert.equal(v.group.userData.roadPathClosed,false);
});

test('a vehicle advancing on an outward detour keeps its physical travel allowance',()=>{
 const c=context(),v=actor('police',0,0),target={x:0,z:25};
 v.serviceType='police';v.incidentTargetId='detour';v.wheels=[];
 v.group.position.set=(x,y,z)=>Object.assign(v.group.position,{x,z});
 c.world.activeIncident={id:'detour',serviceElapsedMs:30000};
 c.buildRoutePoints=()=>[{x:0,z:0},{x:0,z:-10},{x:0,z:25}];
 c.incidentResponderDeparture=()=>null;c.compactRoute=path=>path;c.groundHeightAt=()=>0;
 c.trafficSpeedFactor=()=>1;c.incidentResponderPoseClear=(vehicle,x,z)=>Math.abs(z-5)>.8;c.routeLength=points=>points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-points[i].x,p.z-points[i].z),0);c.recoverIncidentResponder=()=>false;
 const classSource=phone.slice(phone.indexOf(' class PhoneDriveRoute {'),phone.indexOf('\n // Bounded local A*'));
 vm.runInContext(classSource+'\n'+fn(emergency,'incidentResponderTravelClear')+'\n'+fn(emergency,'incidentResponderRoute')+'\n'+fn(emergency,'setIncidentResponderRoute')+'\n'+fn(emergency,'moveIncidentResponder'),c);
 c.setIncidentResponderRoute(v,target,[{x:0,z:0},{x:0,z:-10},{x:10,z:-10},{x:10,z:25},{x:0,z:25}]);
 c.moveIncidentResponder(v,target,.1);
 c.world.activeIncident.serviceElapsedMs=31000;
 c.moveIncidentResponder(v,target,.1);
 assert(v.group.position.z<0);
 assert.equal(c.world.activeIncident.travelProgress.police.lastAtMs,31000);
});
test('safety overlap correction cannot manufacture another accident, while a fresh real moving impact remains detectable',()=>{const c=context();vm.runInContext('const trafficImpactMemory=new Map();\n'+fn(emergency,'trafficActualImpact'),c);const a=actor('a',0,0),b=actor('b',0,2.2);a.currentSpeed=4;b.currentSpeed=1;const aa={...a,speed:4,ref:a},bb={...b,speed:1,ref:b};a.trafficRecoveryUntil=12000;assert(!c.trafficActualImpact(aa,bb,10000));a.trafficRecoveryUntil=0;assert(c.trafficActualImpact(aa,bb,10000));assert(!c.trafficActualImpact(aa,bb,10500),'same pair retains its cooldown');});

test('cars queued on the same simulation tick break an equal-age crossing cycle deterministically',()=>{const c=context();const cars=[actor('a',0,-7,0),actor('b',-7,0,Math.PI/2),actor('c',0,7,Math.PI),actor('d',7,0,-Math.PI/2)];cars.forEach(a=>a.trafficQueuedAt=4000);for(let i=1;i<cars.length;i++){assert.equal(c.trafficYields(cars[0],{...cars[i],ref:cars[i]},0),false);assert.equal(c.trafficYields(cars[i],{...cars[0],ref:cars[0]},cars[i].group.rotation.y),true);}});

test('a crowded bend can separate sideways without backing into the queue or crossing another body',()=>{const c=context(),a=actor('a',0,0),b=actor('b',.9,2,Math.PI/2),rear=actor('rear',0,-3.45),list=[a,b,rear].map(ref=>({...ref,ref}));c.pointOnRoad=()=>true;c.nearbyWorldColliders=()=>[];const initial=c.trafficOverlapDepth(c.trafficBody(list[0]),c.trafficBody(list[1]));for(let i=0;i<15&&c.trafficBodiesOverlap(c.trafficBody(list[0]),c.trafficBody(list[1]),.24);i++){const before={...a.group.position};assert(c.trafficOverlapBackOff(list[0],list[1],list),'a legal small clearance must exist');assert(Math.hypot(a.group.position.x-before.x,a.group.position.z-before.z)<=.221);assert(!c.trafficBodiesOverlap(c.trafficBody(list[0]),c.trafficBody(list[2]),.1));}assert.equal(c.trafficOverlapDepth(c.trafficBody(list[0]),c.trafficBody(list[1])),0);assert(initial>0);assert(a.group.userData.trafficSeparationUntil>10000);});
test('stationary rescue vehicles park beside the curb leaving the travelling lane open',()=>{const c=context();c.SERVICE_DEPOTS={paramedic:[{x:65,z:-44,heading:0}]};c.WORLD_MAP_ROADS=[{x:65,z:-40,w:9,d:100}];c.nearestRoadProjection=()=>({point:{x:65,z:-44}});c.pointOnRoad=(x,z)=>Math.abs(x-65)<4.5;c.trafficActorList=()=>[];c.nearbyWorldColliders=()=>[];c.v704RoadAt=(x,z)=>c.pointOnRoad(x,z);vm.runInContext(fn(emergency,'incidentResponderBody')+'\n'+fn(emergency,'safeServiceDepot'),c);const home=c.safeServiceDepot('paramedic'),parked=actor('ambulance',home.x,home.z);parked.type='ambulance';const through=actor('through',63.65,-44);assert(Math.abs(home.x-65)>=3.8);assert(!c.trafficBodiesOverlap(c.trafficBody(parked),c.trafficBody(through),.24));});
test('impact broad phase rejects a distant pair before allocating detailed rectangles',()=>{const c=context();vm.runInContext('const trafficImpactMemory=new Map();\n'+fn(emergency,'trafficActualImpact'),c);c.trafficBody=()=>{throw Error('distant pair must not enter narrow phase');};const a=actor('a',0,0),b=actor('b',70,70);assert.equal(c.trafficActualImpact({...a,ref:a},{...b,ref:b}),false);});

test('an older priority vehicle can begin a slow clear turn while the lower-priority approach waits',()=>{const c=context(),bus=actor('bus',0,0,-Math.PI/2),car=actor('car',.5,4.5,Math.PI);bus.route={number:'1'};bus.type='bus';bus.trafficQueuedAt=4000;car.trafficQueuedAt=4100;const obstacle={...car,ref:car,speed:0};c.nearbyTrafficActors=()=>[obstacle];c.trafficPedestrianFactor=()=>1;assert(!c.trafficBodiesOverlap(c.trafficBody(bus),c.trafficBody(obstacle),.24));assert(c.trafficBodiesOverlap(c.trafficBody(bus,0),c.trafficBody(obstacle),.12));assert.equal(c.trafficSpeedFactor(bus,0,8),.12);c.cityTrafficSignalFactor=()=>0;assert.equal(c.trafficSpeedFactor(bus,0,8),0,'a red light still stops the turn');delete c.cityTrafficSignalFactor;bus.group.rotation.y=0;assert.equal(c.trafficSpeedFactor(bus,0,8),0,'actual occupied space is never bypassed');});

test('the player car is visible to NPC perception but cannot collide with itself or join the shared NPC fleet',()=>{const c=context(),active=actor('owned',0,0);c.player.vehicle=true;c.player.x=0;c.player.y=0;c.player.z=0;c.player.car={heading:0,speed:0};c.world.colliders=[];c.world.vehicles=[];c.world.ghosts=new Map();c.currentVehicleRef=()=>active;c.currentHouse=null;const collision=fs.readFileSync('games/otthi/src/modules/25-render-init-resize-position-collision.js','utf8');vm.runInContext(fn(collision,'vehicleHitsCollider'),c);assert.equal(c.trafficActorList().some(a=>a.isPlayer),false);assert(c.nearbyTrafficActors(0,0,10).some(a=>a.isPlayer));assert.equal(c.vehicleHitsCollider(.2,0),false);const npc=actor('city',0,1);c.world.ottoviasTraffic=[npc];c.world.trafficSnapshot=null;assert.equal(c.vehicleHitsCollider(.2,0),true,'other vehicles still block manual driving');c.trafficPedestrianFactor=()=>1;assert.equal(c.trafficSpeedFactor(npc,Math.PI,8),0,'the NPC still stops before the player');});
