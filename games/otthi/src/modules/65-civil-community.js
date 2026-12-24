/** Civilian neighbourhoods, regional activities and the physical mountain cableway. */
// @otthi-module-body
 const civilCommunity={ready:false,roots:[],houses:[],targets:new Map(),props:new Map(),sledders:[],surfers:[],seaTraffic:[],cabins:[],ride:null,waiting:null,sky:null,lastAt:0,ball:null};
 const CIVIL_CABLE={base:{id:'base',x:210,z:235,label:'Estação Vale'},top:{id:'top',x:147,z:305,label:'Estação Mirante'},cycle:112,travel:48,dwell:8,seats:8};
 const civilTerrainBefore=professionalTerrainHeightAt;
 const civilTerraces=[{x:147,z:305,w:17,d:15,y:civilTerrainBefore(147,305)},{x:210,z:235,w:15,d:12,y:civilTerrainBefore(210,235)}];
 const regionalMountainTerraces=typeof regionalHomeSites==='function'?regionalHomeSites().filter(s=>s.style==='snow-cabin').map(s=>({x:s.x,z:s.z,w:s.d+2,d:s.w+2,y:civilTerrainBefore(s.road[0],s.road[1]),blend:7})):[];
 const regionalLuxuryTerraces=regionalLuxurySites().map(s=>({x:s.x,z:s.z,w:Math.abs(Math.sin(s.yaw))>.5?s.lotD:s.lotW,d:Math.abs(Math.sin(s.yaw))>.5?s.lotW:s.lotD,y:civilTerrainBefore(s.road[0],s.road[1]),entry:{x:s.entry[0],z:s.entry[1]},road:{x:s.road[0],z:s.road[1]},blend:12}));
 professionalTerrainHeightAt=function(x,z,roadbedClearance=0){let y=civilTerrainBefore(x,z);for(const p of civilTerraces){const dx=Math.max(0,Math.abs(x-p.x)-p.w/2),dz=Math.max(0,Math.abs(z-p.z)-p.d/2),distance=Math.hypot(dx,dz);if(distance<4)y=lerp(p.y,y,clamp(distance/4,0,1));}for(const p of regionalMountainTerraces){const dx=Math.max(0,Math.abs(x-p.x)-p.w/2),dz=Math.max(0,Math.abs(z-p.z)-p.d/2),distance=Math.hypot(dx,dz);if(distance<p.blend&&!v704RoadAt(x,z,.1,true))y=lerp(p.y,y,clamp(distance/p.blend,0,1));}if(x>=-185&&x<=125&&z>=235&&z<=430)for(const p of regionalLuxuryTerraces){
  const dx=Math.max(0,Math.abs(x-p.x)-p.w/2),dz=Math.max(0,Math.abs(z-p.z)-p.d/2),lotDistance=Math.hypot(dx,dz);
  if(lotDistance>p.blend+Math.hypot(p.entry.x-p.road.x,p.entry.z-p.road.z))continue;
  const pathDistance=Math.max(0,v704DistanceToSegment({x,z},p.entry,p.road).distance-2.3),distance=Math.min(lotDistance,pathDistance);
  if(distance<p.blend&&!v704RoadAt(x,z,.1,true))y=lerp(p.y,y,clamp(distance/p.blend,0,1));
 }return y;};
 for(const [id,x,z]of[['balloon-coast',-380,458],['balloon-snow',-83,208],['balloon-serra',250,205]])WORLD_CAMPAIGN_AIRCRAFT[id]={id,mode:'balloon',model:'balloon',label:id==='balloon-coast'?'Balão da Costa Verde':id==='balloon-snow'?'Balão dos Picos Nevados':'Balão do Festival da Serra',x,z,yaw:0,radius:5,height:1.05};
 function civilTarget(id,label,x,z,options={}){
  const p={id,label,name:label,x,z,y:groundHeightAt(x,z),radius:3.4,...options};civilCommunity.targets.set(id,p);
  const currentTask=()=>{const c=civilCurrent();return c?.r.status==='active'&&c.book.progress(c.r.id,c.uid)?.step?.targets.includes(id);};
  registerInteractable({id:'civil-target-'+id,type:'civil',icon:p.icon||'🤝',label,x,z,radius:p.radius,priority:260,available:()=>!civilCommunity.ride&&!currentHouse&&!player.vehicle&&!player.boating&&(!otGames.active||p.vehicle==='balloon')&&(!(p.shopId||p.activeOnly)||currentTask()),action:()=>civilTaskAt(id)});return p;
 }
 function civilRegionRoot(name,x,z,range=220){const root=new THREE.Group();root.name=name;worldGroup.add(root);civilCommunity.roots.push({root,x,z,range});return root;}
 function civilBench(root,x,z,angle=0){const g=new THREE.Group();g.position.set(x,groundHeightAt(x,z),z);g.rotation.y=angle;root.add(g);const wood=campaignMaterial(0x9b7e58),steel=campaignMaterial(0x46616b,.35);campaignBox(g,wood,0,.52,0,2.0,.12,.65);campaignBox(g,wood,0,.88,-.30,2.0,.65,.10);for(const sx of[-.75,.75])campaignBox(g,steel,sx,.26,0,.10,.52,.52);return g;}
 function civilCreateHomes(){
  const names=['Bruna','Davi','Camila','Rafael','Lúcia','Pedro','Bia','Lucas'],colors=[0xd8cbb4,0x9eafa4,0xc1a58a,0xb4c5cf,0xd2bc9d,0xa7b9ad,0xcbb5af,0xb1bac1];
  for(const region of['aurora','coast'])for(let i=0;i<8;i++){
   const x=(region==='aurora'?268:-276)+(i%4)*24,z=(region==='aurora'?32:185)+(i>=4?26:0),id='civil-home-'+region+'-'+i;
   const h=createHouse({id,name:'Casa de '+names[i],x,z,color:colors[i],roofColor:[0x92674f,0x6e7378,0x9b6e54][i%3],price:0,publicBuilding:true});h.civilGuestHome=true;addHouseInterior(h,'home');civilCommunity.houses.push(h);
   const garden=civilRegionRoot('GARDEN_'+id,x,z,150),stone=campaignMaterial(0xbfb5a1),wood=campaignMaterial(0x8b745a),leaf=campaignMaterial(0x4e7956);
   campaignBox(garden,stone,x,.035,z+5.8,1.9,.06,4.5);for(const side of[-1,1]){campaignBox(garden,wood,x+side*5.4,.5,z+5,1.0,.8,.12);campaignBox(garden,leaf,x+side*5.3,.40,z+2.0,.9,.65,5.3);}
   const doorbell=new THREE.Mesh(new THREE.BoxGeometry(.12,.22,.07),campaignMaterial(0x566a71,.4));doorbell.position.set(x+1.03,1.33,z+3.54);h.front.add(doorbell);
   registerInteractable({id:'garden-'+id,type:'activity',icon:'🌱',label:'Regar o jardim de '+names[i],x:x+3.7,z:z+4.5,radius:1.5,priority:160,available:()=>!player.vehicle&&!otGames.active&&!currentHouse,action:()=>civilGardenActivity(h)});
   if(i%2===0){const n=addResident('neighbor-'+region+'-'+i,names[i],[{x:x+.8,z:z+1.6,action:'talk',duration:8},{x:x+.8,z:z+4.7,action:'walk'},{x:x+2.5,z:z+5,action:'photo',duration:8},{x:x+.8,z:z+1.6,action:'walk'}],0x6b8798+i*0x090403);n.householdId=id;h.renderObjects?.add(n.group);}
   if(region==='aurora'&&i<4)civilTarget('neighbor-home-'+i,h.name,x,z+4.8,{icon:'🏘️'});
  }
  for(let i=0;i<3;i++){
   const x=-12-i*24,z=202,h=createHouse({id:'civil-snow-home-'+i,name:['Chalé dos Pinheiros','Chalé do Vale','Chalé das Flores'][i],x,z,color:[0xb2a593,0x9caeaf,0xb6a294][i],roofColor:0xe2e9e5,price:0,publicBuilding:true});h.civilGuestHome=true;addHouseInterior(h,'home');civilCommunity.houses.push(h);const walk=civilRegionRoot('CHALET_WALK_'+i,x,z,160);campaignBox(walk,campaignMaterial(0xb5bcb5),x,.02,z+12,1.8,.04,17);mergeTrafficStatic(walk);civilTarget('snow-home-'+i,h.name,x,z+5,{icon:'❄️'});
   const n=addResident('snow-neighbor-'+i,['Dona Rosa','Seu Miguel','Joana'][i],[{x:x+.8,z:z+1.6,action:'eat',duration:15},{x:x+.8,z:z+4.8,action:'walk'},{x:x+2,z:z+5,action:'talk',duration:12}],0x7c9b91+i*0x0d0610);h.renderObjects?.add(n.group);
  }
 }
 function civilGardenActivity(h){
  const key='garden:'+h.id;state.worldExploration||={};const last=Number(state.worldExploration[key]||0);if(Date.now()-last<60000){toast('O jardim já está regado. As plantas estão bem cuidadas.','good');return;}
  beginCharacterActivity('garden',{target:{x:player.x,z:player.z},pose:{x:player.x,y:player.y,z:player.z,yaw:player.facing},commit:()=>{state.worldExploration[key]=Date.now();state.needs.fun=clamp(state.needs.fun+6,0,100);saveState(true);return true;}});
 }
 function civilCreateBeach(){
  const root=civilRegionRoot('CIVIL_BEACH_LIFE',-310,501,280),sand=campaignMaterial(0xcab583),wood=campaignMaterial(0x927659),net=campaignMaterial(0xdce4df),blue=campaignMaterial(0x598c9a);
  // A marked volleyball court with a moving ball and four participating residents.
  for(const z of[496,510])campaignBox(root,net,-310,.07,z,22,.035,.08);for(const x of[-321,-299])campaignBox(root,net,x,.07,503,.08,.035,14);
  for(const z of[496,510])campaignCylinder(root,wood,-310,1.25,z,.06,2.5);for(let i=0;i<10;i++)campaignBox(root,net,-310,1.2+i*.11,503,.035,.025,14);for(let i=0;i<29;i++)campaignBox(root,net,-310,1.72,496+i*.5,.035,1.1,.025);
  const ball=new THREE.Mesh(new THREE.SphereGeometry(.20,16,12),new THREE.MeshStandardMaterial({color:0xe8c96b,roughness:.48}));ball.castShadow=true;root.add(ball);civilCommunity.ball={mesh:ball,at:0,from:{x:-316,z:503},to:{x:-304,z:503},duration:4};
  for(let i=0;i<4;i++){const x=i<2?-315:-305,z=500+(i%2)*6;const n=addResident('beach-volley-'+i,['Lia','Igor','Alice','Caio'][i],[{x,z,action:'volley',duration:7},{x:x+(i<2?-1:1),z:z+.6,action:'walk'},{x,z,action:'volley',duration:8}],0x5792ab+i*0x0e0803);n.civilVolley=true;}
  registerInteractable({id:'beach-ball-play',type:'activity',icon:'🏐',label:'Devolver a bola para a quadra',x:-313,z:494,radius:3,priority:160,available:()=>!player.vehicle&&!otGames.active,action:()=>{const b=civilCommunity.ball;b.at=airNow()/1000;b.from={x:player.x,z:player.z};b.to={x:-304,z:503};b.duration=2.8;GameAudio?.effect('impact',.20);toast('Bola em jogo!','good',1500);}});
  for(let i=0;i<3;i++){const x=-390+i*10,z=507;const g=new THREE.Group();root.add(g);g.position.set(x,0,z);for(const dx of[-.45,.45]){const t=new THREE.Mesh(new THREE.CylinderGeometry(.20,.28,.48,12),sand);t.position.set(dx,.25,0);g.add(t);}campaignBox(g,sand,0,.23,0,.8,.36,.5);const top=new THREE.Mesh(new THREE.ConeGeometry(.28,.22,12),sand);top.position.set(.45,.6,0);g.add(top);civilCommunity.props.set('sandcastle-'+i,g);registerInteractable({id:'sandcastle-'+i,type:'activity',icon:'🏰',label:'Construir castelo de areia',x,z:z-1.2,radius:1.6,priority:155,available:()=>!player.vehicle&&!otGames.active,action:()=>beginCharacterActivity('sandcastle',{target:{x:player.x,z:player.z},pose:{x:player.x,y:player.y,z:player.z,yaw:Math.atan2(x-player.x,z-player.z)},commit:()=>{g.scale.setScalar(1.35);state.needs.fun=clamp(state.needs.fun+8,0,100);saveState(true);return true;}})});addResident('sand-builder-'+i,['Nina','Ravi','Sofia'][i],[{x:x+1,z:z-.6,action:'sandcastle',duration:12},{x:x+2,z:z-2,action:'walk'}],0xa38368+i*0x10120c);}
  for(let i=0;i<16;i++){const x=-407+(i%8)*24,z=500+Math.floor(i/8)*8;const m=new THREE.Mesh(i%2?new THREE.CylinderGeometry(.06,.065,.24,8):new THREE.BoxGeometry(.15,.07,.22),campaignMaterial([0x8db4b5,0xd4d1ba,0xb98c70][i%3]));m.position.set(x,.09,z);m.rotation.z=i*.31;root.add(m);civilCommunity.props.set('beach-litter-'+i,m);civilTarget('beach-litter-'+i,'Resíduo para reciclagem',x,z,{radius:1.7,icon:'♻️'});}
  for(const[i,color]of[0x548b67,0x6b97ad,0xb99b55].entries()){campaignBox(root,campaignMaterial(color),-280+i*.8,.48,487,.62,.96,.62);campaignBox(root,wood,-280+i*.8,1.0,487,.69,.10,.69);}
  civilTarget('beach-desk','Equipe da orla',-258,488,{icon:'🏖️'});civilTarget('beach-recycle','Ecoponto da praia',-279,485.7,{icon:'♻️'});
  // Lifeguard and fire-service support remain civilian and visible.
  campaignBox(root,wood,-238,.8,493,4,1.6,3);campaignBox(root,blue,-238,2.65,494,4.8,.18,3.8);for(const x of[-239.8,-236.2])campaignCylinder(root,wood,x,1.85,494,.06,2);
  citySign(root,'GUARDA-VIDAS · APOIO',-238,2.25,491.43,4.5,-1,'#376679',.44);civilTarget('beach-fire-post','Posto de apoio da orla',-238,489.5,{icon:'🚒'});
  addResident('civil-lifeguard','Guarda-vidas Marina',[{x:-238,z:490,action:'photo',duration:10},{x:-240,z:505,action:'walk'},{x:-240,z:505,action:'look',duration:12}],0xc55d43);
  for(let i=0;i<3;i++){const x=-253+i*6,z=466.5;campaignCylinder(root,campaignMaterial(0x6f8b91),x,.6,z,.55,1.2);citySign(root,'ALVO DE ÁGUA',x,1.8,z,3,1,'#35657a',.32);civilTarget('fire-training-'+i,'Treino de mangueira '+(i+1),x,z-2,{icon:'💧'});}
  for(let i=0;i<4;i++){const x=-404+i*45;addResident('coast-jogger-'+i,['Bianca','Mateus','Luana','Daniel'][i],[{x,z:481,action:'walk'},{x:x+18,z:481,action:'stretch',duration:5},{x:x+18,z:483,action:'walk'},{x,z:483,action:'talk',duration:5}],0x6d9c9a+i*0x120809);}
  const moving=[ball,...civilCommunity.props.values()].filter(o=>o.parent===root);for(const o of moving)root.remove(o);mergeTrafficStatic(root);for(const o of moving)root.add(o);
  civilCreateCoastVisitors();
 }
 function civilCreateCoastVisitors(){
  for(let i=0;i<10;i++){const x=-412+(i%5)*32,z=490+Math.floor(i/5)*16;addResident('coast-family-'+i,['Ana','Gustavo','Cecília','Marcos','Rosa','Joaquim','Vitória','Henrique','Letícia','Samuel'][i],[{x,z,action:i%3===0?'stretch':i%3===1?'talk':'photo',duration:8+i%4},{x:x+9,z:z+1,action:'walk'},{x:x+9,z:z+1,action:'talk',duration:7},{x,z,action:'walk'}],[0x65999d,0xc98c67,0xb37c9b,0x789c67][i%4]);}
  const boardMaterial=campaignMaterial(0xede9d9,.12);
  for(let i=0;i<6;i++){const npc=createNPC('coast-surfer-'+i,['Breno','Lara','Duda','Tomás','Cris','Vini'][i],-385+i*24,532+i%2*9,[0x649dc3,0xd2a05d,0xa46c8f][i%3],0);npc.cityLifeManaged=true;npc.cityCommercial=true;
   const board=new THREE.Group(),shape=new THREE.Shape();shape.moveTo(0,1.30);shape.bezierCurveTo(.46,1.02,.45,-.9,.22,-1.18);shape.quadraticCurveTo(0,-1.4,-.22,-1.18);shape.bezierCurveTo(-.45,-.9,-.46,1.02,0,1.30);const geometry=new THREE.ExtrudeGeometry(shape,{depth:.075,bevelEnabled:true,bevelSize:.045,bevelThickness:.025,bevelSegments:2,curveSegments:14});geometry.rotateX(Math.PI/2);const deck=new THREE.Mesh(geometry,boardMaterial);board.add(deck);campaignBox(board,campaignMaterial([0x4b8da6,0xc36d55,0x729b62][i%3]),0,.045,-.15,.12,.025,1.90);worldGroup.add(board);civilCommunity.surfers.push({npc,board,x:-385+i*24,z:532+(i%2)*9,phase:i*1.31});
  }
  for(let i=0;i<3;i++){const group=createSeaCraftModel({id:'civil-tour-'+i,color:[0x58989f,0xd69b61,0x7b8da6][i]});group.name='CIVIL_SEA_TOUR_'+i;const crew=[];for(let j=0;j<2;j++){const person=createRoadsidePoliceOfficer(null);person.group.parent?.remove(person.group);group.add(person.group);person.group.scale.setScalar(.33);person.group.position.set(j?-.4:.4,.29,j?-.65:.72);person.leftArm.rotation.x=person.rightArm.rotation.x=-1;person.group.traverse(o=>{if(o.isMesh&&o.material?.color&&o.material.color.getHex()===0x173b59){o.material=o.material.clone();o.material.color.setHex([0x6d9696,0xa27e72][j]);}});crew.push(person);}mergeTrafficStatic(group);worldGroup.add(group);civilCommunity.seaTraffic.push({group,crew,x:-340+i*48,z:583+i*14,phase:i*2.1});}
 }
 function updateCivilCoastVisitors(now,focus){
  for(const s of civilCommunity.surfers){const t=now*.17+s.phase,x=s.x+14*Math.sin(t),z=s.z+5*Math.sin(t*2),heading=Math.atan2(14*Math.cos(t),10*Math.cos(t*2)),wave=.09+Math.sin(now*1.8+s.phase)*.055,visible=Math.hypot(focus.x-x,focus.z-z)<Math.min(175,performanceDistanceRanges().npc);s.board.visible=s.npc.group.visible=visible;s.board.position.set(x,wave,z);s.npc.group.position.set(x,wave-.12,z);if(!visible)continue;s.board.rotation.set(Math.sin(t)*.045,heading,Math.sin(t*2)*.10);s.npc.group.position.set(x,wave-.12,z);s.npc.group.rotation.set(.10,heading,Math.sin(t*2)*.08);s.npc.limbs.leftLeg.rotation.x=-.28;s.npc.limbs.rightLeg.rotation.x=-.42;s.npc.limbs.leftArm.rotation.z=.70+Math.sin(t)*.15;s.npc.limbs.rightArm.rotation.z=-.70+Math.cos(t)*.15;s.npc.lifeAction='surf';}
  for(const b of civilCommunity.seaTraffic){const t=now*.065+b.phase,x=b.x+42*Math.sin(t),z=b.z+11*Math.sin(t*2);b.group.visible=Math.hypot(focus.x-x,focus.z-z)<260;if(!b.group.visible)continue;b.group.position.set(x,.12+Math.sin(now*1.5+b.phase)*.045,z);b.group.rotation.set(Math.sin(now*1.5)*.018,Math.atan2(42*Math.cos(t),22*Math.cos(t*2)),Math.sin(t)*.035);const prop=b.group.userData.seaPropeller;if(prop)prop.rotation.z=now*24;}
 }
 const CIVIL_SLED_TRACK=Object.freeze({start:{x:125,z:295},end:{x:105,z:270},width:3.6});
 const civilSled={model:null,ride:null,ready:false};
 function civilSledPoint(progress,offset=0){
  const {start:a,end:b}=CIVIL_SLED_TRACK,dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz),f=clamp(progress/length,0,1),x=lerp(a.x,b.x,f)+dz/length*offset,z=lerp(a.z,b.z,f)-dx/length*offset;
  return {x,z,y:groundHeightAt(x,z),heading:Math.atan2(dx,dz),length};
 }
 function civilCreateSledRide(){
  if(civilSled.ready)return;
  const {start,end}=CIVIL_SLED_TRACK,root=civilRegionRoot('CAMPO_SLED_TRACK',115,282.5,185),wood=campaignMaterial(0x996b44),steel=campaignMaterial(0x56696f,.4),blue=campaignMaterial(0x397fa0),yellow=campaignMaterial(0xe4bc53);
  // A distinct player lane alongside, not instead of, the existing NPC course.
  const length=Math.hypot(end.x-start.x,end.z-start.z);
  for(let d=0;d<=length;d+=4)for(const side of[-1,1]){
   const p=civilSledPoint(d,side*2.2);campaignCylinder(root,wood,p.x,p.y+.5,p.z,.065,1);
   campaignBox(root,d<4||d>length-4?yellow:blue,p.x,p.y+.89,p.z,.28,.20,.24);
  }
  const model=new THREE.Group();model.name='PLAYER_MOUNTAIN_SLED';worldGroup.add(model);
  for(const side of[-1,1]){
   campaignBox(model,steel,side*.34,.075,0,.07,.10,1.75);
   campaignBox(model,wood,side*.34,.23,0,.10,.22,1.46);
  }
  for(let i=0;i<5;i++)campaignBox(model,wood,0,.33,-.63+i*.31,.78,.09,.27);
  campaignBox(model,blue,0,.44,-.32,.64,.12,.58);
  campaignBox(model,steel,0,.70,.58,.69,.07,.09);
  campaignCylinder(model,steel,0,.49,.58,.045,.42);
  civilSled.model=model;
  const p=civilSledPoint(0);model.position.set(p.x,p.y,p.z);model.rotation.y=p.heading;model.visible=false;
  citySign(root,'TRENÓ DA SERRA · LARGADA',start.x+3,p.y+2.2,start.z,5,1,'#315968',.45);
  const finish=civilSledPoint(length);citySign(root,'CHEGADA',end.x-3,finish.y+2.2,end.z,4,1,'#315968',.45);
  registerInteractable({id:'campos-sled-start',type:'activity',icon:'🛷',label:'Pilotar trenó da serra',actionLabel:'Embarcar',x:start.x,z:start.z,radius:2.7,priority:275,
   available:()=>!civilSled.ride&&!civilCommunity.ride&&!civilCommunity.waiting&&!player.vehicle&&!player.boating&&!player.transit.mode&&!player.swimming&&!currentHouse&&!rioMap.indoorRoom&&!otGames.active&&!characterActivities.session&&!buildMode&&!activeRace&&!fishingSession,
   action:civilStartSled});
  civilSled.ready=true;mergeTrafficStatic(root);
 }
 function civilStartSled(){
  if(civilSled.ride||!civilSled.ready||Math.hypot(player.x-CIVIL_SLED_TRACK.start.x,player.z-CIVIL_SLED_TRACK.start.z)>2.9)return false;
  const p=civilSledPoint(0);
  if(positionBlockedForPlayer(p.x,p.z,.48,{ignoreTraffic:true,ignoreParkedVehicles:true}))return false;
  clearMovementInputs();player.x=p.x;player.z=p.z;player.y=p.y+.48;player.facing=p.heading;player.vx=player.vy=player.vz=0;player.grounded=true;
  civilSled.ride={distance:0,offset:0,speed:0,elapsed:0,lastX:p.x,lastZ:p.z};civilSled.model.visible=true;
  playerGroup.position.set(player.x,player.y,player.z);playerGroup.rotation.y=player.facing;
  toast('Trenó: avance para acelerar, recue para frear e use os lados para guiar. AÇÃO desembarca.','good',4000);updateContext(true);return true;
 }
 function civilStopSled(finished=false){
  const r=civilSled.ride;if(!r)return false;
  civilSled.ride=null;civilSled.model.visible=false;player.sitUntil=0;player.vx=player.vy=player.vz=0;player.y=groundHeightAt(player.x,player.z);player.grounded=true;
  clearMovementInputs();playerGroup.position.set(player.x,player.y,player.z);
  if(finished){
   state.worldExploration||={};const data=state.worldExploration.sled||={runs:0,bestSeconds:null,rewarded:false};
   data.runs++;data.bestSeconds=data.bestSeconds===null?r.elapsed:Math.min(data.bestSeconds,r.elapsed);
   if(!data.rewarded){data.rewarded=true;addCoins(45);addXP(25);awardMedal('Trenó da Serra');}
   toast('Descida concluída em '+r.elapsed.toFixed(1)+' s.','good',3000);
  }
  rememberSafePlayerPosition(true);savePlayerPosition(true);saveState(true);updateContext(true);return true;
 }
 function civilUpdateSled(dt){
  const r=civilSled.ride;if(!r)return false;
  if(Math.hypot(player.x-r.lastX,player.z-r.lastZ)>3||player.vehicle||player.boating||player.transit.mode||otGames.active){civilStopSled(false);return false;}
  const control=resolveMovementInput(),current=civilSledPoint(r.distance,r.offset),ahead=civilSledPoint(r.distance+.8,r.offset);
  const slope=clamp((current.y-ahead.y)/.8,-1,1),throttle=control.z;
  r.speed=clamp(r.speed+dt*(throttle<-.05?-11*Math.abs(throttle):Math.max(0,throttle)*5.6+Math.max(0,slope)*3.0-.65-r.speed*.12),0,9);
  const nextDistance=Math.min(current.length,r.distance+r.speed*dt),nextOffset=clamp(r.offset+control.x*dt*Math.min(2.8,.45+r.speed*.35),-1.45,1.45);
  const p=civilSledPoint(nextDistance,nextOffset);
  if(positionBlockedForPlayer(p.x,p.z,.44,{ignoreTraffic:true,ignoreParkedVehicles:true})||waterAt(p.x,p.z)){r.speed=0;}
  else{r.distance=nextDistance;r.offset=nextOffset;player.x=p.x;player.z=p.z;player.y=p.y+.48;r.lastX=p.x;r.lastZ=p.z;}
  r.elapsed+=dt;player.vx=player.vy=player.vz=0;player.grounded=true;player.facing=p.heading;player.sitUntil=performance.now()+300;
  civilSled.model.position.set(player.x,player.y-.48,player.z);civilSled.model.rotation.y=p.heading;
  playerGroup.position.set(player.x,player.y,player.z);playerGroup.rotation.y=p.heading;contactShadow.position.set(player.x,player.y-.455,player.z);
  animatePlayer(dt);updateContext();
  if(r.distance>=current.length-.02)civilStopSled(true);
  return true;
 }
 function civilCreateSnowAndMountainLife(){
  const root=civilRegionRoot('CIVIL_SNOW_LIFE',-25,230,280),ice=new THREE.Mesh(new THREE.CircleGeometry(12,48),new THREE.MeshStandardMaterial({color:0xbad5df,roughness:.24,metalness:.15}));ice.rotation.x=-Math.PI/2;ice.scale.y=.50;ice.position.set(-70,.018,239);root.add(ice);
  for(let i=0;i<4;i++){const n=addResident('snow-skater-'+i,['Clara','Enzo','Malu','Otávio'][i],[{x:-77,z:237,action:'skate'},{x:-70,z:234,action:'skate'},{x:-63,z:239,action:'skate'},{x:-70,z:243,action:'skate'}],0x6689a6+i*0x0a0d06);n.civilSkater=true;}
  for(let i=0;i<4;i++){const npc=createNPC('sledder-'+i,['Isabela','Gabriel','Helena','Davi'][i],90,280,0x879eac+i*0x0c0509,0);npc.cityLifeManaged=true;npc.cityCommercial=true;const sled=new THREE.Group();worldGroup.add(sled);for(const x of[-.25,.25])campaignBox(sled,campaignMaterial(0x8e4f3b),x,.09,0,.06,.10,1.25);campaignBox(sled,campaignMaterial(0xb89358),0,.23,0,.62,.09,1.0);civilCommunity.sledders.push({npc,sled,phase:i*4.5,track:i});}
  const hikes=[[210,240,220,246],[370,336,382,342],[432,408,444,411],[561,428,568,434],[680,190,671,190],[17,260,8,267]];
  for(const[i,[x,z,tx,tz]]of hikes.entries())addResident('mountain-walker-'+i,['André','Júlia','Bruno','Luiza','Marcelo','Rita'][i],[{x,z,action:'look',duration:9},{x:tx,z:tz,action:'photo',duration:9},{x,z,action:'walk'}],0x668a89+i*0x070509);
  civilTarget('snow-depot','Chalé de apoio aos visitantes',20,180,{icon:'❄️'});
  civilTarget('balloon-festival','Festival de balões da serra',250,212,{icon:'🎈'});
  for(const[i,x,z]of[[0,260,255],[1,300,285],[2,355,315]])civilTarget('balloon-view-'+i,'Panorama do festival '+(i+1),x,z,{icon:'📷',vehicle:'balloon',radius:18,minAltitude:14});
  for(let i=0;i<6;i++){const coast=i<3,x=coast?-380+(i%3)*55:310+(i-3)*125,z=coast?462:280+(i%2)*45,group=createMountainBalloon();group.name='CIVIL_SCENIC_BALLOON_'+i;worldGroup.add(group);const pilot=createRoadsidePoliceOfficer(null);pilot.group.parent?.remove(pilot.group);group.add(pilot.group);pilot.group.scale.setScalar(.60);pilot.group.position.set(0,-.8,0);pilot.group.visible=true;cordillera.balloons.push({group,x,z,phase:29+i*41,ground:professionalTerrainHeightAt(x,z),cruise:coast?55+i*12:175+i*7,civil:true});}
  for(const id of['balloon-coast','balloon-snow','balloon-serra']){const p=WORLD_CAMPAIGN_AIRCRAFT[id],g=civilRegionRoot('BALLOON_PAD_'+id,p.x,p.z,240),pad=new THREE.Mesh(new THREE.CylinderGeometry(5.5,5.7,.10,32),campaignMaterial(0xc2b9a1));pad.position.set(p.x,groundHeightAt(p.x,p.z)-.03,p.z);g.add(pad);citySign(g,p.label,p.x+5,groundHeightAt(p.x,p.z)+2,p.z,6,1,'#47685b',.45);}
  civilBench(root,-56,218);civilBench(root,-30,218);mergeTrafficStatic(root);civilCreateSledRide();
 }
 function civilCableTiming(index,now=airNow()/1000){const p=((now+index*56)%112+112)%112;if(p<8)return{t:0,docked:'base',direction:1,wait:8-p};if(p<56)return{t:(p-8)/48,docked:'',direction:1,wait:56-p};if(p<64)return{t:1,docked:'top',direction:-1,wait:64-p};return{t:1-(p-64)/48,docked:'',direction:-1,wait:112-p};}
 function civilCablePoint(t,side=0){const a=CIVIL_CABLE.base,b=CIVIL_CABLE.top,dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz),x=lerp(a.x,b.x,t)+dz/l*side,z=lerp(a.z,b.z,t)-dx/l*side,y=lerp(groundHeightAt(a.x,a.z),groundHeightAt(b.x,b.z),t)+.03+25*Math.sin(t*Math.PI);return{x,y:Math.max(y,professionalTerrainHeightAt(x,z)+.03),z,yaw:Math.atan2(dx,dz)};}
 function civilCableCabin(index){const g=new THREE.Group();g.name='OT_CABLE_CABIN_'+index;const color=campaignMaterial(index?0xa95f48:0x4b8699,.15),frame=campaignMaterial(0xe5e8e0,.4),glass=new THREE.MeshStandardMaterial({color:0x86b2bd,roughness:.12,metalness:.08,transparent:true,opacity:.30,depthWrite:false});
  campaignBox(g,frame,0,.03,0,3.5,.14,4.1);campaignBox(g,color,0,2.55,0,3.6,.18,4.2);for(const x of[-1.65,1.65]){campaignBox(g,color,x,.50,0,.10,.9,4.0);for(const z of[-1.92,1.92])campaignBox(g,frame,x,1.5,z,.09,2.1,.09);campaignBox(g,glass,x,1.65,0,.035,1.6,3.8);}for(const z of[-2,2]){campaignBox(g,color,0,.50,z,3.3,.9,.10);campaignBox(g,glass,0,1.65,z,3.2,1.6,.035);}for(const x of[-1.02,1.02])campaignBox(g,frame,x,.52,0,.65,.14,3.5);campaignBox(g,frame,0,3.4,0,.12,1.6,.12);campaignCylinder(g,frame,0,4.2,0,.19,.16);worldGroup.add(g);return g;}
 function civilCreateCableway(){
  const root=civilRegionRoot('MOUNTAIN_CABLEWAY',180,270,500),steel=campaignMaterial(0x687c83,.45),wood=campaignMaterial(0x8e7355),stone=campaignMaterial(0xbdbbae),roof=campaignMaterial(0x557478,.25);
  for(const side of[-1.3,1.3]){const points=Array.from({length:65},(_,i)=>{const p=civilCablePoint(i/64,side);return new THREE.Vector3(p.x,p.y+4.2,p.z);}),curve=new THREE.CatmullRomCurve3(points),mesh=new THREE.Mesh(new THREE.TubeGeometry(curve,128,.045,6,false),steel);root.add(mesh);}
  for(const t of[.25,.57,.82]){const p=civilCablePoint(t),ground=groundHeightAt(p.x,p.z),h=p.y+4.1-ground;campaignCylinder(root,steel,p.x,ground+h/2,p.z,.16,h);const head=campaignBox(root,steel,p.x,p.y+4.05,p.z,3.8,.22,.28);head.rotation.y=p.yaw;}
  for(const station of Object.values({base:CIVIL_CABLE.base,top:CIVIL_CABLE.top})){const{x,z}=station,y=groundHeightAt(x,z);campaignBox(root,stone,x,y-.35,z,13,.7,11);campaignBox(root,wood,x,y+.01,z,12,.02,10);for(const dx of[-5.5,5.5])for(const dz of[-4.5,4.5])campaignCylinder(root,steel,x+dx,y+2.7,z+dz,.12,5.4);campaignBox(root,roof,x,y+5.6,z,14,.25,12);citySign(root,station.label,x,y+3.8,z+5.9,9,1,'#355d65',.65);
   civilBench(root,x-4,z+2);registerInteractable({id:'cable-board-'+station.id,type:'transit',icon:'🚡',label:'Teleférico · '+station.label,actionLabel:'Embarcar',x,z,radius:6.5,priority:1400,available:()=>!player.vehicle&&!player.boating&&!otGames.active&&!currentHouse&&!civilCommunity.ride,action:()=>civilCableMenu(station.id)});
  }
  for(let i=0;i<2;i++)civilCommunity.cabins.push({group:civilCableCabin(i),index:i});
  civilTarget('cable-base','Equipe do teleférico',216.5,243,{icon:'🚡'});civilTarget('cable-top','Mirante do teleférico',153.5,313,{icon:'🚡'});civilTarget('mountain-visitor','Visitante do mirante',140.5,309,{icon:'🧭'});
  addResident('cable-operator','Operadora Elisa',[{x:216,z:240,action:'talk',duration:12},{x:212,z:239,action:'walk'}],0x557f87);addResident('mountain-visitor','Visitante Antônio',[{x:140.5,z:309,action:'photo',duration:12},{x:141.5,z:311,action:'look',duration:12}],0xb38b61);mergeTrafficStatic(root);
 }
 function civilCableMenu(from){
  const station=CIVIL_CABLE[from],destination=from==='base'?'top':'base';openModal('Teleférico da Cordilheira',`<p><b>${station.label} → ${CIVIL_CABLE[destination].label}</b></p><p>Viaje na cabine com a família. Aguarde a chegada para desembarcar. Outros usuários podem embarcar nas vagas livres.</p><div class="modal-actions"><button class="btn primary" data-cable-wait>AGUARDAR E EMBARCAR</button><button class="btn" data-cable-cancel>Cancelar</button></div>`,root=>{root.querySelector('[data-cable-cancel]').onclick=closeModal;root.querySelector('[data-cable-wait]').onclick=()=>{closeModal();civilCommunity.waiting={from,at:airNow(),requested:false};clearMovementInputs();toast('Aguarde perto da estação: a próxima cabine será liberada para embarque.','good',4000);};});
 }
 async function civilCableExit(){
  const r=civilCommunity.ride,station=r&&civilCableTiming(r.cabin).docked;if(!r||!station)return false;const p=CIVIL_CABLE[station],lease=civilMissions.shared?.data.transit?.clients?.[civilNetUid()],confirmed=lease?await civilCommand('cable-leave',{cabin:r.cabin}):false;if(lease&&!confirmed){toast('Aguarde a confirmação do desembarque.','info');return false;}if(confirmed&&station===r.to&&airNow()-r.at>20000&&r.questId?.startsWith('solo-')){civilMissions.solo.ride(r.questId,civilSoloUid(),r.from==='base'?'cable-up':'cable-down',airNow());civilPersist();}civilCommunity.ride=null;document.body.classList.remove('civil-cable-riding');player.x=p.x+3.2;player.z=p.z+3.4;player.y=groundHeightAt(player.x,player.z);player.vx=player.vy=player.vz=0;player.sitUntil=0;player.grounded=true;clearMovementInputs();rememberSafePlayerPosition(true);savePlayerPosition(true);saveState(true);document.getElementById('civil-cable-hud')?.remove();return true;
 }
 function civilCableWaitingHUD(){let ui=document.getElementById('civil-cable-waiting');const w=civilCommunity.waiting;if(!w){ui?.remove();return;}if(!ui){ui=document.createElement('aside');ui.id='civil-cable-waiting';ui.innerHTML='<span></span><button class="btn" type="button">CANCELAR</button>';document.getElementById('game').append(ui);ui.querySelector('button').onclick=()=>{civilCommunity.waiting=null;ui.remove();};}const now=airNow()/1000,wait=Math.min(...[0,1].map(i=>{const p=((now+i*56)%112+112)%112,t=civilCableTiming(i);return t.docked===w.from&&t.wait>1.2?0:((w.from==='base'?112:56)-p+112)%112;}));ui.querySelector('span').textContent=w.requested?'Confirmando as vagas da família…':wait<1?'Cabine chegando · aguarde aqui':'Próxima cabine em '+Math.ceil(wait)+' s';}
 function updateCivilCablePassenger(){
  const r=civilCommunity.ride;if(!r)return;document.body.classList.add('civil-cable-riding');const cabin=civilCommunity.cabins[r.cabin],timing=civilCableTiming(r.cabin),seat=r.startSeat||0,x=seat<4?-1.00:1.00,z=-1.25+(seat%4)*.82,p=civilCablePoint(timing.t,r.cabin?1.3:-1.3),s=Math.sin(p.yaw),c=Math.cos(p.yaw);
  player.x=p.x+x*c+z*s;player.z=p.z+z*c-x*s;player.y=p.y+.18;player.facing=p.yaw+(seat<4?Math.PI/2:-Math.PI/2);player.vx=player.vy=player.vz=0;player.grounded=true;player.sitUntil=performance.now()+500;clearMovementInputs();
  let ui=document.getElementById('civil-cable-hud');if(!ui){ui=document.createElement('aside');ui.id='civil-cable-hud';ui.innerHTML='<b></b><button class="btn primary" data-cable-exit>DESEMBARCAR</button>';document.getElementById('game').append(ui);ui.querySelector('button').onclick=civilCableExit;}ui.querySelector('b').textContent=timing.docked?CIVIL_CABLE[timing.docked].label:'Teleférico · destino: '+CIVIL_CABLE[r.to].label;ui.querySelector('button').disabled=!timing.docked;
 }
 const civilPlayerBefore=updatePlayer;updatePlayer=function(dt){if(civilCommunity.ride){updateCivilCablePassenger();return;}if(civilSled.ride&&civilUpdateSled(dt))return;return civilPlayerBefore(dt);};
 const civilSledContextBefore=updateContext;updateContext=function(force=false){
  if(!civilSled.ride)return civilSledContextBefore(force);
  currentContext={id:'campos-sled-exit',type:'activity',icon:'🛷',label:'Trenó · '+Math.round(civilSled.ride.speed*3.6)+' km/h',radius:999,action:()=>civilStopSled(false)};
  currentVehicleContext=null;lastContextId='campos-sled-exit';
  els.contextPrompt.hidden=false;els.contextIcon.textContent='🛷';els.contextLabel.textContent=currentContext.label;els.contextHint.textContent='Avance, freie e guie · AÇÃO para sair';
  const span=els.actionBtn.querySelector('span'),icon=els.actionBtn.querySelector('b');if(span)span.textContent='Sair';if(icon)icon.textContent='🛷';
  els.actionBtn.classList.remove('pulse');
 };
 const civilSledJumpBefore=requestJump;requestJump=function(){if(!civilSled.ride)return civilSledJumpBefore();};
 const civilSledHomeBefore=returnHome;returnHome=function(...args){if(civilSled.ride)civilStopSled(false);return civilSledHomeBefore(...args);};
 const civilSledRecoverBefore=recoverPlayerToLastSafe;recoverPlayerToLastSafe=function(...args){if(civilSled.ride)civilStopSled(false);return civilSledRecoverBefore(...args);};
 const civilCameraBefore=updateCamera;updateCamera=function(dt){if(!civilCommunity.ride)return civilCameraBefore(dt);const r=civilCommunity.ride,p=civilCablePoint(civilCableTiming(r.cabin).t,r.cabin?1.3:-1.3),target=new THREE.Vector3(p.x+10,p.y+6,p.z+12);target.y=Math.max(target.y,groundHeightAt(target.x,target.z)+4);camera.position.lerp(target,1-Math.exp(-dt*4));camera.lookAt(p.x,p.y+1.1,p.z);camera.fov=62;camera.updateProjectionMatrix();};
 const civilPoseResidentBefore=poseResident;poseResident=function(n,action,time,seat){civilPoseResidentBefore(n,action,time,seat);if(n.civilSkater){n.limbs.leftLeg.rotation.x=-.1-Math.max(0,Math.sin(time*3))*.30;n.limbs.rightLeg.rotation.x=-.1-Math.max(0,-Math.sin(time*3))*.30;n.limbs.leftArm.rotation.z=.18;n.limbs.rightArm.rotation.z=-.18;}if(action==='photo'){n.limbs.leftArm.rotation.x=n.limbs.rightArm.rotation.x=-1.25;}if(action==='volley'){const swing=Math.max(0,Math.sin(time*1.7+n.phase));n.limbs.leftArm.rotation.x=n.limbs.rightArm.rotation.x=-1.5-swing*.8;}if(action==='sandcastle'){n.group.position.y-=.28;n.limbs.leftLeg.rotation.x=n.limbs.rightLeg.rotation.x=-.5;n.limbs.leftArm.rotation.x=-.8+Math.sin(time*3)*.25;n.limbs.rightArm.rotation.x=-.8-Math.sin(time*3)*.25;}};
 function civilSkyEnvironment(){
  if(civilCommunity.sky||!renderer)return;const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256;const c=canvas.getContext('2d'),gradient=c.createLinearGradient(0,0,0,256);gradient.addColorStop(0,'#4c7eae');gradient.addColorStop(.48,'#b7d5dd');gradient.addColorStop(.54,'#dbe2d2');gradient.addColorStop(1,'#566e57');c.fillStyle=gradient;c.fillRect(0,0,512,256);
  for(let i=0;i<12;i++){c.fillStyle='rgba(255,255,250,.45)';c.beginPath();c.ellipse((i*79+21)%512,64+(i%4)*11,14+(i%3)*8,3+(i%2)*2,0,0,Math.PI*2);c.fill();}const sun=c.createRadialGradient(380,60,1,380,60,31);sun.addColorStop(0,'rgba(255,244,215,.95)');sun.addColorStop(1,'rgba(255,244,215,0)');c.fillStyle=sun;c.fillRect(345,25,70,70);
  const texture=new THREE.CanvasTexture(canvas);texture.encoding=THREE.sRGBEncoding;texture.mapping=THREE.UVMapping;texture.generateMipmaps=false;texture.minFilter=THREE.LinearFilter;texture.magFilter=THREE.LinearFilter;texture.wrapS=THREE.ClampToEdgeWrapping;texture.wrapT=THREE.ClampToEdgeWrapping;texture.needsUpdate=true;const sky=new THREE.Mesh(new THREE.SphereGeometry(1500,32,20),new THREE.MeshBasicMaterial({map:texture,side:THREE.BackSide,fog:false,depthWrite:false,toneMapped:false}));sky.name='CIVIL_SKY_PANORAMA';sky.renderOrder=-1000;sky.frustumCulled=false;scene.add(sky);civilCommunity.sky=sky;
  try{if(qualityTier()!=='high')return;const generator=new THREE.PMREMGenerator(renderer);civilCommunity.environment=generator.fromEquirectangular(texture);scene.environment=civilCommunity.environment.texture;generator.dispose();}catch{}
 }
 function createCivilCommunity(){
  if(civilCommunity.ready||!cordillera.ready)return;civilCreateHomes();civilCreateBeach();civilCreateSnowAndMountainLife();civilCreateCableway();civilSkyEnvironment();
  const shop=cityCoast.shops.get('shop-aurora-1');civilTarget('aurora-market','Mercado de Nova Aurora',shop?.navX??332,shop?.navZ??-53,{icon:'🛒',shopId:'shop-aurora-1'});
  const fire=world.fireStation||world.houses.find(h=>/fire|bombeiro/.test(h.id));civilTarget('civil-fire-desk','Equipe dos bombeiros',fire?.x??-38,(fire?.z??-36)+5,{icon:'🚒'});
  civilTarget('civil-police-desk','Policial Marta · travessia segura',309,43,{icon:'🚓'});addResident('civil-police-agent','Policial Marta',[{x:309,z:43,action:'talk',duration:14},{x:311,z:44,action:'look',duration:8}],0x39596f);
  for(let i=0;i<3;i++){const x=300+i*3;civilTarget('crossing-cone-'+i,'Cones da travessia',x,38,{icon:'🚧'});}civilTarget('crossing-neighbor','Acompanhar o morador',300,46,{icon:'🚶'});
  civilCommunity.ready=true;world.navCache?.clear?.();
 }
 function updateCivilCommunity(){
  createCivilCommunity();if(!civilCommunity.ready)return;const now=airNow()/1000,focus=otGamesFocus();for(const r of civilCommunity.roots)r.root.visible=Math.hypot(focus.x-r.x,focus.z-r.z)<r.range;
  if(soloLight){for(const b of civilCommunity.seaTraffic||[])b.group.visible=false;for(const s of civilCommunity.surfers||[]){s.npc.group.visible=false;s.board.visible=false;}for(const s of civilCommunity.sledders||[])s.npc.group.visible=false;}else updateCivilCoastVisitors(now,focus);
  for(const c of civilCommunity.cabins){const p=civilCablePoint(civilCableTiming(c.index).t,c.index?1.3:-1.3);c.group.position.set(p.x,p.y,p.z);c.group.rotation.y=p.yaw;c.group.visible=Math.hypot(focus.x-p.x,focus.z-p.z)<500;}
  if(civilCommunity.waiting){const w=civilCommunity.waiting,s=CIVIL_CABLE[w.from];if(player.vehicle||otGames.active||Math.hypot(player.x-s.x,player.z-s.z)>12){civilCommunity.waiting=null;toast('Embarque cancelado: você se afastou da estação.','warn');}else if(!w.requested){const c=civilCommunity.cabins.find(c=>civilCableTiming(c.index).docked===w.from&&civilCableTiming(c.index).wait>1.2);if(c){w.requested=true;civilCommand('cable-claim',{from:w.from,cabin:c.index,count:Math.max(1,normalizeFamilyParty(familyProgress().party).members.length),questId:civilCurrent()?.r.id||''}).then(ok=>{if(!ok&&civilCommunity.waiting===w)w.requested=false;}).catch(()=>{w.requested=false;});}}}
  civilCableWaitingHUD();
  if(civilCommunity.ball){const b=civilCommunity.ball,t=((now-b.at)%b.duration+b.duration)%b.duration/b.duration;if(now-b.at>b.duration&&b.duration<4){b.from={x:-316,z:503};b.to={x:-304,z:503};b.duration=4;b.at=now;}const f=t<.5?t*2:2-t*2;b.mesh.position.set(lerp(b.from.x,b.to.x,f),1.3+3.6*Math.sin(f*Math.PI),lerp(b.from.z,b.to.z,f));b.mesh.rotation.z=now*2;}
  for(const s of civilCommunity.sledders){const t=((now+s.phase)%18)/18,down=t<.38,f=down?t/.38:1-(t-.38)/.62,x=lerp(113,93,f)+s.track*1.7,z=lerp(295,270,f)-s.track*1.4,y=groundHeightAt(x,z);s.sled.position.set(x,y+.02,z);s.sled.rotation.y=Math.atan2(93-113,270-295)+(down?0:Math.PI);s.npc.group.position.set(x,y+.16,z);s.npc.group.rotation.y=s.sled.rotation.y;s.npc.limbs.leftLeg.rotation.x=s.npc.limbs.rightLeg.rotation.x=-1.3;s.npc.limbs.leftArm.rotation.x=s.npc.limbs.rightArm.rotation.x=-.7;s.sled.visible=s.npc.group.visible=Math.hypot(focus.x-x,focus.z-z)<160;}
  civilCommunity.sky?.position.copy(camera.position);
 }
 const civilExpansionBefore=updateWorldExpansion;updateWorldExpansion=function(){civilExpansionBefore();updateCivilCommunity();updateCivilMissions();};
 const civilExploreBefore=worldExploreLocations;worldExploreLocations=function(){return[...civilExploreBefore(),{id:'campos-sled-start',name:'Campos do Jordão · trenó da serra',x:125,z:295,navX:125,navZ:295,icon:'🛷',group:'Montanhas',description:'Controle aceleração, freio e direção durante a descida.'},...civilCommunity.houses.map(h=>({id:h.id,name:h.name,label:h.name,x:h.x,z:h.z,navX:h.x,navZ:h.z+5,icon:'🏡',group:'Casas e vizinhos',description:'Casa visitável com cozinha, quarto, sala, jardim e ações do personagem.'})),{id:'cable-base',name:'Teleférico · Estação Vale',x:210,z:235,navX:213.2,navZ:238.4,icon:'🚡',group:'Montanhas',description:'Embarque na cabine para subir ao mirante da cordilheira.'},{id:'cable-top',name:'Teleférico · Estação Mirante',x:147,z:305,navX:150.2,navZ:308.4,icon:'🚡',group:'Montanhas',description:'Mirante, visitantes e retorno pelo teleférico.'},...['balloon-coast','balloon-snow','balloon-serra'].map(id=>{const p=campaignAircraftPose(id);return{id:'campaign-'+id,name:p.label,label:p.label,icon:'🎈',group:'Balões',...p,navX:p.x+4,navZ:p.z};})];};
 Object.assign(CHARACTER_ACTIVITIES,{garden:['Regando o jardim',4],sandcastle:['Construindo castelo de areia',4.5],civil:['Ajudando no objetivo',2.7]});
 window.OT_CIVIL_COMMUNITY={diagnostics:()=>({ready:civilCommunity.ready,houses:civilCommunity.houses.map(h=>({id:h.id,x:h.x,z:h.z,interactive:neighborhoodHome.houses.has(h.id)})),targets:[...civilCommunity.targets.values()].map(p=>({...p})),cable:{stations:CIVIL_CABLE,cabins:civilCommunity.cabins.map(c=>({id:c.index,...civilCableTiming(c.index),position:c.group.position.toArray()})),ride:civilCommunity.ride,waiting:civilCommunity.waiting},surfers:civilCommunity.surfers.map(s=>({id:s.npc.id,position:s.npc.group.position.toArray(),visible:s.npc.group.visible,board:s.board.visible})),seaTraffic:civilCommunity.seaTraffic.map(b=>({name:b.group.name,position:b.group.position.toArray(),visible:b.group.visible,crew:b.crew.length})),balloons:cordillera.balloons.length,sky:!!civilCommunity.sky,environment:!!scene?.environment,sledRide:{ready:civilSled.ready,active:!!civilSled.ride,distance:civilSled.ride?.distance||0,speed:civilSled.ride?.speed||0,track:CIVIL_SLED_TRACK},sledders:civilCommunity.sledders.map(s=>({id:s.npc.id,position:s.npc.group.position.toArray()}))})};
