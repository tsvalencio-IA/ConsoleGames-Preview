/** Extended collection, appropriate parking, seating and transport animation. */
// @otthi-module-body
  const brazilCollection={ready:false,group:null,pose:new WeakMap(),lastAt:0,center:{x:-266,z:-55},pickupX:-249};
  function brazilDepotVehicle(id){const entry=playerVehicleCatalogEntry(id),key=entry?.model||window.OTBrazilExpansion.legacy[id]||'';return key==='constellation'||!!(window.OTBrazilExpansion.catalog[key]?.bus||window.OTBrazilExpansion.catalog[key]?.articulated);}
  function brazilDepotPickup(number=1){const i=clamp(Math.round(Number(String(number).replace('H',''))||1),1,3);return{x:brazilCollection.pickupX,z:-43+(i-1)*8,heading:Math.PI/2,slot:'H'+i,depot:true};}
  function brazilCollectionPoint(slot,id=''){
    const heavy=OTTHI_PLAYER_VEHICLE_CATALOG.filter(e=>brazilDepotVehicle(e.id)),hi=heavy.findIndex(e=>e.id===id);if(hi>=0)return{x:-280,z:-83+hi*6.8,heading:Math.PI/2,slot:String(slot),depot:true};
    const fresh=window.OTBrazilExpansion.garage.filter(e=>!brazilDepotVehicle(e.id)),fi=fresh.findIndex(e=>e.id===id),old=OTTHI_PLAYER_VEHICLE_CATALOG.filter(e=>!e.model),oi=old.findIndex(e=>e.id===id),n=id?(fi>=0?fi:fresh.length+Math.max(0,oi)):Math.max(0,Number(slot)-22);return{x:-268+(n%6)*5.1,z:-83+Math.floor(n/6)*3.7,heading:Math.PI/2,slot:String(slot),depot:true};
  }
  const brazilPreviousGarageSlot=playerGarageSlot,brazilPreviousDisplaySlot=playerGarageDisplaySlot;
  playerGarageSlot=function(number=1,id=''){return brazilDepotVehicle(id)?brazilDepotPickup(number):brazilPreviousGarageSlot(number);};
  playerGarageDisplaySlot=function(number=4,id=''){return brazilCollectionPoint(number,id);};
  function createBrazilCollection(){
    if(brazilCollection.ready||!worldGroup||!worldExpansion.ready)return;
    const c=brazilCollection.center,g=new THREE.Group();g.name='OTTHI_FLEET_COLLECTION';worldGroup.add(g);brazilCollection.group=g;
    premiumBox(68,.08,74,0x4a5157,c.x,.04,c.z,g);for(const[x,z,w,d]of[[c.x-33.9,-58.5,.14,67],[c.x,c.z-36.9,68,.14],[c.x,c.z+36.9,68,.14]]){premiumBox(w,.48,d,0xc5cbd0,x,.26,z,g);registerCollider(x,z,w,d,{fleetCollection:true});}
    for(let slot=22;slot<68;slot++){const p=brazilCollectionPoint(slot);premiumBox(4.80,.015,.06,0xe8cf72,p.x,.09,p.z-1.45,g);premiumBox(.06,.015,2.85,0xe8cf72,p.x-2.44,.09,p.z,g);}
    const heavy=OTTHI_PLAYER_VEHICLE_CATALOG.filter(e=>brazilDepotVehicle(e.id));for(let i=0;i<heavy.length;i++){const p=brazilCollectionPoint(4,heavy[i].id);premiumBox(13.0,.015,.06,0xe8cf72,p.x-3.7,.09,p.z-2.3,g);}
    for(let n=1;n<=3;n++){const p=brazilDepotPickup(n);premiumBox(13.0,.015,.08,0xa6d0c2,p.x-3.7,.09,p.z-2.5,g);}
    const sign=new THREE.Mesh(new THREE.PlaneGeometry(8.8,1.15),new THREE.MeshStandardMaterial({map:signTexture('PÁTIO OT · TRANSPORTES','#1b3c51','#e5f0ea'),side:THREE.DoubleSide,roughness:.65}));sign.position.set(-232,2.6,-55);sign.rotation.y=Math.PI/2;g.add(sign);
    registerInteractable({id:'brazil-collection',type:'garage',icon:'🚘',label:'Garagem de transportes',x:-235,z:-55,radius:4,priority:345,action:openPlayerGarage});brazilCollection.ready=true;
  }
  const brazilPreviousLocations=expansionMapLocations;
  expansionMapLocations=function(){return [...brazilPreviousLocations(),{id:'brazil-collection',name:'Pátio OT · transportes',icon:'🚘',group:'Veículos',x:-235,z:-55,navX:-229,navZ:-55,description:'Pátio público de transportes com acesso à rodovia e à concessionária de caminhões. A sua garagem particular fica ao lado de casa.'}];};
  const brazilPreviousCapacity=vehiclePassengerSeatCapacity;
  vehiclePassengerSeatCapacity=function(body='',kind='',model=''){const seats=window.OTBrazilVehicles?.definition(model)?.seats;if(seats?.length)return Math.max(0,seats.length-1);const spec=window.OTBrazilExpansion.catalog[model];if(spec?.singleSeat)return 0;if(spec?.twoSeats)return 1;if(spec?.bus)return 5;return brazilPreviousCapacity(body,kind);};
  function brazilSpecialFootprint(v){const model=v?.group?.userData?.brazilRoot||v?.userData?.brazilRoot,data=model?.userData;if(!data?.bus&&!data?.articulated)return null;return{front:Number(data.front),rear:Number(data.rear),halfWidth:data.bus?1.03:1.02,trailerAngle:model.getObjectByName('articulated-trailer')?.rotation.y||0};}
  function brazilParkedContains(v,x,z,margin=.0){const root=v?.group?.userData?.brazilRoot||v?.userData?.brazilRoot,data=root?.userData,group=v?.group||v,dx=x-group?.position?.x,dz=z-group?.position?.z;
    // A conservative enclosing square rejects distant probes before walking
    // trailer rigs or calculating rotations. The existing precise predicate
    // still decides every possible contact, including articulated vehicles.
    if(data&&Number.isFinite(margin)&&Number.isFinite(data.front)&&Number.isFinite(data.rear)){
      const width=data.bus?1.03:data.articulated?1.02:data.halfWidth||.76;
      const extent=Math.max(Math.abs(width+margin)+Math.max(Math.abs(data.front+margin),Math.abs(data.rear-margin)),data.articulated?10.27+2*Math.abs(margin):0);
      if(Number.isFinite(extent)&&(Math.abs(dx)>extent||Math.abs(dz)>extent))return false;
    }
    const f=brazilSpecialFootprint(v)||(data?{front:data.front,rear:data.rear,halfWidth:data.halfWidth||.76,trailerAngle:0}:null);if(!f)return null;const heading=Number(group.rotation.y||0),lx=dx*Math.cos(heading)-dz*Math.sin(heading),lz=dx*Math.sin(heading)+dz*Math.cos(heading);if(!Number.isFinite(lx)||!Number.isFinite(lz))return false;
    if(!f.trailerAngle)return Math.abs(lx)<f.halfWidth+margin&&lz<f.front+margin&&lz>f.rear-margin;
    if(Math.abs(lx)<1.02+margin&&lz<1.64+margin&&lz>-2.3-margin)return true;const tz=lz+1.50,a=f.trailerAngle,tx=lx*Math.cos(a)-tz*Math.sin(a),zz=lx*Math.sin(a)+tz*Math.cos(a);return Math.abs(tx)<1.02+margin&&zz<.6+margin&&zz>-7.75-margin;
  }
  function brazilDriveProbes(v,heading){const f=brazilSpecialFootprint(v);if(!f)return null;const local=[];const addSection=(front,rear,width,angle=0,pivot=0)=>{for(let z=rear;z<=front+.01;z+=.65)for(const x of[-width,0,width])local.push([x*Math.cos(angle)+z*Math.sin(angle),pivot-x*Math.sin(angle)+z*Math.cos(angle)]);for(const x of[-width,0,width])local.push([x*Math.cos(angle)+front*Math.sin(angle),pivot-x*Math.sin(angle)+front*Math.cos(angle)]);};if(f.trailerAngle||v?.group?.userData?.brazilRoot?.userData.articulated){addSection(1.64,-2.3,.86);addSection(.6,-7.75,.90,f.trailerAngle,-1.5);}else addSection(f.front,f.rear,.91);return local.map(([x,z])=>[x*Math.cos(heading)+z*Math.sin(heading),-x*Math.sin(heading)+z*Math.cos(heading),.24]);}
  const brazilTransportRigs=new WeakMap();
  function animateBrazilTransport(group){
    const root=group?.userData?.brazilRoot;if(!root||!group.visible)return;let rig=brazilTransportRigs.get(root);if(!rig){rig={pedal:root.getObjectByName('pedal-crank'),trailer:root.getObjectByName('articulated-trailer')};brazilTransportRigs.set(root,rig);}if(!rig.pedal&&!rig.trailer)return;group.updateWorldMatrix(true,false);const q=group.getWorldQuaternion(new THREE.Quaternion()),v=group.getWorldPosition(new THREE.Vector3()),dir=new THREE.Vector3(0,0,1).applyQuaternion(q),yaw=Math.atan2(dir.x,dir.z),oldPose=brazilCollection.pose.get(group),prior=oldPose?.root===root?oldPose:null,initialAngle=rig.trailer?.rotation.y||0;brazilCollection.pose.set(group,{root,x:v.x,z:v.z,yaw,trailerYaw:prior?.trailerYaw??yaw+initialAngle});if(!prior)return;const dx=v.x-prior.x,dz=v.z-prior.z,distance=Math.hypot(dx,dz),signed=dx*Math.sin(yaw)+dz*Math.cos(yaw);if(distance>20){brazilCollection.pose.get(group).trailerYaw=yaw+initialAngle;return;}
    const pedal=rig.pedal;if(pedal)pedal.rotation.x-=signed*2.7;
    const trailer=rig.trailer;if(trailer){const wb=root.userData.trailer?.wheelbase||6.35,base=prior.trailerYaw??yaw,turn=Math.atan2(Math.sin(yaw-base),Math.cos(yaw-base)),next=base+Math.sin(turn)*signed/wb,angle=clamp(Math.atan2(Math.sin(next-yaw),Math.cos(next-yaw)),-1.10,1.10);trailer.rotation.y=angle;brazilCollection.pose.get(group).trailerYaw=yaw+angle;group.userData.brazilArticulation=angle;}
  }
  function attachBrazilTransit(){if(soloLight)return;for(const bus of world.buses||[]){if(bus.group.userData.brazilRoot)continue;bus.brazilModel='attivi';bus.bodyType='truck';bus.kind='bus';brazilAttach(bus.group,{id:bus.id,brazilModel:'attivi',bodyType:'truck',kind:'bus',appearance:{primary:bus.route.color}},{});bus.wheels=bus.group.userData.wheels;bus.seatOffset?.set(.52,.94,.55);}}
  function addBrazilCollectionTraffic(){if(soloLight)return;if(typeof ensureCompleteBrazilTraffic==='function')ensureCompleteBrazilTraffic();}

  const brazilPreviousWorldUpdate=updateWorldExpansion;
  updateWorldExpansion=function(){brazilPreviousWorldUpdate();createBrazilCollection();attachBrazilTransit();addBrazilCollectionTraffic();if(soloLight){if(player.vehicle)animateBrazilTransport(vehicleVisual);for(const ghost of world.ghosts?.values?.()||[])if(ghost.userData.carVisual)animateBrazilTransport(ghost.userData.carVisual);return;}for(const v of [...brazilAllVehicles(),...(world.ottoviasTraffic||[]),...(world.buses||[]),...(world.npcs||[]).filter(n=>n.mobility).map(n=>({group:n.mobility.ride}))])animateBrazilTransport(v.group);if(player.vehicle)animateBrazilTransport(vehicleVisual);for(const ghost of world.ghosts?.values?.()||[])if(ghost.userData.carVisual)animateBrazilTransport(ghost.userData.carVisual);};
  const brazilPreviousDrive=updateVehiclePhysics;
  updateVehiclePhysics=function(dt,ix,iz){const key=currentVehicleRef()?.brazilModel||'',limited={bicycle:{max:7.5,accel:.35,turn:.8},mobylette:{max:11,accel:.55,turn:.9},dinossauro:{max:16,accel:.45,turn:.6},attivi:{max:16,accel:.5,turn:.6},doubledeck:{max:16,accel:.4,turn:.5},semi:{max:15,accel:.35,turn:.42},fuel:{max:15,accel:.32,turn:.42}}[key],before=player.car.speed,heading=player.car.heading;brazilPreviousDrive(dt,ix,iz);if(!limited||player.car.passengerOf)return;const car=player.car,nativeSpeed=car.speed,nativeHeading=car.heading;if(Math.abs(nativeSpeed)>Math.abs(before))car.speed=before+(nativeSpeed-before)*limited.accel;car.speed=clamp(car.speed,-limited.max*.35,limited.max);const delta=Math.atan2(Math.sin(nativeHeading-heading),Math.cos(nativeHeading-heading));car.heading=heading+delta*limited.turn;player.facing=car.heading;const correction=car.heading-nativeHeading,ratio=Math.abs(nativeSpeed)>.001?car.speed/nativeSpeed:1,vx=player.vx,vz=player.vz;player.vx=(vx*Math.cos(correction)+vz*Math.sin(correction))*ratio;player.vz=(-vx*Math.sin(correction)+vz*Math.cos(correction))*ratio;};
  const brazilPreviousEngine=startEngineSound;
  startEngineSound=function(){if(['bicycle','attivi'].includes(currentVehicleRef()?.brazilModel))return;return brazilPreviousEngine();};
  const brazilPreviousExit=exitVehicle;
  exitVehicle=function(...args){const vehicle=currentVehicleRef(),angle=vehicleVisual?.userData?.brazilRoot?.getObjectByName('articulated-trailer')?.rotation.y,result=brazilPreviousExit(...args);if(result&&vehicle&&Number.isFinite(angle)){const trailer=vehicle.group.userData.brazilRoot?.getObjectByName('articulated-trailer');if(trailer)trailer.rotation.y=angle;brazilCollection.pose.delete(vehicle.group);if(state.vehicles.parked[vehicle.id])state.vehicles.parked[vehicle.id].trailerAngle=+angle.toFixed(4);saveState(true);}return result;};
  window.OTTHI_FLEET_COLLECTION={diagnostics:()=>({ready:brazilCollection.ready,center:{...brazilCollection.center},entries:OTTHI_PLAYER_VEHICLE_CATALOG.length,models:Object.keys(window.OTBrazilVehicles.catalog).length,buses:(world.buses||[]).map(b=>({id:b.id,model:b.group.userData.brazilModel,routeBoard:!!b.group.getObjectByName('bus-route-board')?.visible})),parking:OTTHI_PLAYER_VEHICLE_CATALOG.map(e=>({id:e.id,pickup:playerGarageSlot(1,e.id),display:playerGarageDisplaySlot(garageDisplaySlot(e.id)||22,e.id)}))})};
