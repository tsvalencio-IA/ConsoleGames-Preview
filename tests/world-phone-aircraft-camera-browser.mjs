/* Reproduce the user's portrait street helicopter, delivered by phone, with the actual touch camera. */
import {chromium} from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {multiplayerServer} from './helpers/multiplayer-browser-fixture.mjs';
import {installWorldRtdbFixture} from './helpers/world-rtdb-browser-fixture.mjs';
import {installCityInspection} from './helpers/world-city-inspection.mjs';
import {touchSession} from './helpers/touch-session.mjs';
const out=process.env.OT_STREET_CAMERA_RESULT||'test-results/world-phone-aircraft-camera';fs.mkdirSync(out,{recursive:true});
const server=await multiplayerServer(),browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const source=fs.readFileSync('games/otthi/app.js','utf8'),end=source.lastIndexOf('})();');
const hook=`
 const phoneQaGifts=[],phoneQaSociety=updateNpcSociety;updateNpcSociety=function(...args){const before=state.profile.coins,result=phoneQaSociety(...args),amount=state.profile.coins-before;if(amount){if(amount!==8)throw Error('Unexpected passive NPC credit: '+amount);phoneQaGifts.push({amount,source:'native NPC society gift',at:Date.now()});}return result;};
 window.__PHONE_QA={
  prepare:()=>{
   const id='playmobil-utility';if(!state.vehicles.owned.includes(id))state.vehicles.owned.push(id);const v=vehicleById(id)||ensureCatalogVehicle(id);if(!v)throw Error('Missing detailed owned vehicle');
   state.vehicles.garage.stored[id]=false;setGarageVehicleStored(v,false);
   for(const [aId,bId]of NAV_BASE_EDGES){const a=NAV_BASE_NODES[aId],b=NAV_BASE_NODES[bId],len=Math.hypot(b.x-a.x,b.z-a.z);if(len<45)continue;const fx=(b.x-a.x)/len,fz=(b.z-a.z)/len;
    for(const side of[7,-7,10,-10]){const from={x:a.x+fx*len*.25,z:a.z+fz*len*.25,yaw:Math.atan2(fx,fz)},p={x:a.x+fx*len*.70+fz*side,z:a.z+fz*len*.70-fx*side};
     if(positionBlockedForPlayer(p.x,p.z,.5,{ignoreActor:v,ignoreTraffic:true})||!phoneVehiclePoseClear(v,from.x,from.z,from.yaw,false))continue;
     v.group.position.set(from.x,groundHeightAt(from.x,from.z),from.z);v.group.rotation.y=from.yaw;OTTHOS_TEST_API.teleport(p.x,p.z);if(!phoneGroundDestination(v))continue;return{id,from,player:p};
    }
   }throw Error('No unoccupied road fixture for native phone delivery');
  },
  streetCaller:id=>{const c=airOperations.fleet.data.craft[id];for(const [aId,bId]of NAV_BASE_EDGES){const a=NAV_BASE_NODES[aId],b=NAV_BASE_NODES[bId],len=Math.hypot(b.x-a.x,b.z-a.z);if(len<45)continue;const dx=(b.x-a.x)/len,dz=(b.z-a.z)/len;for(const side of[7,-7,10,-10]){const p={x:a.x+dx*len*.55+dz*side,z:a.z+dz*len*.55-dx*side};if(Math.hypot(p.x-c.x,p.z-c.z)<80||waterAt(p.x,p.z)||positionBlockedForPlayer(p.x,p.z,.5,{ignoreTraffic:true}))continue;const target=phoneAirDestination(id,p);if(!target||Math.hypot(target.x-c.x,target.z-c.z)<60)continue;OTTHOS_TEST_API.teleport(p.x,p.z);return{player:p,target};}}throw Error('No safe street delivery away from airport');},
  advance:frames=>__CITY_QA.simulate(frames),
  snapshot:()=>({phone:OT_WORLD_PHONE.diagnostics(),coins:state.profile.coins,passiveGifts:phoneQaGifts.slice(),owned:[...state.vehicles.owned],damage:{...state.vehicles.partDurability},vehicle:worldPhone.job?{id:worldPhone.job.id,x:worldPhone.job.vehicle.group.position.x,z:worldPhone.job.vehicle.group.position.z,occupied:worldPhone.job.vehicle.occupied}:null}),
  prepareAir:(mode='helicopter')=>{airEnsure();const id=mode==='plane'?Object.values(airOperations.fleet.data.craft).find(c=>airOperations.fleet.spec(c.id)?.mode==='plane'&&c.status==='parked')?.id:'heli-rescue',c=airOperations.fleet.data.craft[id];if(!c)throw Error('No native helicopter');state.vehicles.aircraft||={};state.vehicles.aircraft[id]={x:c.x,z:c.z,yaw:c.yaw};return{id,from:{x:c.x,z:c.z}};},
  air:id=>({craft:structuredClone(airOperations.fleet.data.craft[id]),available:airAvailable(id)}),
  camera:()=>{camera.updateMatrixWorld(true);playerGroup.updateWorldMatrix(true,true);const model=playerModel.getWorldPosition(new THREE.Vector3()),point=new THREE.Vector3(model.x,player.y+1.0*playerScaleValue(),model.z),p=point.project(camera);return {player:{x:player.x,y:player.y,z:player.z},model:model.toArray(),projection:p.toArray(),yaw:cameraYaw,pitch:cameraPitch,zoom:cameraZoom,camera:camera.position.toArray(),mode:cameraMode,orbit:OT_VEHICLE_VIEW.diagnostics()};},
  approach:id=>{const c=campaignAircraftPose(id);for(const a of[0,Math.PI/2,Math.PI,-Math.PI/2]){const x=c.x+Math.sin(a)*4.4,z=c.z+Math.cos(a)*4.4;if(positionBlockedForPlayer(x,z,.45,{ignoreTraffic:true}))continue;OTTHOS_TEST_API.teleport(x,z);updateContext(true);if(OTTHOS_TEST_API.getContext()?.id==='board-aircraft-'+id)return {x,z};}throw Error('No safe access to delivered aircraft');},
  draw:()=>__CITY_QA.renderNative()
 };
`;

const report={limits:['Local disposable RTDB and profile. The caller and approach positions are prepared; delivery uses native simulation.','Flight, landing, exit, reset, orbit and walking use native controls. Software WebGL is not a physical Android test.'],frames:[]},errors=[];
let page;
try{
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});
 await context.route(/^https?:\/\//,r=>new URL(r.request().url()).origin===server.origin?r.continue():r.abort());await installWorldRtdbFixture(context);
 await context.addInitScript(()=>localStorage.setItem('otthos_life_world_roleplay_v700',JSON.stringify({version:705,profile:{name:'QA Rua',nameConfirmed:true,playerId:'phone-street-camera',coins:8000},flags:{accountPromptedV635:true},settings:{quality:'low',sound:false,lastWorldMap:'rio-preto',cameraPitch:.24,cameraZoom:2.8},guardian:{sessionLimitMinutes:0}})));
 page=await context.newPage();page.on('pageerror',e=>errors.push(e.stack));page.setDefaultTimeout(60000);
 await installCityInspection(page,{appSource:source.slice(0,end)+hook+source.slice(end),capDuringBoot:true});
 const touch=await touchSession(context,page);
 await page.goto(server.origin+'/games/otthi/?map=rio-preto');await page.locator('#playBtn').click();
 await page.waitForFunction(()=>__CITY_QA?.cap(6)&&OTTHOS_TEST_API.getGame().running&&document.getElementById('modal').hidden,null,{timeout:120000});
 await page.waitForFunction(()=>OT_WORLD_AIR_OPERATIONS.diagnostics().ready&&!!OT_WORLD_AIR_OPERATIONS.diagnostics().fleet?.craft['heli-rescue'],null,{timeout:120000});
 const air=await page.evaluate(()=>__PHONE_QA.prepareAir());
 report.caller=await page.evaluate(id=>__PHONE_QA.streetCaller(id),air.id);
 await page.locator('#quickToggleBtn').click();await page.locator('#worldPhoneBtn').click();await page.locator('[data-phone-air="'+air.id+'"]').click();
 await page.waitForFunction(id=>OT_WORLD_AIR_OPERATIONS.diagnostics().fleet.craft[id].status==='delivery',air.id);
 for(let i=0;i<90;i++){if(await page.evaluate(id=>__PHONE_QA.air(id).craft.status==='parked',air.id))break;await page.evaluate(()=>__PHONE_QA.advance(120));}
 report.delivered=await page.evaluate(id=>__PHONE_QA.air(id),air.id);assert.equal(report.delivered.craft.status,'parked');assert(Math.hypot(report.delivered.craft.x-air.from.x,report.delivered.craft.z-air.from.z)>60,'actual delivery must be away from the airport');
 report.approach=await page.evaluate(id=>__PHONE_QA.approach(id),air.id);
 await page.waitForFunction(id=>OTTHOS_TEST_API.getContext()?.id==='board-aircraft-'+id,air.id);
 const read=()=>page.evaluate(()=>__PHONE_QA.camera()),surface=page.locator('#stage canvas').first();
 const check=(m,label)=>{assert.equal(m.mode,'openworld',label);assert(m.projection.every(Number.isFinite),label);assert(Math.abs(m.projection[0])<.13&&Math.abs(m.projection[1])<1&&Math.abs(m.projection[2])<1,label+' avatar must stay on original horizontal orbit '+JSON.stringify(m));assert.equal(m.orbit.manual,false,label);report.frames.push({label,...m});};
 await page.waitForTimeout(400);report.before=await read();check(report.before,'before flight');
 await page.locator('#actionBtn').tap();await page.waitForFunction(id=>OT_GAMES.diagnostics().active&&OT_GAMES.diagnostics().aircraftId===id,air.id);
 const lever=async value=>{const c=page.locator('[data-ot="collective"]'),r=await c.boundingBox(),f=await touch.start(c,.5,(14+(1-value)*(r.height-28))/r.height);await touch.end(f);};
 const altitude=await page.evaluate(()=>OT_GAMES.diagnostics().body.y);await lever(.85);await page.waitForFunction(y=>OT_GAMES.diagnostics().body.y>y+2.5,altitude,{timeout:45000});
 await lever(.5);await page.locator('[data-ot="land"]').tap();await page.waitForFunction(()=>OT_GAMES.diagnostics().canDisembark,null,{timeout:65000});
 await page.locator('[data-ot="disembark"]').tap();await page.waitForFunction(()=>!OT_GAMES.diagnostics().active);
 check(await read(),'exit');
 for(let i=0;i<8;i++){
   const f=await touch.start(surface,.12,.43);
   await touch.move(f,surface,.88,.43);
   // inspect while the finger is still down, not only after settling.
   await page.waitForTimeout(100);check(await read(),'drag '+i);
   await touch.end(f);check(await read(),'release '+i);
 }
 await page.evaluate(()=>__PHONE_QA.draw());await page.screenshot({path:out+'/portrait-orbit.png'});
 await page.locator('#quickToggleBtn').click();await page.locator('#cameraResetBtn').tap();await page.locator('#worldMenuClose').tap();
 await page.waitForFunction(()=>document.getElementById('quickBar').hidden);
 await page.waitForTimeout(150);check(await read(),'reset');
 const joy=page.locator('#joystick'),f=await touch.start(joy,.8,.32),before=await read();
 try{await page.waitForFunction(p=>{const v=OTTHOS_TEST_API.getGame().player;return Math.hypot(v.x-p.x,v.z-p.z)>1;},before.player,{timeout:30000});check(await read(),'walking');}finally{await touch.end(f);}
 await page.evaluate(()=>__PHONE_QA.draw());await page.screenshot({path:out+'/walking.png'});
 assert.deepEqual(errors,[]);report.passed=true;console.log('PASS phone-delivered rescue helicopter, portrait flight, exit, continuous orbit, reset and walking');
}catch(e){report.failure=e.stack;report.errors=errors;if(page)await page.screenshot({path:out+'/failure.png'}).catch(()=>{});throw e;}finally{fs.writeFileSync(out+'/result.json',JSON.stringify(report,null,2));await browser.close();await server.close();}
