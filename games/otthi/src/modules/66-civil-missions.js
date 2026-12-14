/** One mission director for the present civilian world: local solo and shared co-op. */
// @otthi-module-body
 const civilMissions={ready:false,solo:null,shared:null,seq:0,waiters:new Map(),task:null,starting:false,room:'',snapshotKey:'',authority:'',hudKey:'',lastSave:0,routeKey:'',syncingRoute:false};
 function civilNetUid(){return String(window.OTTHOS_RTDB?.uid||sharedWorldOwnId());}
 function civilSoloUid(){return String(window.OTTHOS_RTDB?.uid||state.account?.accountId||state.profile?.playerId||'local');}
 function civilOnline(){return !!window.OTTHOS_RTDB?.connected?.()&&!!window.OTTHOS_RTDB?.uid&&multiplayerV2Enabled();}
 function ensureCivilMissions(){
  if(civilMissions.ready)return true;if(!civilCommunity.ready||!globalThis.OTCivilMissionCore)return false;
  state.civilWorld={version:1,activeId:'',mode:'solo',difficulty:'normal',solo:{},shared:{},rewardReceipts:{},completedTypes:{},routeEnabled:true,...(state.civilWorld||{})};
  const own=state.civilWorld,room=String(window.OTTHOS_RTDB?.getRoom?.()||'offline');civilMissions.solo=new OTCivilMissionCore.CivilMissionBook(own.solo);civilMissions.shared=new OTCivilMissionCore.CivilMissionBook(own.sharedRoom===room?own.shared:{});civilMissions.shared.data.transit||={clients:{}};civilMissions.shared.data.results||={};civilMissions.room=room;civilMissions.ready=true;
  if(!own.migratedAt){if(state.cooperative)state.cooperative.active=null;if(state.career)state.career.activeJob=null;state.objectives.pinnedChapterId='';activeMission=null;worldCampaign.mission=null;if(state.waypoint&&/chapter-next|campaign-north|coop-/.test(state.waypoint.id))clearWaypoint();own.migratedAt=Date.now();saveState(true);}return true;
 }
 function civilCurrent(){if(!civilMissions.ready)return null;const c=state.civilWorld,book=c.mode==='coop'?civilMissions.shared:civilMissions.solo,r=book.data.records[c.activeId];return r?{book,r,uid:r.mode==='solo'?civilSoloUid():civilNetUid()}:null;}
 function civilMemberOnline(uid){if(uid===civilNetUid())return civilOnline();const p=remotePresence.get(uid);return !!p&&airNow()-Number(p.updatedAt||0)<35000;}
 function civilTeamReady(r){return r.mode==='solo'||civilOnline()&&Object.keys(r.members).length===2&&Object.keys(r.members).every(civilMemberOnline);}
 function civilActor(uid){if(uid===civilNetUid()||uid===civilSoloUid())return{...player,...(otGames.active?otGames.body:{}),air:otGames.active?otGames.mode:'',onGround:otGames.active?otGames.onGround:player.grounded,vehicle:player.vehicle,boating:player.boating};const p=remotePresence.get(uid);if(!p)return null;const a=p.familyRide?.kind==='aircraft'?p.familyRide:null;return{...p,...(a||{}),air:a?.mode||'',onGround:a?.onGround??true,vehicle:!!p.vehicle,boating:!!p.boating};}
 function civilSubject(id,uid=civilSoloUid()){const p=civilCommunity.targets.get(id);if(!p)return null;if(id==='crossing-neighbor'){const n=civilEscortNpc(uid);if(n)return{...p,x:n.group.position.x,z:n.group.position.z};}return p;}
 function civilValidateTask(book,id,uid,phase,subject){
  const p=book.progress(id,uid),target=civilSubject(subject,uid),actor=civilActor(uid);if(!p||!target||!actor||!civilTeamReady(p.record)||phase!==p.record.phase||!p.step?.targets.includes(subject))return false;
  if(Math.hypot(Number(actor.x)-target.x,Number(actor.z)-target.z)>target.radius+.8)return false;
  if(p.step.vehicle){if(actor.air!==p.step.vehicle||Number(actor.y)-groundHeightAt(actor.x,actor.z)<Number(target.minAltitude||10))return false;}
  else if(actor.air||actor.vehicle||actor.boating||uid===civilNetUid()&&civilCommunity.ride)return false;
  return [actor.x,actor.y,actor.z].every(Number.isFinite);
 }
 function civilHandle(book,uid,command,payload){
  const now=airNow(),p=payload||{};let ok=false,data=null;
  if(command==='create'){if(p.mode==='coop'&&!civilOnline()||Object.values(book.data.records).some(r=>r.members[uid]&&['lobby','active'].includes(r.status)))return{ok:false};civilPruneRecords(book);const r=book.create(p.id,p.type,uid,p.mode,p.difficulty,now);ok=!!r;data=r&&{id:r.id};}
  else if(command==='join')ok=!Object.values(book.data.records).some(r=>r.id!==p.id&&r.members[uid]&&['lobby','active'].includes(r.status))&&book.join(p.id,uid,now);
  else if(command==='ready')ok=book.ready(p.id,uid,p.ready);
  else if(command==='start'){const r=book.data.records[p.id];ok=!!r&&civilTeamReady(r)&&book.start(p.id,uid);}
  else if(command==='leave')ok=book.leave(p.id,uid);
  else if(command==='begin'){if(civilValidateTask(book,p.id,uid,p.phase,p.subject))ok=book.begin(p.id,uid,p.phase,p.subject,now);}
  else if(command==='finish'){if(civilValidateTask(book,p.id,uid,p.phase,p.subject)&&(p.subject!=='crossing-neighbor'||civilEscortArrived(uid)))ok=book.finish(p.id,uid,p.phase,p.subject,now);}
  else if(command==='cancel-task'){book.cancelTask(p.id,uid);ok=true;}
  else if(command==='cable-claim'){
   const actor=civilActor(uid),from=CIVIL_CABLE[p.from],cabin=Number(p.cabin),timing=civilCableTiming(cabin),count=Math.max(1,Math.min(4,Number(p.count)||1)),transit=book.data.transit||(book.data.transit={clients:{}});transit.clients||={};
   if(actor&&from&&[0,1].includes(cabin)&&timing.docked===p.from&&timing.wait>1&&!actor.vehicle&&!actor.air&&!actor.boating&&Math.hypot(actor.x-from.x,actor.z-from.z)<12&&!transit.clients[uid]){
    const occupied=new Set();for(const r of Object.values(transit.clients))if(r.cabin===cabin)for(let i=0;i<r.count;i++)occupied.add(r.startSeat+i);
    for(let start=0;start+count<=8;start++)if(Array.from({length:count},(_,i)=>start+i).every(i=>!occupied.has(i))){transit.clients[uid]={uid,cabin,from:p.from,to:p.from==='base'?'top':'base',startSeat:start,count,at:now,questId:String(p.questId||'')};ok=true;data=transit.clients[uid];book.data.revision++;break;}
   }
  }else if(command==='cable-leave'){
   const transit=book.data.transit,r=transit?.clients?.[uid];if(r&&civilCableTiming(r.cabin).docked){const arrived=civilCableTiming(r.cabin).docked===r.to&&now-r.at>20000;if(arrived&&r.questId&&!r.questId.startsWith('solo-'))book.ride(r.questId,uid,r.from==='base'?'cable-up':'cable-down',now);delete transit.clients[uid];book.data.revision++;ok=true;}
  }
  return{ok,data};
 }
 async function civilCommand(command,payload={}){
  if(!ensureCivilMissions())return false;const current=civilCurrent(),cable=command.startsWith('cable-'),solo=!cable&&(command==='create'?payload.mode==='solo':current?.r.mode==='solo');
  if(solo){const result=civilHandle(civilMissions.solo,civilSoloUid(),command,payload);civilPersist();updateCivilHUD();return result.ok;}
  if(!civilOnline()&&!cable){toast('Conecte sua conta para jogar em equipe. A opção individual continua disponível.','warn',3200);return false;}
  if(!civilOnline()||sharedWorldIsAuthority()){const result=civilHandle(civilMissions.shared,civilNetUid(),command,payload);civilPersist();sharedWorldRuntime.captureAt=0;return result.ok;}
  const nonce=civilNetUid()+'-'+Date.now()+'-'+(++civilMissions.seq);
  return new Promise(resolve=>{const timer=setTimeout(()=>{civilMissions.waiters.delete(nonce);resolve(false);},8500);civilMissions.waiters.set(nonce,{resolve,timer});window.OTTHOS_RTDB.sendEventV2('civil-world',{command,payload,nonce}).then(result=>{if(!result?.ok){clearTimeout(timer);civilMissions.waiters.delete(nonce);resolve(false);}}).catch(()=>{clearTimeout(timer);civilMissions.waiters.delete(nonce);resolve(false);});});
 }
 window.addEventListener('otthi:event-v2',event=>{
  const e=event.detail||{},p=e.payload||{},uid=String(e.actorUid||'');if(e.kind!=='civil-world'||!ensureCivilMissions()||!sharedWorldIsAuthority()||!civilMemberOnline(uid)||typeof p.nonce!=='string'||p.nonce.length>200)return;
  const results=civilMissions.shared.data.results;if(results[p.nonce])return;const result=civilHandle(civilMissions.shared,uid,String(p.command||''),p.payload);results[p.nonce]={uid,ok:result.ok,at:airNow()};const keys=Object.keys(results);for(const key of keys.slice(0,-60))delete results[key];civilMissions.shared.data.revision++;sharedWorldRuntime.captureAt=0;civilPersist();
 });
 function civilApplyShared(){
  if(!civilOnline())return;const snapshot=multiplayerV2WorldSnapshot(),q=snapshot?.q,authority=sharedWorldAuthorityId(),changed=authority!==civilMissions.authority;civilMissions.authority=authority;
  if(q?.v===1&&q.records&&q.transit&&( !sharedWorldIsAuthority()||changed&&snapshot.authorityUid!==civilNetUid())){
   const key=[snapshot.authorityUid,snapshot.epoch,snapshot.seq,q.revision].join(':');if(key!==civilMissions.snapshotKey){const records=Object.values(q.records),valid=records.length<=60&&records.every(r=>r&&OTCivilMissionCore.definitions[r.type]&&['coop','solo'].includes(r.mode)&&typeof r.members==='object'&&Object.keys(r.members).length<=2&&Number.isInteger(r.phase)&&r.phase>=0&&r.phase<=8);if(valid){civilMissions.shared.data=JSON.parse(JSON.stringify(q));civilMissions.snapshotKey=key;}}
  }
  for(const[nonce,w]of civilMissions.waiters){const result=civilMissions.shared.data.results?.[nonce];if(result?.uid===civilNetUid()){clearTimeout(w.timer);civilMissions.waiters.delete(nonce);w.resolve(!!result.ok);}}
 }
 function civilRebindSolo(){const own=civilSoloUid();for(const r of Object.values(civilMissions.solo.data.records)){if(r.mode!=='solo'||r.members[own]||Object.keys(r.members).length!==1)continue;const previous=Object.keys(r.members)[0];r.members={[own]:r.members[previous]};r.host=own;for(const key of Object.keys(r.counts))if(key.endsWith(':'+previous)){r.counts[key.slice(0,-previous.length)+own]=r.counts[key];delete r.counts[key];}const tokens={};for(const[key,value]of Object.entries(r.tokens)){const k=key.replace(':'+previous+':',':'+own+':');tokens[k]={...value,uid:value.uid===previous?own:value.uid};}r.tokens=tokens;if(r.rides[previous]){r.rides[own]=r.rides[previous];delete r.rides[previous];}r.pending={};}}
 function civilPersist(){if(!civilMissions.ready)return;state.civilWorld.solo=civilMissions.solo.data;state.civilWorld.shared=civilMissions.shared.data;state.civilWorld.sharedRoom=civilMissions.room;saveState();}
 function civilAvailableTarget(current=civilCurrent()){
  if(!current)return null;const p=current.book.progress(current.r.id,current.uid);if(!p?.step||p.count>=p.quota)return null;
  if(p.step.requiresRide&&!p.record.rides[current.uid]?.[p.step.requiresRide]){const station=p.step.requiresRide==='cable-up'?'base':'top';return{id:'civil-cable-boarding',label:'Embarcar na '+CIVIL_CABLE[station].label,name:'Teleférico · embarque',...CIVIL_CABLE[station],x:CIVIL_CABLE[station].x+3.2,z:CIVIL_CABLE[station].z+3.4,boarding:true};}
  for(const id of p.step.targets){const token=`${p.record.phase}:${p.step.sharedSubjects?'team':current.uid}:${id}`;if(!p.record.tokens[token]){const target=civilSubject(id,current.uid);if(target&&Number.isFinite(target.x)&&Number.isFinite(target.z))return target;}}return null;
 }
 // The photo follows the balloon's real body, including any unvisited nearby
 // panorama. GPS may keep its suggested order without hiding another valid stop.
 function civilNearbyFlightTarget(current=civilCurrent()){
  const p=current&&current.book.progress(current.r.id,current.uid);if(!p?.step?.vehicle||!otGames.active||otGames.mode!==p.step.vehicle||p.count>=p.quota)return null;
  const actor=civilActor(current.uid);if(!actor)return null;
  let target=null,distance=Infinity;
  for(const id of p.step.targets){if(!current.book.eligible(current.r.id,current.uid,current.r.phase,id))continue;const point=civilSubject(id,current.uid);if(!point)continue;const d=Math.hypot(actor.x-point.x,actor.z-point.z);if(d<distance){target=point;distance=d;}}
  return target;
 }
 function civilSyncTaskButton(current=civilCurrent()){
  let button=document.getElementById('civil-mission-task');if(!button){button=document.createElement('button');button.id='civil-mission-task';button.type='button';button.className='btn primary';}
  // Aircraft controls live above #game, whose children are intentionally hidden
  // while piloting. Move this same action into that active layer and back.
  const host=otGames.active&&otGames.ui?otGames.ui:document.getElementById('game');if(button.parentNode!==host)host.append(button);
  const p=current&&current.book.progress(current.r.id,current.uid),flying=!!(otGames.active&&p?.step?.vehicle===otGames.mode),target=flying?civilNearbyFlightTarget(current):civilAvailableTarget(current),focus=otGamesFocus(),near=!!target&&Math.hypot(focus.x-target.x,focus.z-target.z)<(target.radius||3.4)+.5;
  button.hidden=!current||current.r.status!=='active'||!near||!!target?.boarding||!!currentHouse||!!civilCommunity.ride||otGames.active&&!flying||!flying&&!!civilMissions.task;
  const valid=flying&&target&&civilValidateTask(current.book,current.r.id,current.uid,current.r.phase,target.id),task=civilMissions.task;
  button.disabled=!!civilMissions.starting||!!task||flying&&!valid;
  const taskText=flying?task?.air?task.finishing?'Confirmando foto…':'Registrando · '+Math.min(99,Math.floor((airNow()-task.started)/task.duration*100))+'%':civilMissions.starting?'Preparando foto…':!civilTeamReady(current.r)?'Aguardando a dupla':!valid?'Suba · mínimo '+Number(target?.minAltitude||10)+' m':'📷 Tirar foto':p?.step?.action||'AÇÃO';
  if(button.textContent!==taskText)button.textContent=taskText;
  const taskTitle=flying?'Permaneça sobre o panorama enquanto a foto é registrada. Atalho: F.':'';if(button.title!==taskTitle)button.title=taskTitle;if(flying){if(button.getAttribute('aria-keyshortcuts')!=='F')button.setAttribute('aria-keyshortcuts','F');}else if(button.hasAttribute('aria-keyshortcuts'))button.removeAttribute('aria-keyshortcuts');
  button.onclick=()=>civilTaskAt(target?.id);return button;
 }
 function civilTriggerFlightPhoto(){
  if(!otGames.active||otGames.mode!=='balloon'||paused||!running||!els.modal.hidden)return false;
  const button=civilSyncTaskButton();if(button.hidden||button.disabled)return false;button.click();return true;
 }
 window.addEventListener('keydown',event=>{
  if(!otGames.active||otGames.mode!=='balloon'||event.code!=='KeyF'||event.target.closest?.('input,select,textarea,[contenteditable="true"]'))return;
  event.preventDefault();event.stopImmediatePropagation();if(!event.repeat)civilTriggerFlightPhoto();
 },true);
 const civilFlightHudBefore=otGamesUpdateHUD;otGamesUpdateHUD=function(...args){
  const result=civilFlightHudBefore(...args),current=civilCurrent(),p=current&&current.book.progress(current.r.id,current.uid);
  if(otGames.active&&otGames.mode==='balloon'&&current?.r.status==='active'&&p?.definition){
   const message=otGames.ui?.querySelector('.ot-games-mission');if(message)message.textContent=!civilTeamReady(current.r)?'Aguardando a dupla reconectar. Progresso preservado.':p.count>=p.quota?'Sua parte foi registrada. Aguardando a dupla.':p.step?.vehicle?'📷 '+p.step.title+' · '+p.count+'/'+p.quota+' · F ou Tirar foto no panorama':p.step?.title||p.definition.title;
  }return result;
 };
 function civilAuditCatalog(definitions,difficulties,resolve,legacy){
  return Object.entries(definitions).map(([id,d])=>({id,title:d.title,description:d.description,reward:d.reward,offered:id!=='rio-avenidas'||legacy,coop:!d.soloOnly,steps:d.steps.map(step=>{
   const targets=[...new Set(step.targets||[])].map(id=>{const p=resolve(id);return{id,registered:!!p&&Number.isFinite(p.x)&&Number.isFinite(p.z),x:Number.isFinite(p?.x)?p.x:null,z:Number.isFinite(p?.z)?p.z:null};});
   const available=targets.filter(t=>t.registered).length,quotas=Object.fromEntries(Object.keys(difficulties).map(k=>[k,typeof step.quota==='number'?step.quota:step.quota?.[k]??0])),issues=[];
   if(!step.title||!step.action)issues.push('Instrução ou ação ausente');
   if(targets.some(t=>!t.registered))issues.push('Alvo ausente ou sem coordenadas');
   for(const [k,q] of Object.entries(quotas)){if(!Number.isInteger(q)||q<1||q>available)issues.push('Cota individual inviável: '+k);if(!d.soloOnly&&step.sharedSubjects&&q*2>available)issues.push('Cota da dupla inviável: '+k);}
   return{id:step.id,title:step.title,action:step.action,vehicle:step.vehicle||null,ride:step.requiresRide||null,quotas,targets,issues};
  })}));
 }
 function civilMissionAudit(){
  if(!civilMissions.ready)return{ready:false,missions:[]};
  const p=civilAvailableTarget();
  return{ready:true,missions:civilAuditCatalog(OTCivilMissionCore.definitions,OTCivilMissionCore.difficulties,id=>civilSubject(id),legacyRegionalLayout),target:p?{id:p.id,x:p.x,z:p.z,radius:p.radius||3.4,boarding:!!p.boarding,label:p.label||p.name||p.id}:null};
 }
 function civilMissionLocation(){const p=civilAvailableTarget();return p?{...p,id:'civil-objective',name:p.label||p.name,label:p.label||p.name,navX:p.x,navZ:p.z,icon:p.icon||'🤝',group:'Missão atual',description:civilCurrent()?.book.progress(civilCurrent().r.id,civilCurrent().uid)?.step?.title||''}:null;}
 function civilRoute(force=false){const c=civilCurrent(),p=civilMissionLocation(),key=c?.r.id+':'+c?.r.phase+':'+p?.label+':'+Math.round(p?.x||0)+','+Math.round(p?.z||0);if(!p||!state.civilWorld.routeEnabled)return;if(force||key!==civilMissions.routeKey){civilMissions.routeKey=key;civilMissions.syncingRoute=true;setWaypoint('civil-objective');civilMissions.syncingRoute=false;}}
 const civilClearWaypointBefore=clearWaypoint;clearWaypoint=function(...args){if(!civilMissions.syncingRoute&&state.civilWorld&&state.waypoint?.id==='civil-objective')state.civilWorld.routeEnabled=false;return civilClearWaypointBefore(...args);};
 const civilLocationsBefore=worldExploreLocations;worldExploreLocations=function(){const p=civilMissionLocation();return[...civilLocationsBefore(),...(p?[p]:[])];};
 function updateCivilHUD(){
  if(!civilMissions.ready)return;const c=civilCurrent(),p=c&&c.book.progress(c.r.id,c.uid),def=p?.definition,step=p?.step;
  const chapter=c?c.r.mode==='coop'?'MISSÃO COOPERATIVA':'MISSÃO INDIVIDUAL':'VIVER E EXPLORAR',title=def?def.icon+' '+def.title:'Nosso Mundo OT';
  if(els.missionChapter.textContent!==chapter)els.missionChapter.textContent=chapter;if(els.missionTitle.textContent!==title)els.missionTitle.textContent=title;
  const stepText=!c?'Escolha uma aventura, visite os vizinhos ou explore o mapa.':c.r.status==='lobby'?'Aguardando a dupla ficar pronta.':c.r.status==='completed'?'Aventura concluída. Toque para escolher a próxima.':!civilTeamReady(c.r)?'Aguardando o outro jogador reconectar. Progresso preservado.':step?p.count>=p.quota?'Sua parte está concluída. Aguardando seu parceiro.':step.title+' · você '+p.count+'/'+p.quota:'Missão encerrada.';
  if(els.missionStep.textContent!==stepText)els.missionStep.textContent=stepText;
  const width=(c?c.r.status==='completed'?100:Math.round((c.r.phase+(p.quota?Math.min(1,p.count/p.quota):0))/(def?.steps.length||1)*100):0)+'%';if(els.missionFill.style.width!==width)els.missionFill.style.width=width;
  if(els.missionCard.title!=='Missões individuais e cooperativas')els.missionCard.title='Missões individuais e cooperativas';const label=title+'. '+stepText;if(els.missionCard.getAttribute('aria-label')!==label)els.missionCard.setAttribute('aria-label',label);
 }
 async function civilCreateMission(type,mode){
  if(!ensureCivilMissions())return;const old=civilCurrent();if(old&&['active','lobby'].includes(old.r.status)){toast('Conclua ou encerre a missão atual antes de escolher outra.','warn');return;}
  const difficulty=state.civilWorld.difficulty,id=(mode==='solo'?'solo-':'coop-')+crypto.randomUUID();if(!await civilCommand('create',{id,type,mode,difficulty}))return;
  Object.assign(state.civilWorld,{activeId:id,mode,routeEnabled:true});civilMissions.routeKey='';civilPersist();closeModal();updateCivilHUD();if(mode==='coop')openCivilMissionDetails();else civilRoute(true);
 }
 function openCivilMissions(tab='solo'){
  if(!ensureCivilMissions()){toast('O mundo está preparando os locais das missões. Aguarde um instante.','info');return;}
  tab=tab==='coop'?'coop':'solo';const definitions=OTCivilMissionCore.definitions,current=civilCurrent(),lobbies=Object.values(civilMissions.shared.data.records).filter(r=>r.mode==='coop'&&r.status==='lobby'&&Object.keys(r.members).length<2&&!r.members[civilNetUid()]);
  openModal('Aventuras do nosso mundo',`<div class="civil-mission-tabs"><button class="btn ${tab==='solo'?'primary':''}" data-civil-tab="solo">INDIVIDUAIS</button><button class="btn ${tab==='coop'?'primary':''}" data-civil-tab="coop">COOPERATIVAS</button></div><p>${tab==='solo'?'Jogue no seu ritmo. Cada etapa acontece no mundo.':'Dupla online: os dois jogadores executam seus objetivos. Uma desconexão pausa a equipe.'}</p><label class="field"><span>Dificuldade</span><select data-civil-difficulty>${Object.entries(OTCivilMissionCore.difficulties).map(([id,d])=>`<option value="${id}" ${state.civilWorld.difficulty===id?'selected':''}>${d.label}</option>`).join('')}</select></label>${current&&['active','lobby'].includes(current.r.status)?'<button class="btn primary" data-civil-current>CONTINUAR MISSÃO ATUAL</button>':''}${tab==='coop'?`<section><h3>Duplas aguardando</h3>${lobbies.map(r=>`<button class="choice" data-civil-join="${r.id}"><b>${definitions[r.type].icon} ${definitions[r.type].title}</b><span>1/2 jogadores · entrar na equipe</span></button>`).join('')||'<p>Nenhuma dupla aguardando nesta sala. Crie uma abaixo.</p>'}</section>`:''}<div class="choice-grid civil-mission-cards">${Object.entries(definitions).filter(([id,d])=>(tab==='solo'||!d.soloOnly)&&(id!=='rio-avenidas'||legacyRegionalLayout)).map(([id,d])=>`<button class="choice" data-civil-create="${id}" data-civil-mode="${tab}"><b>${d.icon} ${d.title}</b><span>${d.region} · ${d.steps.length} etapas</span><small>${d.description}</small><em>${tab==='coop'?'CRIAR DUPLA ONLINE':'JOGAR INDIVIDUAL'}</em></button>`).join('')}</div>`,root=>{
   root.querySelectorAll('[data-civil-tab]').forEach(b=>b.onclick=()=>openCivilMissions(b.dataset.civilTab));root.querySelector('[data-civil-difficulty]').onchange=e=>{state.civilWorld.difficulty=e.target.value;civilPersist();};root.querySelectorAll('[data-civil-create]').forEach(b=>b.onclick=()=>civilCreateMission(b.dataset.civilCreate,b.dataset.civilMode));root.querySelector('[data-civil-current]')?.addEventListener('click',openCivilMissionDetails);root.querySelectorAll('[data-civil-join]').forEach(b=>b.onclick=async()=>{if(await civilCommand('join',{id:b.dataset.civilJoin})){state.civilWorld.activeId=b.dataset.civilJoin;state.civilWorld.mode='coop';state.civilWorld.routeEnabled=true;civilPersist();openCivilMissionDetails();}});
  });
 }
 function openCivilMissionDetails(){
  const c=civilCurrent();if(!c)return openCivilMissions();const p=c.book.progress(c.r.id,c.uid),r=c.r,d=p.definition;
  openModal(d.icon+' '+d.title,`<p>${d.description}</p><ol class="civil-step-list">${d.steps.map((s,i)=>`<li class="${i<r.phase?'done':i===r.phase?'current':''}"><b>${i<r.phase?'✓':i+1}</b><span>${s.title}</span></li>`).join('')}</ol><p>${r.status==='lobby'?'Cada jogador deve marcar que está pronto.':r.status==='completed'?'Concluída. Escolha uma nova aventura quando quiser.':r.mode==='coop'?'As etapas só avançam quando os dois jogadores cumprirem sua parte.':'Use o GPS e o botão AÇÃO perto dos objetivos.'}</p>${r.mode==='coop'?`<div class="civil-team">${Object.entries(r.members).map(([uid,m],i)=>`<span>${uid===civilNetUid()?'Você':'Participante '+(i+1)} · ${r.status==='lobby'?m.ready?'Pronto':'Aguardando':(r.counts[r.phase+':'+uid]||0)+'/'+p.quota}</span>`).join('')}</div>`:''}<div class="modal-actions">${r.status==='lobby'?`<button class="btn good" data-civil-ready>${r.members[civilNetUid()]?.ready?'DESMARCAR PRONTO':'ESTOU PRONTO'}</button>${r.host===civilNetUid()?'<button class="btn primary" data-civil-start>INICIAR COM A DUPLA</button>':''}`:r.status==='active'?'<button class="btn primary" data-civil-gps>LOCALIZAR OBJETIVO</button>':''}<button class="btn" data-civil-close>CONTINUAR NO MUNDO</button>${r.status==='active'||r.status==='lobby'?'<button class="btn" data-civil-leave>ENCERRAR MISSÃO</button>':'<button class="btn good" data-civil-new>NOVA AVENTURA</button>'}</div>`,root=>{
   root.querySelector('[data-civil-close]').onclick=closeModal;root.querySelector('[data-civil-ready]')?.addEventListener('click',async()=>{await civilCommand('ready',{id:r.id,ready:!r.members[civilNetUid()]?.ready});openCivilMissionDetails();});root.querySelector('[data-civil-start]')?.addEventListener('click',async()=>{if(await civilCommand('start',{id:r.id})){closeModal();civilRoute(true);}else toast('A dupla precisa estar conectada e os dois devem marcar ESTOU PRONTO.','warn',3200);});root.querySelector('[data-civil-gps]')?.addEventListener('click',()=>{state.civilWorld.routeEnabled=true;civilMissions.routeKey='';closeModal();civilRoute(true);});root.querySelector('[data-civil-new]')?.addEventListener('click',()=>{state.civilWorld.activeId='';civilPersist();openCivilMissions();});root.querySelector('[data-civil-leave]')?.addEventListener('click',async()=>{if(await confirmModal('Encerrar a aventura?','O progresso das outras aventuras e seus veículos serão preservados. A missão atual será encerrada para a equipe.','Encerrar','Continuar')){await civilCommand('leave',{id:r.id});state.civilWorld.activeId='';civilPersist();closeModal();}});
  });
 }
 function openCivilWorldHub(){
  if(!running)return;openModal('OT GAMES · nosso mundo',worldExploreDirectoryHtml()+'<div class="modal-actions"><button class="btn primary" data-civil-missions>MISSÕES INDIVIDUAIS E COOP</button><button class="btn" data-civil-family>FAMÍLIA</button><button class="btn" data-civil-map>MAPA E GPS</button></div>',root=>{worldExploreBindDirectory(root);root.querySelector('[data-civil-missions]').onclick=()=>openCivilMissions();root.querySelector('[data-civil-family]').onclick=()=>{closeModal();window.OTTHI_FAMILY.open();};root.querySelector('[data-civil-map]').onclick=()=>{closeModal();openMap();};});
 }
 async function civilTaskAt(subject){
  if(!ensureCivilMissions())return;const c=civilCurrent(),target=civilSubject(subject,c?.uid);if(!c||c.r.status!=='active'){openCivilMissions();return;}const p=c.book.progress(c.r.id,c.uid);if(!p.step?.targets.includes(subject)){toast('Este lugar faz parte de outra etapa. Abra a missão para ver o objetivo atual.','info',2600);return;}if(!civilValidateTask(c.book,c.r.id,c.uid,c.r.phase,subject)){toast(p.step.vehicle?'Aproxime-se do ponto voando de balão, acima das árvores.':'Aproxime-se a pé do objetivo e aguarde sua dupla, se estiver online.','warn',3200);return;}if(civilMissions.starting||civilMissions.task||characterActivities.session)return;
  const data={id:c.r.id,phase:c.r.phase,subject};let accepted=false;civilMissions.starting=true;try{accepted=await civilCommand('begin',data);}finally{civilMissions.starting=false;}if(!accepted){toast('Este objetivo já foi usado ou aguarda outra etapa da equipe.','info');return;}const active=civilCurrent();if(!active||active.r.id!==data.id||active.r.phase!==data.phase||!civilValidateTask(active.book,data.id,active.uid,data.phase,subject)){civilCommand('cancel-task',data).catch(()=>{});return;}closeModal();const duration=OTCivilMissionCore.difficulties[c.r.difficulty].holdMs+180;
  if(otGames.active){civilMissions.task={...data,air:true,started:airNow(),duration};return;}
  const kind=c.r.type==='rio-avenidas'?'rio-landmark':subject.startsWith('fire-training')?'civil-hose':subject.startsWith('crossing-cone')?'civil-cone':subject==='crossing-neighbor'?'civil-escort':subject.startsWith('beach-litter')?'civil-pickup':'civil-deliver',point=kind==='civil-escort'?{x:309,z:46}:{x:player.x,z:player.z},pose={x:point.x,y:groundHeightAt(point.x,point.z),z:point.z,yaw:Math.atan2(target.x-player.x,target.z-player.z)};
  // Do not acknowledge the animation before the mission authority confirms it.
  const started=beginCharacterActivity(kind,{target:point,pose,commit:()=>{
    const task=civilMissions.task;
    if(task?.id===data.id&&task.phase===data.phase&&task.subject===data.subject){
      task.animationDone=true;task.activityKind=kind;
      // When the authoritative hold has already elapsed, confirm immediately.
      // Otherwise updateCivilMissions will confirm after that clock catches up.
      if(airNow()-task.started>=task.duration)civilConfirmFinishedTask(task);
    }
    return false;
  }});
  if(started){characterActivities.session.duration=Math.max(duration/1000,kind==='civil-escort'?1.8:0);civilMissions.task={...data,air:false,started:airNow(),duration};}else civilCommand('cancel-task',data);
 }
 function civilConfirmFinishedTask(t){
  if(t.finishing||civilMissions.task!==t)return;
  t.finishing=true;
  civilCommand('finish',t).then(async ok=>{
    if(!ok){
      const current=civilCurrent();
      if(current?.r.id===t.id&&current.r.phase===t.phase)await civilCommand('cancel-task',t);
      toast(t.air?'A foto não foi confirmada. Tente novamente no panorama.':'A etapa não foi confirmada. Tente novamente; o progresso anterior está salvo.','warn',2600);
    }else{
      if(!t.air){characterActivities.completed=(characterActivities.completed||0)+1;characterActivities.lastAction=t.activityKind;}
      toast(t.air?'📷 Paisagem registrada!':'Ação concluída.','good',1400);
    }
  }).catch(()=>{
    const current=civilCurrent();
    if(current?.r.id===t.id&&current.r.phase===t.phase)civilCommand('cancel-task',t).catch(()=>{});
    toast('Não foi possível confirmar a etapa. Tente novamente.','warn',2600);
  }).finally(()=>{if(civilMissions.task===t)civilMissions.task=null;});
 }
 function updateCivilMissions(){
  if(!ensureCivilMissions())return;civilCheckRoom();civilApplyShared();civilPruneTransit();civilRebindSolo();const shared=civilMissions.shared.data,own=civilNetUid(),claim=shared.transit?.clients?.[own];
  if(claim&&!civilCommunity.ride){civilCommunity.ride={...claim};civilCommunity.waiting=null;clearMovementInputs();}
  const c=civilCurrent(),p=c&&c.book.progress(c.r.id,c.uid);if(c&&c.r.status==='completed'&&!state.civilWorld.rewardReceipts[c.r.id]){state.civilWorld.rewardReceipts[c.r.id]=Date.now();state.civilWorld.completedTypes[c.r.type]=(state.civilWorld.completedTypes[c.r.type]||0)+1;const amount=p.definition.reward+(c.r.difficulty==='hard'?50:0);addCoins(amount);addXP(50);awardMedal(p.definition.title);civilPersist();toast('Aventura concluída! +'+amount+' moedas.','good',4000);}
  if(civilMissions.task){
    const t=civilMissions.task;
    if(!t.finishing){
      const same=!!c&&c.r.id===t.id&&c.r.phase===t.phase;
      const valid=same&&civilTeamReady(c.r)&&civilValidateTask(c.book,t.id,c.uid,t.phase,t.subject);
      if(!valid||!t.air&&!t.animationDone&&!characterActivities.session){
        if(same)civilCommand('cancel-task',t).catch(()=>{});
        if(characterActivities.session?.kind.startsWith('civil-'))stopCharacterActivity();
        civilMissions.task=null;
      }else if((t.air||t.animationDone)&&airNow()-t.started>=t.duration){
        civilConfirmFinishedTask(t);
      }
    }
  }
  for(const[id,mesh]of civilCommunity.props)if(id.startsWith('beach-litter-'))mesh.visible=!(c?.r.type==='beach'&&c.r.tokens['1:team:'+id]);
  civilSyncTaskButton(c);
  updateCivilHUD();if(c?.r.status==='active')civilRoute();
  if(airNow()-civilMissions.lastSave>8000){civilMissions.lastSave=airNow();civilPersist();}
 }
 const civilCaptureBefore=sharedWorldCaptureScene;sharedWorldCaptureScene=function(...args){const s=civilCaptureBefore(...args);if(civilMissions.ready)s.q=civilMissions.shared.data;return s;};
 const civilRideBefore=familyRideForOwner;familyRideForOwner=function(uid){const r=civilMissions.shared?.data.transit?.clients?.[uid];if(r){const p=civilCablePoint(civilCableTiming(r.cabin).t,r.cabin?1.3:-1.3);return{...p,kind:'cable',mode:'cable',id:'cable-'+r.cabin,hostUid:uid,seatStart:r.startSeat,pitch:0,roll:0};}return civilRideBefore(uid);};
 const civilSeatsBefore=familyCarrySeats;familyCarrySeats=function(ride,members,controller,owner){if(ride.kind!=='cable')return civilSeatsBefore(ride,members,controller,owner);const seats={};[controller,...members.filter(id=>id!==controller)].forEach((id,i)=>{const n=ride.seatStart+i;seats[id]={x:n<4?-1:1,y:.57,z:-1.25+(n%4)*.82};});return seats;};
 const civilFamilyCarryBefore=updateFamilyCarry;updateFamilyCarry=function(){civilFamilyCarryBefore();if(familyCarry.ride?.kind==='cable')for(const id of familyCarry.ride.members){const a=familyWorld.actors[id];if(a?.ridePose)a.ridePose.scale=.72;}};
 // Retire the former chapter/operations director, not the family's saved progress.
 openJobCenter=openCivilMissions;startJob=function(){openCivilMissions();return false;};updateCareerMissions=()=>{};
 evaluateMissions=function(){activeMission=null;if(civilMissions.ready)updateCivilHUD();};updateMissionHUD=updateCivilHUD;chapterNextDestination=()=>null;openObjectivesPanel=openCivilMissions;openCoopMissionCenter=()=>openCivilMissions('coop');updateCoopMissions=()=>{};coopMissionMapLocations=()=>[];activeCoopMission=()=>null;activeCoopRecord=()=>null;campaignOpen=openCivilWorldHub;
 Object.assign(window.OTTHI_COOP,{open:()=>openCivilMissions('coop'),active:()=>null,templates:()=>OTCivilMissionCore.definitions});window.OTTHI_CAMPAIGN.open=openCivilWorldHub;window.OT_GAMES.open=openCivilWorldHub;if(window.OTTHI_DESTINATIONS)window.OTTHI_DESTINATIONS.open=openCivilWorldHub;Object.assign(window.OTTHOS_TEST_API,{openJobCenter:openCivilMissions,openObjectivesPanel:openCivilMissions});
 Object.assign(CHARACTER_ACTIVITIES,{'civil-pickup':['Recolhendo para reciclagem',2],'civil-deliver':['Conversando e entregando',2],'civil-hose':['Usando a mangueira',2],'civil-cone':['Posicionando cone',2],'civil-escort':['Acompanhando a travessia',2]});
 window.OT_CIVIL_MISSIONS={open:openCivilMissions,details:openCivilMissionDetails,audit:civilMissionAudit,diagnostics:()=>({ready:civilMissions.ready,current:civilCurrent()?JSON.parse(JSON.stringify(civilCurrent().r)):null,solo:civilMissions.solo?.snapshot(),shared:civilMissions.shared?.snapshot(),task:civilMissions.task,team:civilCurrent()?civilTeamReady(civilCurrent().r):true,routeEnabled:state.civilWorld?.routeEnabled,definitions:OTCivilMissionCore.definitions})};

 const civilMergeBefore=mergeCloudProgress;mergeCloudProgress=function(remote){const result=civilMergeBefore(remote);if(result&&civilMissions.ready){civilMissions.solo=new OTCivilMissionCore.CivilMissionBook(state.civilWorld.solo);civilRebindSolo();}return result;};
