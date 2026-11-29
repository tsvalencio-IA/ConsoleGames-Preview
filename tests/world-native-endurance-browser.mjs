/* Native wall-clock endurance: traffic, actual rescue travel and paid couriers
 * share one world. No render cap, fake elapsed time or forced completion.
 * The baseline serves runtime assets only from the selected Git revision. */
import {chromium} from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {multiplayerServer} from './helpers/multiplayer-browser-fixture.mjs';
import {installWorldRtdbFixture} from './helpers/world-rtdb-browser-fixture.mjs';

const duration=Number(process.env.OT_ENDURANCE_SECONDS||900);
const smoke=process.env.OT_ENDURANCE_SMOKE==='1';
assert(duration>=900||smoke,'Full acceptance needs at least 900 wall-clock seconds');
const selected=process.env.OT_ENDURANCE_CASE||'both';
const baseline=process.env.OT_ENDURANCE_BASELINE||'2e3f1be286e74c0f998b81d7ba2a01147afc82a1';
const out=process.env.OT_ENDURANCE_OUT||'test-results/world-native-endurance';
fs.mkdirSync(out,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const readRevision=(revision,p)=>revision?execFileSync('git',['show',revision+':'+p],{maxBuffer:40e6}):fs.readFileSync(p);
const mime={'.js':'application/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.glb':'model/gltf-binary','.wasm':'application/wasm'};

function median(values){
 const sorted=values.slice().sort((a,b)=>a-b),mid=Math.floor(sorted.length/2);
 return sorted.length?(sorted[mid]+sorted[Math.floor((sorted.length-1)/2)])/2:null;
}

function summarizeWindows(windows){
 return Object.fromEntries(['frame','work','render','simulation','longTask'].map(metric=>{
  const rows=windows.map(window=>window.metrics[metric]).filter(row=>row.samples>0);
  return [metric,{windows:rows.length,samples:rows.reduce((n,row)=>n+row.samples,0),
   medianWindowP50:median(rows.map(row=>row.p50)),medianWindowP95:median(rows.map(row=>row.p95)),
   max:rows.length?Math.max(...rows.map(row=>row.max)):null,atLeast2000:rows.reduce((n,row)=>n+row.atLeast2000,0)}];
 }));
}

function instrumentEnduranceWorld(){
 const realNow=performance.now.bind(performance),telemetry={active:false,suspended:false,start:0,lastFrame:0,simSeconds:0,trafficSeconds:0,frames:0,windows:0,giftCoins:0,giftFood:0,createdIncidents:0,physicalIncidentCount:0,contingencyIncidentCount:0,events:[],activeIncidents:new Map(),jobs:new Map(),receipts:[],returns:0,metric:{frame:[],work:[],render:[],simulation:[],longTask:[],input:[]},traffic:new Map(),inputProbe:null,inputSequence:0,scenePreparation:null};
 const summary=values=>{const sorted=values.slice().sort((a,b)=>a-b),n=sorted.length;return{samples:n,mean:n?sorted.reduce((a,b)=>a+b,0)/n:0,p50:n?sorted[Math.floor(n*.5)]:0,p95:n?sorted[Math.min(n-1,Math.floor(n*.95))]:0,max:n?sorted[n-1]:0,over50:sorted.filter(v=>v>50).length,over100:sorted.filter(v=>v>100).length,over250:sorted.filter(v=>v>250).length,atLeast2000:sorted.filter(v=>v>=2000).length};};
 const enabled=()=>telemetry.active&&!telemetry.suspended;
 const event=(kind,data={})=>{if(telemetry.active)telemetry.events.push({kind,wallSeconds:(realNow()-telemetry.start)/1000,...data});};
 const oldLoop=gameLoop;
 gameLoop=function(...args){const begin=realNow();if(enabled()&&telemetry.lastFrame)telemetry.metric.frame.push(begin-telemetry.lastFrame);if(enabled())telemetry.lastFrame=begin;try{return oldLoop(...args);}finally{if(enabled()){telemetry.frames++;telemetry.metric.work.push(realNow()-begin);}}};
 const oldSimulation=stepWorldSimulation;
 stepWorldSimulation=function(dt,...args){
  const begin=realNow();
  try{return oldSimulation(dt,...args);}finally{
   telemetry.simSeconds+=dt;
   if(enabled()){
    const end=realNow(),probe=telemetry.inputProbe;
    telemetry.metric.simulation.push(end-begin);
    if(probe&&input.joyId===probe.pointerId){
     probe.simulationSteps++;
     const distance=Math.hypot(player.x-probe.x,player.z-probe.z);
     if(distance>.02){
      const latencyMs=end-probe.at;
      telemetry.metric.input.push(latencyMs);
      event('input-response',{probeId:probe.id,latencyMs,distance,simulationSteps:probe.simulationSteps});
      telemetry.inputProbe=null;
     }
    }
   }
  }
 };
 const oldTraffic=updateTrafficIncidents;
 updateTrafficIncidents=function(dt,...args){telemetry.trafficSeconds+=dt;return oldTraffic(dt,...args);};
 const oldInit=initThree;
 initThree=function(...args){const result=oldInit(...args),draw=renderer.render.bind(renderer);renderer.render=function(...params){const begin=realNow(),programs=renderer.info.programs.length;try{return draw(...params);}finally{if(enabled()){telemetry.metric.render.push(realNow()-begin);if(programs!==renderer.info.programs.length)event('shader-programs',{before:programs,after:renderer.info.programs.length});}}};return result;};
 try{new PerformanceObserver(list=>{if(enabled())for(const entry of list.getEntries())if(entry.startTime>=telemetry.start)telemetry.metric.longTask.push(entry.duration);}).observe({type:'longtask',buffered:false});}catch{}
 const oldSociety=updateNpcSociety;
 updateNpcSociety=function(...args){const coins=state.profile.coins,food=Number(state.inventory.food||0),result=oldSociety(...args);telemetry.giftCoins+=state.profile.coins-coins;telemetry.giftFood+=Number(state.inventory.food||0)-food;return result;};
 let preparedIncident=false;
 const oldCreate=createTrafficIncidentAt;
 createTrafficIncidentAt=function(...args){const incident=oldCreate(...args);if(incident){const info={id:incident.id,scheduled:preparedIncident,site:{x:incident.x,z:incident.z},fire:incident.fire,started:realNow(),physical:{},contingency:[],travel:{},actors:(incident.actorStates||[]).map(s=>String(s.ref.id))};telemetry.activeIncidents.set(incident.id,info);telemetry.createdIncidents++;event('incident-created',{id:incident.id,scheduled:preparedIncident,site:info.site,fire:info.fire,actors:info.actors});}return incident;};
 const oldResponder=moveIncidentResponder;
 moveIncidentResponder=function(vehicle,target,dt,...args){const old={x:vehicle.group.position.x,z:vehicle.group.position.z},distance=oldResponder(vehicle,target,dt,...args),incident=world.activeIncident,info=incident&&telemetry.activeIncidents.get(incident.id);if(info&&vehicle.incidentTargetId===incident.id){const kind=world.policeCars.includes(vehicle)?'police':world.ambulances.includes(vehicle)?'paramedic':world.fireTrucks.includes(vehicle)?'firefighter':'unknown',row=info.travel[kind]||(info.travel[kind]={vehicleId:vehicle.id,distance:0,maxStep:0,calls:0,simulationSeconds:0}),step=Math.hypot(vehicle.group.position.x-old.x,vehicle.group.position.z-old.z);row.distance+=step;row.maxStep=Math.max(row.maxStep,step);row.calls++;row.simulationSeconds+=dt;const accepted=incident.staging?.[kind]||target,actual=Math.hypot(vehicle.group.position.x-accepted.x,vehicle.group.position.z-accepted.z),threshold=kind==='firefighter'?2.1:1.8;if(actual<threshold&&!info.physical[kind]){info.physical[kind]={vehicleId:vehicle.id,ageMs:realNow()-info.started,distance:actual,target:{x:accepted.x,z:accepted.z},position:{x:vehicle.group.position.x,z:vehicle.group.position.z},maxStep:row.maxStep};event('physical-arrival',{incidentId:incident.id,kind,...info.physical[kind]});}}return distance;};
 const oldBackup=autonomousIncidentBackup;
 autonomousIncidentBackup=function(incident,now,...args){const before={forced:!!incident?.forcedClear,responders:{...incident?.responders}},result=oldBackup(incident,now,...args),info=incident&&telemetry.activeIncidents.get(incident.id);if(info){for(const kind of Object.keys(incident.required||{}))if(incident.responders[kind]==='central-backup'&&before.responders[kind]!=='central-backup'){info.contingency.push({kind,reason:'central-backup',ageMs:realNow()-info.started});event('contingency',{incidentId:incident.id,kind,reason:'central-backup'});}if(incident.forcedClear&&!before.forced){info.contingency.push({kind:'all',reason:'forced-clear',ageMs:realNow()-info.started});event('contingency',{incidentId:incident.id,kind:'all',reason:'forced-clear'});}}return result;};
 const oldResolve=resolveTrafficIncident;
 resolveTrafficIncident=function(incident,...args){const info=incident&&!incident.resolved&&telemetry.activeIncidents.get(incident.id);if(info){const required=Object.keys(incident.required).filter(kind=>incident.required[kind]),fullyPhysical=required.every(kind=>!!info.physical[kind])&&!incident.forcedClear&&!info.contingency.length,completed={...info,started:undefined,ageMs:realNow()-info.started,required,arrivedFlags:{...incident.arrived},taskFlags:{...incident.tasks},fullyPhysical,forcedClear:!!incident.forcedClear,productPhysical:structuredClone(incident.physicalArrivals||{}),productContingency:structuredClone(incident.contingencyEvents||[])};if(fullyPhysical)telemetry.physicalIncidentCount++;if(info.contingency.length||incident.forcedClear)telemetry.contingencyIncidentCount++;event('incident-resolved',completed);telemetry.activeIncidents.delete(incident.id);}return oldResolve(incident,...args);};
 const oldAdvance=phoneAdvanceJob;
 phoneAdvanceJob=function(job,dt,...args){const old={x:job.route.x,z:job.route.z},result=oldAdvance(job,dt,...args),key=String(job.orderId||job.id),row=telemetry.jobs.get(key)||{id:key,distance:0,maxStep:0,simulationSeconds:0,waitingTicks:0};row.distance+=Math.hypot(job.route.x-old.x,job.route.z-old.z);row.maxStep=Math.max(row.maxStep,Math.hypot(job.route.x-old.x,job.route.z-old.z));row.simulationSeconds+=dt;row.reroutes=job.reroutes||0;if(job.waiting)row.waitingTicks++;telemetry.jobs.set(key,row);return result;};
 const oldReady=phoneParcelArrived;
 phoneParcelArrived=function(job,...args){const wasReady=job.ready,result=oldReady(job,...args);if(!wasReady&&job.ready)event('parcel-ready',{id:job.orderId,x:job.vehicle.group.position.x,z:job.vehicle.group.position.z});return result;};
 const oldReceive=phoneReceiveParcel;
 phoneReceiveParcel=function(...args){const job=worldPhone.job,order=job&&phoneOrders().find(o=>o.id===job.orderId),item=order&&phoneOrderItem(order),before={coins:state.profile.coins,food:Number(state.inventory.food||0)},result=oldReceive(...args);if(result){const receipt={id:order.id,price:order.price,itemKey:order.itemKey,amount:item?.amount||0,coinDelta:state.profile.coins-before.coins,foodDelta:Number(state.inventory.food||0)-before.food,receivedAt:order.receivedAt};telemetry.receipts.push(receipt);event('parcel-received',receipt);}return result;};
 const oldRelease=phoneReleaseCourier;
 phoneReleaseCourier=function(job,...args){const key=String(job.orderId||job.id),travel=telemetry.jobs.get(key),result=oldRelease(job,...args);if(job.kind==='return'){telemetry.returns++;event('courier-returned',{id:key,travel});}telemetry.jobs.delete(key);return result;};
 const finishInputProbe=reason=>{
  const probe=telemetry.inputProbe;if(!probe)return;
  event('input-no-response',{probeId:probe.id,heldMs:realNow()-probe.at,reason,
   nativeOwnership:input.joyId===probe.pointerId,simulationSteps:probe.simulationSteps,
   distance:Math.hypot(player.x-probe.x,player.z-probe.z)});
  telemetry.inputProbe=null;
 };
 document.addEventListener('pointerdown',e=>{
  if(!enabled()||!e.target.closest?.('#joystick'))return;
  finishInputProbe('replaced');
  const id=++telemetry.inputSequence;
  telemetry.inputProbe={id,pointerId:e.pointerId,at:realNow(),x:player.x,z:player.z,simulationSteps:0};
  event('input-probe-start',{probeId:id,pointerType:e.pointerType,position:{x:player.x,z:player.z}});
 },{capture:true});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,e=>{
  if(telemetry.inputProbe?.pointerId===e.pointerId)finishInputProbe(type);
 },{capture:true});
 const trafficSnapshot=()=>{const now=realNow(),rows=trafficActorList().filter(a=>!a.isPlayer).map(a=>{const previous=telemetry.traffic.get(a.id),pose={x:a.group.position.x,z:a.group.position.z};telemetry.traffic.set(a.id,pose);return{id:a.id,x:pose.x,z:pose.z,step:previous?Math.hypot(pose.x-previous.x,pose.z-previous.z):0,speed:Number(a.ref?.currentSpeed||a.speed||0),queueSeconds:a.ref?.trafficQueuedAt?(now-a.ref.trafficQueuedAt)/1000:0,locked:!!a.ref?.incidentLocked};});return{count:rows.length,longQueues:rows.filter(r=>r.queueSeconds>10&&r.speed<.5).length,locked:rows.filter(r=>r.locked).map(r=>r.id),progressSampleMetres:rows.reduce((n,r)=>n+r.step,0),rows};};
 const resources=()=>{const geometries=new Set(),materials=new Set(),textures=new Set();let objects=0;scene.traverse(o=>{objects++;if(o.geometry)geometries.add(o.geometry.uuid);for(const material of(o.material?Array.isArray(o.material)?o.material:[o.material]:[])){materials.add(material.uuid);for(const value of Object.values(material))if(value?.isTexture)textures.add(value.uuid);}});return{objects,geometries:geometries.size,materials:materials.size,textures:textures.size,outlines:world.outlines.length,actions:world.interactables.length,vehicles:world.vehicles.length,npcs:world.npcs.length,trafficModels:completeTraffic.created.size,activeIncident:world.activeIncident?.id||null,incidentObjects:world.trafficIncidents.length,incidentActions:world.interactables.filter(a=>String(a.id).startsWith('assist-')).length,returningCouriers:worldPhone.returning.length,phoneJob:worldPhone.job?{id:worldPhone.job.orderId,kind:worldPhone.job.kind,ready:worldPhone.job.ready}:null,rendererMemory:{...renderer.info.memory},programs:renderer.info.programs.length};};
 window.__ENDURANCE_QA={
  start:()=>{telemetry.active=true;telemetry.start=realNow();telemetry.lastFrame=0;telemetry.startSim=telemetry.simSeconds;telemetry.startTraffic=telemetry.trafficSeconds;telemetry.events.length=0;telemetry.receipts.length=0;for(const list of Object.values(telemetry.metric))list.length=0;telemetry.traffic.clear();trafficSnapshot();},
  clock:()=>({wallSeconds:telemetry.active?(realNow()-telemetry.start)/1000:0,simulationSeconds:telemetry.simSeconds-(telemetry.startSim||0),trafficSeconds:telemetry.trafficSeconds-(telemetry.startTraffic||0)}),
  suspend:()=>{telemetry.suspended=true;telemetry.lastFrame=0;},resume:()=>{telemetry.suspended=false;telemetry.lastFrame=0;},
  snapshot:()=>({running,paused,modal:!els.modal.hidden,player:{x:player.x,z:player.z},coins:state.profile.coins,food:Number(state.inventory.food||0),giftCoins:telemetry.giftCoins,giftFood:telemetry.giftFood,owned:[...state.vehicles.owned],tools:[...state.tools.owned],equipped:state.tools.equipped,worldHud:state.settings.worldHud||'clean',myPath:window.OT_PLAYER_JOURNEY?.diagnostics?.(),phone:{...OT_WORLD_PHONE.diagnostics(),returning:worldPhone.returning.length},receipts:structuredClone(telemetry.receipts),returnCount:telemetry.returns,activeIncident:world.activeIncident?{id:world.activeIncident.id,ageMs:realNow()-world.activeIncident.startedAt,arrived:{...world.activeIncident.arrived},tasks:{...world.activeIncident.tasks},responders:{...world.activeIncident.responders}}:null,locks:trafficActorList().filter(a=>a.ref?.incidentLocked).map(a=>a.id)}),
  window:()=>{const metrics=Object.fromEntries(Object.entries(telemetry.metric).map(([key,values])=>[key,summary(values)]));for(const values of Object.values(telemetry.metric))values.length=0;const result={clock:window.__ENDURANCE_QA.clock(),metrics,traffic:trafficSnapshot(),events:telemetry.events.splice(0),activeJobs:[...telemetry.jobs.values()].map(j=>({...j})),quality:qualityTier(),governor:performanceGovernorState(),drawingBuffer:{width:renderer.domElement.width,height:renderer.domElement.height,dpr:renderer.getPixelRatio()},render:{calls:renderer.info.render.calls,triangles:renderer.info.render.triangles},resources:resources()};telemetry.windows++;return result;},
  resources,
  prepare:()=>{OTTHOS_TEST_API.teleport(3,-7);cameraYaw=0;cameraPitch=.28;cameraZoom=0;clearMovementInputs();return{player:{x:player.x,z:player.z},camera:{yaw:cameraYaw,pitch:cameraPitch,zoom:cameraZoom}};},
  incident:(site,fire)=>{if(world.activeIncident)return{created:false,busy:world.activeIncident.id};const actors=trafficActorList().filter(a=>a.id.startsWith('npc-')&&!a.ref.incidentLocked&&a.group.visible!==false).sort((a,b)=>a.id.localeCompare(b.id)).slice(0,2);if(actors.length!==2)return{created:false,reason:'missing-real-actors'};const prepared=actors.map((actor,index)=>{actor.group.position.set(site.x+(index?2:-2),groundHeightAt(site.x+(index?2:-2),site.z+1.35),site.z+1.35);actor.group.rotation.y=Math.PI/2;actor.ref.currentSpeed=0;return{id:actor.id,x:actor.group.position.x,z:actor.group.position.z};});let result;preparedIncident=true;try{result=createTrafficIncidentAt(site.x,site.z,fire?'fire':'minor',actors);}finally{preparedIncident=false;}return{created:!!result,id:result?.id,site,actors:prepared};},
  approachIntent:()=>{const job=worldPhone.job;if(!job?.ready)return null;const dx=job.vehicle.group.position.x-player.x,dz=job.vehicle.group.position.z-player.z,d=Math.hypot(dx,dz);if(d<=5.1)return{ready:true,distance:d};const bx=cameraRelativeVector(1,0,cameraYaw),bz=cameraRelativeVector(0,1,cameraYaw),scale=clamp((d-4.8)/6,.12,.45);return{ready:false,distance:d,x:(dx*bx.x+dz*bx.z)/d*scale,z:(dx*bz.x+dz*bz.z)/d*scale};},
  receiveAgain:()=>phoneReceiveParcel(),
  finishInputProbe:()=>finishInputProbe('end-of-session'),
  save:()=>saveState(true)
 };
}

async function runCase(label,revision){
 const expectedResidents=Number(process.env['OT_ENDURANCE_RESIDENTS_'+label.toUpperCase()]||138);
 assert(Number.isSafeInteger(expectedResidents)&&expectedResidents>0);
 const caseOut=path.join(out,label);fs.mkdirSync(caseOut,{recursive:true});
 const source=readRevision(revision,'games/otthi/app.js').toString(),end=source.lastIndexOf('})();');
 assert(end>0);const manifest=JSON.parse(readRevision(revision,'games/otthi/release-manifest.json'));
 const instrumented=source.slice(0,end)+'\n('+instrumentEnduranceWorld.toString()+')();\n'+source.slice(end);
 const expectedFiles=new Set(Object.keys(manifest.files).map(p=>path.posix.normalize('games/otthi/'+p)));
 for(const p of ['games/otthi/index.html','games/otthi/VERSION.json','games/otthi/release-manifest.json','games/otthi/sw.js'])expectedFiles.add(p);
 const cache=new Map(),served=new Map(),errors=[],violations=[];
 const server=await multiplayerServer(),browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info']});
 const report={label,revision:manifest.revision,build:manifest.build,gitRevision:revision||null,sourceSha256:sha(source),instrumentedSha256:sha(instrumented),browser:browser.version(),host:{platform:os.platform(),arch:os.arch(),cpus:os.cpus().length,cpuModel:os.cpus()[0]?.model,totalMemory:os.totalmem()},mode:smoke?'smoke':'native-endurance',durationSeconds:duration,requestedQuality:'low',viewport:{width:393,height:852,dpr:1,isMobile:true,hasTouch:true},windows:[],resourceSamples:[],schedule:[],events:[],checks:[],limits:[
  'Fresh disposable Chromium profile with native RAF and software WebGL. Renderer is not capped; Date.now/performance.now and simulation clock are not advanced or rewritten.',
  'Expected density is 44 traffic models and '+expectedResidents+' NPCs. Initial player/camera and two actual actor poses at scheduled accident sites are explicit fixture preparation. Responders/couriers are never teleported or marked complete.',
  'Scheduled incidents use the native constructor; natural accidents remain enabled. Physical arrivals require measured responder distance before contingency. Central backup and forced clear are recorded separately and cannot pass physical acceptance.',
  'Paid parcels, confirmation, receipt and return execute native UI/functions. Native QA joystick intent steers the player only to reach the parcel; periodic pointer probes measure native input-to-movement delay.',
  'CDP collection pauses at0/5/10/15min are excluded from frame windows and recorded. Heap/scene counts are finite software-browser observations, not device memory limits or sustained phone FPS certification.',
  'Before serves manifest runtime assets from the pinned Git commit. Camera sweeps, input probes, scheduled purchases and incident sites follow the same wall-clock agenda; actual native simulation and traffic time are reported separately.'
 ]};
 let page,context;const save=()=>fs.writeFileSync(path.join(caseOut,'result.json'),JSON.stringify(report,null,2));
 try{
  context=await browser.newContext({viewport:report.viewport,deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});
  await context.route(/^https?:\/\//,route=>new URL(route.request().url()).origin===server.origin?route.continue():route.abort());
  await installWorldRtdbFixture(context);
  await context.route('**/*',async route=>{const url=new URL(route.request().url());if(url.origin!==server.origin)return route.fallback();let p=decodeURIComponent(url.pathname).replace(/^\//,'');if(p==='games/otthi/'||p==='games/otthi')p='games/otthi/index.html';if(!expectedFiles.has(p))return route.fallback();let bytes;if(p==='games/otthi/app.js')bytes=Buffer.from(instrumented);else{if(!cache.has(p))cache.set(p,readRevision(revision,p));bytes=cache.get(p);}served.set(p,{bytes:bytes.length,sha256:sha(bytes),instrumented:p==='games/otthi/app.js'});return route.fulfill({contentType:mime[path.extname(p)]||'application/octet-stream',body:bytes});});
  await context.addInitScript(()=>{let seed=917;Math.random=()=>{seed=seed*16807%2147483647;return(seed-1)/2147483646;};localStorage.setItem('otthos_life_world_roleplay_v700',JSON.stringify({version:705,lastSaved:Date.now(),profile:{name:'Sessão nativa QA',nameConfirmed:true,playerId:'native-endurance',coins:20000},avatar:{bodyStyle:'family-thiago'},tools:{owned:['axe','pickaxe','bucket','hoe','shovel'],equipped:'none',harvested:{}},flags:{accountPromptedV635:true},settings:{quality:'low',sound:false,worldHud:'clean'},multiplayer:{enabled:true,room:'bairro-central'},guardian:{sessionLimitMinutes:0},familyAdventure:{party:{controller:'thiago',members:['thiago','thamis','luna','liz']}}}));});
  page=await context.newPage();page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(String(e.stack||e)));
  const bootAt=Date.now();await page.goto(server.origin+'/games/otthi/');await page.locator('#playBtn').click();await page.waitForFunction(()=>window.__ENDURANCE_QA&&window.OTTHOS_TEST_API?.getGame().running&&!OTTHOS_TEST_API.getGame().paused&&document.getElementById('modal').hidden,null,{timeout:240000});await page.waitForFunction(()=>OTTHI_WORLD_TRAFFIC.diagnostics().created===44,null,{timeout:180000});
  report.preparation=await page.evaluate(()=>__ENDURANCE_QA.prepare());await page.evaluate(()=>OTTHOS_MULTIPLAYER.connect());await page.waitForFunction(()=>OTTHOS_RTDB.status().connected,null,{timeout:45000});
  await page.waitForFunction(()=>__ENDURANCE_QA.clock().simulationSeconds>=20,null,{timeout:180000});
  report.bootAndWarmupMs=Date.now()-bootAt;report.initial=await page.evaluate(()=>__ENDURANCE_QA.snapshot());
  const cdp=await context.newCDPSession(page);await cdp.send('Performance.enable');
  async function collectResources(mark){await page.evaluate(()=>__ENDURANCE_QA.suspend());const begin=Date.now();await cdp.send('HeapProfiler.collectGarbage');const metrics=(await cdp.send('Performance.getMetrics')).metrics,resources=await page.evaluate(()=>__ENDURANCE_QA.resources());report.resourceSamples.push({mark,wallSeconds:(Date.now()-started)/1000,gcAndReadMs:Date.now()-begin,heapUsedAfterGc:metrics.find(m=>m.name==='JSHeapUsedSize')?.value??null,heapTotalAfterGc:metrics.find(m=>m.name==='JSHeapTotalSize')?.value??null,...resources});await page.evaluate(()=>__ENDURANCE_QA.resume());}
  await page.evaluate(()=>__ENDURANCE_QA.start());const started=Date.now();await collectResources(0);
  const sites=[{x:8,z:0},{x:-28,z:0},{x:68,z:24},{x:0,z:-42}];
  const incidents=[45,225,405,585,765].filter(s=>s<duration-20).map((at,index)=>({at,site:sites[index%sites.length],fire:index%2===1,done:false}));
  const purchases=[30,210,390,570,750].filter(s=>s<duration-30).map(at=>({at,done:false}));
  const probes=[90,270,450,630,810].filter(s=>s<duration-10).map(at=>({at,done:false}));
  const sweeps=[120,300,480,660,840].filter(s=>s<duration-10).map(at=>({at,done:false}));
  let nextWindow=60,nextTraffic=5,nextGc=300,receiving=false;
  const paymentRows=[];
  const snap=()=>page.evaluate(()=>__ENDURANCE_QA.snapshot());
  async function openPhone(){if(!await page.locator('#quickBar').isVisible())await page.locator('#quickToggleBtn').click();await page.locator('#worldPhoneBtn').click();}
  async function closeModal(){if(await page.locator('#modalClose').isVisible())await page.locator('#modalClose').click();}
  while((Date.now()-started)/1000<duration){
   const elapsed=(Date.now()-started)/1000,state=await snap();
   if(errors.length)violations.push({at:elapsed,kind:'page-error',errors:errors.slice()});
   if(state.phone.tracking?.ready&&!state.modal){
    const intent=await page.evaluate(()=>__ENDURANCE_QA.approachIntent());
    if(intent?.ready){await page.evaluate(()=>OTTHOS_TEST_API.joystickVector(0,0));await openPhone();const before=await snap();await page.locator('[data-phone-parcel-receive]').click();await closeModal();const after=await snap(),again=await page.evaluate(()=>__ENDURANCE_QA.receiveAgain());if(again||after.food-before.food!==2||after.coins!==before.coins)violations.push({at:elapsed,kind:'receipt',before,after,again});report.schedule.push({at:elapsed,kind:'parcel-received-ui',order:after.phone.orders.at(-1),again});receiving=false;}
    else if(intent){await page.evaluate(v=>OTTHOS_TEST_API.joystickVector(v.x,v.z),intent);receiving=true;}
   }else if(receiving){await page.evaluate(()=>OTTHOS_TEST_API.joystickVector(0,0));receiving=false;}
   const purchase=purchases.find(p=>!p.done&&elapsed>=p.at);
   if(purchase&&!state.modal&&!state.phone.job&&!state.phone.pending&&!receiving){purchase.done=true;await page.evaluate(()=>OTTHOS_TEST_API.joystickVector(0,0));const before=await snap();await openPhone();await page.locator('[data-phone-shop]').click();await page.locator('[data-phone-buy-item="food"]').click();await page.locator('[data-yes]').click();await page.waitForFunction(()=>document.getElementById('modal').hidden);const after=await snap(),order=after.phone.orders.at(-1),netCoins=after.coins-before.coins-(after.giftCoins-before.giftCoins);paymentRows.push({at:elapsed,beforeCoins:before.coins,afterCoins:after.coins,nativeGifts:after.giftCoins-before.giftCoins,netCoins,id:order?.id,price:order?.price});if(!order||order.price!==15||netCoins!==-15)violations.push({at:elapsed,kind:'payment',before,after,netCoins});report.schedule.push({at:elapsed,kind:'purchase',order});}
   const incident=incidents.find(i=>!i.done&&elapsed>=i.at);
   if(incident&&!state.activeIncident&&!state.modal){incident.done=true;const result=await page.evaluate(v=>__ENDURANCE_QA.incident(v.site,v.fire),incident);report.schedule.push({at:elapsed,kind:'incident-fixture',...result});if(!result.created)violations.push({at:elapsed,kind:'incident-not-created',result});}
   const probe=probes.find(p=>!p.done&&elapsed>=p.at);
   if(probe&&!state.modal&&!receiving){probe.done=true;await page.evaluate(()=>OTTHOS_TEST_API.joystickVector(0,0));const box=await page.locator('#joystick').boundingBox(),pointer={pointerId:91,pointerType:'touch',clientX:box.x+box.width*.72,clientY:box.y+box.height*.5};await page.locator('#joystick').dispatchEvent('pointerdown',pointer);await page.waitForTimeout(450);await page.locator('#joystick').dispatchEvent('pointerup',pointer);report.schedule.push({at:elapsed,kind:'native-pointer-probe'});}
   const sweep=sweeps.find(p=>!p.done&&elapsed>=p.at);
   if(sweep&&!state.modal&&!receiving){sweep.done=true;await page.mouse.move(150,390);await page.mouse.down();await page.mouse.move(255,425,{steps:6});await page.mouse.up();report.schedule.push({at:elapsed,kind:'camera-drag',from:{x:150,y:390},to:{x:255,y:425}});}
   if(elapsed>=nextTraffic){await page.evaluate(()=>__ENDURANCE_QA.resources());nextTraffic+=5;}
   if(elapsed>=nextWindow){const window=await page.evaluate(()=>__ENDURANCE_QA.window());window.wallSampleSeconds=elapsed;report.windows.push(window);report.events.push(...window.events);save();console.log('ENDURANCE window',label,Math.round(elapsed),JSON.stringify({frame:window.metrics.frame,work:window.metrics.work,render:window.metrics.render,traffic:window.traffic.longQueues,sim:window.clock.simulationSeconds,trafficSeconds:window.clock.trafficSeconds,buffer:window.drawingBuffer}));nextWindow+=60;}
   if(elapsed>=nextGc){await collectResources(nextGc);nextGc+=300;}
   await page.waitForTimeout(800);
  }
  const lastWindow=await page.evaluate(()=>{
   __ENDURANCE_QA.finishInputProbe();OTTHOS_TEST_API.joystickVector(0,0);
   return __ENDURANCE_QA.window();
  });report.windows.push(lastWindow);report.events.push(...lastWindow.events);await collectResources(duration);
  report.final=await snap();report.wallDurationMs=Date.now()-started;report.nativeClock=await page.evaluate(()=>__ENDURANCE_QA.clock());report.paymentRows=paymentRows;report.schedulePlans={incidents,purchases,probes,sweeps};
  const inputResponses=report.events.filter(event=>event.kind==='input-response');
  const inputMissed=report.events.filter(event=>event.kind==='input-no-response');
  report.performance={metrics:summarizeWindows(report.windows),input:{
   scheduled:probes.length,dispatched:probes.filter(probe=>probe.done).length,
   started:report.events.filter(event=>event.kind==='input-probe-start').length,
   answered:inputResponses.length,missed:inputMissed.length,
   medianResponseMs:median(inputResponses.map(event=>event.latencyMs)),
   answers:inputResponses,misses:inputMissed
  }};
  const incidentResults=report.events.filter(e=>e.kind==='incident-resolved'),scheduledResolved=incidentResults.filter(e=>e.scheduled),scheduledCreated=report.events.filter(e=>e.kind==='incident-created'&&e.scheduled),receipts=report.final.receipts;
  const checks={density:report.resourceSamples.every(r=>r.npcs===expectedResidents&&r.trafficModels===44),ownedPreserved:JSON.stringify(report.final.owned)===JSON.stringify(report.initial.owned),toolsPreserved:JSON.stringify(report.final.tools)===JSON.stringify(report.initial.tools),handsStillEmpty:report.final.equipped==='none',cleanHud:report.final.worldHud==='clean',paymentsExact:paymentRows.every(r=>r.netCoins===-r.price),receiptsUnique:new Set(receipts.map(r=>r.id)).size===receipts.length,receiptsExact:receipts.every(r=>r.coinDelta===0&&r.foodDelta===r.amount),inventoryExact:report.final.food-report.initial.food-(report.final.giftFood-report.initial.giftFood)===receipts.reduce((n,r)=>n+r.amount,0),coinsExact:report.final.coins-report.initial.coins-(report.final.giftCoins-report.initial.giftCoins)===-paymentRows.reduce((n,r)=>n+r.price,0),noPageErrors:errors.length===0};
  if(!smoke){checks.atLeastThreePaidReceipts=receipts.length>=3;checks.atLeastThreeCourierReturns=report.final.returnCount>=3;checks.scheduledIncidentsResolved=scheduledResolved.length===incidents.length;checks.scheduledIncidentsPhysicallyAttended=scheduledResolved.length===incidents.length&&scheduledResolved.every(e=>e.fullyPhysical);}
  for(const e of scheduledResolved)console.log('PHYSICAL INCIDENT EVIDENCE',JSON.stringify({id:e.id,site:e.site,physical:e.productPhysical,contingency:e.productContingency,travel:e.travel,measured:e.physical}));
  report.checks=checks;report.rescue={created:report.events.filter(e=>e.kind==='incident-created').length,resolved:incidentResults.length,fullyPhysical:incidentResults.filter(e=>e.fullyPhysical).length,contingency:incidentResults.filter(e=>e.contingency.length||e.forcedClear).length,scheduledCreated:scheduledCreated.length,scheduledResolved:scheduledResolved.length,scheduledFullyPhysical:scheduledResolved.filter(e=>e.fullyPhysical).length,unresolved:report.final.activeIncident};
  const warm=report.resourceSamples.find(r=>r.mark===300)||report.resourceSamples[0],last=report.resourceSamples.at(-1);report.resourcesComparison={warmMark:warm.mark,lastMark:last.mark,objects:last.objects-warm.objects,geometries:last.geometries-warm.geometries,materials:last.materials-warm.materials,textures:last.textures-warm.textures,outlines:last.outlines-warm.outlines,actions:last.actions-warm.actions,heapUsedAfterGc:last.heapUsedAfterGc-warm.heapUsedAfterGc,warmPhase:{incident:warm.activeIncident,phone:warm.phoneJob,returning:warm.returningCouriers},lastPhase:{incident:last.activeIncident,phone:last.phoneJob,returning:last.returningCouriers}};
  report.servedRuntimeAssets=[...served].map(([file,info])=>({file,...info}));report.errors=errors;report.violations=violations;report.measurementCompleted=true;report.passed=Object.values(checks).every(Boolean)&&violations.length===0;report.checkedAt=new Date().toISOString();save();await page.screenshot({path:path.join(caseOut,'final-native.png'),timeout:60000});console.log('ENDURANCE result',label,JSON.stringify({passed:report.passed,checks,rescue:report.rescue,resources:report.resourcesComparison,performance:report.performance,clock:report.nativeClock}));
  return report;
 }catch(error){report.failure=error.stack;report.errors=errors;report.violations=violations;report.measurementCompleted=false;try{report.last=await page?.evaluate(()=>window.__ENDURANCE_QA?.snapshot());}catch{}save();throw error;}
 finally{await context?.close();await browser.close();await server.close();}
}

const results=[];
for(const [label,revision]of [['before',baseline],['after',null]])if(selected==='both'||selected===label)results.push(await runCase(label,revision));
fs.writeFileSync(path.join(out,'result.json'),JSON.stringify({measurementCompleted:results.every(r=>r.measurementCompleted),cases:results.map(r=>({label:r.label,build:r.build,revision:r.revision,passed:r.passed,wallDurationMs:r.wallDurationMs,nativeClock:r.nativeClock,rescue:r.rescue,resourcesComparison:r.resourcesComparison,performance:r.performance})),limits:['Sequential native Chromium/SwiftShader observations. No physical-device performance claim. Physical rescue acceptance is separate from contingency/resource safety.']},null,2));
if(!smoke)assert(results.find(r=>r.label==='after')?.passed!==false,'Candidate failed native integrated endurance acceptance; inspect result.json');
