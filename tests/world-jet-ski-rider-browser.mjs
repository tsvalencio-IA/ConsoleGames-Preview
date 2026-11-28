/* Test both native jet ski hulls, real boarding/exit and actual rider bone contacts. */
import {chromium} from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {multiplayerServer} from './helpers/multiplayer-browser-fixture.mjs';
import {installCityInspection} from './helpers/world-city-inspection.mjs';
const out=process.env.OT_JET_RESULT||'test-results/world-jet-ski-rider';fs.mkdirSync(out,{recursive:true});
const server=await multiplayerServer(),browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const source=fs.readFileSync('games/otthi/app.js','utf8'),end=source.lastIndexOf('})();');
const hook=`
 window.__JET_QA={
  ready:()=>!!world.boats?.get('rio-jet-ski')&&!!world.boats?.get('rio-santos-jet-ski')&&familyWorld.ready,
  approach:id=>{const b=world.boats.get(id);if(!b?.rioBerth)throw Error('Missing native berth '+id);const p=b.rioBerth.step;OTTHOS_TEST_API.teleport(p.x,p.z);updateContext(true);return {id,step:p,moor:b.rioBerth.moor,kind:b.kind};},
  party:()=>familyApplyCommand('party',{controller:'thiago',members:['thiago']},sharedWorldOwnId(),player),
  nativeFrame:()=>{updateFamilyPlayableVisuals();__CITY_QA.renderNative();return OTTHI_JET_SKI_RIDER.diagnostics();},
  aboard:()=>player.boating&&world.boat?.id,
  pose:()=>{const b=world.boat;return {x:b.group.position.x,z:b.group.position.z,heading:b.heading,speed:player.boat.speed};}
 };
`;
const errors=[],report={cases:[],limits:['Real native boats, UI boarding and disembarkation, disposable profile, no production writes. Starting positions are prepared. Software WebGL.']};let page;
try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 await context.route(/^https?:\/\//,r=>new URL(r.request().url()).origin===server.origin?r.continue():r.abort());
 await context.addInitScript(()=>localStorage.setItem('otthos_life_world_roleplay_v700',JSON.stringify({version:705,profile:{name:'QA Jet',nameConfirmed:true,playerId:'jet-rider-qa',coins:8000},avatar:{bodyStyle:'family-thiago'},flags:{accountPromptedV635:true},settings:{quality:'low',sound:false,lastWorldMap:'rio-preto'},guardian:{sessionLimitMinutes:0},familyAdventure:{party:{controller:'thiago',members:['thiago']}}})));
 page=await context.newPage();page.on('pageerror',e=>errors.push(e.stack));page.setDefaultTimeout(60000);
 await installCityInspection(page,{appSource:source.slice(0,end)+hook+source.slice(end),capDuringBoot:true});
 await page.goto(server.origin+'/games/otthi/?map=rio-preto');await page.locator('#playBtn').click();
 await page.waitForFunction(()=>__CITY_QA?.cap(6)&&OTTHOS_TEST_API.getGame().running&&document.getElementById('modal').hidden&&__JET_QA.ready(),null,{timeout:120000});
 assert(await page.evaluate(()=>__JET_QA.party()));
 const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
 for(const id of ['rio-jet-ski','rio-santos-jet-ski']){
  const berth=await page.evaluate(id=>__JET_QA.approach(id),id);
  await page.waitForFunction(id=>OTTHOS_TEST_API.getContext()?.id==='rio-board-'+id,id);
  await page.locator('#actionBtn').tap();await page.waitForFunction(id=>__JET_QA.aboard()===id,id);
  await page.waitForFunction(()=>OTTHI_JET_SKI_RIDER.diagnostics().active);
  const frame=await page.evaluate(()=>__JET_QA.nativeFrame());console.log('JET CONTACTS',id,JSON.stringify(frame));
  assert(frame.visible&&!frame.walkingAvatarVisible&&!frame.duplicateFamily,id);
  assert(dist(frame.pelvis,frame.contacts.pelvis)<.025,id+' pelvis on existing saddle');
  assert(frame.pelvis[2]<.1,id+' pelvis behind handlebar');
  assert(frame.grips?.length===2&&frame.feet?.length===2,id+' original articulated family avatar');
  for(let i=0;i<2;i++){assert(dist(frame.grips[i],frame.contacts.grips[i])<.17,id+' hand '+i+' must reach the grip');assert(dist(frame.feet[i],frame.contacts.feet[i])<.17,id+' foot '+i+' must reach the footboard');}
  await page.screenshot({path:out+'/'+id+'-portrait.png'});
  await page.setViewportSize({width:844,height:390});await page.waitForFunction(()=>OTTHOS_TEST_API.mobileLayout().landscape);
  const landscape=await page.evaluate(()=>__JET_QA.nativeFrame());assert(dist(landscape.pelvis,frame.pelvis)<.025);
  await page.screenshot({path:out+'/'+id+'-landscape.png'});
  await page.locator('#actionBtn').tap();await page.waitForFunction(()=>!__JET_QA.aboard()&&!OTTHI_JET_SKI_RIDER.diagnostics().active);
  assert((await page.evaluate(()=>OTTHI_JET_SKI_RIDER.diagnostics())).walkingAvatarVisible);
  report.cases.push({id,berth,frame,landscape});
  await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>OTTHOS_TEST_API.mobileLayout().portrait);
 }
 assert.deepEqual(errors,[]);report.passed=true;console.log('PASS both existing jet skis: actual saddle, wrists, ankles, no duplicate avatar, rotation and native disembarkation');
}catch(e){report.failure=e.stack;report.errors=errors;report.current=await page?.evaluate(()=>OTTHI_JET_SKI_RIDER.diagnostics()).catch(()=>null);if(page)await page.screenshot({path:out+'/failure.png'}).catch(()=>{});throw e;}finally{fs.writeFileSync(out+'/result.json',JSON.stringify(report,null,2));await browser.close();await server.close();}
