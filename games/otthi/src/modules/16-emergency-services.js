/**
 * OTTHI World Edu V643 — módulo-fonte
 * Arquivo: 16-emergency-services.js
 * Escopo: Bombeiros, incêndios, polícia, ambulância, segurança e incidentes
 * Linhas de origem V642: 2723-2864
 *
 * Este arquivo é compilado em app.js por tools/build_project.py.
 * Não deve ser carregado diretamente por index.html.
 */
// @otthi-module-body
  function decorateCityServices(){
    const fire=world.fireStation,police=world.policeStation,west=world.policeStations?.find(x=>x.id==='police-west');
    if(fire){for(const x of [-2.35,0,2.35]){premiumBox(1.9,2.35,.12,materials.cityGlass,fire.x+x,1.42,fire.z+3.56,fire.front);for(let y=.45;y<2.5;y+=.48)premiumBox(1.75,.06,.14,0xf4f5f2,fire.x+x,y,fire.z+3.62,fire.front);}premiumBox(7.2,.36,.24,materials.emergencyMetal,fire.x,3.02,fire.z+3.66,fire.front);const badge=new THREE.Mesh(new THREE.PlaneGeometry(1.05,1.05),new THREE.MeshStandardMaterial({map:iconTexture('🚒','#ffffff','#c83232'),transparent:true,side:THREE.DoubleSide}));badge.position.set(fire.x,3.85,fire.z+3.75);fire.front.add(badge);for(const z of [-26,-10]){premiumCylinder(.17,1.35,0xf2c23c,91.5,.68,z,worldGroup,10);premiumBox(.5,.18,.5,0xe8483f,91.5,1.45,z);}}
    for(const station of [police,west].filter(Boolean)){premiumBox(6.4,.28,.2,0x245da8,station.x,2.95,station.z+3.65,station.front);const badge=new THREE.Mesh(new THREE.PlaneGeometry(.9,.9),new THREE.MeshStandardMaterial({map:iconTexture('★','#ffffff','#245da8'),transparent:true,side:THREE.DoubleSide}));badge.position.set(station.x,3.7,station.z+3.72);station.front.add(badge);premiumBox(2.6,.1,1.1,materials.cityGlass,station.x,2.38,station.z+3.86,station.front);}
    for(const p of [[65,-45],[65,-75],[-55,12],[-55,32],[68,38]]){premiumBox(.18,2.2,.18,0x2e3c4f,p[0],1.1,p[1]);premiumBox(.62,.62,.18,0x111827,p[0],2.08,p[1]);premiumBox(.16,.16,.08,0x46d66c,p[0],2.22,p[1]+.1);premiumBox(.16,.16,.08,0xf0c33c,p[0],2.05,p[1]+.1);premiumBox(.16,.16,.08,0xe74b4b,p[0],1.88,p[1]+.1);}
  }

  const FIRE_SITES=[
    {id:'market',name:'Alarme controlado no Mercadinho',x:-22,z:-11,navX:-22,navZ:-9},
    {id:'school',name:'Treinamento na Escola Vila do Sol',x:-68,z:-11,navX:-55,navZ:-9},
    {id:'workshop',name:'Simulação segura na Oficina',x:22,z:-11,navX:22,navZ:-9},
    {id:'farm',name:'Fogueira fora de controle na Fazenda',x:96,z:28,navX:91,navZ:38},
    {id:'castle',name:'Tocha do Castelo acesa demais',x:100,z:42.5,navX:100,navZ:38}
  ];
  const SERVICE_JOB_KIND=Object.freeze({police:'police',firefighter:'firefighter',paramedic:'paramedic'});
  const SERVICE_DEPOTS=Object.freeze({
    police:[{x:65,z:-18,heading:Math.PI},{x:-55,z:22,heading:0}],
    firefighter:[{x:65,z:-28,heading:0},{x:65,z:-36,heading:0}],
    paramedic:[{x:65,z:-44,heading:0},{x:65,z:-52,heading:0}]
  });
  const TRAINING_INCIDENT_SITES=Object.freeze([{x:8,z:0},{x:-28,z:0},{x:68,z:24},{x:0,z:-42}]);
  function trafficIncidentWorkshopProtected(x,z){const wp=worldLayoutPoint('workshop',{x:22,z:-18});return Math.hypot(Number(x)-wp.x,Number(z)-wp.z)<18.5;}
  function clearWorkshopTrafficChoke(a,b){if(!a||!b)return false;separateIncidentActors(a,b);const now=performance.now();for(const actor of[a,b]){const ref=actor?.ref;if(!ref)continue;ref.incidentLocked=false;ref.incidentUntil=now+1200;ref.trafficHoldUntil=now+900;if(Number.isFinite(Number(ref.currentSpeed)))ref.currentSpeed=Math.max(0,Math.min(Number(actor.speed||ref.currentSpeed||0),2.2));}world.nextTrafficIncidentAt=Math.max(Number(world.nextTrafficIncidentAt||0),now+5500);return true;}
  function serviceKindForJob(jobOrId){const id=typeof jobOrId==='string'?jobOrId:jobOrId?.id;return SERVICE_JOB_KIND[id]||'';}
  function serviceVehiclePools(kind=''){if(kind==='police')return world.policeCars||[];if(kind==='firefighter')return world.fireTrucks||[];if(kind==='paramedic')return world.ambulances||[];return[...(world.policeCars||[]),...(world.fireTrucks||[]),...(world.ambulances||[])];}
  function serviceVehicleById(id=''){return serviceVehiclePools().find(vehicle=>vehicle.id===id)||null;}
  function currentServiceMissionJob(){if(typeof inRioMap==='function'&&inRioMap())return rioMapSave().career?.activeJob||null;return state.career?.activeJob||(typeof activeCoopServiceJob==='function'?activeCoopServiceJob():null);}
  function serviceVehicleAvailable(vehicle,job=null,autonomous=false){
    if(!vehicle?.group||vehicle.occupied||vehicle.incidentTargetId||vehicle.targetFireId)return false;
    if(!autonomous&&vehicle.group.visible===false)return false;
    const token=job?.instanceId||currentServiceMissionJob()?.instanceId||'';
    return !vehicle.missionReservedFor||vehicle.missionReservedFor===token;
  }
  function serviceVehicleAppearance(kind){if(kind==='police')return{chassis:0x26384e,primary:0xf4f7fb,primaryDark:0x183d70,secondary:0x215ea8,glass:0x13253a};if(kind==='firefighter')return{chassis:0x263746,primary:0xc93431,primaryDark:0x982622,secondary:0xf2d84d,glass:0x183448};return{chassis:0x263746,primary:0xf6f8fa,primaryDark:0xd83e42,secondary:0xe34848,glass:0x164055};}
  function safeServiceDepot(kind,index=0){
    if(typeof inRioMap==='function'&&inRioMap())return rioServiceDepot(kind);
    const list=SERVICE_DEPOTS[kind]||SERVICE_DEPOTS.police,base=list[index%list.length]||list[0],projection=nearestRoadProjection(base),point=projection?.point||base,heading=Number(base.heading||0),roads=(typeof WORLD_MAP_ROADS!=='undefined'?WORLD_MAP_ROADS:[]).filter(r=>Math.abs(point.x-r.x)<=r.w/2&&Math.abs(point.z-r.z)<=r.d/2),road=roads.sort((a,b)=>Math.min(a.w,a.d)-Math.min(b.w,b.d))[0],half=road?Math.min(road.w,road.d)/2:4.5,offset=kind==='police'?1.35:Math.max(3.8,half-.45),fx=Math.sin(heading),fz=Math.cos(heading);
    let fallback={x:point.x-fz*offset,z:point.z+fx*offset,heading};
    for(const side of[1,-1])for(const along of[0,8,-8,16,-16]){const candidate={x:point.x-fz*offset*side+fx*along,z:point.z+fx*offset*side+fz*along,heading:side===1?heading:heading+Math.PI};if(!pointOnRoad(candidate.x,candidate.z,.05))continue;const body=incidentResponderBody({serviceType:kind},candidate.x,candidate.z,candidate.heading);if([[-body.w,-body.l],[body.w,-body.l],[-body.w,body.l],[body.w,body.l]].some(([lx,lz])=>!v704RoadAt(candidate.x+fz*lx+fx*lz,candidate.z-fx*lx+fz*lz,.05,true)))continue;world.trafficSnapshot=null;
      if(trafficActorList().some(a=>trafficBodiesOverlap(body,trafficBody(a),.25)))continue;
      if(typeof nearbyWorldColliders==='function'&&nearbyWorldColliders(candidate.x,candidate.z,3).some(c=>!c.disabled&&trafficBodiesOverlap(body,{x:c.x,z:c.z,w:c.w/2,l:c.d/2,s:0,c:1},.10)))continue;
      return candidate;
    }return fallback;
  }
  function registerServiceVehicle(vehicle,kind,index=0){
    vehicle.kind=kind;vehicle.serviceType=kind;vehicle.label=kind==='police'?'Viatura da Polícia':kind==='firefighter'?'Caminhão dos Bombeiros':'Ambulância de Resgate';vehicle.appearance=serviceVehicleAppearance(kind);vehicle.occupied=false;vehicle.missionReservedFor='';vehicle.radius=kind==='firefighter'?2.45:kind==='paramedic'?2.05:1.75;vehicle.home=safeServiceDepot(kind,index);if(kind==='police'&&vehicle.route?.length){vehicle.route=buildTrafficRoute([vehicle.home,...vehicle.route],true);vehicle.routeIndex=1;}vehicle.group.position.set(vehicle.home.x,.02,vehicle.home.z);vehicle.group.rotation.y=vehicle.home.heading||0;vehicle.group.userData.serviceVehicleId=vehicle.id;vehicle.group.userData.roadPath=vehicle.patrol||vehicle.route||[];
    registerInteractable({id:`service-vehicle-${vehicle.id}`,type:'serviceVehicle',icon:kind==='police'?'🚓':kind==='firefighter'?'🚒':'🚑',label:`Entrar: ${vehicle.label}`,radius:kind==='firefighter'?3.5:3.0,priority:238,getPos:()=>({x:vehicle.group.position.x,z:vehicle.group.position.z}),available:()=>serviceVehicleAvailable(vehicle,currentServiceMissionJob()),action:()=>enterServiceVehicle(vehicle)});return vehicle;
  }
  function enterServiceVehicle(vehicle){
    const job=currentServiceMissionJob(),required=serviceKindForJob(job),kind=String(vehicle?.serviceType||'');if(required&&required!==kind){toast(`Esta missão exige ${required==='police'?'uma viatura':required==='firefighter'?'um caminhão dos bombeiros':'uma ambulância'}.`,'warn',2400);return false;}if(job?.serviceVehicleId&&job.serviceVehicleId!==vehicle?.id){const assigned=serviceMissionVehicle(job);toast(`Use ${assigned?.label||'o veículo indicado'} marcado no GPS para esta missão.`,'warn',2500);return false;}if(!serviceVehicleAvailable(vehicle,job)){toast('Este veículo está atendendo outra ocorrência.','warn');return false;}return enterVehicle(vehicle);
  }
  function serviceMissionVehicle(job=currentServiceMissionJob()){return job?.serviceVehicleId?serviceVehicleById(job.serviceVehicleId):null;}
  function serviceVehicleMapLocation(job=currentServiceMissionJob()){const vehicle=serviceMissionVehicle(job),kind=serviceKindForJob(job);if(!vehicle||job?.serviceVehicleBoarded)return null;const icon=kind==='police'?'🚓':kind==='firefighter'?'🚒':'🚑',x=Number(vehicle.group?.position?.x||vehicle.home?.x||0),z=Number(vehicle.group?.position?.z||vehicle.home?.z||0);return{id:`service-${vehicle.id}`,name:`${vehicle.label} da missão`,icon,group:'Missão ativa',x,z,navX:x,navZ:z,missionTarget:true,description:`Este é o ${vehicle.label.toLowerCase()} reservado exclusivamente para a missão atual.`,actions:['Vista o uniforme','Siga a rota azul','Chegue perto e use AÇÃO para entrar']};}
  function reserveMissionServiceVehicle(job=currentServiceMissionJob(),options={}){
    const kind=serviceKindForJob(job);if(!job||!kind)return null;let vehicle=serviceMissionVehicle(job);if(!vehicle||(!serviceVehicleAvailable(vehicle,job)&&activeVehicleRef!==vehicle))vehicle=serviceVehiclePools(kind).find(v=>serviceVehicleAvailable(v,job));if(!vehicle){toast('Todos os veículos desta equipe estão em atendimento. Aguarde a liberação.','warn',2600);return null;}vehicle.missionReservedFor=job.instanceId;job.serviceVehicleId=vehicle.id;job.serviceVehicleKind=kind;job.serviceVehicleBoarded=!!job.serviceVehicleBoarded;job.serviceVehicleArrived=!!job.serviceVehicleArrived;if(options.waypoint!==false&&!job.serviceVehicleBoarded){state.waypoint={id:`service-${vehicle.id}`,name:vehicle.label,x:vehicle.group.position.x,z:vehicle.group.position.z,navX:vehicle.group.position.x,navZ:vehicle.group.position.z,arrived:false};world.routePath=buildRoutePoints(player,state.waypoint);updateWaypointMarker();updateNavigation(0,true);setMissionState(job,MISSION_STATES.PREPARING,'board-service-vehicle');}return vehicle;
  }
  function releaseMissionServiceVehicle(job){const vehicle=serviceMissionVehicle(job);if(vehicle&&vehicle.missionReservedFor===job?.instanceId)vehicle.missionReservedFor='';if(job){job.serviceVehicleId='';job.serviceVehicleKind='';}}
  function isDrivingServiceVehicle(kind){return!!(player.vehicle&&!player.car.passengerOf&&String(player.car.kind||'')===kind);}
  function onServiceVehicleBoarded(vehicle){const job=currentServiceMissionJob(),kind=String(vehicle?.serviceType||'');if(!job||serviceKindForJob(job)!==kind)return;job.serviceVehicleId=vehicle.id;job.serviceVehicleBoarded=true;job.serviceVehicleArrived=false;if(job.cooperative){if(typeof onCoopServiceVehicleBoarded==='function')onCoopServiceVehicleBoarded(vehicle,job);}else{setMissionState(job,MISSION_STATES.TRAVELLING,'service-vehicle-boarded');focusActiveJob();}saveState(true);}
  function onServiceVehicleExited(vehicle){const job=currentServiceMissionJob();if(!job||job.serviceVehicleId!==vehicle?.id)return;job.lastVehicleExitAt=Date.now();saveState();}
  function returnServiceVehicleHome(vehicle,dt){
    if(!vehicle?.home||vehicle.occupied)return;
    // Parked service vehicles used to calculate a complete world route, then
    // clear that route on every traffic tick. Check arrival before pathfinding.
    let distance=Math.hypot(vehicle.group.position.x-vehicle.home.x,vehicle.group.position.z-vehicle.home.z);
    if(distance>=.8)distance=moveServiceVehicle(vehicle,vehicle.home,dt);
    if(distance<.8){vehicle.group.position.set(vehicle.home.x,.02,vehicle.home.z);if(Number.isFinite(vehicle.home.heading))vehicle.group.rotation.y=vehicle.home.heading;vehicle.currentSpeed=0;vehicle.serviceRoute=[];vehicle.serviceRouteIndex=0;(vehicle.group.userData??={}).roadPath=[{x:vehicle.home.x,z:vehicle.home.z}];}
  }
  function createFireIncidentSite(site){
    const group=new THREE.Group();group.position.set(site.x,0,site.z);group.visible=false;worldGroup.add(group);const flames=[];
    for(let i=0;i<6;i++){const flame=new THREE.Mesh(new THREE.ConeGeometry(.32+i%2*.1,.8+i%3*.18,7),renderMat(i%2?0xffcf3d:0xff5b35,{emissive:i%2?0xff8a00:0xc31b08,emissiveIntensity:1.5,roughness:.18}));flame.position.set((i%3-1)*.38,.45+Math.floor(i/3)*.2,(i<3?-.22:.22));group.add(flame);flames.push(flame);}const smoke=[];for(let i=0;i<4;i++){const puff=new THREE.Mesh(new THREE.DodecahedronGeometry(.32+i*.07,0),mat(0x66717d,{transparent:true,opacity:.34,roughness:1}));puff.position.set((i%2?-.18:.18),1.2+i*.35,0);group.add(puff);smoke.push(puff);}const fire={...site,group,flames,smoke,active:false,startedAt:0,playerHelping:false,truckHelping:false};world.fires.push(fire);registerInteractable({id:`fire-${site.id}`,type:'fire',icon:'🧯',label:`Ajudar: ${site.name}`,radius:4.2,priority:245,available:()=>fire.active,getPos:()=>({x:site.x,z:site.z}),action:()=>helpExtinguishFire(fire)});return fire;
  }
  function createFireTruck(id,copy=0){
    const g=new THREE.Group(),red=materials.emergencyMetal||renderMat(0xd63832,{roughness:.38,metalness:.25}),white=renderMat(0xf5f6f4,{roughness:.42}),glass=materials.cityGlass||renderMat(0x8ddcff,{transparent:true,opacity:.5});
    premiumBox(2.35,.48,4.7,0x263746,0,.4,0,g);premiumBox(2.25,1.2,2.55,red,0,1.1,-.75,g);premiumBox(2.18,1.42,1.75,white,0,1.2,1.45,g);premiumBox(1.8,.72,.08,glass,0,1.65,2.34,g);premiumBox(2.08,.18,4.35,white,0,2.02,-.15,g);
    for(const z of [-1.7,-.75,.2])premiumBox(1.85,.12,.12,0xe8edf0,0,1.45,z,g);premiumCylinder(.58,.95,0xcfd8df,0,1.22,-.2,g,16);premiumBox(.22,.22,3.75,0xe8edf0,0,2.35,-.15,g);for(let z=-1.7;z<=1.4;z+=.52)premiumBox(1.25,.08,.08,0xe8edf0,0,2.36,z,g);
    const lightA=premiumBox(.58,.18,.32,renderMat(0xff3a42,{emissive:0xb80011,emissiveIntensity:1.2}),-.34,2.28,1.45,g),lightB=premiumBox(.58,.18,.32,renderMat(0x42bfff,{emissive:0x087db4,emissiveIntensity:1.2}),.34,2.28,1.45,g);const wheels=[];for(const p of [[-1.1,.38,-1.45],[1.1,.38,-1.45],[-1.1,.38,1.45],[1.1,.38,1.45]]){const wheel=premiumCylinder(.46,.28,0x111722,p[0],p[1],p[2],g,14);wheel.rotation.z=Math.PI/2;wheels.push(wheel);}worldGroup.add(g);const truck={id,group:g,wheels,lightA,lightB,speed:8.8,currentSpeed:0,targetFireId:'',route:[],routeIndex:0,arrivedAt:0,incidentTargetId:'',responseRoute:[],responseIndex:0};world.fireTrucks.push(truck);return registerServiceVehicle(truck,'firefighter',copy);
  }
  function createFireServiceWorld(){FIRE_SITES.forEach(createFireIncidentSite);createFireTruck('fire-01',0);createFireTruck('fire-02',1);world.nextFireAt=performance.now()+90000+Math.random()*90000;}
  function activateFireIncident(siteId='',forced=false){if(world.fires.some(f=>f.active))return world.fires.find(f=>f.active);const available=world.fires.filter(f=>!f.active),fire=available.find(f=>f.id===siteId)||available[Math.floor(Math.random()*available.length)];if(!fire)return null;fire.active=true;fire.group.visible=true;fire.startedAt=performance.now();fire.playerHelping=false;fire.truckHelping=false;fire.coopIntensity=1;state.cityServices.emergencyCalls=(state.cityServices.emergencyCalls||0)+1;state.cityServices.lastFireAt=Date.now();world.nextFireAt=performance.now()+(forced?90000:180000+Math.random()*120000);toast(`🚨 Chamado dos bombeiros: ${fire.name}`,'warn',2600);saveState();return fire;}
  function ensureActiveFire(force=false){return world.fires.find(f=>f.active)||(force?activateFireIncident('',true):null);}
  function helpExtinguishFire(fire){if(!fire?.active){toast('A ocorrência já foi resolvida.','good');return;}const job=state.career?.activeJob;if(job?.id==='firefighter'&&!job.serviceVehicleBoarded){toast('Primeiro vista o uniforme e leve o caminhão dos bombeiros até a ocorrência.','warn',2600);return;}if(job?.id==='firefighter'&&!job.serviceVehicleArrived){toast('A missão só libera a mangueira depois que o caminhão chegar à ocorrência.','warn',2600);return;}if(player.vehicle){toast('Estacione o caminhão, saia e use AÇÃO junto à área segura.','warn',2200);return;}if(Math.hypot(player.x-fire.x,player.z-fire.z)>5){toast('Chegue mais perto da área segura demarcada.','warn');return;}if(job?.id==='firefighter'){job.sceneTaskCompleted=true;setMissionState(job,MISSION_STATES.ACTION_REQUIRED,'hose-active');}fire.playerHelping=true;player.sitUntil=performance.now()+2400;toast('Mangueira ativada. Mantenha distância segura!','good',1800);for(let i=0;i<8;i++)setTimeout(()=>spawnDust(lerp(player.x,fire.x,(i+1)/9),lerp(player.z,fire.z,(i+1)/9),0x70dcff),i*90);setTimeout(()=>{if(fire.active)extinguishFireIncident(fire,true);},2300);}
  function spawnFireTruckWaterJet(target){
    const heading=Number(player.car.heading||0),start=new THREE.Vector3(player.x+Math.sin(heading)*1.65,1.72,player.z+Math.cos(heading)*1.65),end=new THREE.Vector3(Number(target.x),.62,Number(target.z)),group=new THREE.Group(),material=new THREE.MeshStandardMaterial({color:0x79ddff,emissive:0x1f8fb9,emissiveIntensity:.35,transparent:true,opacity:.78,roughness:.18});
    worldGroup.add(group);let previous=start;for(let i=1;i<=8;i++){const t=i/8,next=start.clone().lerp(end,t);next.y+=Math.sin(Math.PI*t)*.72;const dx=next.x-previous.x,dy=next.y-previous.y,dz=next.z-previous.z,len=Math.hypot(dx,dy,dz),mesh=new THREE.Mesh(sharedCylinderGeometry(.075,len,8),material);mesh.position.copy(previous).add(next).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(dx,dy,dz).normalize());mesh.castShadow=false;mesh.receiveShadow=false;group.add(mesh);previous=next;}
    setTimeout(()=>{group.parent?.remove(group);material.dispose?.();},520);return group;
  }
  function usePlayerFireTruckWaterCannon(){
    if(!isDrivingServiceVehicle('firefighter'))return false;const heading=Number(player.car.heading||0),forward={x:Math.sin(heading),z:Math.cos(heading)},active=(world.fires||[]).filter(fire=>fire.active).map(fire=>{const dx=fire.x-player.x,dz=fire.z-player.z,distance=Math.hypot(dx,dz),ahead=(dx*forward.x+dz*forward.z)/Math.max(.01,distance);return{fire,distance,ahead};}).filter(item=>item.distance<=17&&item.ahead>.24).sort((a,b)=>a.distance-b.distance)[0],target=active?{x:active.fire.x,z:active.fire.z}:{x:player.x+forward.x*11,z:player.z+forward.z*11};
    spawnFireTruckWaterJet(target);beep(330,130,'sine');vibrate(22);
    if(!active){toast('Canhão de água ativo. Aponte a frente do caminhão para o foco do incêndio.','good',1700);return true;}const fire=active.fire;fire.playerHelping=true;
    if(fire.coopMissionId&&window.OTTHI_COOP?.applyFireWater){window.OTTHI_COOP.applyFireWater(fire,.25);return true;}
    fire.coopIntensity=clamp(Number(fire.coopIntensity??1)-.28,0,1);toast(`Jato no foco • ${Math.round((1-fire.coopIntensity)*100)}% controlado.`,'good',1300);if(fire.coopIntensity<=.08){const job=state.career?.activeJob;if(job?.id==='firefighter'){job.serviceVehicleArrived=true;job.sceneTaskCompleted=true;}setTimeout(()=>{if(fire.active)extinguishFireIncident(fire,true);},500);}return true;
  }
  function extinguishFireIncident(fire,byPlayer=false){if(!fire?.active)return;fire.active=false;fire.group.visible=false;fire.playerHelping=false;fire.truckHelping=false;state.cityServices.firesExtinguished=(state.cityServices.firesExtinguished||0)+1;if(byPlayer)state.stats.firesHelped=(state.stats.firesHelped||0)+1;for(const truck of world.fireTrucks)if(truck.targetFireId===fire.id){truck.targetFireId='';truck.serviceRoute=[];truck.serviceRouteIndex=0;truck.arrivedAt=0;}if(state.career.activeJob?.id==='firefighter'){state.career.activeJob.completed=true;completeActiveJob();}if(state.waypoint?.id===`fire-${fire.id}`){state.waypoint=null;updateWaypointMarker();updateNavigation(0,true);}addXP(byPlayer?65:20);toast(byPlayer?'Emergência resolvida em equipe!':'Os bombeiros controlaram a ocorrência.','good',2400);saveState(true);}
  function serviceVehicleRoute(vehicle,target){const key=Number(target.x)+':'+Number(target.z);if(vehicle.serviceRouteTarget!==key||!vehicle.serviceRoute?.length||vehicle.serviceRouteIndex>=vehicle.serviceRoute.length){vehicle.serviceRouteTarget=key;vehicle.serviceRoute=buildRoutePoints({x:vehicle.group.position.x,z:vehicle.group.position.z},target);vehicle.serviceRouteIndex=1;vehicle.group.userData.roadPath=vehicle.serviceRoute;vehicle.group.userData.roadPathClosed=false;vehicle.group.userData.trafficCorridor=1.05;}return vehicle.serviceRoute;}
  function moveServiceVehicle(vehicle,target,dt){if(performance.now()<Number(vehicle.trafficHoldUntil||0)){vehicle.currentSpeed=0;return Math.hypot(vehicle.group.position.x-target.x,vehicle.group.position.z-target.z);}const route=serviceVehicleRoute(vehicle,target),point=route[vehicle.serviceRouteIndex];if(!point)return Math.hypot(vehicle.group.position.x-target.x,vehicle.group.position.z-target.z);const dx=point.x-vehicle.group.position.x,dz=point.z-vehicle.group.position.z,d=Math.hypot(dx,dz);if(d<.45){vehicle.serviceRouteIndex++;if(vehicle.serviceRouteIndex>=route.length)return Math.hypot(vehicle.group.position.x-target.x,vehicle.group.position.z-target.z);return moveServiceVehicle(vehicle,target,dt);}const heading=Math.atan2(dx,dz),factor=trafficSpeedFactor(vehicle,heading,8.5),targetSpeed=vehicle.speed*factor;vehicle.currentSpeed=factor<.035?0:lerp(Number(vehicle.currentSpeed||0),targetSpeed,Math.min(1,dt*4.8));const move=Math.min(d,vehicle.currentSpeed*dt),previous={x:vehicle.group.position.x,z:vehicle.group.position.z};if(move>.0001){vehicle.group.position.x+=dx/d*move;vehicle.group.position.z+=dz/d*move;snapTrafficToRoad(vehicle.group,previous);vehicle.group.rotation.y=lerpAngle(vehicle.group.rotation.y,heading,Math.min(1,dt*6));for(const wheel of vehicle.wheels)wheel.rotation.x-=move*2.1;}return Math.hypot(vehicle.group.position.x-target.x,vehicle.group.position.z-target.z);}

  function updateFireService(dt){
    const now=performance.now();if(!world.fires.length)return;if(!world.fires.some(f=>f.active)&&now>world.nextFireAt&&!currentHouse&&!world.activeIncident)activateFireIncident();
    for(const fire of world.fires){if(!fire.active)continue;const intensity=clamp(Number(fire.coopIntensity??1),.08,1);fire.flames.forEach((flame,i)=>{flame.scale.y=(.82+Math.sin(now*.008+i)*.22)*intensity;flame.scale.x=.55+intensity*.45;flame.scale.z=.55+intensity*.45;flame.rotation.y+=dt*(.7+i*.08);});fire.smoke.forEach((puff,i)=>{puff.position.y=1.25+i*.35+Math.sin(now*.002+i)*.14;puff.material.opacity=.12+intensity*.22;puff.rotation.y+=dt*.35;});}
    const active=world.fires.find(f=>f.active);
    // One crew attends a building fire. The remaining truck can respond to a
    // road incident while that work is in progress.
    if(active&&!active.coopMissionId&&!world.fireTrucks.some(truck=>!truck.occupied&&truck.targetFireId===active.id)){
      const candidates=world.fireTrucks.filter(truck=>!truck.missionReservedFor&&serviceVehicleAvailable(truck,null,true));
      candidates.sort((a,b)=>Math.hypot(a.group.position.x-active.navX,a.group.position.z-active.navZ)-
        Math.hypot(b.group.position.x-active.navX,b.group.position.z-active.navZ));
      const truck=candidates[0];
      if(truck){truck.targetFireId=active.id;truck.serviceRoute=[];truck.serviceRouteIndex=0;truck.arrivedAt=0;}
    }
    for(const truck of world.fireTrucks){
      const fireResponding=!!(truck.targetFireId||truck.incidentTargetId);truck.lightA.visible=fireResponding&&Math.floor(now/230)%2===0;truck.lightB.visible=fireResponding&&!truck.lightA.visible;if(truck.occupied)continue;if(truck.incidentTargetId)continue;
      if(truck.targetFireId){const fire=world.fires.find(f=>f.id===truck.targetFireId&&f.active);if(!fire){truck.targetFireId='';truck.serviceRoute=[];continue;}const distance=moveServiceVehicle(truck,{x:fire.navX,z:fire.navZ},dt);if(distance<5.5){if(!truck.arrivedAt)truck.arrivedAt=now;fire.truckHelping=true;truck.sprayAcc=(truck.sprayAcc||0)+dt;if(truck.sprayAcc>.1){truck.sprayAcc=0;spawnDust(lerp(truck.group.position.x,fire.x,.7),lerp(truck.group.position.z,fire.z,.7),0x69d8ff);}if(now-truck.arrivedAt>5200&&state.career.activeJob?.id!=='firefighter'&&!fire.coopMissionId)extinguishFireIncident(fire,false);}}
      else returnServiceVehicleHome(truck,dt);
    }
  }

  function createPoliceCar(id,route,routeIndex=0){
    route=buildTrafficRoute(route,true);
    const g=new THREE.Group(),white=renderMat(0xf4f7fb,{roughness:.38,metalness:.16}),blue=renderMat(0x215ea8,{roughness:.34,metalness:.25}),dark=renderMat(0x13253a,{roughness:.14,metalness:.35,transparent:true,opacity:.78});
    premiumBox(2.0,.4,3.0,0x26384e,0,.32,0,g);premiumBox(1.9,.5,1.65,white,0,.66,.46,g);premiumBox(1.58,.48,1.1,blue,0,.86,-.42,g);premiumBox(1.38,.32,.88,dark,0,1.02,-.36,g);
    premiumBox(2.02,.34,.24,blue,0,.56,.88,g);premiumBox(2.02,.34,.24,blue,0,.56,-.88,g);premiumBox(.12,.36,1.7,blue,-.96,.58,0,g);premiumBox(.12,.36,1.7,blue,.96,.58,0,g);
    const roadsideDoorPivot=new THREE.Group();roadsideDoorPivot.position.set(1.015,.79,.66);g.add(roadsideDoorPivot);const roadsideDoor=premiumBox(.065,.62,.84,white,0,0,-.42,roadsideDoorPivot);premiumBox(.072,.12,.84,blue,.004,-.08,-.42,roadsideDoorPivot);
    const lightBar=new THREE.Group();lightBar.position.set(0,1.36,-.2);g.add(lightBar);const red=premiumBox(.62,.18,.34,mat(0xe9404a,{emissive:0xb10e22,emissiveIntensity:.9}),-.34,0,0,lightBar),cyan=premiumBox(.62,.18,.34,mat(0x35bfff,{emissive:0x087db4,emissiveIntensity:.9}),.34,0,0,lightBar);
    const sign=new THREE.Mesh(new THREE.PlaneGeometry(.72,.72),new THREE.MeshStandardMaterial({map:iconTexture('★','#ffffff','#215ea8'),transparent:true,side:THREE.DoubleSide}));sign.position.set(1.02,.72,.2);sign.rotation.y=Math.PI/2;g.add(sign);
    const wheels=[];for(const p of [[-.94,.28,-.88],[.94,.28,-.88],[-.94,.28,.88],[.94,.28,.88]]){const wheel=premiumCylinder(.36,.25,0x10151d,p[0],p[1],p[2],g,14);wheel.rotation.z=Math.PI/2;wheels.push(wheel);}
    g.traverse(o=>{if(o.isMesh)addVoxelOutline(o,0x132238,.22);});const car={id,group:g,route,routeIndex:route.length?(routeIndex+1)%route.length:0,speed:8.1,currentSpeed:0,wheels,red,cyan,roadsideDoorPivot,roadsideDoor,roadsideDoorOpen:0,npcTarget:'',npcChaseUntil:0,incidentTargetId:'',responseRoute:[],responseIndex:0};worldGroup.add(g);world.policeCars.push(car);return registerServiceVehicle(car,'police',world.policeCars.length-1);
  }
  function createAmbulance(id='ambulance-1'){
    const g=new THREE.Group(),white=renderMat(0xf6f8fa,{roughness:.4,metalness:.12}),red=renderMat(0xe34848,{roughness:.36,metalness:.2}),glass=materials.cityGlass||renderMat(0x85d9f2,{transparent:true,opacity:.62});
    premiumBox(2.2,.46,3.7,0x263746,0,.38,0,g);premiumBox(2.08,1.38,2.45,white,0,1.14,-.35,g);premiumBox(2.0,1.12,1.1,white,0,1.0,1.45,g);premiumBox(1.65,.58,.08,glass,0,1.46,2.03,g);premiumBox(2.12,.22,.22,red,0,1.2,-1.55,g);premiumBox(.22,1.0,.08,red,0,1.32,-1.67,g);premiumBox(1.0,.22,.08,red,0,1.32,-1.67,g);
    const lightA=premiumBox(.55,.16,.3,renderMat(0xff3a42,{emissive:0xb80011,emissiveIntensity:1}),-.3,2.02,.65,g),lightB=premiumBox(.55,.16,.3,renderMat(0x42bfff,{emissive:0x087db4,emissiveIntensity:1}),.3,2.02,.65,g),wheels=[];
    for(const q of [[-1.0,.38,-1.15],[1.0,.38,-1.15],[-1.0,.38,1.15],[1.0,.38,1.15]]){const wheel=premiumCylinder(.43,.26,0x111722,q[0],q[1],q[2],g,14);wheel.rotation.z=Math.PI/2;wheels.push(wheel);}
    worldGroup.add(g);const ambulance={id,group:g,wheels,lightA,lightB,speed:9,currentSpeed:0,incidentTargetId:'',responseRoute:[],responseIndex:0};world.ambulances.push(ambulance);return registerServiceVehicle(ambulance,'paramedic',world.ambulances.length-1);
  }
  function createPoliceSystem(){
    createPoliceCar('patrol-1',[{x:68,z:-12},{x:68,z:0},{x:100,z:0},{x:0,z:0},{x:-100,z:0},{x:0,z:0},{x:68,z:0}],0);
    createPoliceCar('patrol-2',[{x:55,z:0},{x:55,z:88},{x:55,z:0},{x:0,z:0},{x:0,z:-94},{x:0,z:0}],2);
    createAmbulance('ambulance-1');createAmbulance('ambulance-2');
  }
  function movePoliceToward(car,target,dt,speed=car.speed){
    if(performance.now()<Number(car.trafficHoldUntil||0)){car.currentSpeed=0;return Math.hypot(car.group.position.x-target.x,car.group.position.z-target.z);}
    const dx=target.x-car.group.position.x,dz=target.z-car.group.position.z,d=Math.hypot(dx,dz);if(d<.08)return d;const heading=Math.atan2(dx,dz),factor=trafficSpeedFactor(car,heading,8),targetSpeed=speed*factor;car.currentSpeed=lerp(Number(car.currentSpeed||0),targetSpeed,Math.min(1,dt*4));const move=Math.min(d,car.currentSpeed*dt),previous={x:car.group.position.x,z:car.group.position.z};if(move>.0001){car.group.position.x+=dx/d*move;car.group.position.z+=dz/d*move;snapTrafficToRoad(car.group,previous);car.group.rotation.y=lerpAngle(car.group.rotation.y,heading,Math.min(1,dt*6));for(const wheel of car.wheels)wheel.rotation.x-=move*2.8;}return d;
  }
  function updatePolicePatrol(car,dt){
    car.group.userData.roadPath=car.route;car.group.userData.roadPathClosed=true;const target=car.route[car.routeIndex],distance=movePoliceToward(car,target,dt);if(distance<.28)car.routeIndex=(car.routeIndex+1)%car.route.length;
  }
  function updateSafetyPanel(message=''){
    if(!els.safetyPanel)return;els.safetyPanel.hidden=!message;if(els.safetyStatus)els.safetyStatus.textContent=message;
  }
  function startPoliceAlert(car,options={}){
    if(world.policeAlert||!car||!player.vehicle||player.car.passengerOf)return false;const now=performance.now(),tollEvasion=options.reason==='toll-evasion';
    if(!tollEvasion&&Date.now()-Number(state.safety.lastIncident||0)<5000)return false;
    state.safety.incidents=(state.safety.incidents||0)+1;state.safety.lastIncident=Date.now();world.policeAlert={carId:car.id,startedAt:now,slowSince:0,phase:'pursuit',phaseAt:now,officer:null,reason:options.reason||'safety',tollId:options.tollId||'',tollName:options.tollName||'',tollCost:Number(options.tollCost||0),fine:Number(options.fine||0)};car.npcTarget='';car.pursuitRoute=[];car.pursuitIndex=0;car.pursuitRefreshAt=0;saveState(true);updateSafetyPanel(tollEvasion?'Evasão de pedágio • reduza e encoste':'Encoste com calma • solte o acelerador');toast(tollEvasion?'🚓 Pedágio não pago: a patrulha iniciou a perseguição. Reduza e encoste.':'Patrulha de segurança: encoste com calma.','warn',tollEvasion?3200:2200);return true;
  }
  function startTollEvasionPursuit(toll){const cars=(world.policeCars||[]).filter(car=>!car.occupied&&!car.incidentTargetId&&!car.missionReservedFor&&car.group?.visible!==false).sort((a,b)=>Math.hypot(a.group.position.x-player.x,a.group.position.z-player.z)-Math.hypot(b.group.position.x-player.x,b.group.position.z-player.z)),car=cars[0]||(world.policeCars||[]).find(item=>!item.occupied&&!item.incidentTargetId);if(!car){toast('Infração registrada. A patrulha está ocupada e fará a abordagem assim que possível.','warn',2800);return false;}return startPoliceAlert(car,{reason:'toll-evasion',tollId:toll?.id||'',tollName:toll?.name||'Praça OTTOVIAS',tollCost:Number(toll?.cost||5),fine:Math.max(20,Number(toll?.cost||5)*4)});}
  function movePolicePursuit(car,target,dt,speed=12.8){const now=performance.now(),moved=Math.hypot(Number(car.pursuitTargetX??999)-target.x,Number(car.pursuitTargetZ??999)-target.z);if(!car.pursuitRoute?.length||car.pursuitIndex>=car.pursuitRoute.length||now>Number(car.pursuitRefreshAt||0)||moved>7){car.pursuitRoute=buildRoutePoints({x:car.group.position.x,z:car.group.position.z},{x:target.x,z:target.z});car.pursuitIndex=Math.min(1,Math.max(0,car.pursuitRoute.length-1));car.pursuitRefreshAt=now+850;car.pursuitTargetX=target.x;car.pursuitTargetZ=target.z;car.group.userData.roadPath=car.pursuitRoute;car.group.userData.roadPathClosed=false;car.group.userData.trafficCorridor=1.1;}const point=car.pursuitRoute[car.pursuitIndex]||target,d=movePoliceToward(car,point,dt,speed);if(d<.6&&car.pursuitIndex<car.pursuitRoute.length-1)car.pursuitIndex++;return Math.hypot(car.group.position.x-target.x,car.group.position.z-target.z);}
  function clearPolicePursuit(car){if(!car)return;car.pursuitRoute=[];car.pursuitIndex=0;car.pursuitRefreshAt=0;car.group.userData.roadPath=car.route||[];car.group.userData.roadPathClosed=true;car.group.userData.trafficCorridor=1.05;}
  function applyTollEvasionFine(alert){const data=typeof ensureOttoviasState==='function'?ensureOttoviasState():(state.ottovias=state.ottovias||{}),fine=Math.max(20,Number(alert.fine||alert.tollCost*4||20)),balance=Math.max(0,Number(state.profile.coins||0)),debited=Math.min(balance,fine);data.fines=Number(data.fines||0)+1;data.finesValue=Number(data.finesValue||0)+fine;data.finesDebited=Number(data.finesDebited||0)+debited;data.lastViolationAt=Date.now();if(debited)addCoins(-debited);saveState(true);return{fine,debited};}
  function openTollEvasionNotice(alert,penalty){openModal('Infração na OTTOVIAS',`<div class="safety-lesson"><span>🚓</span><h3>Abordagem concluída</h3><p>O policial desceu da viatura, realizou a abordagem no local e registrou a passagem sem pagamento em <b>${alert.tollName||'um pedágio OTTOVIAS'}</b>.</p><b>Multa registrada: ${penalty.fine} moedas</b><p>${penalty.debited===penalty.fine?'O valor foi debitado do saldo.':`Foram debitadas ${penalty.debited} moedas disponíveis; a infração continua registrada no histórico.`}</p><small>Seu veículo continua exatamente onde foi abordado. Para evitar nova infração: use PAGAR, depois LEVANTAR e só então atravesse.</small><button class="btn primary xl" data-toll-fine-ok>Seguir viagem</button></div>`,root=>{$('[data-toll-fine-ok]',root).onclick=closeModal;});}
  function policeRoadsideLocalPoint(car,localX=0,localZ=0){
    const heading=Number(car?.group?.rotation?.y||0),rightX=Math.cos(heading),rightZ=-Math.sin(heading),forwardX=Math.sin(heading),forwardZ=Math.cos(heading),baseX=Number(car?.group?.position?.x||player.x),baseZ=Number(car?.group?.position?.z||player.z);return{x:baseX+rightX*localX+forwardX*localZ,z:baseZ+rightZ*localX+forwardZ*localZ,heading};
  }
  function policeRoadsideEase(value){const t=clamp(Number(value||0),0,1);return t*t*(3-2*t);}
  function setPoliceRoadsideDoor(car,progress=0){
    if(!car?.roadsideDoorPivot)return 0;const t=policeRoadsideEase(progress);car.roadsideDoorOpen=t;car.roadsideDoorPivot.rotation.y=-Math.PI*.48*t;return t;
  }
  function createRoadsidePoliceOfficer(car){
    const officer=new THREE.Group(),uniform=0x183c68,dark=0x152335,skin=0xb87958;officer.name='OTTHI_ROADSIDE_POLICE_OFFICER';worldGroup.add(officer);
    const inside=policeRoadsideLocalPoint(car,.48,.18),threshold=policeRoadsideLocalPoint(car,1.03,.12),outside=policeRoadsideLocalPoint(car,1.72,.08);officer.position.set(inside.x,groundHeightAt(inside.x,inside.z)+.06,inside.z);officer.rotation.y=inside.heading;officer.visible=false;
    premiumBox(.68,.88,.38,uniform,0,1.28,0,officer);premiumBox(.72,.11,.42,0xf2c84c,0,1.49,.01,officer);premiumCylinder(.31,.46,skin,0,1.96,0,officer,10);premiumBox(.62,.12,.4,dark,0,2.18,0,officer);
    const leftLeg=premiumBox(.22,.88,.24,dark,-.18,.44,0,officer),rightLeg=premiumBox(.22,.88,.24,dark,.18,.44,0,officer),leftArm=premiumBox(.18,.78,.2,uniform,-.45,1.25,0,officer),rightArm=premiumBox(.18,.78,.2,uniform,.45,1.25,0,officer);officer.scale.set(.86,.7,.86);return{group:officer,leftLeg,rightLeg,leftArm,rightArm,inside,threshold,outside};
  }
  function removeRoadsidePoliceOfficer(alert){
    const car=world.policeCars?.find(item=>item.id===alert?.carId);setPoliceRoadsideDoor(car,0);if(!alert?.officer)return;worldGroup?.remove(alert.officer.group);disposeDetachedVisual(alert.officer.group);alert.officer=null;
  }
  function beginPoliceRoadsideStop(alert,car){
    if(!alert||alert.phase!=='pursuit')return false;const now=performance.now();alert.phase='officer-exiting';alert.phaseAt=now;alert.officer=createRoadsidePoliceOfficer(car);alert.officerSpeech='';alert.officerSpeechAt=0;setPoliceRoadsideDoor(car,0);car.currentSpeed=0;clearPolicePursuit(car);clearMovementInputs();if(player.vehicle){player.car.speed=0;player.vx=0;player.vz=0;}updateSafetyPanel('Viatura posicionada • porta abrindo');toast('🚓 Pare no local: a viatura encostou e o policial vai descer.','warn',2400);return true;
  }
  function animatePoliceOfficerExit(alert,car,now){
    const officer=alert?.officer;if(!officer?.group)return false;const elapsed=now-Number(alert.phaseAt||now),doorProgress=clamp(elapsed/260,0,1);setPoliceRoadsideDoor(car,doorProgress);if(elapsed<100){officer.group.visible=false;return true;}officer.group.visible=true;
    const exitProgress=policeRoadsideEase(clamp((elapsed-100)/560,0,1)),firstLeg=clamp(exitProgress/.56,0,1),secondLeg=clamp((exitProgress-.56)/.44,0,1),from=firstLeg<1?officer.inside:officer.threshold,to=firstLeg<1?officer.threshold:officer.outside,t=firstLeg<1?policeRoadsideEase(firstLeg):policeRoadsideEase(secondLeg),x=lerp(from.x,to.x,t),z=lerp(from.z,to.z,t),ground=groundHeightAt(x,z);officer.group.position.set(x,ground+.06+Math.sin(exitProgress*Math.PI)*.08,z);officer.group.rotation.y=lerpAngle(officer.group.rotation.y,officer.outside.heading,Math.min(1,.12+exitProgress*.3));officer.group.scale.set(lerp(.86,.92,exitProgress),lerp(.7,.92,exitProgress),lerp(.86,.92,exitProgress));
    const step=Math.sin(now*.019)*.42*Math.sin(exitProgress*Math.PI);officer.leftLeg.rotation.x=step;officer.rightLeg.rotation.x=-step;officer.leftArm.rotation.x=-step*.7;officer.rightArm.rotation.x=step*.7;return exitProgress>=.999;
  }
  function roadsidePoliceSpeech(alert,text='',type='warn'){
    if(!alert)return'';const message=text||(alert.reason==='toll-evasion'?`Você passou por ${alert.tollName||'um pedágio'} sem concluir o pagamento. Isso é evasão. Vou registrar a multa; da próxima vez, pague e espere a cancela subir.`:'Você precisa dirigir com mais cuidado. Vou registrar esta orientação e depois liberar sua viagem.');alert.officerSpeech=message;alert.officerSpeechAt=performance.now();updateSafetyPanel(`👮 Policial: ${message}`);toast(`👮 Policial: ${message}`,type,4200);return message;
  }
  function updatePoliceRoadsideStop(alert,car,dt){
    if(!alert||alert.phase==='pursuit')return false;const now=performance.now(),officer=alert.officer;if(car)car.currentSpeed=0;if(player.vehicle){player.car.speed=0;player.vx=0;player.vz=0;}
    if(!officer?.group){alert.officer=createRoadsidePoliceOfficer(car);alert.phase='officer-exiting';alert.phaseAt=now;setPoliceRoadsideDoor(car,0);return true;}
    if(alert.phase==='officer-exiting'){
      updateSafetyPanel('Viatura posicionada • policial descendo');if(!animatePoliceOfficerExit(alert,car,now))return true;alert.phase='approaching';alert.phaseAt=now;setPoliceRoadsideDoor(car,1);officer.group.scale.setScalar(.92);officer.leftLeg.rotation.x=officer.rightLeg.rotation.x=officer.leftArm.rotation.x=officer.rightArm.rotation.x=0;updateSafetyPanel('Policial se aproximando • aguarde');return true;
    }
    setPoliceRoadsideDoor(car,1-clamp((now-alert.phaseAt)/520,0,1));
    const heading=Number(player.vehicle?player.car.heading:player.facing||0),sideX=Math.cos(heading),sideZ=-Math.sin(heading),backX=-Math.sin(heading),backZ=-Math.cos(heading),targetX=player.x+sideX*1.55+backX*.15,targetZ=player.z+sideZ*1.55+backZ*.15,dx=targetX-officer.group.position.x,dz=targetZ-officer.group.position.z,distance=Math.hypot(dx,dz);
    if(alert.phase==='approaching'){
      const move=Math.min(distance,dt*4.1);if(distance>.02){officer.group.position.x+=dx/distance*move;officer.group.position.z+=dz/distance*move;officer.group.position.y=groundHeightAt(officer.group.position.x,officer.group.position.z);officer.group.rotation.y=lerpAngle(officer.group.rotation.y,Math.atan2(dx,dz),Math.min(1,dt*8));}
      const walk=Math.sin(now*.016)*.52;officer.leftLeg.rotation.x=walk;officer.rightLeg.rotation.x=-walk;officer.leftArm.rotation.x=-walk*.72;officer.rightArm.rotation.x=walk*.72;
      if(distance<.22){alert.phase='officer-speaking';alert.phaseAt=now;officer.leftLeg.rotation.x=officer.rightLeg.rotation.x=0;officer.leftArm.rotation.x=0;roadsidePoliceSpeech(alert);}
      return true;
    }
    if(alert.phase==='officer-speaking'){
      officer.group.rotation.y=lerpAngle(officer.group.rotation.y,Math.atan2(player.x-officer.group.position.x,player.z-officer.group.position.z),Math.min(1,dt*7));officer.rightArm.rotation.z=-.2+Math.sin(now*.01)*.12;officer.rightArm.rotation.x=-.34;if(now-alert.phaseAt>1000){alert.phase='ticket-writing';alert.phaseAt=now;officer.rightArm.rotation.z=0;updateSafetyPanel(alert.reason==='toll-evasion'?'Policial registrando a multa':'Policial registrando a orientação');}return true;
    }
    if(alert.phase==='ticket-writing'){officer.rightArm.rotation.x=-.62+Math.sin(now*.012)*.08;if(now-alert.phaseAt>650)finishSafetyStop(alert);return true;}return true;
  }
  function finishSafetyStop(alert=world.policeAlert){
    if(!alert||alert.finished)return;alert.finished=true;world.policeAlert=null;state.safety.safeStops=(state.safety.safeStops||0)+1;const car=world.policeCars.find(item=>item.id===alert.carId);clearPolicePursuit(car);removeRoadsidePoliceOfficer(alert);const penalty=alert.reason==='toll-evasion'?applyTollEvasionFine(alert):null;
    clearMovementInputs();if(player.vehicle){player.car.speed=0;player.vx=0;player.vz=0;}updateSafetyPanel('');savePlayerPosition(true);saveState(true);toast('Abordagem concluída • você pode seguir viagem.','good',2200);setTimeout(()=>penalty?openTollEvasionNotice(alert,penalty):openSafetyLesson('roadside'),120);
  }
  function openSafetyLesson(source='station'){
    const incident=source==='incident'||source==='roadside',questions=[
      {q:'Antes de dirigir, qual é a primeira atitude segura?',answers:['Colocar o cinto e observar ao redor','Acelerar para sair rápido','Olhar somente para a buzina'],correct:0},
      {q:'Ao ver outro veículo perto, o que devemos fazer?',answers:['Reduzir e manter distância','Fechar os olhos','Correr para chegar primeiro'],correct:0},
      {q:'Se acontecer uma batida no jogo, qual é a melhor escolha?',answers:['Parar, respirar e aprender','Bater novamente','Culpar alguém sem conversar'],correct:0}
    ],lesson=questions[(state.safety.lessons||0)%questions.length];
    openModal(incident?'Orientação da patrulha':'Clube de Segurança',`<div class="safety-lesson"><span>🛡️</span><h3>${incident?'Abordagem concluída no local':'Vamos aprender trânsito seguro'}</h3><p>${incident?'O policial desceu da viatura, conversou com você e liberou a viagem sem alterar sua posição nem suas conquistas.':'Treine escolhas seguras para pedestres, bicicletas e veículos.'}</p><b>${lesson.q}</b><div class="choice-grid">${lesson.answers.map((answer,index)=>`<button class="choice" data-safety-answer="${index}"><span>${answer}</span></button>`).join('')}</div><small>Ninguém perde moedas, itens ou progresso nesta atividade.</small></div>`,root=>{
      $$('[data-safety-answer]',root).forEach(button=>button.onclick=()=>{const correct=Number(button.dataset.safetyAnswer)===lesson.correct;state.safety.lessons=(state.safety.lessons||0)+1;if(correct){addXP(18);addReputation(3);awardMedal('Direção Segura');}saveState(true);closeModal();toast(correct?'Boa escolha! Segurança vem primeiro.':'Vamos lembrar: reduza, observe e cuide de todos.',correct?'good':'warn',2600);});
    });
  }
  function updatePoliceSystem(dt){
    const now=performance.now(),alert=world.policeAlert,alertCar=alert&&world.policeCars.find(car=>car.id===alert.carId);
    for(const car of world.policeCars){
      const active=alert&&car===alertCar;car.red.material.emissiveIntensity=(active||car.npcTarget||car.incidentTargetId)?(.45+Math.sin(now*.018)*.45):.16;car.cyan.material.emissiveIntensity=(active||car.npcTarget||car.incidentTargetId)?(.45+Math.sin(now*.018+Math.PI)*.45):.16;
      if(car.occupied)continue;if(car.incidentTargetId)continue;if(car.missionReservedFor){returnServiceVehicleHome(car,dt);continue;}
      if(active){if(alert.phase!=='pursuit'){updatePoliceRoadsideStop(alert,car,dt);continue;}const distance=movePolicePursuit(car,player,dt,alert.reason==='toll-evasion'?18:16),stopped=!player.vehicle||Math.abs(player.car.speed)<1.15;alert.slowSince=stopped?(alert.slowSince||now):0;updateSafetyPanel(stopped?'Muito bem • aguarde a viatura encostar':alert.reason==='toll-evasion'?'Evasão de pedágio • reduza e encoste':'Encoste com calma • solte o acelerador');if(distance<2.15||(alert.slowSince&&now-alert.slowSince>450&&distance<8)||now-alert.startedAt>18000)beginPoliceRoadsideStop(alert,car);}
      else if(car.npcTarget){const npc=world.npcs.find(item=>item.id===car.npcTarget);if(!npc||now>car.npcChaseUntil){if(npc)npcSpeech(npc,'Vou reduzir a velocidade e dirigir com cuidado.');car.npcTarget='';}else if(movePoliceToward(car,npc.group.position,dt,10.2)<2.25){npc.policeCooldown=now+45000;npcSpeech(npc,'Entendi, patrulha! Segurança primeiro.');car.npcTarget='';}}
      else updatePolicePatrol(car,dt);
    }
    if(!alert&&player.vehicle&&!player.car.passengerOf&&Math.abs(player.car.speed)>1.4&&!['police','firefighter','paramedic'].includes(player.car.kind)){const hit=world.policeCars.find(car=>!car.occupied&&Math.hypot(player.x-car.group.position.x,player.z-car.group.position.z)<2.45);if(hit)startPoliceAlert(hit);}
    if(!alert){for(const car of world.policeCars){if(car.occupied||car.missionReservedFor||car.npcTarget||car.incidentTargetId)continue;const npc=world.npcs.find(item=>item.mobility&&['car','moto'].includes(item.mobility.type)&&now>Number(item.policeCooldown||0)&&Math.hypot(item.group.position.x-car.group.position.x,item.group.position.z-car.group.position.z)<2.0);if(npc){car.npcTarget=npc.id;car.npcChaseUntil=now+6500;npc.policeCooldown=now+45000;break;}}}
  }
  function incidentResponderBody(vehicle,x,z,yaw){
    const kind=vehicle.serviceType||vehicle.kind,dimensions=kind==='firefighter'?[1.2,2.5]:kind==='paramedic'?[1.14,2.15]:[1.06,1.95];
    return{x,z,w:dimensions[0],l:dimensions[1],s:Math.sin(yaw),c:Math.cos(yaw)};
  }
  function incidentResponderPoseClear(vehicle,x,z,yaw,includeTraffic=true){
    const body=incidentResponderBody(vehicle,x,z,yaw),radius=Math.hypot(body.w,body.l),base=groundHeightAt(x,z),depotConnector=vehicle.home&&Math.hypot(x-vehicle.home.x,z-vehicle.home.z)<8;
    for(const other of world.vehicles||[]){if(other===vehicle||!other.group?.visible||other.garageStored||(typeof inRioMap==='function'&&inRioMap()?vehicleStoredOnMap(other.id):state.vehicles?.garage?.stored?.[other.id])||(typeof workshopNpcWasCollected==='function'&&workshopNpcWasCollected(other)))continue;if(trafficBodiesOverlap(body,trafficBody(other),.12))return false;}
    if(includeTraffic)for(const actor of nearbyTrafficActors(x,z,radius+12))if(actor.ref!==vehicle&&trafficBodiesOverlap(body,trafficBody(actor),.22))return false;
    for(const collider of nearbyWorldColliders(x,z,radius+.3)){if(collider.disabled||Number(collider.height||2)<.2)continue;if(trafficBodiesOverlap(body,{x:collider.x,z:collider.z,w:collider.w/2,l:collider.d/2,s:0,c:1},.10))return false;}
    for(const [lx,lz]of [[-body.w,-body.l],[body.w,-body.l],[-body.w,body.l],[body.w,body.l],[0,0]]){const px=x+body.c*lx+body.s*lz,pz=z-body.s*lx+body.c*lz;if(typeof inRioMap==='function'&&inRioMap()&&(rioFootprintBlock(px,pz,.12)||rioWaterAt(px,pz)))return false;if(!(pointOnRoad(px,pz,.05)||depotConnector&&v704RoadAt(px,pz,.05,true))||Math.abs(groundHeightAt(px,pz)-base)>.65)return false;}
    const nearPerson=p=>{const dx=Number(p.x)-x,dz=Number(p.z)-z,side=Math.max(0,Math.abs(dx*body.c-dz*body.s)-body.w),forward=Math.max(0,Math.abs(dx*body.s+dz*body.c)-body.l);return Math.hypot(side,forward)<.65;};
    if(!player.vehicle&&!player.boating&&!player.transit.mode&&!currentHouse&&nearPerson(player))return false;
    for(const p of remotePresence.values())if(!p.vehicle&&!p.boating&&!p.transitMode&&nearPerson(p))return false;
    return true;
  }
  function incidentResponderTravelClear(vehicle,from,to,includeTraffic=true){
    const dx=to.x-from.x,dz=to.z-from.z,distance=Math.hypot(dx,dz),yaw=distance>.01?Math.atan2(dx,dz):Number(from.yaw||0);
    // PhoneDriveRoute applies the segment heading before its first tiny step.
    // Sampling only after .65m accepted turns whose rear cannot rotate at the
    // starting curb; those paths then failed on every real movement step.
    for(let i=0,n=Math.max(1,Math.ceil(distance/.65));i<=n;i++){const t=i/n;if(!incidentResponderPoseClear(vehicle,from.x+dx*t,from.z+dz*t,yaw,includeTraffic))return false;}
    return true;
  }
  function incidentResponderDeparture(vehicle,from){
    const project=typeof inRioMap==='function'&&inRioMap()?groundServiceRoadProjection:nearestRoadProjection,road=project(from);if(!road||road.distance<1.7)return null;
    const yaw=Number(vehicle.group.rotation.y||0),fx=Math.sin(yaw),fz=Math.cos(yaw);
    // Long vehicles leave a curb longitudinally. A perpendicular connection
    // to the GPS centreline rotates their rear through the road edge.
    for(const length of[2,4,6,8,12,18,24])for(const lane of[0,1.35]){
      const projected=project({x:from.x+fx*length,z:from.z+fz*length});if(!projected)continue;
      const point={x:projected.point.x-fz*lane,z:projected.point.z+fx*lane};
      const heading=Math.atan2(point.x-from.x,point.z-from.z);
      if(Math.cos(heading-yaw)<.35||!incidentResponderPoseClear(vehicle,from.x,from.z,heading,false))continue;
      if(incidentResponderTravelClear(vehicle,from,point,false))return point;
    }return null;
  }
  function incidentResponderRoute(vehicle,target){
    const from={x:vehicle.group.position.x,z:vehicle.group.position.z,yaw:Number(vehicle.group.rotation.y||0)},departure=incidentResponderDeparture(vehicle,from),start=departure||from,build=to=>typeof phoneGroundRoute==='function'?phoneGroundRoute(vehicle,start,to):buildRoutePoints(start,to);
    // Do not remove short intersection vertices blindly. A shortcut must
    // contain the entire oriented body on the road, not just its centre.
    const trim=(points,origin)=>{
      while(points.length>2&&Math.hypot(points[1].x-origin.x,points[1].z-origin.z)<6&&incidentResponderTravelClear(vehicle,origin,points[2],false))points.splice(1,1);
      return points;
    };
    const candidateRoutes=[];
    const append=(points)=>{const route=compactRoute(departure?[from,...trim(points,start)]:trim(points,start));if(route.length>1)candidateRoutes.push(route);};
    // When the target is on the same road, a straight, swept path is better
    // than turning onto the centreline and back onto the curb.
    if(incidentResponderTravelClear(vehicle,from,target,false))candidateRoutes.push(compactRoute([from,target]));
    append(build(target));
    if(Number.isFinite(target.yaw)){
      const fx=Math.sin(target.yaw),fz=Math.cos(target.yaw);
      // Test both approaches. The nearest graph connection can put a long
      // truck on the wrong side of an ambulance already parked at the scene.
      for(const sign of [1,-1])for(const length of [8,12,18]){
        const approach={x:target.x-fx*sign*length,z:target.z-fz*sign*length};
        if(!incidentResponderTravelClear(vehicle,approach,target,false))continue;
        const route=build(approach);
        while(route.length>2&&Math.hypot(route.at(-2).x-approach.x,route.at(-2).z-approach.z)<6&&incidentResponderTravelClear(vehicle,route.at(-3),approach,false))route.splice(-2,1);
        route.push({x:target.x,z:target.z});append(route);
      }
    }
    const unique=new Map();for(const route of candidateRoutes)unique.set(route.map(p=>p.x.toFixed(2)+','+p.z.toFixed(2)).join(';'),route);
    // Validate first and last edges against live traffic; validate other edges
    // against permanent geometry. Prefer a physically traversable route, but
    // leave dynamic detour recovery enabled when every route is obstructed.
    const ranked=[...unique.values()].map(route=>{
      let invalid=0,trafficBlocked=0;
      for(let i=1;i<route.length;i++){
        if(!incidentResponderTravelClear(vehicle,route[i-1],route[i],false))invalid++;
        else if((i===1||i===route.length-1)&&!incidentResponderTravelClear(vehicle,route[i-1],route[i],true))trafficBlocked++;
      }
      return {route,invalid,trafficBlocked,length:routeLength(route)};
    }).sort((a,b)=>a.invalid-b.invalid||a.trafficBlocked-b.trafficBlocked||a.length-b.length);
    return ranked[0]?.route||compactRoute([from,target]);
  }
  function setIncidentResponderRoute(vehicle,target,points=null){
    const route=points||incidentResponderRoute(vehicle,target),motion=new PhoneDriveRoute(route,Number(vehicle.group.rotation.y||0));
    vehicle.responseJob={vehicle,target:{...target},route:motion,blockedFor:0,stationaryFor:0,replanIn:0,reroutes:0,pathSearch:null};vehicle.responseRoute=motion.points;vehicle.responseIndex=motion.index;
    vehicle.group.userData.roadPath=motion.points;vehicle.group.userData.roadPathClosed=false;
    return vehicle.responseJob;
  }
  function recoverIncidentResponder(job,dt){
    const motion=job.route;job.blockedFor=motion.blocked?(job.blockedFor||0)+dt:0;job.replanIn=Math.max(0,(job.replanIn||0)-dt);
    if(!motion.blocked){job.pathSearch=null;return false;}
    if(!job.pathSearch){
      if(job.blockedFor<1.8||job.replanIn>0)return false;
      const from={x:motion.x,z:motion.z,yaw:motion.yaw},goals=[];let length=0,last=from;
      for(let i=motion.index;i<motion.points.length&&length<42;i++){const p=motion.points[i],d=Math.hypot(p.x-last.x,p.z-last.z),samples=Math.max(1,Math.ceil(d/6));for(let n=1;n<=samples;n++){const t=n/samples,travel=length+d*t;if(travel>=7&&travel<=42)goals.push({x:last.x+(p.x-last.x)*t,z:last.z+(p.z-last.z)*t,index:i});}length+=d;last=p;}
      if(!goals.length)goals.push({...job.target,index:motion.points.length-1});
      job.pathSearch={motion,goals,steps:phoneDetourSteps(from,goals,(a,b)=>incidentResponderTravelClear(job.vehicle,a,b))};
    }
    // The traffic controller runs less often than the courier controller.
    // One eight-edge yield per traffic tick left searches unfinished for an
    // entire attendance. Give it a small measured budget, never an unbounded
    // synchronous A* traversal on the player's frame.
    let result;const searchAt=performance.now();
    for(let slice=0;slice<4;slice++){result=job.pathSearch.steps.next();job.searchSlices=(job.searchSlices||0)+1;if(result.done||performance.now()-searchAt>=2.5)break;}
    if(!result.done)return false;
    const search=job.pathSearch;job.pathSearch=null;job.replanIn=3;job.searchFailed=!result.value;if(!result.value)return false;
    const detour=result.value,rejoin=search.goals[detour.goalIndex];job.route=new PhoneDriveRoute(compactRoute([...detour.points,...motion.points.slice(rejoin.index)]),motion.yaw);job.reroutes++;job.blockedFor=0;return true;
  }
  // A tentative staging search must not mutate the accepted target if the
  // replacement route cannot depart. Otherwise the next traffic tick discards
  // its existing response job and restarts the search indefinitely.
  function replanIncidentResponderStage(incident,vehicle,job){
    const kind=vehicle.serviceType,previous=incident.staging?.[kind];
    const alternate=incidentResponderPoint(incident,kind,vehicle,true,previous);
    if(!alternate||previous&&Math.hypot(alternate.x-previous.x,alternate.z-previous.z)<.5){if(previous)incident.staging[kind]=previous;return job;}
    const route=incidentResponderRoute(vehicle,alternate),first=route[1];
    const yaw=Number.isFinite(alternate.yaw)?alternate.yaw:Number(vehicle.group.rotation.y||0);
    const clear=!!first&&incidentResponderPoseClear(vehicle,alternate.x,alternate.z,yaw,true)&&incidentResponderTravelClear(vehicle,{x:vehicle.group.position.x,z:vehicle.group.position.z},first,false);
    if(!clear){
      incident.staging||={};
      if(previous)incident.staging[kind]=previous;else delete incident.staging[kind];
      return job;
    }
    incident.staging||={};incident.staging[kind]={...alternate};
    const next=setIncidentResponderRoute(vehicle,alternate,route);
    next.reroutes=(job.reroutes||0)+1;next.stationaryFor=job.stationaryFor||0;
    return next;
  }
  function moveIncidentResponder(vehicle,target,dt){
    const distance=Math.hypot(vehicle.group.position.x-target.x,vehicle.group.position.z-target.z),arrival=vehicle.serviceType==='firefighter'?2.1:1.8;
    if(distance<arrival){vehicle.currentSpeed=0;if(vehicle.responseJob)vehicle.responseJob.route.speed=0;return distance;}
    let job=vehicle.responseJob;if(!job||Math.hypot(job.target.x-target.x,job.target.z-target.z)>.2)job=setIncidentResponderRoute(vehicle,target);
    const motion=job.route;motion.x=vehicle.group.position.x;motion.z=vehicle.group.position.z;motion.yaw=Number(vehicle.group.rotation.y||0);
    if(performance.now()<Number(vehicle.trafficHoldUntil||0)){vehicle.currentSpeed=0;motion.speed=0;motion.blocked=true;job.stationaryFor+=dt;recoverIncidentResponder(job,dt);return Math.hypot(motion.x-target.x,motion.z-target.z);}
    const point=motion.points[motion.index]||target,heading=Math.atan2(point.x-motion.x,point.z-motion.z),factor=trafficSpeedFactor(vehicle,heading,8),oldX=motion.x,oldZ=motion.z;
    job.lastTrafficFactor=factor;job.lastPoseClear=incidentResponderPoseClear(vehicle,motion.x,motion.z,heading,true);
    motion.step(dt,(x,z,yaw)=>incidentResponderPoseClear(vehicle,x,z,yaw,true),Math.max(0,vehicle.speed*factor));
    // A traffic stop also needs a bounded search after waiting; it must not be
    // mistaken for progress merely because the collision sweep did not run.
    motion.blocked||=factor<.035&&!motion.arrived;
    vehicle.group.position.set(motion.x,groundHeightAt(motion.x,motion.z)+.02,motion.z);vehicle.group.rotation.y=motion.yaw;vehicle.currentSpeed=motion.speed;
    const travel=Math.hypot(motion.x-oldX,motion.z-oldZ);for(const wheel of vehicle.wheels||[])wheel.rotation.x-=travel*2.3;
    job.stationaryFor=travel>.015?0:job.stationaryFor+dt;
    const incident=world.activeIncident;if(incident&&incident.id===vehicle.incidentTargetId){
      incident.travelProgress||={};const key=target.x+':'+target.z;let progress=incident.travelProgress[vehicle.serviceType];
      if(!progress||progress.target!==key)progress=incident.travelProgress[vehicle.serviceType]={target:key,bestDistance:distance,lastAtMs:Number(incident.serviceElapsedMs||0)};
      const remaining=Math.hypot(motion.x-target.x,motion.z-target.z);
      if(remaining<progress.bestDistance-.4)progress.bestDistance=remaining;
      // A valid detour can initially take the vehicle away from the staging spot.
      // Keep the bounded travel allowance while the vehicle is advancing on it.
      if((travel>.035&&!motion.blocked)||(remaining<=progress.bestDistance+.02&&travel>.015)){
        progress.lastAtMs=Number(incident.serviceElapsedMs||0);
      }
    }
    world.trafficSnapshot=null;recoverIncidentResponder(job,dt);
    if(job.blockedFor>6&&job.searchFailed&&performance.now()>=Number(job.nextStageSearchAt||0)){const incident=world.activeIncident;if(incident&&incident.id===vehicle.incidentTargetId){job=replanIncidentResponderStage(incident,vehicle,job);job.nextStageSearchAt=performance.now()+5000;}}
    vehicle.responseRoute=job.route.points;vehicle.responseIndex=job.route.index;vehicle.group.userData.roadPath=job.route.points;
    return Math.hypot(vehicle.group.position.x-job.target.x,vehicle.group.position.z-job.target.z);
  }
  window.OT_EMERGENCY_SERVICE={diagnostics:()=>({active:world.activeIncident?{id:world.activeIncident.id,simulationMs:Number(world.activeIncident.serviceElapsedMs||0),physicalArrivals:structuredClone(world.activeIncident.physicalArrivals||{}),contingencyEvents:structuredClone(world.activeIncident.contingencyEvents||[])}:null,history:structuredClone(world.emergencyServiceHistory||[]),physicalCompleted:Number(state.cityServices.physicalRescuesCompleted||0),contingencyCompleted:Number(state.cityServices.contingencyRescuesCompleted||0)})};
  function incidentServiceLabel(kind){return kind==='police'?'Polícia':kind==='firefighter'?'Bombeiros':'Resgate';}
  function lockIncidentActor(record,incident){const ref=record?.ref;if(!ref)return;incident.actorStates.push({ref,incidentUntil:ref.incidentUntil||0,currentSpeed:Number(ref.currentSpeed||0),state:ref.state||''});ref.incidentLocked=true;ref.incidentUntil=Number.MAX_SAFE_INTEGER;ref.currentSpeed=0;if(ref===player.car){player.car.speed=0;player.vx=0;player.vz=0;}if(ref.route&&typeof setBusState==='function'&&String(record.type)==='bus')setBusState(ref,BUS_STATES.ACCIDENT,'traffic-incident');}
  function separateIncidentActors(a,b){
    if(!a?.group||!b?.group)return;if(typeof trafficBody!=='function'||typeof trafficBodiesOverlap!=='function')return;
    for(const actor of[a,b].filter(x=>!x.isPlayer&&x.id!=='player-car')){const other=actor===a?b:a,h=Number(actor.group.rotation?.y||0),start={x:actor.group.position.x,z:actor.group.position.z};for(let i=1;i<=40&&trafficBodiesOverlap(trafficBody(actor),trafficBody(other),.20);i++){const x=start.x-Math.sin(h)*i*.30,z=start.z-Math.cos(h)*i*.30;if(!pointOnRoad(x,z,.05))break;actor.group.position.x=x;actor.group.position.z=z;}snapTrafficToRoad(actor.group,start);}
  }
  const trafficImpactMemory=new Map();
  function trafficActualImpact(a,b,now=performance.now()){
    if(now<Number(a.ref?.trafficRecoveryUntil||0)||now<Number(b.ref?.trafficRecoveryUntil||0))return false;
    const dx=b.group.position.x-a.group.position.x,dz=b.group.position.z-a.group.position.z,d=Math.hypot(dx,dz);if(d>Math.max(8,(Number(a.radius||1.5)+Number(b.radius||1.5))*5))return false;const key=[a.id,b.id].sort().join('|');if(now-Number(trafficImpactMemory.get(key)||-Infinity)<90000)return false;
    if(typeof trafficBody!=='function'||typeof trafficBodiesOverlap!=='function')return d<(a.radius+b.radius)*.55;
    if(!trafficBodiesOverlap(trafficBody(a),trafficBody(b),-.08))return false;const ha=Number(a.group.rotation?.y||0),hb=Number(b.group.rotation?.y||0),closing=((Math.sin(ha)*a.speed-Math.sin(hb)*b.speed)*dx+(Math.cos(ha)*a.speed-Math.cos(hb)*b.speed)*dz)/(d||1);if(closing<(a.isPlayer||b.isPlayer?1.25:1.8))return false;
    trafficImpactMemory.set(key,now);if(trafficImpactMemory.size>200)for(const[k,v]of trafficImpactMemory)if(now-v>90000)trafficImpactMemory.delete(k);return true;
  }
  function createIncidentVisual(x,z,fire=false){const group=new THREE.Group();group.position.set(x,0,z);worldGroup.add(group);for(const ox of [-1.55,-.52,.52,1.55]){premiumCylinder(.18,.72,0xf47b20,ox,.36,.95,group,8);premiumBox(.52,.1,.52,0xffffff,ox,.16,.95,group);}premiumBox(3.8,.08,.14,0xf5c542,0,.72,.95,group);if(fire){for(const ox of [-.4,.4]){const flame=new THREE.Mesh(new THREE.ConeGeometry(.3,.85,7),renderMat(0xff6a2f,{emissive:0xd83b12,emissiveIntensity:1.3}));flame.position.set(ox,.48,0);group.add(flame);}}const beacon=new THREE.Mesh(new THREE.TorusGeometry(2.35,.07,8,40),renderMat(0xffc928,{emissive:0xc07800,emissiveIntensity:.55,transparent:true,opacity:.8}));beacon.rotation.x=Math.PI/2;beacon.position.y=.08;group.add(beacon);return group;}
  function createTrafficIncidentAt(x,z,severity='minor',actors=[]){
    if(world.activeIncident||currentHouse)return null;if(actors.length>=2&&trafficIncidentWorkshopProtected(x,z)){clearWorkshopTrafficChoke(actors[0],actors[1]);return null;}const now=performance.now(),fire=severity==='fire',projection=(typeof inRioMap==='function'&&inRioMap()?groundServiceRoadProjection({x,z}):nearestRoadProjection({x,z}))?.point||{x,z},group=createIncidentVisual(x,z,fire),incident={id:`incident-${++world.emergencySeq}`,x,z,navX:projection.x,navZ:projection.z,group,fire,startedAt:now,resolved:false,required:{police:true,paramedic:true,firefighter:true},arrived:{police:false,paramedic:false,firefighter:false},tasks:{police:false,paramedic:false,firefighter:false},playerAssigned:{},responders:{},actorStates:[],actors:actors.map(item=>item.ref).filter(Boolean),physicalArrivals:{},contingencyEvents:[],dispatches:{},serviceElapsedMs:0,serviceBudgetMs:30000,readyAt:0,lastDispatchAt:now,backupAt:now+10000,hardClearAt:now+30000};world.activeIncident=incident;world.trafficIncidents.push(incident);if(actors.length>=2)separateIncidentActors(actors[0],actors[1]);for(const actor of actors)lockIncidentActor(actor,incident);if(actors.some(actor=>actor.id==='player-car')){player.car.speed=0;state.stats.accidentsHelped=(state.stats.accidentsHelped||0)+1;}
    registerInteractable({id:`assist-${incident.id}`,type:'trafficIncident',icon:fire?'🔥':'🚑',label:fire?'Atender acidente e princípio de incêndio':'Atender acidente com segurança',radius:5.4,priority:252,getPos:()=>({x:incident.x,z:incident.z}),available:()=>world.activeIncident===incident&&!incident.resolved,action:()=>assistTrafficIncident(incident)});
    dispatchIncidentResponders(incident);state.cityServices.emergencyCalls=(state.cityServices.emergencyCalls||0)+1;toast(fire?'🚨 Acidente com princípio de incêndio: polícia, resgate e bombeiros acionados.':'🚨 Acidente: veículos parados; polícia, resgate e bombeiros acionados.','warn',3400);saveState();return incident;
  }
  function createTrafficIncident(a,b,severity='minor'){if(!a||!b)return null;const x=(a.group.position.x+b.group.position.x)/2,z=(a.group.position.z+b.group.position.z)/2;return createTrafficIncidentAt(x,z,severity,[a,b]);}
  function ensureActiveTrafficIncident(force=false){if(world.activeIncident)return world.activeIncident;if(!force)return null;const site=typeof inRioMap==='function'&&inRioMap()?rioTrainingIncidentPoint():TRAINING_INCIDENT_SITES[world.emergencySeq%TRAINING_INCIDENT_SITES.length];if(!site)return null;const projection=groundServiceRoadProjection(site)?.point||site;return createTrafficIncidentAt(projection.x,projection.z,'minor',[]);}
  function incidentResponderPoint(incident,kind,vehicle,reselect=false,exclude=null){
    incident.staging||={};if(reselect)delete incident.staging[kind];if(incident.staging[kind])return incident.staging[kind];
    const road=groundServiceRoadProjection({x:incident.navX,z:incident.navZ}),a=road?.a,b=road?.b;if(!a||!b)return{x:incident.navX,z:incident.navZ};
    const d=Math.hypot(b.x-a.x,b.z-a.z)||1,fx=(b.x-a.x)/d,fz=(b.z-a.z)/d,yaw=Math.atan2(fx,fz),offset=kind==='police'?9:kind==='paramedic'?17:26,from=vehicle.group.position,candidates=[];
    const reserved=Object.values(incident.staging);
    for(const along of[offset,-offset,offset+9,-offset-9])for(const side of[2.5,-2.5,1.35,-1.35,3.3,-3.3]){
      const p={x:road.point.x+fx*along-fz*side,z:road.point.z+fz*along+fx*side,yaw};
      if(exclude&&Math.hypot(exclude.x-p.x,exclude.z-p.z)<8)continue;
      if(!pointOnRoad(p.x,p.z,.05)||!incidentResponderPoseClear(vehicle,p.x,p.z,yaw,true))continue;
      if(reserved.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<8))continue;
      const approaches=[1,-1].map(sign=>{
        const q={x:p.x-fx*sign*10,z:p.z-fz*sign*10};
        // Reserve space not just at the parked vehicle, but also along its
        // entry. Do not place the next responder behind an occupied bay.
        const blocks=reserved.some(other=>{
          const dx=other.x-q.x,dz=other.z-q.z,forward=(dx*fx+dz*fz)*sign,sideways=Math.abs(-dx*fz+dz*fx);
          return forward>-3&&forward<13&&sideways<2.8;
        });
        return !blocks&&incidentResponderTravelClear(vehicle,q,p,true);
      });
      const approachCount=approaches.filter(Boolean).length;
      candidates.push({p,approachCount,score:Math.hypot(from.x-p.x,from.z-p.z)+Math.abs(Math.abs(side)-2.5)*4});
    }
    candidates.sort((a,b)=>b.approachCount-a.approachCount||a.score-b.score);
    if(candidates.length){const p=candidates[0].p;incident.staging[kind]=p;return p;}
    if(exclude)return null;
    // Preserve the contingency path when every real bay is occupied. It
    // cannot be credited as physical arrival without real measured distance.
    const fallback={x:incident.navX-fx*offset,z:incident.navZ-fz*offset};incident.staging[kind]=fallback;return fallback;
  }
  function dispatchIncidentResponder(incident,kind,requireClearDeparture=false){
    const job=currentServiceMissionJob();if(job&&serviceKindForJob(job)===kind){incident.playerAssigned[kind]=true;job.emergencyIncidentId=incident.id;job.serviceVehicleArrived=false;job.sceneTaskCompleted=false;reserveMissionServiceVehicle(job,{waypoint:true});return null;}
    const previousStage=incident.staging?.[kind];
    const candidates=serviceVehiclePools(kind).filter(vehicle=>serviceVehicleAvailable(vehicle,null,true)).map(vehicle=>{
      const target=incidentResponderPoint(incident,kind,vehicle,true),route=incidentResponderRoute(vehicle,target);
      const start=vehicle.group.position,staged=Math.hypot(start.x-target.x,start.z-target.z)<1.65;
      const departure=staged||!!route[1]&&incidentResponderTravelClear(vehicle,start,route[1],false);
      return {vehicle,target,route,distance:routeLength(route),staged,departure};
    }).filter(candidate=>(candidate.staged||candidate.route.length>=2)&&(!requireClearDeparture||candidate.departure))
      .sort((a,b)=>Number(b.departure)-Number(a.departure)||a.distance-b.distance||String(a.vehicle.id).localeCompare(String(b.vehicle.id)));
    const selected=candidates[0];
    if(!selected){if(previousStage)incident.staging[kind]=previousStage;else if(incident.staging)delete incident.staging[kind];return null;}
    const {vehicle,target,route,distance}=selected;incident.staging[kind]={...target};vehicle.incidentTargetId=incident.id;vehicle.serviceRoute=[];vehicle.serviceRouteIndex=0;vehicle.serviceRouteTarget='';setIncidentResponderRoute(vehicle,target,route);incident.responders[kind]=vehicle.id;
    incident.dispatches||={};(incident.dispatches[kind]||=[]).push({vehicleId:vehicle.id,at:performance.now(),distance,from:{x:vehicle.group.position.x,z:vehicle.group.position.z},target:{...target}});
    incident.serviceBudgetMs=Math.max(Number(incident.serviceBudgetMs||30000),Math.min(90000,18000+distance/Math.max(1,vehicle.speed)*2200));incident.hardClearAt=incident.startedAt+incident.serviceBudgetMs;return vehicle;
  }
  function dispatchIncidentResponders(incident){dispatchIncidentResponder(incident,'police');dispatchIncidentResponder(incident,'paramedic');dispatchIncidentResponder(incident,'firefighter');incident.lastDispatchAt=performance.now();}
  function incidentResponderActive(incident,kind){const id=String(incident?.responders?.[kind]||'');if(!id)return false;return serviceVehiclePools(kind).some(v=>String(v.id)===id&&String(v.incidentTargetId||'')===String(incident.id));}
  function releaseIncidentResponder(vehicle){
    vehicle.incidentTargetId='';vehicle.responseRoute=[];vehicle.responseIndex=0;vehicle.responseJob=null;vehicle.serviceRoute=[];vehicle.serviceRouteIndex=0;vehicle.serviceRouteTarget='';
  }
  function retryIncidentResponders(incident,now){
    if(!incident||incident.resolved||now-Number(incident.lastDispatchAt||0)<2400)return;
    incident.lastDispatchAt=now;
    for(const kind of ['police','paramedic','firefighter']){
      if(!incident.required[kind]||incident.arrived[kind]||incident.tasks[kind]||incident.playerAssigned[kind])continue;
      const current=serviceVehiclePools(kind).find(vehicle=>vehicle.id===incident.responders[kind]&&vehicle.incidentTargetId===incident.id);
      if(!current){incident.responders[kind]='';dispatchIncidentResponder(incident,kind);continue;}
      if(current.responseJob?.stationaryFor>=8&&(incident.dispatches?.[kind]?.length||0)<2&&now>=Number(current.responseJob.nextReplacementAt||0)){
        current.responseJob.nextReplacementAt=now+8000;
        const replacement=dispatchIncidentResponder(incident,kind,true);
        if(replacement&&replacement!==current){
          releaseIncidentResponder(current);
          if(incident.travelProgress)delete incident.travelProgress[kind];
        }
      }
    }
  }
  function recordIncidentContingency(incident,kind,reason,now){
    incident.contingencyEvents||=[];if(incident.contingencyEvents.some(event=>event.kind===kind&&event.reason===reason))return;
    incident.contingencyEvents.push({kind,reason,at:now,simulationMs:Number(incident.serviceElapsedMs||0),vehicleId:String(incident.responders?.[kind]||''),response:(()=>{const vehicle=(kind==='police'?world.policeCars:kind==='paramedic'?world.ambulances:world.fireTrucks||[]).find(v=>v.id===incident.responders?.[kind]),j=vehicle?.responseJob;return vehicle?{position:{x:vehicle.group.position.x,z:vehicle.group.position.z,yaw:vehicle.group.rotation.y},target:j?.target||null,blockedFor:j?.blockedFor||0,stationaryFor:j?.stationaryFor||0,routeIndex:j?.route?.index||0,next:j?.route?.points?.[j.route.index]||null,reroutes:j?.reroutes||0,searchFailed:!!j?.searchFailed,trafficFactor:j?.lastTrafficFactor,poseClear:j?.lastPoseClear}:null;})()});
  }
  function autonomousIncidentBackup(incident,now){
    if(!incident||incident.resolved)return;
    const required=Object.keys(incident.required||{}).filter(kind=>incident.required[kind]);
    // A completed physical attendance keeps its normal short clearing phase.
    // Crossing the travel deadline during that phase must not rewrite it as
    // a timeout after every responder already arrived and finished the task.
    if(required.length&&required.every(kind=>incident.arrived[kind]&&incident.tasks[kind]))return;
    const simulated=Number.isFinite(incident.serviceElapsedMs)?incident.serviceElapsedMs:now-incident.startedAt,serviceNow=incident.startedAt+simulated,budget=Math.max(30000,Number(incident.serviceBudgetMs||30000)),maximumBudget=Math.min(120000,budget*1.8),wallSafety=Math.max(90000,maximumBudget*3);
    if(serviceNow>=Number(incident.backupAt||incident.startedAt+10000))for(const kind of ['police','paramedic','firefighter']){
      if(!incident.required[kind]||incident.tasks[kind]||incident.playerAssigned[kind]||incidentResponderActive(incident,kind))continue;
      recordIncidentContingency(incident,kind,'unavailable',now);incident.arrived[kind]=true;incident.tasks[kind]=true;incident.responders[kind]='central-backup';
    }
    const advancing=Object.keys(incident.required||{}).some(kind=>incident.required[kind]&&!incident.tasks[kind]&&incidentResponderActive(incident,kind)&&Number(incident.travelProgress?.[kind]?.lastAtMs||0)>simulated-12000);
    const expired=simulated>=maximumBudget||simulated>=budget&&!advancing,wallExpired=now-incident.startedAt>=wallSafety;if(!expired&&!wallExpired)return;
    for(const kind of ['police','paramedic','firefighter'])if(incident.required[kind]&&!incident.tasks[kind]){recordIncidentContingency(incident,kind,wallExpired?'wall-safety':'travel-budget',now);incident.arrived[kind]=true;incident.tasks[kind]=true;}
    incident.forcedClear=true;
  }
  function recordPhysicalIncidentArrival(incident,kind,vehicle,distance,now){
    incident.physicalArrivals||={};if(incident.physicalArrivals[kind])return;
    incident.physicalArrivals[kind]={vehicleId:String(vehicle?.id||state.career?.activeJob?.serviceVehicleId||''),at:now,simulationMs:Number(incident.serviceElapsedMs||0),distance,x:vehicle?.group?.position?.x??player.x,z:vehicle?.group?.position?.z??player.z,source:vehicle?'autonomous':'player',afterContingency:!!incident.forcedClear||!!incident.contingencyEvents?.some(event=>event.kind===kind)};
  }
  function assistTrafficIncident(incident){
    if(!incident||incident.resolved||world.activeIncident!==incident){toast('A ocorrência já foi encerrada.','good');return false;}const job=typeof inRioMap==='function'&&inRioMap()?currentServiceMissionJob():state.career?.activeJob,kind=serviceKindForJob(job);if(!kind||job.emergencyIncidentId!==incident.id){toast('A área está isolada. Aceite uma missão de emergência para ajudar.','warn',2400);return false;}if(!job.serviceVehicleArrived){toast(`Chegue com ${kind==='police'?'a viatura':kind==='firefighter'?'o caminhão dos bombeiros':'a ambulância'} antes de iniciar o atendimento.`,'warn',2500);return false;}if(player.vehicle){toast('Estacione, saia do veículo e use AÇÃO junto à ocorrência.','warn',2200);return false;}if(Math.hypot(player.x-incident.x,player.z-incident.z)>5.5){toast('Aproxime-se da área sinalizada.','warn');return false;}incident.tasks[kind]=true;job.sceneTaskCompleted=true;setMissionState(job,MISSION_STATES.RETURNING,'scene-secured');player.sitUntil=performance.now()+1800;for(let i=0;i<7;i++)setTimeout(()=>spawnDust(incident.x+(Math.random()-.5)*2.5,incident.z+(Math.random()-.5)*2.5,kind==='firefighter'?0x68d8ff:kind==='paramedic'?0xe9f5ff:0xf6d148),i*100);toast(kind==='police'?'Área isolada e trânsito protegido.':kind==='firefighter'?(incident.fire?'Princípio de incêndio controlado.':'Risco de incêndio verificado e área protegida.'):'Primeiros socorros concluídos com segurança.','good',2300);saveState(true);return true;
  }
  function markPlayerIncidentArrival(incident){const job=typeof inRioMap==='function'&&inRioMap()?currentServiceMissionJob():state.career?.activeJob,kind=serviceKindForJob(job);if(!job||!kind||job.emergencyIncidentId!==incident.id||!isDrivingServiceVehicle(kind))return false;const distance=Math.hypot(player.x-incident.navX,player.z-incident.navZ);if(distance>5.2)return false;recordPhysicalIncidentArrival(incident,kind,null,distance,performance.now());if(!incident.arrived[kind]){incident.arrived[kind]=true;job.serviceVehicleArrived=true;setMissionState(job,MISSION_STATES.ACTION_REQUIRED,'assist-incident');state.waypoint={id:`assist-${incident.id}`,name:'Área do acidente',x:incident.x,z:incident.z,navX:incident.navX,navZ:incident.navZ,arrived:true};updateWaypointMarker();updateNavigation(0,true);toast('Veículo posicionado. Estacione, saia e use AÇÃO na área sinalizada.','good',3000);saveState(true);}return true;}
  function releaseIncidentActorStates(incident){const now=performance.now();for(const [index,saved]of (incident.actorStates||[]).entries()){const ref=saved.ref;if(!ref)continue;ref.incidentLocked=false;ref.incidentUntil=now+900+index*1400;ref.trafficHoldUntil=now+900+index*1400;ref.trafficRecoveryUntil=now+10000;ref.currentSpeed=Math.max(0,Math.min(Number(saved.currentSpeed||0),1.8));if(saved.state===BUS_STATES.ACCIDENT||ref.state===BUS_STATES.ACCIDENT)setBusState(ref,BUS_STATES.MOVING,'incident-cleared');}const records=(incident.actorStates||[]).map((saved,i)=>({id:`release-${i}`,type:'release',ref:saved.ref,group:saved.ref?.group||null,radius:Number(saved.ref?.radius||1.6),speed:Number(saved.currentSpeed||0)})).filter(x=>x.group);if(records.length>=2){separateIncidentActors(records[0],records[1]);separateIncidentActors(records[0],records[1]);}}
  function resolveTrafficIncident(incident){
    if(!incident||incident.resolved)return;incident.resolved=true;incident.group.visible=false;releaseIncidentActorStates(incident);
    for(const vehicle of [...world.policeCars,...world.ambulances,...world.fireTrucks]){
      if(vehicle.incidentTargetId===incident.id)releaseIncidentResponder(vehicle);
    }
    const job=typeof inRioMap==='function'&&inRioMap()?currentServiceMissionJob():state.career?.activeJob,kind=serviceKindForJob(job);if(job&&job.emergencyIncidentId===incident.id){if(incident.tasks[kind]&&!incident.forcedClear)completeActiveJob();else{job.emergencyIncidentId='';job.serviceVehicleArrived=false;job.sceneTaskCompleted=false;setMissionState(job,MISSION_STATES.ACCEPTED,'incident-cleared-autonomously');}}
    const required=Object.keys(incident.required||{}).filter(kind=>incident.required[kind]),physical=required.length>0&&required.every(kind=>incident.physicalArrivals?.[kind]),contingency=!!incident.forcedClear||!!incident.contingencyEvents?.length;incident.completionMode=contingency?'contingency':physical?'physical':'unclassified';world.emergencyServiceHistory||=[];world.emergencyServiceHistory.push({id:incident.id,x:incident.x,z:incident.z,startedAt:incident.startedAt,resolvedAt:performance.now(),simulationMs:Number(incident.serviceElapsedMs||0),mode:incident.completionMode,physicalArrivals:{...(incident.physicalArrivals||{})},contingencyEvents:(incident.contingencyEvents||[]).map(event=>({...event})),dispatches:incident.dispatches||{}});if(world.emergencyServiceHistory.length>64)world.emergencyServiceHistory.splice(0,world.emergencyServiceHistory.length-64);if(physical&&!contingency&&!incident.forcedClear){
      state.cityServices.physicalRescuesCompleted=(state.cityServices.physicalRescuesCompleted||0)+1;
      if(typeof inRioMap==='function'&&inRioMap())rioMapSave().physicalRescues=(rioMapSave().physicalRescues||0)+1;
    }if(contingency)state.cityServices.contingencyRescuesCompleted=(state.cityServices.contingencyRescuesCompleted||0)+1;
    state.cityServices.accidentsResolved=(state.cityServices.accidentsResolved||0)+1;state.cityServices.rescuesCompleted=(state.cityServices.rescuesCompleted||0)+1;world.activeIncident=null;world.nextTrafficIncidentAt=performance.now()+90000+Math.random()*30000;setTimeout(()=>{worldGroup.remove(incident.group);disposeDetachedVisual(incident.group);const idx=world.trafficIncidents.indexOf(incident);if(idx>=0)world.trafficIncidents.splice(idx,1);const actionIndex=world.interactables.findIndex(action=>action.id===`assist-${incident.id}`);if(actionIndex>=0)world.interactables.splice(actionIndex,1);},1200);toast((incident.forcedClear||contingency)?'Central de operações concluiu o atendimento. A via foi liberada.':'Atendimento concluído. A rua foi liberada com segurança.','good',2800);saveState(true);
  }
  function updateTrafficIncidents(dt){
    const now=performance.now(),incident=world.activeIncident;for(const ambulance of world.ambulances){const responding=!!ambulance.incidentTargetId;ambulance.lightA.visible=responding&&Math.floor(now/220)%2===0;ambulance.lightB.visible=responding&&!ambulance.lightA.visible;if(!incident&&!ambulance.occupied&&!ambulance.missionReservedFor)returnServiceVehicleHome(ambulance,dt);}
    if(incident){
      incident.lastDispatchAt=Number(incident.lastDispatchAt||incident.startedAt||now);incident.backupAt=Number(incident.backupAt||Number(incident.startedAt??now)+10000);incident.serviceElapsedMs=Number(incident.serviceElapsedMs||0)+Math.max(0,Math.min(.1,dt))*1000;incident.hardClearAt=Number(incident.startedAt??now)+Math.max(30000,Number(incident.serviceBudgetMs||30000));retryIncidentResponders(incident,now);autonomousIncidentBackup(incident,now);markPlayerIncidentArrival(incident);const targetFor=(kind,v)=>incidentResponderPoint(incident,kind,v);
      for(const car of world.policeCars.filter(c=>c.incidentTargetId===incident.id&&!c.occupied)){const distance=moveIncidentResponder(car,targetFor('police',car),dt);if(distance<1.8){recordPhysicalIncidentArrival(incident,'police',car,distance,now);incident.arrived.police=true;if(!incident.playerAssigned.police&&now-incident.startedAt>1800)incident.tasks.police=true;}}
      for(const ambulance of world.ambulances.filter(c=>c.incidentTargetId===incident.id&&!c.occupied)){const distance=moveIncidentResponder(ambulance,targetFor('paramedic',ambulance),dt);if(distance<1.8){recordPhysicalIncidentArrival(incident,'paramedic',ambulance,distance,now);incident.arrived.paramedic=true;if(!incident.playerAssigned.paramedic&&now-incident.startedAt>1800)incident.tasks.paramedic=true;}}
      for(const truck of world.fireTrucks.filter(c=>c.incidentTargetId===incident.id&&!c.occupied)){const distance=moveIncidentResponder(truck,targetFor('firefighter',truck),dt);if(distance<2.1){recordPhysicalIncidentArrival(incident,'firefighter',truck,distance,now);incident.arrived.firefighter=true;if(!incident.playerAssigned.firefighter&&now-incident.startedAt>1800)incident.tasks.firefighter=true;}}
      const required=Object.keys(incident.required).filter(kind=>incident.required[kind]),complete=required.every(kind=>incident.arrived[kind]&&incident.tasks[kind]);if(complete){incident.readyAt=incident.readyAt||now;if(now-incident.readyAt>(incident.forcedClear?350:1900))resolveTrafficIncident(incident);}else incident.readyAt=0;return;
    }
    if(now<Number(world.nextTrafficIncidentAt||0))return;updateTrafficIncidents.acc=(updateTrafficIncidents.acc||0)+dt;if(updateTrafficIncidents.acc<.18)return;updateTrafficIncidents.acc=0;const actors=trafficActorList().filter(a=>a.speed>1.4&&now>=Number(a.ref?.incidentUntil||0)&&!a.ref?.incidentLocked);if(player.vehicle&&!player.car.passengerOf&&Math.abs(player.car.speed)>1.4&&!actors.some(a=>a.id==='player-car'))actors.push({id:'player-car',type:'player',group:{position:{x:player.x,z:player.z},rotation:{y:player.car.heading},userData:{brazilRoot:vehicleVisual?.userData?.brazilRoot}},radius:1.7,speed:Math.abs(player.car.speed),ref:player.car,isPlayer:true});
    for(let i=0;i<actors.length;i++)for(let j=i+1;j<actors.length;j++){const a=actors[i],b=actors[j],distance=Math.hypot(a.group.position.x-b.group.position.x,a.group.position.z-b.group.position.z),limit=(a.radius+b.radius)*.62;if(a.speed+b.speed>5.4&&trafficActualImpact(a,b,now)){const cx=(a.group.position.x+b.group.position.x)/2,cz=(a.group.position.z+b.group.position.z)/2;if(trafficIncidentWorkshopProtected(cx,cz)){clearWorkshopTrafficChoke(a,b);return;}createTrafficIncident(a,b,a.speed+b.speed>13&&Math.random()<.35?'fire':'minor');return;}}
  }

  function openTransitGuide(){
    openModal('Rede de transporte',`<div class="transport-summary"><article><b>${state.transport.metroTrips||0}</b><span>viagens de metrô</span></article><article><b>${state.transport.busTrips||0}</b><span>viagens de ônibus</span></article><article><b>${state.transport.busStops.length}</b><span>paradas visitadas</span></article></div><h3>Estações de metrô</h3><div class="transit-directory">${METRO_STATIONS.map(s=>`<button data-transit-waypoint="metro-${s.id}"><b>Ⓜ️ ${s.name}</b><span>${s.line}</span></button>`).join('')}</div><h3>Linhas de ônibus</h3><div class="transit-directory">${BUS_ROUTES.map(r=>`<article><b>🚌 ${r.number} • ${r.name}</b><span>${[...new Set(r.points.filter(p=>p.stopName).map(p=>p.stopName))].join(' → ')}</span></article>`).join('')}</div>`,root=>{$$('[data-transit-waypoint]',root).forEach(btn=>btn.onclick=()=>setWaypoint(btn.dataset.transitWaypoint));});
  }
