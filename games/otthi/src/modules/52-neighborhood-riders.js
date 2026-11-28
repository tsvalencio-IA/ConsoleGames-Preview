/** The user's own avatar rides two-wheel vehicles without replacing the walking rig. */
// @otthi-module-body
  const neighborhoodRider={local:null,hip:new WeakMap(),height:new WeakMap()};
  function motorcycleModel(key){return !!window.OTBrazilExpansion.catalog[key]?.twoWheeler;}
  function riderHipHeight(avatar,ghost){
    if(neighborhoodRider.hip.has(avatar))return neighborhoodRider.hip.get(avatar);
    const visual=ghost.userData.familyAvatar;let y=.92;
    if(visual?.byName){const hips=['hip-1','hip1'].map(n=>visual.byName[n]).filter(Boolean);if(hips.length){avatar.updateWorldMatrix(true,true);y=hips.reduce((sum,b)=>sum+avatar.worldToLocal(b.getWorldPosition(new THREE.Vector3())).y,0)/hips.length;}}
    neighborhoodRider.hip.set(avatar,y);return y;
  }
  function neighborhoodAvatarHeight(avatar){
    if(neighborhoodRider.height.has(avatar))return neighborhoodRider.height.get(avatar);
    avatar.updateWorldMatrix(true,true);const size=new THREE.Box3().setFromObject(avatar).getSize(new THREE.Vector3()),height=Math.max(.1,size.y/(avatar.scale.y||1));neighborhoodRider.height.set(avatar,height);return height;
  }
  function motorcycleAvatarScale(avatar){return clamp(1.4/neighborhoodAvatarHeight(avatar),.24,1.15);}
  function poseMotorcycleAvatar(ghost,driver=true){
    const family=ghost.userData.familyAvatar,limbs=ghost.userData.limbs||{};
    if(family){
      familyAnimateAvatar(family,limbs,{sitting:true,time:familyWorld.clock});
      for(const side of[-1,1]){const shoulder=family.byName['shoulder'+side],elbow=family.byName['elbow'+side];if(shoulder){shoulder.rotation.x=driver?-1.04:-.28;shoulder.rotation.z=side*(driver?-.13:.05);}if(elbow)elbow.rotation.x=driver?-.28:-.12;}
    }else{
      for(const name of['leftArm','rightArm'])if(limbs[name]){limbs[name].rotation.x=driver?-1.12:-.28;limbs[name].rotation.z=(name==='leftArm'?1:-1)*(driver?.11:.035);}
      for(const name of['leftLeg','rightLeg'])if(limbs[name])limbs[name].rotation.x=-1.02;
    }
  }
  function clearMotorcycleRider(){const r=neighborhoodRider.local;if(!r)return;disposeGhostAvatar(r.avatar);r.host.remove(r.avatar);r.host.parent?.remove(r.host);neighborhoodRider.local=null;}
  function localMotorcycleRide(){
    if(!player.vehicle)return null;
    if(player.car.passengerOf){const ghost=world.ghosts.get(player.car.passengerOf),target=ghost?.userData.target,key=target?.vehicleAppearance?.brazilModel;if(!motorcycleModel(key))return null;return{model:key,parent:ghost.userData.carVisual?.userData.brazilRoot,seat:multiplayerVehiclePassengerSeatIndex(player.car.passengerOf,sharedWorldOwnId()),owner:player.car.passengerOf};}
    const model=currentVehicleRef()?.brazilModel;if(!motorcycleModel(model))return null;return{model,parent:vehicleVisual.userData.brazilRoot,seat:-1,owner:sharedWorldOwnId()};
  }
  function updateMotorcycleRiders(){
    const ride=localMotorcycleRide();
    if(!ride?.parent){clearMotorcycleRider();}
    else{
      const avatar=multiplayerAvatarDescriptor(),signature=[ride.owner,ride.model,ride.seat,multiplayerAvatarSignature(avatar),familyWorld.ready].join('|');let r=neighborhoodRider.local;
      if(!r||r.signature!==signature||r.host.parent!==ride.parent){
        clearMotorcycleRider();const host=new THREE.Group(),body=new THREE.Group();host.name='OTTHI_LOCAL_MOTORCYCLE_RIDER';host.userData.avatar=body;host.add(body);ride.parent.add(host);buildRemoteAvatarVisual(host,avatar);r=neighborhoodRider.local={host,avatar:body,signature,model:ride.model};
      }
      const seat=brazilSeatOffset(ride.model,ride.seat),scale=motorcycleAvatarScale(r.avatar);r.host.position.set(seat.x,seat.y,seat.z);r.host.visible=true;r.avatar.visible=true;r.avatar.scale.setScalar(scale);poseMotorcycleAvatar(r.host,ride.seat<0);r.avatar.position.y=-riderHipHeight(r.avatar,r.host)*scale;
      // The family controller already has a ride actor. Display the selected
      // avatar once, with its pelvis on the seat rather than floating above it.
      if(familyCarry.ride?.owner===sharedWorldOwnId()){const actor=familyWorld.actors[familyCarry.ride.controller];if(actor?.ridePose){actor.group.visible=false;if(actor.label)actor.label.visible=false;}}
    }
    for(const[uid,ghost]of world.ghosts){
      const target=ghost.userData.target||{},vehicle=target.vehicleRole==='passenger'?multiplayerVehicleHostPresence(target.vehiclePassengerOf):target,key=vehicle?.vehicleAppearance?.brazilModel;if(!target.vehicle||!motorcycleModel(key)||!ghost.userData.avatar)continue;
      const driver=target.vehicleRole!=='passenger',index=driver?-1:multiplayerVehiclePassengerSeatIndex(target.vehiclePassengerOf,uid),seat=brazilSeatOffset(key,index),avatar=ghost.userData.avatar,scale=motorcycleAvatarScale(avatar);avatar.scale.setScalar(scale);poseMotorcycleAvatar(ghost,driver);avatar.position.y=seat.y-riderHipHeight(avatar,ghost)*scale;
      if(familyCarry.ride?.owner===uid){const actor=familyWorld.actors[familyCarry.ride.controller];if(actor?.ridePose)actor.group.visible=false;}
    }
  }
  const neighborhoodPreviousFamilyVisuals=updateFamilyPlayableVisuals;
  updateFamilyPlayableVisuals=function(){neighborhoodPreviousFamilyVisuals();updateMotorcycleRiders();};
  window.OTTHI_MOTORCYCLE_RIDER={diagnostics:()=>{const r=neighborhoodRider.local;return{active:!!r,model:r?.model||'',scale:r?.avatar.scale.x||0,visible:!!r?.host.visible&&!!r?.host.parent&&!!r?.avatar.visible,theme:r?.avatar.userData.toyTheme||'',meshes:r?(()=>{let n=0;r.avatar.traverse(o=>{if(o.isMesh)n++;});return n;})():0,position:r?.host.getWorldPosition(new THREE.Vector3()).toArray()||null,walkingAvatarVisible:playerModel?.visible!==false};}};

// The jet ski uses the same approved avatar renderer as the motorcycle,
// but its saddle, grips and footboards belong to the existing hull model.
const jetSkiPilot={local:null};
const JET_SKI_CONTACTS={pelvis:[0,.81,-.02],grips:[[ -.30,1.065,.57],[.30,1.065,.57]],feet:[[-.39,.46,-.34],[.39,.46,-.34]]};
function jetSkiModel(group){return group?.name==='RIO_JET_SKI'?group:group?.userData?.seaModel?.name==='RIO_JET_SKI'?group.userData.seaModel:null;}
function jetSkiAimJoint(bone,axis,target){
  if(!bone?.parent||axis.lengthSq()<1e-9)return;
  bone.parent.updateWorldMatrix(true,false);
  const dir=bone.parent.worldToLocal(target.clone()).sub(bone.position);
  if(dir.lengthSq()>1e-9)bone.quaternion.setFromUnitVectors(axis.clone().normalize(),dir.normalize());
  bone.updateWorldMatrix(false,true);
}
function jetSkiSolveLimb(upper,lower,end,target,pole,boat){
  if(!upper||!lower||!end)return;
  upper.updateWorldMatrix(true,true);
  const origin=upper.getWorldPosition(new THREE.Vector3()),delta=target.clone().sub(origin),length=delta.length();
  if(length<1e-6)return;
  const l1=lower.getWorldPosition(new THREE.Vector3()).distanceTo(origin),l2=end.getWorldPosition(new THREE.Vector3()).distanceTo(lower.getWorldPosition(new THREE.Vector3()));
  if(l1<1e-6||l2<1e-6)return;
  const d=clamp(length,Math.abs(l1-l2)+.0001,l1+l2-.0001),axis=delta.multiplyScalar(1/length);
  const bend=pole.clone().sub(origin);bend.addScaledVector(axis,-bend.dot(axis));
  if(bend.lengthSq()<1e-8){bend.set(0,1,0).addScaledVector(axis,-axis.y);if(bend.lengthSq()<1e-8)bend.set(1,0,0);}
  bend.normalize();
  const along=(l1*l1+d*d-l2*l2)/(2*d),height=Math.sqrt(Math.max(0,l1*l1-along*along));
  const joint=origin.clone().addScaledVector(axis,along).addScaledVector(bend,height),tip=origin.clone().addScaledVector(axis,d);
  jetSkiAimJoint(upper,lower.position,joint);jetSkiAimJoint(lower,end.position,tip);
  // The wrist and ankle stay aligned to the watercraft, not the tilted torso.
  end.quaternion.copy(end.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(boat.getWorldQuaternion(new THREE.Quaternion())));
  end.updateWorldMatrix(false,true);
}
function fitJetSkiPilot(host,boat){
  const avatar=host.userData.avatar,visual=host.userData.familyAvatar,contacts=boat.userData.jetSkiContacts||JET_SKI_CONTACTS;
  if(!avatar?.parent)return;
  avatar.visible=true;avatar.rotation.set(0,0,0);
  const scale=clamp(1.85/neighborhoodAvatarHeight(avatar),.24,1.15);
  avatar.scale.setScalar(scale);poseMotorcycleAvatar(host,true);
  const hip=riderHipHeight(avatar,host);
  const parent=avatar.parent,lean=.72;
  boat.updateWorldMatrix(true,false);
  const boatQ=boat.getWorldQuaternion(new THREE.Quaternion()),parentQ=parent.getWorldQuaternion(new THREE.Quaternion());
  avatar.quaternion.copy(parentQ.invert().multiply(boatQ).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),lean)));
  const saddle=parent.worldToLocal(boat.localToWorld(new THREE.Vector3(...contacts.pelvis)));
  avatar.position.copy(saddle).sub(new THREE.Vector3(0,hip*scale,0).applyQuaternion(avatar.quaternion));
  avatar.updateWorldMatrix(true,true);
  for(const [index,side]of[-1,1].entries()){
    const grip=boat.localToWorld(new THREE.Vector3(...contacts.grips[index])),foot=boat.localToWorld(new THREE.Vector3(...contacts.feet[index]));
    if(visual?.byName){
      const b=visual.byName;
      jetSkiSolveLimb(b['shoulder'+side],b['elbow'+side],b['hand'+side],grip,boat.localToWorld(new THREE.Vector3(side*.65,1.15,-.1)),boat);
      jetSkiSolveLimb(b['hip'+side],b['knee'+side],b['ankle'+side],foot,boat.localToWorld(new THREE.Vector3(side*.65,.85,.2)),boat);
    }else{
      const limbs=host.userData.limbs||{},arm=limbs[side<0?'leftArm':'rightArm'],leg=limbs[side<0?'leftLeg':'rightLeg'];
      jetSkiAimJoint(arm,new THREE.Vector3(0,-1,0),grip);
      jetSkiAimJoint(leg,new THREE.Vector3(0,-1,0),foot);
    }
  }
}
function hideDuplicateJetFamilyPilot(uid){
  if(familyCarry.ride?.owner!==uid)return;
  const actor=familyWorld.actors[familyCarry.ride.controller];
  if(actor?.ridePose){actor.group.visible=false;if(actor.label)actor.label.visible=false;}
}
function clearJetSkiPilot(){
  const r=jetSkiPilot.local;if(!r)return;
  disposeGhostAvatar(r.avatar);r.host.parent?.remove(r.host);jetSkiPilot.local=null;
  if(!player.vehicle&&!player.boating&&!otGames.active&&playerModel){playerModel.visible=true;if(avatarLayer)avatarLayer.visible=!playerModel.userData.familyAvatar;}
}
function updateJetSkiPilots(){
  const boat=player.boating&&!player.boat.passengerOf&&world.boat?.kind==='jet'?jetSkiModel(world.boat.group):null;
  if(!boat)clearJetSkiPilot();
  else{
    const descriptor=multiplayerAvatarDescriptor(),signature=multiplayerAvatarSignature(descriptor)+'|'+familyWorld.ready;
    let r=jetSkiPilot.local;
    if(!r||r.signature!==signature||r.host.parent!==boat){
      clearJetSkiPilot();
      const host=new THREE.Group(),avatar=new THREE.Group();host.name='OTTHI_JET_SKI_PILOT';host.userData.avatar=avatar;host.add(avatar);boat.add(host);
      buildRemoteAvatarVisual(host,descriptor);fitJetSkiPilot(host,boat);r=jetSkiPilot.local={host,avatar,boat,signature,id:world.boat.id};
    }
    r.host.visible=true;playerModel.visible=false;if(avatarLayer)avatarLayer.visible=false;hideDuplicateJetFamilyPilot(sharedWorldOwnId());
  }
  for(const[uid,ghost]of world.ghosts){
    const t=ghost.userData.target||{},boat=t.boating&&t.boatRole!=='passenger'?jetSkiModel(ghost.userData.boatVisual):null;
    if(!boat||!ghost.userData.avatar)continue;
    const avatar=ghost.userData.avatar,signature=ghost.userData.avatarSignature;
    if(ghost.userData.jetSkiSignature!==signature){neighborhoodRider.hip.delete(avatar);neighborhoodRider.height.delete(avatar);ghost.userData.jetSkiSignature=signature;}
    fitJetSkiPilot(ghost,boat);hideDuplicateJetFamilyPilot(uid);
  }
}
const beforeJetSkiVisuals=updateFamilyPlayableVisuals;
updateFamilyPlayableVisuals=function(){beforeJetSkiVisuals();updateJetSkiPilots();};
window.OTTHI_JET_SKI_RIDER={diagnostics:()=>{
  const r=jetSkiPilot.local;if(!r)return{active:false,walkingAvatarVisible:playerModel?.visible!==false};
  const v=r.host.userData.familyAvatar,avatar=r.avatar,boat=r.boat,toHull=b=>boat.worldToLocal(b.getWorldPosition(new THREE.Vector3())).toArray();
  const hip=riderHipHeight(avatar,r.host),pelvis=boat.worldToLocal(avatar.localToWorld(new THREE.Vector3(0,hip,0))).toArray();
  return{active:true,id:r.id,visible:r.host.visible&&avatar.visible,theme:avatar.userData.toyTheme,pelvis,contacts:boat.userData.jetSkiContacts,grips:v?[-1,1].map(s=>toHull(v.byName['hand'+s])):null,feet:v?[-1,1].map(s=>toHull(v.byName['ankle'+s])):null,walkingAvatarVisible:playerModel.visible,duplicateFamily:!!(familyCarry.ride?.owner===sharedWorldOwnId()&&familyWorld.actors[familyCarry.ride.controller]?.group.visible)};
}};
