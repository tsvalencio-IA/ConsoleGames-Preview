const SDK='10.14.1',CONFIG_KEY=String(window.OTTHI_CONFIG?.storagePrefix||'')+'otthos_firebase_config_v1',ROOT=window.OTTHI_CONFIG?.firebaseRoot||'otthosWorld';
const VALID_ROOM_IDS=Object.freeze(['teste-muse','bairro-central','bairro-floresta','bairro-lago','bairro-montanha','bairro-escola']);
const VALID_ROOM_SET=new Set(VALID_ROOM_IDS),SLOT_TTL_MS=30000,PARENTAL_REAUTH_MS=5*60*1000,GUEST_GUARDIAN_KEY=String(window.OTTHI_CONFIG?.storagePrefix||'')+'otthi_guest_guardian_v646';
const APPROVED_CHAT_PHRASES=Object.freeze([
  'Oi!','Vamos brincar?','Quer correr?','Vamos estudar juntos?','Boa jogada!','Parabéns!','Até logo!','Vamos visitar minha casa?','Vamos pescar?','Vamos construir?'
]);
const GM_MAX_ADD=1000000,GM_MAX_ITEMS=40,GM_CLAIM_TTL_MS=10*60*1000;
const sanitizeRoom=value=>{if(window.OTTHI_CONFIG?.testMode===true)return String(window.OTTHI_CONFIG?.defaultRoom||'teste-muse');const clean=String(value||'bairro-central').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9-]/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,'').slice(0,32);return VALID_ROOM_SET.has(clean)?clean:String(window.OTTHI_CONFIG?.defaultRoom||'bairro-central')};
let ROOM_ID=String(window.OTTHI_CONFIG?.defaultRoom||'bairro-central');
const TEST_MODE=window.OTTHI_CONFIG?.testMode===true;
const SESSION_TAG=TEST_MODE?String(window.OTTHI_CONFIG?.sessionTag||'teste-muse'):'';
const PHYSICAL_ROOM_IDS=Object.freeze(['bairro-central','bairro-floresta','bairro-lago','bairro-montanha','bairro-escola']);
const physicalRoomId=(logical=ROOM_ID)=>TEST_MODE&&PHYSICAL_ROOM_IDS.includes(String(window.OTTHI_CONFIG?.physicalRoom||''))?String(window.OTTHI_CONFIG.physicalRoom):sanitizeRoom(logical);
let WORLD=`rooms/${physicalRoomId()}`;
const currentRoom=()=>ROOM_ID;
const sessionFields=()=>TEST_MODE?{sessionTag:SESSION_TAG,build:String(window.OTTHI_CONFIG?.build||'')}:{};
const sameSession=value=>!TEST_MODE||String(value?.sessionTag||'')===SESSION_TAG;
const taggedPeer=uid=>!TEST_MODE||!!presenceCache[String(uid||'')];
let api=null,app=null,auth=null,db=null,user=null,connected=false,connecting=null,connectionRepairing=null,presenceSweepTimer=0,refs={},unsubs=[],roomCountUnsubs=[],lastPresence=null,presenceWrite=0,slotTouchAt=0,progressTimer=0,pendingProgress=null,housesCache={},presenceCache={},roomCountsCache={},challengeCache={},sessionCache={},requestCache={},requestCooldown=new Map(),campfireCache={},extensionCache={},boatCache={},coopMissionCache={},blockedCache={},gmAdminCache={uid:'',allowed:false,checkedAt:0},accountModeration=null,parentalControls=guestParentalControls(),reauthenticatedAt=0,serverTimeOffset=0,activeBoatLock='',boatTouchAt=0,motionV2Cache={},worldV2Cache=null,worldAuthorityV2Cache=null,sportMatchesV2Cache={},motionV2Write=0,worldV2Write=0,eventV2Seq=0,networkBytesUp=0,networkBytesDown=0,networkWrites=0,networkReads=0,sportAuthorityTouch=new Map(),presencePending=new Map(),presenceHeartbeatTimer=0,lastPresenceResume=0;
const dispatch=(name,detail)=>window.dispatchEvent(new CustomEvent(name,{detail}));
function containsPrivateData(text=''){return/(?:https?:\/\/|www\.|@[a-z0-9.-]+\.|\b\d{8,}\b|\(?\d{2}\)?\s*9?\d{4}[-\s]?\d{4})/i.test(String(text))}
function sanitizePublicName(value='Jogador'){
  let name=String(value||'Jogador').normalize('NFC').replace(/[\u0000-\u001f\u007f<>]/g,' ').replace(/\s+/g,' ').trim();
  if(containsPrivateData(name))return'Jogador';
  name=name.replace(/[^\p{L}\p{N} ._-]/gu,'').replace(/\s+/g,' ').trim().slice(0,24);
  return name.length>=3?name:'Jogador';
}
function neutralPublicName(uid=user?.uid||'0000'){const suffix=String(uid||'0000').replace(/[^a-z0-9]/gi,'').slice(-4).toUpperCase().padStart(4,'0');return`Jogador ${suffix}`}
const PRESENCE_AVATAR_FIELDS=Object.freeze(['renderMode','bodyStyle','skinTone','face','hair','hairColor','torso','legs','shoes','hat','back','pattern','primaryColor','secondaryColor','outfit','accessory','uniform']);
function sanitizePresenceAvatar(value={}){const source=value&&typeof value==='object'?value:{},clean={v:3};for(const field of PRESENCE_AVATAR_FIELDS){const raw=String(source[field]??'').slice(0,32);clean[field]=(field.endsWith('Color')||field==='skinTone')&&/^#[0-9a-f]{6}$/i.test(raw)?raw.toLowerCase():raw.replace(/[^A-Za-z0-9_-]/g,'').slice(0,28);}return clean}
function sanitizePresenceUidList(value=[],limit=3){const max=Math.max(0,Math.min(5,Math.floor(Number(limit)||0))),source=Array.isArray(value)?value:[value],out=[];if(!max)return out;for(const raw of source){const uid=String(raw||'').replace(/[^A-Za-z0-9_-]/g,'').slice(0,128);if(uid&&!out.includes(uid))out.push(uid);if(out.length>=max)break;}return out}
function presenceVehicleSeatCapacity(value={}){const body=String(value?.vehicleBodyType||'').toLowerCase(),kind=String(value?.vehicleKind||'').toLowerCase(),model=String(value?.vehicleAppearance?.brazilModel||''),special={bicycle:0,mobylette:0,ferrari458:1,pampa:1,semi:2,fuel:2,dinossauro:5,attivi:5,doubledeck:5},requested=Math.floor(Number(value?.vehicleSeatCapacity)),physical=Object.hasOwn(special,model)?special[model]:body==='moto'||['moto','motorcycle','bicycle','bike','skate'].includes(kind)?1:body==='truck'||['firefighter','fire'].includes(kind)?2:3;return Number.isFinite(requested)?Math.max(0,Math.min(physical,requested)):physical}
function presenceVehiclePassengerCount(value={}){const capacity=presenceVehicleSeatCapacity(value),uids=sanitizePresenceUidList([...(Array.isArray(value?.vehiclePassengerUids)?value.vehiclePassengerUids:[]),value?.vehiclePassengerUid],capacity);return Math.min(capacity,Math.max(uids.length+(value?.vehiclePassengerBotId?1:0),Number(value?.vehiclePassengerCount)||0))}

const MULTIPLAYER_V2_PROTOCOL=2,SPORT_V2_TYPES=Object.freeze(['football','volley','footvolley','kart']);
function estimatedPayloadBytes(value){try{return new TextEncoder().encode(JSON.stringify(value??{})).byteLength}catch{return 0}}
function countNet(direction,value){const bytes=estimatedPayloadBytes(value);if(direction==='up'){networkBytesUp+=bytes;networkWrites++;}else{networkBytesDown+=bytes;networkReads++;}return bytes}
function cleanV2Number(value,limit=1000,digits=3){const n=Number(value);if(!Number.isFinite(n))return 0;const bounded=Math.max(-limit,Math.min(limit,n)),power=10**digits;return Math.round(bounded*power)/power}
function sanitizeMotionV2(value={}){const role=['','driver','passenger'].includes(String(value.vehicleRole||''))?String(value.vehicleRole||''):'',boatRole=['','driver','passenger'].includes(String(value.boatRole||''))?String(value.boatRole||''):'';return{v:MULTIPLAYER_V2_PROTOCOL,seq:Math.max(0,Math.floor(Number(value.seq)||0)),t:Math.max(0,Math.floor(Number(value.t)||Date.now())),x:cleanV2Number(value.x,1000),y:cleanV2Number(value.y,100),z:cleanV2Number(value.z,1000),r:cleanV2Number(value.r,20),vx:cleanV2Number(value.vx,80),vy:cleanV2Number(value.vy,80),vz:cleanV2Number(value.vz,80),mode:String(value.mode||'foot').replace(/[^a-z0-9_-]/gi,'').slice(0,20),grounded:value.grounded!==false,jumpSeq:Math.max(0,Math.floor(Number(value.jumpSeq)||0)),vehicle:!!value.vehicle,vehicleId:String(value.vehicleId||'').replace(/[^A-Za-z0-9_.:-]/g,'').slice(0,64),vehicleRole:role,vehiclePassengerOf:String(value.vehiclePassengerOf||'').replace(/[^A-Za-z0-9_-]/g,'').slice(0,128),vehicleX:cleanV2Number(value.vehicleX,1000),vehicleY:cleanV2Number(value.vehicleY,100),vehicleZ:cleanV2Number(value.vehicleZ,1000),vehicleR:cleanV2Number(value.vehicleR,20),vehicleSpeed:cleanV2Number(value.vehicleSpeed,80),steer:cleanV2Number(value.steer,2),boating:!!value.boating,boatId:String(value.boatId||'').replace(/[^A-Za-z0-9_.:-]/g,'').slice(0,64),boatRole,passengerOf:String(value.passengerOf||'').replace(/[^A-Za-z0-9_-]/g,'').slice(0,128),sport:String(value.sport||'').replace(/[^a-z0-9_-]/gi,'').slice(0,20),sportActionSeq:Math.max(0,Math.floor(Number(value.sportActionSeq)||0)),sessionTag:String(value.sessionTag||'').slice(0,40),build:String(value.build||'').slice(0,48)}}
function normalizeSportV2Type(type=''){const clean=String(type||'').toLowerCase();return SPORT_V2_TYPES.includes(clean)?clean:''}
function sportMatchV2Public(type,value={}){const clean=normalizeSportV2Type(type),participants={};for(const[uid,item]of Object.entries(value?.participants||{})){if(item&&typeof item==='object')participants[uid]={uid:String(uid),joinedAtClient:Number(item.joinedAtClient||0),updatedAtClient:Number(item.updatedAtClient||0)}}return{type:clean,authority:value?.authority||null,participants,state:value?.state||null,inputs:value?.inputs||{}}}
function networkStats(){return{protocol:MULTIPLAYER_V2_PROTOCOL,bytesUp:networkBytesUp,bytesDown:networkBytesDown,writes:networkWrites,reads:networkReads,motionPeers:Object.keys(motionV2Cache).length,worldAuthority:worldAuthorityV2Cache?.uid||'',room:currentRoom()}}
function publicHouseName(houseId=''){return({home:'Casa inicial',blue:'Casa Azul',pink:'Casa Rosa',cabin:'Cabana da Floresta'})[String(houseId||'')]||'Casa online'}
function publicHousePrice(houseId=''){return({home:0,blue:250,pink:420,cabin:180})[String(houseId||'')]??0}
function canonicalHouseRecord(houseId,current={},overrides={}){
  const coordinate=(value,fallback)=>{const number=Number(value),previous=Number(fallback);return Math.max(-120,Math.min(120,Number.isFinite(number)?number:(Number.isFinite(previous)?previous:0)))};
  return{houseId,ownerUid:user.uid,ownerName:ownName(),name:publicHouseName(houseId),price:publicHousePrice(houseId),x:coordinate(overrides.x,current?.x),z:coordinate(overrides.z,current?.z),locked:overrides.locked===undefined?!!current?.locked:!!overrides.locked,updatedAt:api.serverTimestamp()};
}
function normalizeParentalControls(value={}){const sessionLimitMinutes=[0,15,30,45,60].includes(Number(value?.sessionLimitMinutes))?Number(value.sessionLimitMinutes):0;const multiplayerEnabled=value?.multiplayerEnabled!==false,communicationEnabled=multiplayerEnabled&&value?.communicationEnabled!==false,chatEnabled=communicationEnabled&&value?.chatEnabled!==false;return{multiplayerEnabled,communicationEnabled,chatEnabled,sessionLimitMinutes}}
function guestParentalControls(){try{return normalizeParentalControls(JSON.parse(localStorage.getItem(GUEST_GUARDIAN_KEY)||'{}'))}catch{return normalizeParentalControls({})}}
function rememberGuestParentalControls(value={}){const clean=normalizeParentalControls(value);try{localStorage.setItem(GUEST_GUARDIAN_KEY,JSON.stringify(clean))}catch{}return clean}
function multiplayerAllowed(){return parentalControls.multiplayerEnabled!==false}
function communicationAllowed(){return multiplayerAllowed()&&parentalControls.communicationEnabled!==false}
function chatAllowed(){return communicationAllowed()&&parentalControls.chatEnabled!==false}
function isBlocked(uid){return!!(uid&&blockedCache[String(uid)])}
function serverNow(){return Date.now()+Number(serverTimeOffset||0)}
function storedConfig(){try{return JSON.parse(localStorage.getItem(CONFIG_KEY)||'null')}catch{return null}}
function getConfig(){if(window.CONSOLEGAMES_PREVIEW)return{enabled:false};const base=window.OTTHOS_FIREBASE_CONFIG||{},saved=storedConfig();return saved?.apiKey?{...base,...saved}:{...base}}
function validConfig(c){return!!(c?.enabled&&c.apiKey&&c.authDomain&&c.databaseURL&&c.projectId&&c.appId)}
function configuredRooms(){return(Array.isArray(window.OTTHI_CONFIG?.rooms)?window.OTTHI_CONFIG.rooms:[]).filter(room=>VALID_ROOM_SET.has(room?.id))}
function roomCapacity(room=currentRoom()){return Math.min(10,Math.max(1,Number(configuredRooms().find(item=>item.id===sanitizeRoom(room))?.capacity||window.OTTHI_CONFIG?.multiplayer?.maxPlayersPerRoom||10)))}
function status(extra={}){const players=Object.entries(presenceCache).filter(([uid])=>!isBlocked(uid)).map(([uid,data])=>({uid,...data}));return{configured:validConfig(getConfig()),connected,uid:user?.uid||'',room:currentRoom(),physicalRoom:physicalRoomId(),sessionTag:SESSION_TAG,count:players.length,capacity:roomCapacity(),roomCounts:{...roomCountsCache},players,parental:{...parentalControls},...extra}}
function dispatchRoomCounts(){dispatch('otthi:room-counts',{counts:{...roomCountsCache},rooms:configuredRooms().map(room=>({...room,count:Number(roomCountsCache[room.id]||0)}))})}
const fixedRoomSlotKeys=(capacity=10)=>Array.from({length:Math.min(10,Math.max(1,Number(capacity)||10))},(_,index)=>`slot-${String(index+1).padStart(2,'0')}`);
function slotTimestamp(item={}){return Number(item?.updatedAt||item?.updatedAtClient||0)}
function slotIsFresh(item={},at=serverNow()){const touched=slotTimestamp(item),ttl=Number(item?.updatedAt)>0?SLOT_TTL_MS:120000;return!!(item?.uid&&touched&&touched>=at-ttl&&touched<=at+60000)}
function presenceIsFresh(item={},at=serverNow()){const touched=Number(item?.updatedAt||0);return!!(touched&&touched>=at-35000&&touched<=at+60000)}
function validRoomSlots(value={},capacity=10,includeStale=false){const allowed=new Set(fixedRoomSlotKeys(capacity)),at=serverNow();return Object.entries(value||{}).filter(([key,item])=>allowed.has(key)&&item&&typeof item==='object'&&item.uid&&sameSession(item)&&(includeStale||slotIsFresh(item,at)));}
function roomSlotCount(value={},capacity=10){return validRoomSlots(value,capacity).length;}
function reserveSlotSnapshot(current,{uid,name,room,capacity=10,nowClient=Date.now(),nowServer=Date.now(),serverTimestamp=nowServer}={}){
  const keys=fixedRoomSlotKeys(capacity),slots=current&&typeof current==='object'?{...current}:{},owned=keys.filter(key=>slots[key]?.uid===uid);
  const slotKey=owned[0]||keys.find(key=>!slots[key]?.uid||!slotIsFresh(slots[key],nowServer));
  if(!uid||!slotKey)return null;
  for(const key of keys){if(key!==slotKey&&slots[key]?.uid===uid)delete slots[key]}
  const previous=slots[slotKey],sameOwner=previous?.uid===uid,joinedAtClient=sameOwner?Number(previous.joinedAtClient||nowClient):nowClient;
  slots[slotKey]={slot:slotKey,uid,name,room,...sessionFields(),joinedAt:sameOwner&&previous.joinedAt?previous.joinedAt:serverTimestamp,joinedAtClient,updatedAt:serverTimestamp,updatedAtClient:nowClient};
  return{slots,slotKey};
}
function reserveSlotRecord(current,{slotKey,uid,name,room,nowClient=Date.now(),nowServer=Date.now(),serverTimestamp=nowServer}={}){
  if(!slotKey||!uid)return null;
  if(current?.uid&&current.uid!==uid&&slotIsFresh(current,nowServer))return null;
  const sameOwner=current?.uid===uid;
  return{slot:slotKey,uid,name,room,...sessionFields(),joinedAt:sameOwner&&current?.joinedAt?current.joinedAt:serverTimestamp,joinedAtClient:sameOwner?Number(current?.joinedAtClient||nowClient):nowClient,updatedAt:serverTimestamp,updatedAtClient:nowClient};
}
async function watchRoomCounts(){for(const off of roomCountUnsubs.splice(0)){try{off()}catch{}}if(!api||!db)return;for(const room of configuredRooms()){const roomId=sanitizeRoom(room.id),capacity=roomCapacity(roomId),slotsRef=api.ref(db,`${ROOT}/rooms/${physicalRoomId(roomId)}/slots`);roomCountUnsubs.push(api.onValue(slotsRef,snap=>{roomCountsCache[roomId]=roomSlotCount(snap.val()||{},capacity);dispatchRoomCounts()},listenerError(`vagas ${roomId}`)));}}
async function refreshRoomCounts(){if(!api||!db){try{await ensureServices()}catch{return{...roomCountsCache}}}await Promise.all(configuredRooms().map(async room=>{try{const roomId=sanitizeRoom(room.id),capacity=roomCapacity(roomId),snap=await api.get(api.ref(db,`${ROOT}/rooms/${physicalRoomId(roomId)}/slots`));roomCountsCache[room.id]=roomSlotCount(snap.val()||{},capacity)}catch{}}));dispatchRoomCounts();return{...roomCountsCache}}
async function rollbackRoomSlot(reservation){
  if(!reservation?.slotRef||!api)return false;const ownerUid=String(reservation.uid||user?.uid||'');if(!ownerUid)return false;
  try{const tx=await api.runTransaction(reservation.slotRef,current=>current?.uid===ownerUid?null:undefined,{applyLocally:false});return!!tx.committed}catch{return false}
}
async function reserveRoomSlotIndividually(f,{room,capacity,name,nowClient,nowServer}){
  const slotsRef=f.ref(db,`${ROOT}/rooms/${physicalRoomId(room)}/slots`),keys=fixedRoomSlotKeys(capacity);
  let snapshot=await f.get(slotsRef).catch(()=>null),slots=snapshot?.val?.()||{};
  const owned=keys.filter(key=>slots[key]?.uid===user.uid),ordered=[...owned,...keys.filter(key=>!owned.includes(key))];
  for(const slotKey of ordered){
    const slotRef=f.child(slotsRef,slotKey);
    const tx=await f.runTransaction(slotRef,current=>reserveSlotRecord(current,{slotKey,uid:user.uid,name,room,nowClient,nowServer,serverTimestamp:f.serverTimestamp()})||undefined,{applyLocally:false}).catch(()=>null);
    if(!tx?.committed||tx.snapshot?.val?.()?.uid!==user.uid)continue;
    snapshot=await f.get(slotsRef).catch(()=>null);slots=snapshot?.val?.()||{};
    const duplicates=keys.filter(key=>key!==slotKey&&slots[key]?.uid===user.uid);
    await Promise.all(duplicates.map(key=>rollbackRoomSlot({slotRef:f.child(slotsRef,key),uid:user.uid})));
    snapshot=await f.get(slotsRef).catch(()=>null);slots=snapshot?.val?.()||{};
    return{ok:true,room,count:roomSlotCount(slots,capacity),capacity,slotRef,slotKey,uid:user.uid,reservationMode:'child-transaction'};
  }
  return null;
}
// A missing heartbeat is a signal problem, not evidence that the player chose to leave.
const PRESENCE_REJOIN_GRACE_MS=20000;
function markPresenceInterrupted(uid,reason='connection'){
  uid=String(uid||'');
  if(!uid||uid===user?.uid||isBlocked(uid))return false;
  if(presencePending.has(uid))return false;
  // Preserve the last rendered avatar while reconnecting, but never count it as online.
  if(!presenceCache[uid])return false;
  presencePending.set(uid,{at:performance.now(),reason});
  delete presenceCache[uid];
  dispatch('otthos:mp-interrupted',{uid,reason});
  return true;
}
function restorePresence(uid){
  const pending=presencePending.delete(String(uid||''));
  if(pending)dispatch('otthos:mp-restored',{uid});
  return pending;
}
function stopPresenceSweep(){
  if(presenceSweepTimer){clearInterval(presenceSweepTimer);presenceSweepTimer=0;}
  if(presenceHeartbeatTimer){clearInterval(presenceHeartbeatTimer);presenceHeartbeatTimer=0;}
}
function sweepStalePresence(){
  const at=serverNow(),now=performance.now();
  for(const[uid,value]of Object.entries(presenceCache))if(uid!==user?.uid&&!presenceIsFresh(value,at))markPresenceInterrupted(uid,'heartbeat');
  for(const[uid,pending]of presencePending)if(now-pending.at>=PRESENCE_REJOIN_GRACE_MS){
    presencePending.delete(uid);
    dispatch('otthos:mp-leave',{uid,stale:true,reason:pending.reason});
  }
}
function startPresenceSweep(){
  stopPresenceSweep();
  presenceSweepTimer=setInterval(sweepStalePresence,5000);
  // Independent of requestAnimationFrame: GPU loading and paused simulation
  // must not silently starve the room slot/presence heartbeat.
  presenceHeartbeatTimer=setInterval(()=>{
    if(connected&&refs.presence&&lastPresence&&typeof document!=='undefined'&&!document.hidden)publish(lastPresence,false);
  },9000);
}
async function resumeOnlinePresence(reason='foreground'){
  if(!connected||!api||!refs.presence||!multiplayerAllowed()||typeof document!=='undefined'&&document.hidden)return false;
  const now=performance.now();
  if(now-lastPresenceResume<5000)return false;
  lastPresenceResume=now;
  return recoverOnlineSession(reason).catch(error=>{listenerError('retorno online')(error);return false});
}
if(typeof document!=='undefined')document.addEventListener('visibilitychange',()=>{if(!document.hidden)resumeOnlinePresence('foreground')});
window.addEventListener('pageshow',()=>resumeOnlinePresence('pageshow'));
window.addEventListener('online',()=>resumeOnlinePresence('network-online'));
async function ensureRoomReservation(f=api){
  if(!f||!db||!user||!multiplayerAllowed())return{ok:false,error:'Sessão online indisponível.'};
  if(connectionRepairing)return connectionRepairing;
  connectionRepairing=(async()=>{
    try{
      if(refs.slot){
        const current=await f.get(refs.slot).catch(()=>null),value=current?.val?.();
        if(value?.uid===user.uid){await f.onDisconnect(refs.slot).remove().catch(()=>{});return{ok:true,room:currentRoom(),slotRef:refs.slot,slotKey:String(value.slot||'').slice(0,16),uid:user.uid,count:Number(roomCountsCache[currentRoom()]||0),capacity:roomCapacity()};}
      }
      const reservation=await reserveRoomSlot(currentRoom(),ownName());
      if(!reservation?.ok)return reservation||{ok:false,error:'Não foi possível recuperar a vaga online.'};
      refs.slot=reservation.slotRef;slotTouchAt=0;await f.onDisconnect(refs.slot).remove().catch(()=>{});return reservation;
    }finally{connectionRepairing=null}
  })();
  return connectionRepairing;
}
async function recoverOnlineSession(reason=''){
  if(!api||!db||!user||!multiplayerAllowed())return false;
  const reservation=await ensureRoomReservation(api).catch(()=>null);
  if(!reservation?.ok)return false;
  connected=true;
  await api.onDisconnect(refs.presence).remove().catch(()=>{});
  if(refs.motionV2)await api.onDisconnect(refs.motionV2).remove().catch(()=>{});
  await api.onDisconnect(refs.slot).remove().catch(()=>{});
  const nowClient=Date.now();
  const tx=await api.runTransaction(refs.slot,current=>current?.uid===user.uid?{...current,name:ownName(),room:currentRoom(),...sessionFields(),updatedAt:api.serverTimestamp(),updatedAtClient:nowClient}:undefined,{applyLocally:false}).catch(()=>null);
  if(!tx?.committed)return false;
  await api.update(refs.presence,{...lastPresence,name:ownName(),room:currentRoom(),...sessionFields(),updatedAt:api.serverTimestamp()}).catch(()=>{});
  startPresenceSweep();
  dispatch('otthos:mp-status',status({mode:'firebase-public',recovered:true,reason:String(reason||'')}));
  return true;
}
async function reserveRoomSlot(roomId,name=ownName()){
  const f=await ensureServices();user=auth.currentUser||(await f.signInAnonymously(auth)).user;window.OTTHOS_RTDB.uid=user.uid;
  await refreshParentalControls();if(!multiplayerAllowed())return{ok:false,disabled:true,room:sanitizeRoom(roomId),count:0,capacity:roomCapacity(roomId),error:'O modo online foi desativado pelos responsáveis.'};
  try{const offset=await f.get(f.ref(db,'.info/serverTimeOffset'));serverTimeOffset=Number(offset.val()||0)}catch{}
  const next=sanitizeRoom(roomId),capacity=roomCapacity(next),slotsRef=f.ref(db,`${ROOT}/rooms/${physicalRoomId(next)}/slots`),playerName=sanitizePublicName(name),nowClient=Date.now(),nowServer=serverNow();
  const reservation=await reserveRoomSlotIndividually(f,{room:next,capacity,name:playerName,nowClient,nowServer}).catch(()=>null);
  if(reservation){
    try{await f.onDisconnect(reservation.slotRef).remove()}catch(error){await rollbackRoomSlot(reservation);throw error}
    roomCountsCache[next]=reservation.count;dispatchRoomCounts();return reservation;
  }
  const latest=await f.get(slotsRef).catch(()=>null),count=latest?roomSlotCount(latest.val()||{},capacity):capacity;roomCountsCache[next]=count;dispatchRoomCounts();return{ok:false,full:count>=capacity,room:next,count,capacity,error:count>=capacity?'Bairro lotado. Escolha outro bairro.':'Não foi possível reservar uma vaga. Tente novamente.'};
}
function configure(c){const clean={...c,enabled:true,room:sanitizeRoom(c?.room||currentRoom())};ROOM_ID=clean.room;WORLD=`rooms/${physicalRoomId()}`;localStorage.setItem(CONFIG_KEY,JSON.stringify(clean));window.OTTHOS_FIREBASE_CONFIG=clean;window.OTTHOS_RTDB.configured=true;return clean}
function disable(){localStorage.removeItem(CONFIG_KEY);disconnect()}
async function loadSdk(){if(api)return api;const[a,u,d]=await Promise.all([import(`https://www.gstatic.com/firebasejs/${SDK}/firebase-app.js`),import(`https://www.gstatic.com/firebasejs/${SDK}/firebase-auth.js`),import(`https://www.gstatic.com/firebasejs/${SDK}/firebase-database.js`)]);api={...a,...u,...d};return api}
async function ensureServices(){
  const cfg=getConfig();if(!validConfig(cfg))throw new Error('Firebase não configurado');
  const f=await loadSdk();api=f;app=f.getApps().find(x=>x.options?.projectId===cfg.projectId)||f.initializeApp(cfg,'otthos-world');auth=f.getAuth(app);if(typeof auth.authStateReady==='function')await auth.authStateReady();db=f.getDatabase(app);return f;
}
function normalizeUsername(value=''){return String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9._-]/g,'').replace(/\.+/g,'.').replace(/^[._-]+|[._-]+$/g,'').slice(0,20)}
function accountEmail(username=''){const clean=normalizeUsername(username);return clean?`${clean}@players.otthos.game`:''}
function accountStatus(){const current=user||auth?.currentUser;const email=String(current?.email||'');const suffix='@players.otthos.game';const username=email.endsWith(suffix)?email.slice(0,-suffix.length):'';return{uid:current?.uid||'',anonymous:current?!!current.isAnonymous:true,username,displayName:current?.displayName||username||'',email:username?email:''}}
function friendlyAuthError(error){const code=String(error?.code||'');if(code.includes('email-already-in-use')||code.includes('credential-already-in-use'))return'Esse nome de jogador já possui uma conta.';if(code.includes('invalid-credential')||code.includes('wrong-password')||code.includes('user-not-found')||code.includes('invalid-login-credentials'))return'Nome ou senha incorretos.';if(code.includes('weak-password'))return'A senha precisa ter pelo menos 6 caracteres.';if(code.includes('too-many-requests'))return'Muitas tentativas. Aguarde um pouco e tente novamente.';if(code.includes('network-request-failed'))return'Sem conexão com a internet.';if(code.includes('requires-recent-login'))return'Confirme sua senha novamente.';return error?.message||'Não foi possível acessar a conta.'}
function dispatchAccount(){const detail=accountStatus();window.OTTHOS_RTDB.uid=detail.uid;dispatch('otthos:account',detail);return detail}
function moderationPath(uid=''){return`${ROOT}/userModeration/${String(uid||'')}`}
function normalizeModeration(value){const raw=value&&typeof value==='object'?value:null;if(!raw)return null;const state=String(raw.state||'');if(!['blocked','deleted'].includes(state))return null;return{state,reason:String(raw.reason||'').slice(0,160),updatedAtClient:Number(raw.updatedAtClient||0),updatedBy:String(raw.updatedBy||'')};}
async function readOwnModeration(f=api,current=user||auth?.currentUser){if(!f||!db||!current)return null;try{const snap=await f.get(f.ref(db,moderationPath(current.uid)));return normalizeModeration(snap.val())}catch{return null}}
function moderationError(record){return record?.state==='deleted'?'Esta conta foi excluída pelo administrador do OTTHI World.':'Esta conta foi bloqueada pelo administrador do OTTHI World.'}
async function enforceAccountModeration(f=api,current=user||auth?.currentUser){const record=await readOwnModeration(f,current);accountModeration=record;if(!record)return{ok:true};dispatch('otthi:account-moderated',{...record,uid:current?.uid||''});return{ok:false,error:moderationError(record),moderation:record};}
async function setAccountPersistence(remember=true){const f=await ensureServices();await f.setPersistence(auth,remember?f.browserLocalPersistence:f.browserSessionPersistence);return true;}
async function createPlayerAccount(username,password,displayName=''){
  if(TEST_MODE)return{ok:false,error:'Conta em nuvem desativada na versão de teste.'};
  const clean=normalizeUsername(username),secret=String(password||'');if(clean.length<3)return{ok:false,error:'Use um nome de conta com 3 a 20 letras ou números.'};if(secret.length<6)return{ok:false,error:'A senha precisa ter pelo menos 6 caracteres.'};
  try{const f=await ensureServices(),email=accountEmail(clean);let credentialUser;
    if(auth.currentUser?.isAnonymous){credentialUser=(await f.linkWithCredential(auth.currentUser,f.EmailAuthProvider.credential(email,secret))).user;}
    else if(auth.currentUser?.email===email){credentialUser=auth.currentUser;}
    else{await disconnect();credentialUser=(await f.createUserWithEmailAndPassword(auth,email,secret)).user;}
    const publicName=sanitizePublicName(displayName||clean);user=credentialUser;reauthenticatedAt=0;const moderation=await enforceAccountModeration(f,user);if(!moderation.ok){await f.signOut(auth).catch(()=>{});user=null;dispatchAccount();return moderation;}await f.updateProfile(user,{displayName:publicName}).catch(()=>{});await f.update(f.ref(db,`${ROOT}/users/${user.uid}/profile`),{name:publicName,username:clean,accountLinked:true,updatedAt:f.serverTimestamp()});await ensureBootstrapGM(f,user);dispatchAccount();return{ok:true,...accountStatus()};
  }catch(error){return{ok:false,error:friendlyAuthError(error)}}
}
async function signInPlayerAccount(username,password,displayName=''){
  if(TEST_MODE)return{ok:false,error:'Conta em nuvem desativada na versão de teste.'};
  const clean=normalizeUsername(username),secret=String(password||'');if(clean.length<3||secret.length<6)return{ok:false,error:'Confira o nome da conta e a senha.'};
  try{const f=await ensureServices();await disconnect();user=(await f.signInWithEmailAndPassword(auth,accountEmail(clean),secret)).user;reauthenticatedAt=0;const moderation=await enforceAccountModeration(f,user);if(!moderation.ok){await f.signOut(auth).catch(()=>{});user=null;dispatchAccount();return moderation;}const publicName=sanitizePublicName(displayName||user.displayName||clean);await f.updateProfile(user,{displayName:publicName}).catch(()=>{});let cloudWarning='';try{await f.update(f.ref(db,`${ROOT}/users/${user.uid}/profile`),{name:publicName,username:clean,accountLinked:true,updatedAt:f.serverTimestamp()});}catch(error){cloudWarning='Perfil conectado; sincronização temporariamente indisponível.';}await ensureBootstrapGM(f,user);dispatchAccount();connect({name:publicName}).catch(()=>false);return{ok:true,...accountStatus(),cloudWarning};}
  catch(error){return{ok:false,error:friendlyAuthError(error)}}
}
async function reauthenticateAccount(password){try{const f=await ensureServices(),current=auth.currentUser;if(!current||current.isAnonymous||!current.email)return{ok:false,error:'Vincule uma conta antes de abrir a área dos responsáveis.'};await f.reauthenticateWithCredential(current,f.EmailAuthProvider.credential(current.email,String(password||'')));await current.getIdToken(true);reauthenticatedAt=Date.now();return{ok:true,expiresAt:reauthenticatedAt+PARENTAL_REAUTH_MS}}catch(error){reauthenticatedAt=0;return{ok:false,error:friendlyAuthError(error)}}}
async function refreshParentalControls(){
  const current=user||auth?.currentUser,fallback=current?.isAnonymous?guestParentalControls():normalizeParentalControls({});if(!api||!db||!current){parentalControls=fallback;return parentalControls}
  try{const snap=await api.get(api.ref(db,`${ROOT}/users/${current.uid}/guardianSettings`));parentalControls=snap.exists()?normalizeParentalControls(snap.val()||{}):fallback;return parentalControls}catch{parentalControls=fallback;return parentalControls}
}
async function getGuardianSettings(){try{await ensureServices();user=auth.currentUser||user;if(!user)return{ok:false,error:'Conta indisponível.'};await refreshParentalControls();return{ok:true,...parentalControls,settings:{...parentalControls},requiresReauthentication:Date.now()-reauthenticatedAt>PARENTAL_REAUTH_MS}}catch(error){return{ok:false,error:friendlyAuthError(error)}}}
async function saveGuardianSettings(settings={}){
  if(TEST_MODE)return{ok:false,error:'Controles em nuvem desativados na versão de teste.'};
  try{
    const f=await ensureServices();user=auth.currentUser||user;if(!user||user.isAnonymous||!user.email)return{ok:false,error:'Vincule uma conta antes de alterar os controles parentais.'};
    if(Date.now()-reauthenticatedAt>PARENTAL_REAUTH_MS)return{ok:false,error:'Confirme a senha novamente antes de alterar os controles parentais.',requiresReauthentication:true};
    const clean=normalizeParentalControls(settings),guardianRef=f.ref(db,`${ROOT}/users/${user.uid}/guardianSettings`);await user.getIdToken(true);await f.set(guardianRef,{...clean,updatedAt:f.serverTimestamp(),updatedByUid:user.uid});
    const savedSnapshot=await f.get(guardianRef),saved=normalizeParentalControls(savedSnapshot.val()||{});if(saved.multiplayerEnabled!==clean.multiplayerEnabled||saved.communicationEnabled!==clean.communicationEnabled||saved.chatEnabled!==clean.chatEnabled||saved.sessionLimitMinutes!==clean.sessionLimitMinutes)return{ok:false,error:'O Firebase não confirmou os controles. Confirme a senha e tente novamente.'};
    parentalControls=saved;dispatch('otthi:guardian-settings',{...saved});if(!multiplayerAllowed())await disconnect();return{ok:true,...saved,settings:{...saved}};
  }catch(error){return{ok:false,error:friendlyAuthError(error)}}
}
async function signOutPlayerAccount(password=''){
  try{
    const f=await ensureServices(),current=auth.currentUser||user,preserved={...parentalControls};
    if(current&&!current.isAnonymous){const confirmed=await reauthenticateAccount(password);if(!confirmed.ok)return confirmed;}
    await disconnect();await f.signOut(auth);reauthenticatedAt=0;parentalControls=rememberGuestParentalControls(preserved);blockedCache={};user=(await f.signInAnonymously(auth)).user;dispatchAccount();dispatch('otthi:guardian-settings',{...parentalControls});if(multiplayerAllowed())await connect({name:lastPresence?.name||'Jogador'});return{ok:true,...accountStatus()};
  }catch(error){return{ok:false,error:friendlyAuthError(error)}}
}
let displayNameOverride='';function ownName(){return window.OTTHI_CONFIG?.showDisplayNames&&displayNameOverride?sanitizePublicName(displayNameOverride):neutralPublicName(user?.uid)}
function listenerError(scope){return error=>{const message=error?.message||String(error);console.warn(`Firebase ${scope}:`,error);dispatch('otthos:firebase-warning',{scope,message,permissionDenied:/permission|denied/i.test(message)});return false}}
async function connect(options={}){
  if(options.name)displayNameOverride=String(options.name);
  const requestedRoom=sanitizeRoom(options.room||currentRoom());
  if(requestedRoom!==ROOM_ID){ROOM_ID=requestedRoom;WORLD=`rooms/${physicalRoomId()}`;}
  if(connected&&user)return true;if(connecting)return connecting;
  connecting=(async()=>{const cfg=getConfig();if(!validConfig(cfg)){dispatch('otthos:mp-status',status({mode:'offline',error:'Firebase não configurado'}));return false}
    let reservation=null;
    try{
      const f=await ensureServices();user=auth.currentUser||(await f.signInAnonymously(auth)).user;window.OTTHOS_RTDB.uid=user.uid;dispatchAccount();const moderation=await enforceAccountModeration(f,user);if(!moderation.ok)throw new Error(moderation.error);
      await ensureBootstrapGM(f,user);
      await refreshParentalControls();if(!multiplayerAllowed()){dispatch('otthos:mp-status',status({mode:'offline',disabled:true,error:'O modo online foi desativado pelos responsáveis.'}));return false}
      try{const offset=await f.get(f.ref(db,'.info/serverTimeOffset'));serverTimeOffset=Number(offset.val()||0)}catch{}
      try{const blocks=await f.get(f.ref(db,`${ROOT}/users/${user.uid}/blocks`));blockedCache=blocks.val()||{}}catch{blockedCache={}}
      reservation=options.slotReservation?.ok&&options.slotReservation.room===ROOM_ID&&options.slotReservation.uid===user.uid?options.slotReservation:await reserveRoomSlot(ROOM_ID,ownName());
      if(!reservation.ok){dispatch('otthos:mp-status',status({mode:'offline',disabled:!!reservation.disabled,error:reservation.error||(reservation.full?'Bairro lotado':'Não foi possível reservar uma vaga'),full:!!reservation.full,count:reservation.count,capacity:reservation.capacity}));return false;}
      refs.slot=reservation.slotRef;refs.presence=f.ref(db,`${ROOT}/${WORLD}/presence/${user.uid}`);refs.presences=f.ref(db,`${ROOT}/${WORLD}/presence`);refs.motionV2=f.ref(db,`${ROOT}/${WORLD}/motionV2/${user.uid}`);refs.motionsV2=f.ref(db,`${ROOT}/${WORLD}/motionV2`);refs.worldV2=f.ref(db,`${ROOT}/${WORLD}/worldV2/state`);refs.worldAuthorityV2=f.ref(db,`${ROOT}/${WORLD}/worldV2/authority`);refs.eventsV2=f.ref(db,`${ROOT}/${WORLD}/eventsV2`);refs.matchesV2=f.ref(db,`${ROOT}/${WORLD}/matchesV2`);refs.profile=f.ref(db,`${ROOT}/users/${user.uid}/profile`);refs.progress=f.ref(db,`${ROOT}/users/${user.uid}/progress`);refs.learning=f.ref(db,`${ROOT}/users/${user.uid}/learning`);refs.guardian=f.ref(db,`${ROOT}/users/${user.uid}/guardianSettings`);refs.activityAudit=f.ref(db,`${ROOT}/users/${user.uid}/activityAudit`);refs.blocks=f.ref(db,`${ROOT}/users/${user.uid}/blocks`);refs.houses=f.ref(db,`${ROOT}/${WORLD}/houses`);refs.campfires=f.ref(db,`${ROOT}/${WORLD}/campfires`);refs.extensions=f.ref(db,`${ROOT}/${WORLD}/houseExtensions`);refs.boats=f.ref(db,`${ROOT}/${WORLD}/boats`);refs.chat=f.ref(db,`${ROOT}/${WORLD}/chat`);refs.gifts=f.ref(db,`${ROOT}/users/${user.uid}/inbox`);refs.interactions=f.ref(db,`${ROOT}/users/${user.uid}/interactions`);refs.challenges=f.ref(db,`${ROOT}/users/${user.uid}/challenges`);refs.socialRequests=f.ref(db,`${ROOT}/users/${user.uid}/socialRequests`);refs.sessions=f.ref(db,`${ROOT}/${WORLD}/gameSessions`);refs.coopMissions=f.ref(db,`${ROOT}/${WORLD}/coopMissions`);refs.gmGrants=f.ref(db,`${ROOT}/gmGrants/${user.uid}`);refs.gmReceipts=f.ref(db,`${ROOT}/gmGrantReceipts/${user.uid}`);refs.moderation=f.ref(db,moderationPath(user.uid));lastPresence={name:ownName(),room:currentRoom(),...sessionFields(),x:0,y:0,z:0,r:0,color:0x5ad8ff};
      await watchRoomCounts();
      unsubs.push(f.onValue(refs.guardian,s=>{parentalControls=normalizeParentalControls(s.val()||{});dispatch('otthi:guardian-settings',{...parentalControls})},listenerError('controles parentais')));
      unsubs.push(f.onValue(refs.blocks,s=>{blockedCache=s.val()||{};for(const uid of Object.keys(blockedCache)){if(presenceCache[uid]){delete presenceCache[uid];dispatch('otthos:mp-leave',{uid,blocked:true})}}dispatch('otthi:blocked-players',{players:{...blockedCache}})},listenerError('bloqueios')));
      unsubs.push(f.onValue(refs.moderation,s=>{const record=normalizeModeration(s.val());accountModeration=record;if(!record)return;dispatch('otthi:account-moderated',{...record,uid:user?.uid||''});setTimeout(()=>disconnect().catch(()=>{}),0)},listenerError('moderação da conta')));
      unsubs.push(f.onValue(f.ref(db,'.info/serverTimeOffset'),s=>{serverTimeOffset=Number(s.val()||0)}));
      unsubs.push(f.onValue(f.ref(db,'.info/connected'),async s=>{const networkOnline=s.val()===true&&multiplayerAllowed();connected=networkOnline;if(networkOnline){const reservation=await ensureRoomReservation(f).catch(()=>null);if(!reservation?.ok){connected=false;stopPresenceSweep();dispatch('otthos:mp-status',status({mode:'offline',disabled:!!reservation?.disabled,full:!!reservation?.full,error:reservation?.error||'Não foi possível recuperar a vaga online.'}));return;}await f.onDisconnect(refs.presence).remove().catch(()=>{});await f.onDisconnect(refs.motionV2).remove().catch(()=>{});await f.onDisconnect(refs.slot).remove().catch(()=>{});if(!TEST_MODE)await f.update(refs.profile,{name:ownName(),updatedAt:f.serverTimestamp()});await publish(lastPresence,true);startPresenceSweep()}else stopPresenceSweep();dispatch('otthos:mp-status',status({mode:connected?'firebase-public':'offline',disabled:!multiplayerAllowed(),error:connected?'':multiplayerAllowed()?'Sem conexão':'O modo online foi desativado pelos responsáveis.'}))},listenerError('conexão')));
      const emit=s=>{if(s.key===user.uid||isBlocked(s.key))return;const value=s.val()||{};if(!sameSession(value))return;
        if(!presenceIsFresh(value)){markPresenceInterrupted(s.key,'heartbeat');return;}
        restorePresence(s.key);presenceCache[s.key]=value;dispatch('otthos:mp-player',{uid:s.key,...value});};
      unsubs.push(f.onChildAdded(refs.presences,emit,listenerError('presença')));unsubs.push(f.onChildChanged(refs.presences,emit,listenerError('presença')));unsubs.push(f.onChildRemoved(refs.presences,s=>markPresenceInterrupted(s.key,'connection'),listenerError('presença')));
      unsubs.push(f.onValue(refs.presences,s=>{
        const next={},all=s.val()||{},now=serverNow();
        for(const[uid,value]of Object.entries(all)){
          if(uid===user?.uid||isBlocked(uid)||!sameSession(value))continue;
          if(presenceIsFresh(value,now)){next[uid]=value;restorePresence(uid);}
          else markPresenceInterrupted(uid,'heartbeat');
        }
        for(const uid of Object.keys(presenceCache))if(!next[uid])markPresenceInterrupted(uid,'snapshot');
        presenceCache=next;
        dispatch('otthos:mp-status',status({mode:'firebase-public',count:Object.keys(next).length}));
      },listenerError('lista de presença')));
      const emitMotionV2=s=>{if(s.key===user.uid||isBlocked(s.key)||!sameSession(s.val()||{}))return;const value=sanitizeMotionV2(s.val()||{});value.updatedAt=Number(s.val()?.updatedAt||0);value.receivedAt=performance.now();motionV2Cache[s.key]=value;countNet('down',value);dispatch('otthi:motion-v2',{uid:s.key,...value})};
      unsubs.push(f.onChildAdded(refs.motionsV2,emitMotionV2,listenerError('movimento V2')));unsubs.push(f.onChildChanged(refs.motionsV2,emitMotionV2,listenerError('movimento V2')));unsubs.push(f.onChildRemoved(refs.motionsV2,s=>{delete motionV2Cache[s.key];dispatch('otthi:motion-v2-leave',{uid:s.key})},listenerError('movimento V2')));
      unsubs.push(f.onValue(refs.worldAuthorityV2,s=>{if(TEST_MODE){worldAuthorityV2Cache=null;return;}worldAuthorityV2Cache=s.val()||null;countNet('down',worldAuthorityV2Cache||{});dispatch('otthi:world-authority-v2',worldAuthorityV2Cache||{})},listenerError('autoridade de mundo V2')));
      unsubs.push(f.onValue(refs.worldV2,s=>{if(TEST_MODE){worldV2Cache=null;return;}worldV2Cache=s.val()||null;if(worldV2Cache){countNet('down',worldV2Cache);dispatch('otthi:world-v2',worldV2Cache)}},listenerError('mundo V2')));
      unsubs.push(f.onValue(refs.matchesV2,s=>{if(TEST_MODE){sportMatchesV2Cache={};return;}const raw=s.val()||{},next={};for(const type of SPORT_V2_TYPES){if(raw[type]){next[type]=sportMatchV2Public(type,raw[type]);countNet('down',next[type]);dispatch('otthi:sport-match-v2',next[type])}}sportMatchesV2Cache=next},listenerError('partidas V2')));
      const recentEventsV2=f.query(refs.eventsV2,f.limitToLast(60));unsubs.push(f.onChildAdded(recentEventsV2,s=>{const value=s.val()||{},eventAt=Number(value.createdAt||value.createdAtClient||0);if(!sameSession(value)||value.actorUid===user.uid||isBlocked(value.actorUid)||!eventAt||Math.abs(serverNow()-eventAt)>15000)return;countNet('down',value);dispatch('otthi:event-v2',{id:s.key,...value})},listenerError('eventos V2')));

      unsubs.push(f.onValue(refs.houses,s=>{if(TEST_MODE){housesCache={};dispatch('otthos:houses',housesCache);return;}housesCache=Object.fromEntries(Object.entries(s.val()||{}).map(([id,value])=>[id,{...(value||{}),houseId:id,name:publicHouseName(id),ownerName:neutralPublicName(value?.ownerUid)}]));dispatch('otthos:houses',housesCache)},listenerError('casas')));
      unsubs.push(f.onValue(refs.campfires,s=>{campfireCache=TEST_MODE?{}:(s.val()||{});dispatch('otthos:campfires-cloud',campfireCache)},listenerError('fogueiras')));
      unsubs.push(f.onValue(refs.extensions,s=>{extensionCache=TEST_MODE?{}:(s.val()||{});dispatch('otthos:extensions-cloud',extensionCache)},listenerError('ampliações')));
      unsubs.push(f.onValue(refs.boats,s=>{boatCache=TEST_MODE?{}:(s.val()||{});dispatch('otthos:boats-cloud',boatCache)},listenerError('barcos')));
      const recentChat=f.query(refs.chat,f.limitToLast(40));unsubs.push(f.onChildAdded(recentChat,s=>{const value=s.val()||{};if(sameSession(value)&&chatAllowed()&&!isBlocked(value.senderUid)){dispatch('otthos:chat',{id:s.key,...value});if(value.senderUid&&value.senderUid!==user.uid)recordActivity('chat','message',{direction:'received',peerUid:value.senderUid,text:value.text,eventId:`chat-in-${s.key}`})}},listenerError('chat')));unsubs.push(f.onChildRemoved(recentChat,s=>dispatch('otthos:chat-removed',{id:s.key}),listenerError('chat')));
      unsubs.push(f.onChildAdded(refs.gifts,async s=>{const value=s.val()||{},safe=sameSession(value)&&communicationAllowed()&&((value.type==='coins'&&Number(value.amount)===10)||(value.type==='crystal'&&Number(value.amount)===1));if(safe&&!isBlocked(value.senderUid)){dispatch('otthos:gift',{id:s.key,senderUid:String(value.senderUid||''),type:value.type,amount:Number(value.amount)});recordActivity('gift',value.type,{direction:'received',peerUid:value.senderUid,eventId:`gift-in-${s.key}`})}await f.remove(s.ref).catch(()=>{})},listenerError('presentes')));
      unsubs.push(f.onChildAdded(refs.interactions,async s=>{const value=s.val()||{},safe=sameSession(value)&&communicationAllowed()&&INTERACTION_TYPES.includes(value.type)&&(value.type!=='socialRequestResult'||(SOCIAL_ACTIONS.includes(value.actionType)&&SOCIAL_RESULT_STATUSES.includes(value.status)&&typeof value.requestId==='string'));if(safe&&!isBlocked(value.senderUid)){dispatch('otthos:interaction',{id:s.key,senderUid:String(value.senderUid||''),type:value.type,requestId:String(value.requestId||''),actionType:String(value.actionType||''),status:String(value.status||'')});recordActivity('social',value.type,{direction:'received',peerUid:value.senderUid,eventId:`interaction-in-${s.key}`})}await f.remove(s.ref).catch(()=>{})},listenerError('interações')));
      const emitChallenge=s=>{const value=s.val()||{};if(!sameSession(value)||!communicationAllowed()||isBlocked(value.fromUid))return;challengeCache[s.key]=value;dispatch('otthos:challenge',{id:s.key,...value});if(value.fromUid&&value.fromUid!==user.uid&&value.status==='pending')recordActivity('challenge',value.type||'challenge',{direction:'received',peerUid:value.fromUid,eventId:`challenge-in-${s.key}`})};
      unsubs.push(f.onChildAdded(refs.challenges,emitChallenge,listenerError('convites')));unsubs.push(f.onChildChanged(refs.challenges,emitChallenge,listenerError('convites')));unsubs.push(f.onChildRemoved(refs.challenges,s=>{delete challengeCache[s.key];dispatch('otthos:challenge-removed',{id:s.key})},listenerError('convites')));
      const emitSocialRequest=s=>{const value=s.val()||{};if(!sameSession(value)||!communicationAllowed()||isBlocked(value.fromUid))return;requestCache[s.key]=value;dispatch('otthos:social-request',{id:s.key,...value});if(value.fromUid&&value.fromUid!==user.uid&&value.status==='pending')recordActivity('social',value.actionType||'request',{direction:'received',peerUid:value.fromUid,eventId:`social-in-${s.key}`})};
      unsubs.push(f.onChildAdded(refs.socialRequests,emitSocialRequest,listenerError('solicitações sociais')));unsubs.push(f.onChildChanged(refs.socialRequests,emitSocialRequest,listenerError('solicitações sociais')));unsubs.push(f.onChildRemoved(refs.socialRequests,s=>{delete requestCache[s.key];dispatch('otthos:social-request-removed',{id:s.key})},listenerError('solicitações sociais')));
      const emitSession=s=>{const value=s.val()||{};if(!sameSession(value)||(value.fromUid!==user.uid&&value.toUid!==user.uid)||isBlocked(value.fromUid===user.uid?value.toUid:value.fromUid))return;sessionCache[s.key]=value;dispatch('otthos:game-session',{id:s.key,...value})},removeSession=s=>{delete sessionCache[s.key];dispatch('otthos:game-session-removed',{id:s.key})};
      for(const field of['fromUid','toUid']){const ownSessions=f.query(refs.sessions,f.orderByChild(field),f.equalTo(user.uid),f.limitToLast(30));unsubs.push(f.onChildAdded(ownSessions,emitSession,listenerError('partidas')));unsubs.push(f.onChildChanged(ownSessions,emitSession,listenerError('partidas')));unsubs.push(f.onChildRemoved(ownSessions,removeSession,listenerError('partidas')));}
      const emitCoopMission=s=>{const value=s.val()||{};if(!sameSession(value))return;coopMissionCache[s.key]={id:s.key,...value};dispatch('otthi:coop-mission',{id:s.key,mission:coopMissionCache[s.key]});dispatch('otthi:coop-missions',{missions:{...coopMissionCache}})},removeCoopMission=s=>{delete coopMissionCache[s.key];dispatch('otthi:coop-mission-removed',{id:s.key});dispatch('otthi:coop-missions',{missions:{...coopMissionCache}})};
      const recentCoop=f.query(refs.coopMissions,f.orderByChild('updatedAtClient'),f.limitToLast(30));unsubs.push(f.onChildAdded(recentCoop,emitCoopMission,listenerError('missões cooperativas')));unsubs.push(f.onChildChanged(recentCoop,emitCoopMission,listenerError('missões cooperativas')));unsubs.push(f.onChildRemoved(recentCoop,removeCoopMission,listenerError('missões cooperativas')));
      const emitGMGrant=s=>{if(TEST_MODE)return;const value=s.val()||{};dispatch('otthi:gm-grant',{id:s.key,...value})};unsubs.push(f.onChildAdded(refs.gmGrants,emitGMGrant,listenerError('concessões GM')));unsubs.push(f.onChildChanged(refs.gmGrants,emitGMGrant,listenerError('concessões GM')));
      const remoteProgress=TEST_MODE?null:(await f.get(refs.progress)).val();dispatch('otthos:cloud-profile',{progress:remoteProgress});dispatch('otthi:room-changed',{room:ROOM_ID,previousRoom:ROOM_ID,connected:true});dispatch('otthos:mp-status',status({mode:'firebase-public'}));return true;
    }catch(error){connected=false;if(refs.presence)await api?.remove(refs.presence).catch(()=>{});if(reservation)await rollbackRoomSlot(reservation);for(const off of unsubs.splice(0)){try{off()}catch{}}for(const off of roomCountUnsubs.splice(0)){try{off()}catch{}}refs={};dispatch('otthos:mp-status',status({mode:'offline',error:error?.message||String(error)}));console.warn('Firebase multiplayer:',error);return false}finally{connecting=null}
  })();return connecting;
}
async function publish(payload,force=false){
  const merged={...lastPresence,...payload,...sessionFields(),room:currentRoom()},vehicleSeatCapacity=presenceVehicleSeatCapacity(merged),vehiclePassengerUids=sanitizePresenceUidList(merged.vehiclePassengerUids,vehicleSeatCapacity);lastPresence={...merged,vehiclePassengerUids,vehiclePassengerUid:vehiclePassengerUids[0]||'',vehiclePassengerCount:Math.min(vehicleSeatCapacity,Math.max(vehiclePassengerUids.length+(merged.vehiclePassengerBotId?1:0),Number(merged.vehiclePassengerCount)||0)),vehicleSeatCapacity,avatar:sanitizePresenceAvatar(payload.avatar||lastPresence?.avatar||{}),avatarSig:String(payload.avatarSig||lastPresence?.avatarSig||'').replace(/[^A-Za-z0-9_#|.-]/g,'').slice(0,640),name:neutralPublicName(user?.uid),room:currentRoom(),emoteType:String(payload.emoteType||lastPresence?.emoteType||'').slice(0,16),emoteSeq:Number(payload.emoteSeq??lastPresence?.emoteSeq??0)};
  if(!connected||!multiplayerAllowed()||!refs.presence||!api)return false;const nowPerf=performance.now();if(!force&&nowPerf-presenceWrite<200)return false;presenceWrite=nowPerf;
  try{
    if(refs.slot&&(force||nowPerf-slotTouchAt>5000)){
      slotTouchAt=nowPerf;const nowClient=Date.now(),tx=await api.runTransaction(refs.slot,current=>current?.uid===user.uid?{...current,name:ownName(),room:currentRoom(),...sessionFields(),updatedAt:api.serverTimestamp(),updatedAtClient:nowClient}:undefined,{applyLocally:false});
      if(!tx.committed)throw new Error('A reserva desta sala expirou.');
    }
    await api.update(refs.presence,{...lastPresence,updatedAt:api.serverTimestamp()});
    if(activeBoatLock&&lastPresence.boating&&lastPresence.boatRole==='driver'&&(force||nowPerf-boatTouchAt>5000)){boatTouchAt=nowPerf;await api.update(api.ref(db,`${ROOT}/${WORLD}/boats/${activeBoatLock}`),{driverName:ownName(),room:currentRoom(),updatedAt:api.serverTimestamp(),updatedAtClient:Date.now()}).catch(()=>{});}
    return true;
  }catch(error){
    const lost=/reserva|permission|denied/i.test(String(error?.message||error||''));if(lost){const recovered=await recoverOnlineSession(error?.message||error).catch(()=>false);if(recovered)return true;connected=false;await api.remove(refs.presence).catch(()=>{});dispatch('otthos:mp-status',status({mode:'offline',error:'Não foi possível recuperar a vaga deste bairro.',full:true}));setTimeout(()=>disconnect().catch(()=>{}),0);}else listenerError('publicação')(error);return false;
  }
}

async function publishMotionV2(payload={},force=false){
  if(!connected||!multiplayerAllowed()||!refs.motionV2||!api||!user)return false;const nowPerf=performance.now();if(!force&&nowPerf-motionV2Write<65)return false;motionV2Write=nowPerf;const clean=sanitizeMotionV2({...payload,...sessionFields()}),record={...clean,uid:user.uid,room:currentRoom(),updatedAtClient:Date.now(),updatedAt:api.serverTimestamp()};
  try{countNet('up',record);await api.update(refs.motionV2,record);return true}catch(error){listenerError('movimento V2')(error);return false}
}
async function claimWorldAuthorityV2(force=false){
  if(TEST_MODE)return{ok:false,disabled:true};
  if(!connected||!refs.worldAuthorityV2||!api||!user)return{ok:false};const nowClient=serverNow(),lease=nowClient+4500;
  try{const tx=await api.runTransaction(refs.worldAuthorityV2,current=>{const owner=String(current?.uid||''),expires=Number(current?.leaseUntilClient||0);if(owner&&owner!==user.uid&&expires>nowClient)return;return{v:MULTIPLAYER_V2_PROTOCOL,uid:user.uid,epoch:owner===user.uid?Math.max(1,Number(current?.epoch||1)):Math.max(1,Number(current?.epoch||0)+1),leaseUntilClient:lease,updatedAtClient:Date.now(),updatedAt:api.serverTimestamp()}},{applyLocally:false});const value=tx.snapshot.val()||worldAuthorityV2Cache;worldAuthorityV2Cache=value||null;if(value)dispatch('otthi:world-authority-v2',value);return{ok:!!tx.committed,authority:value||null,isAuthority:String(value?.uid||'')===user.uid}}catch(error){listenerError('autoridade de mundo V2')(error);return{ok:false,error:error?.message||String(error)}}
}
async function publishWorldV2(snapshot={},force=false){
  if(TEST_MODE)return false;
  if(!connected||!refs.worldV2||!api||!user)return false;const authority=worldAuthorityV2Cache;if(String(authority?.uid||'')!==user.uid||Number(authority?.leaseUntilClient||0)<serverNow()-250)return false;const nowPerf=performance.now();if(!force&&nowPerf-worldV2Write<140)return false;worldV2Write=nowPerf;const record={v:MULTIPLAYER_V2_PROTOCOL,authorityUid:user.uid,epoch:Number(authority?.epoch||1),seq:Math.max(0,Math.floor(Number(snapshot?.seq)||0)),at:Number(snapshot?.at||Date.now()),n:Array.isArray(snapshot?.n)?snapshot.n:[],t:Array.isArray(snapshot?.t)?snapshot.t:[],i:snapshot?.i||null,f:snapshot?.f||null,a:snapshot?.a||null,q:snapshot?.q||null,updatedAtClient:Date.now(),updatedAt:api.serverTimestamp()};try{countNet('up',record);await api.set(refs.worldV2,record);return true}catch(error){listenerError('mundo V2')(error);return false}
}
async function sendEventV2(kind,payload={}){if(TEST_MODE)return{ok:false,disabled:true};if(!connected||!refs.eventsV2||!api||!user)return{ok:false};const cleanKind=String(kind||'event').replace(/[^a-z0-9_-]/gi,'').slice(0,32),ref=api.push(refs.eventsV2),record={v:MULTIPLAYER_V2_PROTOCOL,seq:++eventV2Seq,actorUid:user.uid,kind:cleanKind,payload,createdAtClient:Date.now(),createdAt:api.serverTimestamp()};try{countNet('up',record);await api.set(ref,record);setTimeout(()=>{api?.remove?.(ref).catch(()=>{})},20000);return{ok:true,id:ref.key}}catch(error){return{ok:false,error:error?.message||String(error)}}}
async function claimSportAuthorityV2(type,force=false){if(TEST_MODE)return{ok:false,disabled:true};type=normalizeSportV2Type(type);if(!type||!connected||!api||!user)return{ok:false};const ref=api.ref(db,`${ROOT}/${WORLD}/matchesV2/${type}/authority`),nowClient=serverNow(),lease=nowClient+5000;try{const tx=await api.runTransaction(ref,current=>{const owner=String(current?.uid||''),expires=Number(current?.leaseUntilClient||0);if(owner&&owner!==user.uid&&expires>nowClient)return;return{v:MULTIPLAYER_V2_PROTOCOL,uid:user.uid,epoch:owner===user.uid?Math.max(1,Number(current?.epoch||1)):Math.max(1,Number(current?.epoch||0)+1),leaseUntilClient:lease,updatedAtClient:Date.now(),updatedAt:api.serverTimestamp()}},{applyLocally:false});return{ok:!!tx.committed,authority:tx.snapshot.val()||null,isAuthority:String(tx.snapshot.val()?.uid||'')===user.uid}}catch(error){return{ok:false,error:error?.message||String(error)}}}
async function joinSportMatchV2(type){if(TEST_MODE)return{ok:false,disabled:true,error:'Partidas V2 desativadas na sala de teste.'};type=normalizeSportV2Type(type);if(!type||!connected||!api||!user)return{ok:false,error:'Partida V2 indisponível.'};try{const participantRef=api.ref(db,`${ROOT}/${WORLD}/matchesV2/${type}/participants/${user.uid}`),inputRef=api.ref(db,`${ROOT}/${WORLD}/matchesV2/${type}/inputs/${user.uid}`),record={uid:user.uid,joinedAtClient:Date.now(),updatedAtClient:Date.now()};await api.set(participantRef,record);await api.onDisconnect(participantRef).remove().catch(()=>{});await api.onDisconnect(inputRef).remove().catch(()=>{});const authority=await claimSportAuthorityV2(type);const snap=await api.get(api.ref(db,`${ROOT}/${WORLD}/matchesV2/${type}`)),match=sportMatchV2Public(type,snap.val()||{});sportMatchesV2Cache[type]=match;dispatch('otthi:sport-match-v2',match);return{ok:true,type,match,authority:authority.authority,isAuthority:String(match.authority?.uid||authority.authority?.uid||'')===user.uid}}catch(error){return{ok:false,error:error?.message||String(error)}}}
async function leaveSportMatchV2(type){type=normalizeSportV2Type(type);if(!type||!api||!db||!user)return false;try{const base=`${ROOT}/${WORLD}/matchesV2/${type}`;await Promise.all([api.remove(api.ref(db,`${base}/participants/${user.uid}`)).catch(()=>{}),api.remove(api.ref(db,`${base}/inputs/${user.uid}`)).catch(()=>{})]);const authority=sportMatchesV2Cache[type]?.authority;if(String(authority?.uid||'')===user.uid)await api.remove(api.ref(db,`${base}/authority`)).catch(()=>{});return true}catch{return false}}
async function publishSportStateV2(type,state={},force=false){if(TEST_MODE)return false;type=normalizeSportV2Type(type);if(!type||!connected||!api||!user)return false;let match=sportMatchesV2Cache[type],authority=match?.authority;const now=performance.now(),lastTouch=Number(sportAuthorityTouch.get(type)||0);if(String(authority?.uid||'')===user.uid&&now-lastTouch>1600){sportAuthorityTouch.set(type,now);const renewed=await claimSportAuthorityV2(type,true);authority=renewed.authority||authority;}if(String(authority?.uid||'')!==user.uid)return false;const record={v:MULTIPLAYER_V2_PROTOCOL,hostUid:user.uid,seq:Math.max(0,Math.floor(Number(state.seq)||0)),type,state:{...state,type},updatedAtClient:Date.now(),updatedAt:api.serverTimestamp()};try{countNet('up',record);await api.set(api.ref(db,`${ROOT}/${WORLD}/matchesV2/${type}/state`),record);return true}catch(error){listenerError('estado de esporte V2')(error);return false}}
async function publishSportInputV2(type,input={}){if(TEST_MODE)return false;type=normalizeSportV2Type(type);if(!type||!connected||!api||!user)return false;const clean={v:MULTIPLAYER_V2_PROTOCOL,uid:user.uid,seq:Math.max(1,Math.floor(Number(input.seq)||1)),action:String(input.action||'move').replace(/[^a-z0-9_-]/gi,'').slice(0,28),x:cleanV2Number(input.x,1000),z:cleanV2Number(input.z,1000),r:cleanV2Number(input.r,20),vx:cleanV2Number(input.vx,80),vz:cleanV2Number(input.vz,80),progress:cleanV2Number(input.progress,100,4),checkpoint:Math.max(0,Math.floor(Number(input.checkpoint)||0)),lap:Math.max(0,Math.floor(Number(input.lap)||0)),updatedAtClient:Date.now(),updatedAt:api.serverTimestamp()};try{countNet('up',clean);await api.set(api.ref(db,`${ROOT}/${WORLD}/matchesV2/${type}/inputs/${user.uid}`),clean);return true}catch(error){return false}}
function syncProgress(progress,force=false){if(TEST_MODE)return false;pendingProgress=progress;clearTimeout(progressTimer);const run=async()=>{if(!connected||!refs.progress||!pendingProgress||!api)return false;const data=pendingProgress;pendingProgress=null;try{await api.set(refs.progress,{...data,lastSaved:Number(data.lastSaved||Date.now())});await api.update(refs.profile,{name:sanitizePublicName(data.profile?.name||ownName()),level:Number(data.profile?.level||1),reputation:Number(data.profile?.reputation||0),updatedAt:api.serverTimestamp()});return true}catch(e){console.warn('Cloud save:',e);return false}};if(force)return run();progressTimer=setTimeout(run,1800);return true}
function validAccountId(accountId){return/^[a-f0-9]{64}$/.test(String(accountId||''))}
function accountReadyFor(accountId){const current=accountStatus();return!!(current.uid&&!current.anonymous&&validAccountId(accountId))}
async function loadGameAccount(accountId){
  if(TEST_MODE)return{ok:false,error:'Conta em nuvem desativada na versão de teste.'};
  if(!api||!db)return{ok:false,error:'Serviço de conta indisponível'};if(!accountReadyFor(accountId))return{ok:false,error:'Entre na conta protegida antes de recuperar o progresso'};
  try{const current=accountStatus(),snap=await api.get(api.ref(db,`${ROOT}/gameAccounts/${current.uid}`));if(!snap.exists())return{ok:true,exists:false,record:null};const record=snap.val()||{};if(record.accountId!==accountId)return{ok:false,error:'Esta conta não corresponde ao progresso protegido.'};return{ok:true,exists:true,record};}catch(error){listenerError('conta do jogo')(error);return{ok:false,error:error?.message||'Não foi possível abrir a conta'}}
}
async function saveGameAccount(accountId,payload){
  if(TEST_MODE)return{ok:false,error:'Conta em nuvem desativada na versão de teste.'};
  if(!api||!db)return{ok:false,error:'Serviço de conta indisponível'};if(!accountReadyFor(accountId))return{ok:false,error:'Entre na conta protegida antes de salvar'};
  const iv=String(payload?.iv||''),ciphertext=String(payload?.ciphertext||'');if(!iv||!ciphertext||ciphertext.length>450000)return{ok:false,error:'Progresso inválido'};
  try{const current=accountStatus();await api.set(api.ref(db,`${ROOT}/gameAccounts/${current.uid}`),{schema:2,ownerUid:current.uid,accountId,username:current.username,iv:iv.slice(0,64),ciphertext,updatedAt:api.serverTimestamp(),updatedAtClient:Number(payload?.updatedAtClient||Date.now())});return{ok:true}}catch(error){listenerError('salvamento da conta')(error);return{ok:false,error:error?.message||'Não foi possível salvar a conta'}}
}
function gmAdminPath(uid=''){return`${ROOT}/admins/${String(uid||'')}`}
const BOOTSTRAP_GM_UID='iGbFN76LLURq5W3lCOXkQvUx5kz1';
async function ensureBootstrapGM(f=api,current=user||auth?.currentUser){
  if(!f||!db||!current||String(current.uid||'')!==BOOTSTRAP_GM_UID)return false;
  try{const ref=f.ref(db,gmAdminPath(current.uid)),snap=await f.get(ref);if(snap.val()!==true)await f.set(ref,true);gmAdminCache={uid:current.uid,allowed:true,checkedAt:Date.now()};return true}catch(error){console.warn('[OTTHI GM] Falha ao registrar GM principal:',error);return false}
}
async function isCurrentUserGM(force=false){
  try{const f=await ensureServices();user=auth.currentUser||user;if(!user)return{ok:false,allowed:false,uid:'',error:'Conta Firebase indisponível.'};const now=Date.now();if(String(user.uid||'')===BOOTSTRAP_GM_UID)await ensureBootstrapGM(f,user);if(!force&&gmAdminCache.uid===user.uid&&now-gmAdminCache.checkedAt<30000)return{ok:true,uid:user.uid,allowed:gmAdminCache.allowed};const snap=await f.get(f.ref(db,gmAdminPath(user.uid))),allowed=snap.val()===true;gmAdminCache={uid:user.uid,allowed,checkedAt:now};return{ok:true,uid:user.uid,allowed};}catch(error){return{ok:false,allowed:false,uid:user?.uid||'',error:error?.message||String(error)}}
}
function normalizeGMItems(items={}){const clean={};for(const[key,value]of Object.entries(items&&typeof items==='object'?items:{})){const safeKey=String(key||'').replace(/[^A-Za-z0-9_-]/g,'').slice(0,48),amount=Math.floor(Number(value)||0);if(safeKey&&amount>0)clean[safeKey]=Math.min(amount,GM_MAX_ADD);if(Object.keys(clean).length>=GM_MAX_ITEMS)break;}return clean}
async function gmListUsers(){if(TEST_MODE)return{ok:false,error:'GM desativado na versão de teste.',users:[]};
  try{const permission=await isCurrentUserGM(true);if(!permission.ok||!permission.allowed)return{ok:false,error:permission.error||'Conta sem permissão GM.'};const f=await ensureServices(),[usersSnap,moderationSnap]=await Promise.all([f.get(f.ref(db,`${ROOT}/users`)),f.get(f.ref(db,`${ROOT}/userModeration`))]),raw=usersSnap.val()||{},moderation=moderationSnap.val()||{},online={};await Promise.all(configuredRooms().map(async room=>{try{const snap=await f.get(f.ref(db,`${ROOT}/rooms/${room.id}/presence`));for(const[uid,value]of Object.entries(snap.val()||{})){if(presenceIsFresh(value))online[uid]={online:true,room:room.id,presence:value};}}catch{}}));const users=Object.entries(raw).map(([uid,value])=>{const userValue=value||{},progress=userValue.progress||{},profile={...(progress.profile||{}),...(userValue.profile||{})},presence=online[uid]||{},mod=normalizeModeration(moderation[uid]);return{uid,name:sanitizePublicName(profile.name||neutralPublicName(uid)),username:String(userValue.profile?.username||'').slice(0,20),accountLinked:!!userValue.profile?.accountLinked,level:Number(profile.level||1),xp:Number(profile.xp||0),coins:Number(profile.coins||0),reputation:Number(profile.reputation||0),inventory:progress.inventory||{},lastSaved:Number(progress.lastSaved||0),online:!!presence.online,room:presence.room||'',moderation:mod,blocked:mod?.state==='blocked',profile,progress};}).sort((a,b)=>Number(b.online)-Number(a.online)||a.name.localeCompare(b.name,'pt-BR'));return{ok:true,users};}catch(error){return{ok:false,error:error?.message||String(error),users:[]}}
}
async function gmReadUser(targetUid){if(TEST_MODE)return{ok:false,error:'GM desativado na versão de teste.'};
  targetUid=String(targetUid||'');if(!validPublicUid(targetUid))return{ok:false,error:'UID de jogador inválido.'};try{const permission=await isCurrentUserGM();if(!permission.ok||!permission.allowed)return{ok:false,error:permission.error||'Conta sem permissão GM.'};const f=await ensureServices(),[userSnap,grantsSnap,receiptsSnap,moderationSnap]=await Promise.all([f.get(f.ref(db,`${ROOT}/users/${targetUid}`)),f.get(f.ref(db,`${ROOT}/gmGrants/${targetUid}`)),f.get(f.ref(db,`${ROOT}/gmGrantReceipts/${targetUid}`)),f.get(f.ref(db,moderationPath(targetUid)))]);return{ok:true,uid:targetUid,user:userSnap.val()||{},grants:grantsSnap.val()||{},receipts:receiptsSnap.val()||{},moderation:normalizeModeration(moderationSnap.val())};}catch(error){return{ok:false,error:error?.message||String(error)}}
}
async function gmCreateGrant(targetUid,payload={}){if(TEST_MODE)return{ok:false,error:'GM desativado na versão de teste.'};
  targetUid=String(targetUid||'');if(!validPublicUid(targetUid))return{ok:false,error:'Jogador inválido.'};try{const permission=await isCurrentUserGM(true);if(!permission.ok||!permission.allowed)return{ok:false,error:permission.error||'Conta sem permissão GM.'};const f=await ensureServices(),current=accountStatus(),coins=Math.min(GM_MAX_ADD,Math.max(0,Math.floor(Number(payload.coins)||0))),items=normalizeGMItems(payload.items),totalUnits=coins+Object.values(items).reduce((sum,value)=>sum+value,0);if(totalUnits<=0)return{ok:false,error:'Informe pelo menos uma quantidade positiva.'};const grantId=f.push(f.ref(db,`${ROOT}/gmAudit`)).key,nowClient=Date.now(),record={schema:1,grantId,targetUid,targetName:sanitizePublicName(payload.targetName||'Jogador'),coins,items,totalUnits,reason:String(payload.reason||'Recompensa do GM').replace(/[\u0000-\u001f\u007f<>]/g,' ').trim().slice(0,160),createdBy:current.uid,createdByName:String(current.username||current.displayName||'GM').slice(0,24),createdAt:f.serverTimestamp(),createdAtClient:nowClient},updates={};updates[`gmGrants/${targetUid}/${grantId}`]=record;updates[`gmAudit/${grantId}`]=record;await f.update(f.ref(db,ROOT),updates);return{ok:true,grantId,record};}catch(error){return{ok:false,error:error?.message||String(error)}}
}
// One atomic multi-location update: no silent truncation beyond 40 items,
// and every per-user grant retains the original immutable schema and audit.
async function gmCreateGrantBatch(targets,payload={}){if(TEST_MODE)return{ok:false,error:'GM desativado na versão de teste.'};
 try{
  const permission=await isCurrentUserGM(true);if(!permission.ok||!permission.allowed)return{ok:false,error:permission.error||'Conta sem permissão GM.'};
  const f=await ensureServices(),current=accountStatus(),users=new Map();
  for(const t of targets||[]){if(!validPublicUid(t.uid))return{ok:false,error:'Jogador inválido.'};users.set(t.uid,t);}
  const items=Object.entries(payload.items||{}),coins=Math.min(GM_MAX_ADD,Math.max(0,Math.floor(Number(payload.coins)||0)));
  if(!users.size||(!items.length&&!coins))return{ok:false,error:'Nenhuma concessão selecionada.'};
  for(const [key,value]of items)if(!/^[A-Za-z0-9_-]{1,48}$/.test(key)||['__proto__','constructor','prototype'].includes(key)||!Number.isInteger(value)||value<1||value>GM_MAX_ADD)return{ok:false,error:'Item ou quantidade inválida: '+key};
  const chunks=[];for(let i=0;i<items.length;i+=GM_MAX_ITEMS)chunks.push(Object.fromEntries(items.slice(i,i+GM_MAX_ITEMS)));if(!chunks.length)chunks.push({});
  const updates={},grantIds=[],nowClient=Date.now(),reason=String(payload.reason||'Recompensa do GM').replace(/[\u0000-\u001f\u007f<>]/g,' ').trim().slice(0,160);
  for(const t of users.values())for(const [i,part]of chunks.entries()){
    const grantId=f.push(f.ref(db,`${ROOT}/gmAudit`)).key,amount=i===0?coins:0,totalUnits=amount+Object.values(part).reduce((sum,value)=>sum+value,0);
    const record={schema:1,grantId,targetUid:t.uid,targetName:sanitizePublicName(t.name||'Jogador'),coins:amount,items:part,totalUnits,reason,createdBy:current.uid,createdByName:String(current.username||current.displayName||'GM').slice(0,24),createdAt:f.serverTimestamp(),createdAtClient:nowClient};
    updates[`gmGrants/${t.uid}/${grantId}`]=record;updates[`gmAudit/${grantId}`]=record;grantIds.push(grantId);
  }
  // Avoid exceeding the Firebase SDK request limit; never send a partial batch.
  if(JSON.stringify(updates).length>8*1024*1024)return{ok:false,error:'Lote muito grande. Selecione menos usuários ou itens.'};
  await f.update(f.ref(db,ROOT),updates);return{ok:true,grantIds,users:users.size};
 }catch(error){return{ok:false,error:error?.message||String(error)}}
}
async function gmTargetGuard(targetUid){
  targetUid=String(targetUid||'');if(!validPublicUid(targetUid))return{ok:false,error:'Jogador inválido.'};const permission=await isCurrentUserGM(true);if(!permission.ok||!permission.allowed)return{ok:false,error:permission.error||'Conta sem permissão GM.'};const current=accountStatus();if(targetUid===current.uid)return{ok:false,error:'A conta GM atual não pode ser bloqueada ou excluída pelo próprio painel.'};const f=await ensureServices(),adminSnap=await f.get(f.ref(db,gmAdminPath(targetUid)));if(adminSnap.val()===true)return{ok:false,error:'Outra conta GM não pode ser moderada por este painel.'};return{ok:true,f,current,targetUid};
}
async function gmWriteModerationAudit(f,record){const ref=f.push(f.ref(db,`${ROOT}/gmModerationAudit`));await f.set(ref,{schema:1,id:ref.key,...record,createdAt:f.serverTimestamp(),createdAtClient:Date.now()});return ref.key;}
async function gmRemoveUserFromRooms(f,targetUid,updates,purge=false){for(const room of configuredRooms()){ const roomId=room.id;try{const roomSnap=await f.get(f.ref(db,`${ROOT}/rooms/${roomId}`)),value=roomSnap.val()||{};if(value.presence?.[targetUid])updates[`rooms/${roomId}/presence/${targetUid}`]=null;for(const[slotId,slot]of Object.entries(value.slots||{}))if(slot?.uid===targetUid)updates[`rooms/${roomId}/slots/${slotId}`]=null;if(!purge)continue;for(const[houseId,house]of Object.entries(value.houses||{}))if(house?.ownerUid===targetUid)updates[`rooms/${roomId}/houses/${houseId}`]=null;for(const[messageId,message]of Object.entries(value.chat||{}))if(message?.senderUid===targetUid)updates[`rooms/${roomId}/chat/${messageId}`]=null;for(const[boatId,boat]of Object.entries(value.boats||{}))if(boat?.driverUid===targetUid)updates[`rooms/${roomId}/boats/${boatId}`]=null;if(value.campfires?.[targetUid])updates[`rooms/${roomId}/campfires/${targetUid}`]=null;if(value.houseExtensions?.[targetUid])updates[`rooms/${roomId}/houseExtensions/${targetUid}`]=null;for(const[sessionId,session]of Object.entries(value.gameSessions||{}))if(session?.fromUid===targetUid||session?.toUid===targetUid)updates[`rooms/${roomId}/gameSessions/${sessionId}`]=null;for(const[missionId,mission]of Object.entries(value.coopMissions||{})){if(mission?.hostUid===targetUid)updates[`rooms/${roomId}/coopMissions/${missionId}`]=null;else if(mission?.participants?.[targetUid])updates[`rooms/${roomId}/coopMissions/${missionId}/participants/${targetUid}`]=null;}}catch{}}
}
async function gmSetUserBlocked(targetUid,blocked=true,reason=''){if(TEST_MODE)return{ok:false,error:'GM desativado na versão de teste.'};try{const guard=await gmTargetGuard(targetUid);if(!guard.ok)return guard;const{f,current}=guard,existing=normalizeModeration((await f.get(f.ref(db,moderationPath(targetUid)))).val());if(existing?.state==='deleted')return{ok:false,error:'Este usuário já foi excluído.'};const cleanReason=String(reason||'').replace(/[-<>]/g,' ').trim().slice(0,160)|| (blocked?'Bloqueado pelo GM':'Desbloqueado pelo GM');if(blocked){await f.set(f.ref(db,moderationPath(targetUid)),{state:'blocked',reason:cleanReason,updatedBy:current.uid,updatedByName:String(current.username||current.displayName||'GM').slice(0,24),updatedAt:f.serverTimestamp(),updatedAtClient:Date.now()});const updates={};await gmRemoveUserFromRooms(f,targetUid,updates,false);if(Object.keys(updates).length)await f.update(f.ref(db,ROOT),updates);}else await f.remove(f.ref(db,moderationPath(targetUid)));await gmWriteModerationAudit(f,{action:blocked?'block':'unblock',targetUid,reason:cleanReason,createdBy:current.uid,createdByName:String(current.username||current.displayName||'GM').slice(0,24)});return{ok:true,blocked:!!blocked};}catch(error){return{ok:false,error:error?.message||String(error)}}
}
async function gmDeleteUserData(targetUid,reason=''){if(TEST_MODE)return{ok:false,error:'GM desativado na versão de teste.'};try{const guard=await gmTargetGuard(targetUid);if(!guard.ok)return guard;const{f,current}=guard,cleanReason=String(reason||'').replace(/[-<>]/g,' ').trim().slice(0,160)||'Usuário excluído pelo GM',updates={};await gmRemoveUserFromRooms(f,targetUid,updates,true);updates[`users/${targetUid}`]=null;updates[`gameAccounts/${targetUid}`]=null;await f.update(f.ref(db,ROOT),updates);await f.set(f.ref(db,moderationPath(targetUid)),{state:'deleted',reason:cleanReason,updatedBy:current.uid,updatedByName:String(current.username||current.displayName||'GM').slice(0,24),updatedAt:f.serverTimestamp(),updatedAtClient:Date.now()});await gmWriteModerationAudit(f,{action:'delete-data',targetUid,reason:cleanReason,createdBy:current.uid,createdByName:String(current.username||current.displayName||'GM').slice(0,24)});return{ok:true,deleted:true,authDeleted:false,note:'Dados do Realtime Database removidos; o registro Firebase Authentication requer Admin SDK/backend.'};}catch(error){return{ok:false,error:error?.message||String(error)}}
}
async function gmListAudit(limit=100){if(TEST_MODE)return{ok:false,error:'GM desativado na versão de teste.',items:[]};
  try{const permission=await isCurrentUserGM();if(!permission.ok||!permission.allowed)return{ok:false,error:permission.error||'Conta sem permissão GM.',entries:[]};const f=await ensureServices(),safeLimit=Math.min(250,Math.max(1,Number(limit)||100)),query=f.query(f.ref(db,`${ROOT}/gmAudit`),f.orderByChild('createdAtClient'),f.limitToLast(safeLimit)),snap=await f.get(query),entries=Object.entries(snap.val()||{}).map(([id,value])=>({id,...(value||{})})).sort((a,b)=>Number(b.createdAtClient||0)-Number(a.createdAtClient||0));return{ok:true,entries};}catch(error){return{ok:false,error:error?.message||String(error),entries:[]}}
}
async function claimGMGrant(grantId,deviceId=''){if(TEST_MODE)return{ok:false,error:'GM desativado na versão de teste.'};
  grantId=String(grantId||'').slice(0,128);deviceId=String(deviceId||'device').slice(0,96);if(!grantId)return{ok:false,error:'Concessão inválida.'};try{const f=await ensureServices();user=auth.currentUser||user;if(!user)return{ok:false,error:'Conta indisponível.'};const receiptRef=f.ref(db,`${ROOT}/gmGrantReceipts/${user.uid}/${grantId}`),nowClient=Date.now(),result=await f.runTransaction(receiptRef,current=>{if(current?.state==='applied')return;if(current?.state==='processing'&&current.deviceId!==deviceId&&Number(current.updatedAtClient||0)>nowClient-GM_CLAIM_TTL_MS)return;return{schema:1,grantId,uid:user.uid,state:'processing',deviceId,updatedAt:f.serverTimestamp(),updatedAtClient:nowClient};},{applyLocally:false});if(result.committed)return{ok:true,receipt:result.snapshot.val()||{}};const current=result.snapshot?.val?.()||{};return{ok:false,applied:current.state==='applied',busy:current.state==='processing',receipt:current};}catch(error){return{ok:false,error:error?.message||String(error)}}
}
async function completeGMGrant(grantId,deviceId=''){if(TEST_MODE)return{ok:false,error:'GM desativado na versão de teste.'};
  grantId=String(grantId||'').slice(0,128);deviceId=String(deviceId||'device').slice(0,96);if(!grantId)return false;try{const f=await ensureServices();user=auth.currentUser||user;if(!user)return false;const receiptRef=f.ref(db,`${ROOT}/gmGrantReceipts/${user.uid}/${grantId}`),nowClient=Date.now(),result=await f.runTransaction(receiptRef,current=>{if(current?.state==='applied')return current;if(current?.state==='processing'&&current.deviceId&&current.deviceId!==deviceId&&Number(current.updatedAtClient||0)>nowClient-GM_CLAIM_TTL_MS)return;return{schema:1,grantId,uid:user.uid,state:'applied',deviceId,updatedAt:f.serverTimestamp(),updatedAtClient:nowClient,appliedAt:f.serverTimestamp(),appliedAtClient:nowClient};},{applyLocally:false});return!!result.committed;}catch(error){listenerError('confirmação de concessão GM')(error);return false}
}
function validPublicUid(value){return/^[A-Za-z0-9_-]{6,128}$/.test(String(value||''))}
async function blockPlayer(targetUid){
  if(TEST_MODE)return{ok:false,error:'Bloqueios em nuvem desativados na versão de teste.'};
  targetUid=String(targetUid||'');if(!user||!api||!db||!validPublicUid(targetUid)||targetUid===user.uid)return{ok:false,error:'Jogador inválido.'};
  try{const record={uid:targetUid,name:sanitizePublicName(presenceCache[targetUid]?.name||'Jogador'),createdAt:api.serverTimestamp()};await api.set(api.ref(db,`${ROOT}/users/${user.uid}/blocks/${targetUid}`),record);recordActivity('safety','block',{direction:'performed',peerUid:targetUid,eventId:`safety-block-${targetUid}`});blockedCache[targetUid]=record;delete presenceCache[targetUid];dispatch('otthos:mp-leave',{uid:targetUid,blocked:true});dispatch('otthi:blocked-players',{players:{...blockedCache}});return{ok:true}}catch(error){return{ok:false,error:error?.message||String(error)}}
}
async function unblockPlayer(targetUid){
  if(TEST_MODE)return{ok:false,error:'Bloqueios em nuvem desativados na versão de teste.'};
  targetUid=String(targetUid||'');if(!user||!api||!db||!validPublicUid(targetUid))return{ok:false,error:'Jogador inválido.'};
  try{await api.remove(api.ref(db,`${ROOT}/users/${user.uid}/blocks/${targetUid}`));recordActivity('safety','unblock',{direction:'performed',peerUid:targetUid,eventId:`safety-unblock-${targetUid}-${Date.now()}`});delete blockedCache[targetUid];dispatch('otthi:blocked-players',{players:{...blockedCache}});return{ok:true}}catch(error){return{ok:false,error:error?.message||String(error)}}
}
function getBlockedPlayers(){return{...blockedCache}}
function isPlayerBlocked(uid){return isBlocked(uid)}
async function reportPlayer(targetUid,reason='other'){if(TEST_MODE)return{ok:false,error:'Denúncias desativadas na versão de teste.'};
  targetUid=String(targetUid||'');if(!user||!api||!db||!validPublicUid(targetUid)||targetUid===user.uid)return{ok:false,error:'Jogador inválido.'};
  const allowed=['language','privacy','inappropriate-name','unsafe-chat','bullying','personal-data','other'],cleanReason=String(reason||'other').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z-]/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,'');reason=allowed.includes(cleanReason)?cleanReason:'other';
  try{const reportRef=api.push(api.ref(db,`${ROOT}/reports`));await api.set(reportRef,{reporterUid:user.uid,targetUid,reason,room:currentRoom(),createdAt:api.serverTimestamp()});recordActivity('safety',`report-${reason}`,{direction:'performed',peerUid:targetUid,eventId:`safety-report-${reportRef.key}`});return{ok:true,id:reportRef.key}}catch(error){return{ok:false,error:error?.message||String(error)}}
}
const AUDIT_CATEGORIES=Object.freeze(['chat','social','gift','challenge','coop','safety','system']);
const AUDIT_DIRECTIONS=Object.freeze(['sent','received','performed']);
function safeAuditId(value=''){return String(value||'').replace(/[^A-Za-z0-9_-]/g,'').slice(0,120)}
function safeAuditAction(value='activity'){return String(value||'activity').toLowerCase().replace(/[^a-z0-9_-]/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,'').slice(0,40)||'activity'}
function activityAuditRecord(category,action,options={}){const peerUid=validPublicUid(options.peerUid)?String(options.peerUid):'',text=APPROVED_CHAT_PHRASES.includes(String(options.text||''))?String(options.text):'';return{actorUid:user.uid,direction:AUDIT_DIRECTIONS.includes(options.direction)?options.direction:'performed',category:AUDIT_CATEGORIES.includes(category)?category:'system',action:safeAuditAction(action),peerUid,peerName:peerUid?neutralPublicName(peerUid):'',room:currentRoom(),text,createdAt:api.serverTimestamp(),createdAtClient:Date.now()}}
async function recordActivity(category,action,options={}){if(TEST_MODE)return false;if(!api||!db||!user)return false;const id=safeAuditId(options.eventId)||api.push(api.ref(db,`${ROOT}/users/${user.uid}/activityAudit`)).key,ref=api.ref(db,`${ROOT}/users/${user.uid}/activityAudit/${id}`);try{await api.set(ref,activityAuditRecord(category,action,options));return true}catch(error){if(!/permission|denied/i.test(String(error?.message||error||'')))console.warn('Firebase auditoria:',error);return false}}
async function getActivityAudit(limit=120){if(!api||!db||!user)return{ok:false,items:[]};const safeLimit=Math.max(10,Math.min(200,Number(limit)||120));try{const query=api.query(api.ref(db,`${ROOT}/users/${user.uid}/activityAudit`),api.orderByChild('createdAtClient'),api.limitToLast(safeLimit)),snap=await api.get(query),items=[];snap.forEach(child=>items.push({id:child.key,...(child.val()||{})}));items.sort((a,b)=>Number(b.createdAtClient||b.createdAt||0)-Number(a.createdAtClient||a.createdAt||0));return{ok:true,items}}catch(error){return{ok:false,items:[],error:error?.message||String(error)}}}
async function sendChat(text){text=String(text||'').trim();if(!connected||!chatAllowed()||!APPROVED_CHAT_PHRASES.includes(text))return false;try{const r=api.push(refs.chat);await api.set(r,{senderUid:user.uid,name:ownName(),text,...sessionFields(),createdAt:api.serverTimestamp()});recordActivity('chat','message',{direction:'sent',text,eventId:`chat-out-${r.key}`});return true}catch(error){listenerError('chat')(error);return false}}
async function deleteOwnChatMessages(){if(!connected||!refs.chat||!user)return{ok:false,error:'Você está offline'};try{const q=api.query(refs.chat,api.orderByChild('senderUid'),api.equalTo(user.uid)),snap=await api.get(q),updates={};snap.forEach(child=>{updates[child.key]=null});const count=Object.keys(updates).length;if(count)await api.update(refs.chat,updates);return{ok:true,count}}catch(error){listenerError('exclusão do chat')(error);return{ok:false,error:error?.message||String(error)}}}
const SOCIAL_ACTIONS=['dance','play','highfive','hug','selfie','vehiclePassenger','vehicleRideRequest','boatPassenger','fishTogether','campfireJoin','huntTogether'];
const SOCIAL_STATUSES=['pending','accepted','declined','expired','cancelled','completed'];
const SOCIAL_RESULT_STATUSES=['accepted','declined','expired','cancelled','completed'];
const INTERACTION_TYPES=['wave','socialRequestResult','challengeAccepted','challengeDeclined','boatPassengerLeft','boatEnded','vehiclePassengerLeft','vehicleEnded'];
async function sendGift(targetUid,gift){
  if(!connected||!communicationAllowed()||!targetUid||targetUid===user.uid||isBlocked(targetUid)||!taggedPeer(targetUid))return false;const type=gift?.type,amount=type==='coins'?10:type==='crystal'?1:0;if(!amount)return false;
  try{const r=api.push(api.ref(db,`${ROOT}/users/${targetUid}/inbox`));await api.set(r,{senderUid:user.uid,senderName:ownName(),type,amount,...sessionFields(),createdAt:api.serverTimestamp()});recordActivity('gift',type,{direction:'sent',peerUid:targetUid,eventId:`gift-out-${r.key}`});return true}catch(error){listenerError('presente')(error);return false}
}
async function sendInteraction(targetUid,event={}){
  if(!connected||!communicationAllowed()||!targetUid||targetUid===user.uid||isBlocked(targetUid)||!taggedPeer(targetUid))return false;const type=String(event.type||'');if(!INTERACTION_TYPES.includes(type))return false;
  const record={senderUid:user.uid,senderName:ownName(),type,...sessionFields(),createdAt:api.serverTimestamp()};
  if(type==='socialRequestResult'){const requestId=String(event.requestId||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,80),actionType=String(event.actionType||''),status=String(event.status||'');if(!requestId||!SOCIAL_ACTIONS.includes(actionType)||!SOCIAL_RESULT_STATUSES.includes(status))return false;Object.assign(record,{requestId,actionType,status});}
  try{const r=api.push(api.ref(db,`${ROOT}/users/${targetUid}/interactions`));await api.set(r,record);recordActivity('social',type,{direction:'sent',peerUid:targetUid,eventId:`interaction-out-${r.key}`});return true}catch(error){listenerError('interação')(error);return false}
}
function socialDistanceRequired(type){return['dance','play','highfive','hug','selfie','vehiclePassenger','vehicleRideRequest','boatPassenger','fishTogether','campfireJoin','huntTogether'].includes(type)}
async function sendSocialRequest(targetUid,actionType,targetName='Jogador',extra={}){
  if(!connected||!communicationAllowed()||!targetUid||targetUid===user.uid||isBlocked(targetUid))return{ok:false,error:'Interações online desativadas ou jogador indisponível'};
  actionType=String(actionType||'').slice(0,32);if(!SOCIAL_ACTIONS.includes(actionType))return{ok:false,error:'Ação inválida'};
  const cooldownKey=`${targetUid}:${actionType}`,now=Date.now(),last=Number(requestCooldown.get(cooldownKey)||0);if(now-last<4500)return{ok:false,error:'Espere alguns segundos antes de repetir o convite'};
  const target=presenceCache[targetUid];if(!target)return{ok:false,error:'O jogador não está mais online'};
  if(String(target.room||currentRoom())!==String(lastPresence?.room||currentRoom()))return{ok:false,error:'O jogador está em outra sala'};
  if(socialDistanceRequired(actionType)&&Math.hypot(Number(target.x||0)-Number(lastPresence?.x||0),Number(target.z||0)-Number(lastPresence?.z||0))>6.5)return{ok:false,error:'Chegue mais perto do jogador'};
  if(actionType==='boatPassenger'&&(!lastPresence?.boating||lastPresence?.boatRole!=='driver'||!lastPresence?.boatId))return{ok:false,error:'Entre no barco como motorista antes de convidar'};
  if(actionType==='boatPassenger'&&(target.boating||target.vehicle||target.transitMode))return{ok:false,error:'O jogador já está em outro transporte'};
  if(actionType==='vehiclePassenger'&&(!lastPresence?.vehicle||lastPresence?.vehicleRole!=='driver'||!lastPresence?.vehicleId))return{ok:false,error:'Entre no veículo como motorista antes de convidar'};
  if(actionType==='vehiclePassenger'&&presenceVehiclePassengerCount(lastPresence)>=presenceVehicleSeatCapacity(lastPresence))return{ok:false,error:'Todos os assentos deste veículo já estão ocupados'};
  if(actionType==='vehiclePassenger'&&(target.vehicle||target.boating||target.transitMode))return{ok:false,error:'O jogador já está em outro transporte'};
  if(actionType==='vehicleRideRequest'&&(lastPresence?.vehicle||lastPresence?.boating||lastPresence?.transitMode))return{ok:false,error:'Saia do transporte atual antes de pedir para andar junto'};
  if(actionType==='vehicleRideRequest'&&(!target.vehicle||target.vehicleRole!=='driver'||!target.vehicleId))return{ok:false,error:'O jogador não está dirigindo um veículo'};
  if(actionType==='vehicleRideRequest'&&presenceVehiclePassengerCount(target)>=presenceVehicleSeatCapacity(target))return{ok:false,error:'Todos os assentos deste veículo já estão ocupados'};
  try{
    const inbox=api.ref(db,`${ROOT}/users/${targetUid}/socialRequests`),bucket=Math.floor(now/30000),safeUid=String(user.uid).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,64),id=`req_${safeUid}_${actionType}_${bucket}`,r=api.child(inbox,id);
    const safeExtra={boatId:String(extra?.boatId||'').slice(0,40),vehicleId:String(actionType==='vehicleRideRequest'?target.vehicleId:(extra?.vehicleId||'')).slice(0,40),campfireId:String(extra?.campfireId||'').slice(0,80),fromX:Number(lastPresence?.x||0),fromZ:Number(lastPresence?.z||0)};
    const request={fromUid:user.uid,fromName:ownName(),toUid:targetUid,toName:sanitizePublicName(targetName),actionType,room:currentRoom(),...sessionFields(),status:'pending',createdAt:api.serverTimestamp(),createdAtClient:now,expiresAt:now+30000,extra:safeExtra};
    await api.set(r,request);requestCooldown.set(cooldownKey,now);recordActivity('social',actionType,{direction:'sent',peerUid:targetUid,eventId:`social-out-${id}`});return{ok:true,id,...request};
  }catch(error){listenerError('envio de solicitação social')(error);const message=String(error?.message||error||'');return{ok:false,error:/permission|denied/i.test(message)?'Este convite já está pendente ou foi enviado há poucos segundos':message}}
}
async function respondSocialRequest(requestId,decision){
  if(!connected||!requestId)return{ok:false,error:'Solicitação inválida'};const ref=api.ref(db,`${ROOT}/users/${user.uid}/socialRequests/${requestId}`);
  try{
    const snap=await api.get(ref),request=snap.val();if(!request||!sameSession(request))return{ok:false,error:'Convite não encontrado'};if(request.toUid!==user.uid)return{ok:false,error:'Convite não pertence a este jogador'};if(isBlocked(request.fromUid))return{ok:false,error:'Jogador bloqueado'};if(request.status!=='pending')return{ok:false,error:'Este convite já foi respondido'};
    const now=Date.now(),sender=presenceCache[request.fromUid],sameRoom=sender&&String(sender.room||currentRoom())===String(request.room||currentRoom()),distance=sender?Math.hypot(Number(sender.x||0)-Number(lastPresence?.x||0),Number(sender.z||0)-Number(lastPresence?.z||0)):Infinity;
    let status=decision==='accepted'?'accepted':'declined',reason='';
    if(now>Number(request.expiresAt||0)){status='expired';reason='O convite expirou.'}
    else if(status==='accepted'&&!sender){status='cancelled';reason='O jogador saiu.'}
    else if(status==='accepted'&&!sameRoom){status='cancelled';reason='O jogador mudou de sala.'}
    else if(status==='accepted'&&socialDistanceRequired(request.actionType)&&distance>7){status='cancelled';reason='Os jogadores estão longe demais.'}
    else if(status==='accepted'&&request.actionType==='boatPassenger'&&(!sender.boating||sender.boatRole!=='driver'||sender.boatId!==request.extra?.boatId)){status='cancelled';reason='O barco não está mais disponível.'}
    else if(status==='accepted'&&request.actionType==='boatPassenger'&&(sender.boatPassengerUid||sender.boatPassengerBotId)){status='cancelled';reason='O barco já tem um passageiro.'}
    else if(status==='accepted'&&request.actionType==='boatPassenger'&&(lastPresence?.boating||lastPresence?.vehicle||lastPresence?.transitMode)){status='cancelled';reason='Você já está em outro transporte.'}
    else if(status==='accepted'&&request.actionType==='vehiclePassenger'&&(!sender.vehicle||sender.vehicleRole!=='driver'||sender.vehicleId!==request.extra?.vehicleId)){status='cancelled';reason='O veículo não está mais disponível.'}
    else if(status==='accepted'&&request.actionType==='vehiclePassenger'&&presenceVehiclePassengerCount(sender)>=presenceVehicleSeatCapacity(sender)){status='cancelled';reason='Todos os assentos do veículo já estão ocupados.'}
    else if(status==='accepted'&&request.actionType==='vehiclePassenger'&&(lastPresence?.vehicle||lastPresence?.boating||lastPresence?.transitMode)){status='cancelled';reason='Você já está em outro transporte.'}
    else if(status==='accepted'&&request.actionType==='vehicleRideRequest'&&(sender.vehicle||sender.boating||sender.transitMode)){status='cancelled';reason='O passageiro já entrou em outro transporte.'}
    else if(status==='accepted'&&request.actionType==='vehicleRideRequest'&&(!lastPresence?.vehicle||lastPresence?.vehicleRole!=='driver'||lastPresence?.vehicleId!==request.extra?.vehicleId)){status='cancelled';reason='O veículo não está mais disponível.'}
    else if(status==='accepted'&&request.actionType==='vehicleRideRequest'&&presenceVehiclePassengerCount(lastPresence)>=presenceVehicleSeatCapacity(lastPresence)){status='cancelled';reason='Todos os assentos do veículo já estão ocupados.'}
    await api.update(ref,{status,respondedAt:api.serverTimestamp(),respondedAtClient:now});requestCache[requestId]={...request,status,respondedAtClient:now};recordActivity('social',`${request.actionType}-${status}`,{direction:'performed',peerUid:request.fromUid,eventId:`social-response-${requestId}-${status}`});sendInteraction(request.fromUid,{type:'socialRequestResult',requestId,actionType:request.actionType,status}).catch(()=>false);
    return{ok:status==='accepted',status,reason,id:requestId,...request};
  }catch(error){listenerError('resposta social')(error);return{ok:false,error:error?.message||String(error)}}
}
async function completeSocialRequest(requestId){if(!connected||!requestId)return false;const ref=api.ref(db,`${ROOT}/users/${user.uid}/socialRequests/${requestId}`);try{const snap=await api.get(ref),v=snap.val();if(!v||!sameSession(v)||v.toUid!==user.uid)return false;await api.update(ref,{status:'completed',completedAt:api.serverTimestamp(),respondedAtClient:Date.now()});setTimeout(()=>api.remove(ref).catch(()=>{}),1200);return true}catch{return false}}
async function cancelSocialRequest(targetUid,requestId){
  if(TEST_MODE&&!taggedPeer(targetUid))return{ok:false,error:'Convite indisponível.'};
  if(!connected||!user||!targetUid||!requestId)return{ok:false,error:'Convite indisponível.'};
  try{await api.update(api.ref(db,`${ROOT}/users/${targetUid}/socialRequests/${requestId}`),{status:'cancelled',respondedAt:api.serverTimestamp(),respondedAtClient:Date.now()});return{ok:true}}catch(error){return{ok:false,error:error?.message||String(error)}}
}
async function expireSocialRequests(){
  if(!connected||!refs.socialRequests)return false;const now=Date.now();
  for(const[id,v]of Object.entries(requestCache)){
    if(v.status==='pending'){
      const sender=presenceCache[v.fromUid],oldEnough=Number(v.createdAtClient||0)<now-5000;let status='',reason='';
      if(Number(v.expiresAt||0)<now){status='expired';reason='O convite expirou.'}
      else if(oldEnough&&(!sender||String(sender.room||currentRoom())!==String(v.room||currentRoom()))){status='cancelled';reason='O jogador saiu ou mudou de sala.'}
      if(status){v.status=status;v.respondedAtClient=now;const ref=api.ref(db,`${ROOT}/users/${user.uid}/socialRequests/${id}`);await api.update(ref,{status,respondedAt:api.serverTimestamp(),respondedAtClient:now}).catch(()=>{});await sendInteraction(v.fromUid,{type:'socialRequestResult',requestId:id,actionType:v.actionType,status}).catch(()=>{});}
    }else if(Number(v.respondedAtClient||v.expiresAt||0)<now-120000){await api.remove(api.ref(db,`${ROOT}/users/${user.uid}/socialRequests/${id}`)).catch(()=>{});}
  }
  return true;
}
async function claimBoat(boatId='lake-boat'){
  if(TEST_MODE)return{ok:true,offline:true,boatId:String(boatId||'lake-boat')};
  boatId=String(boatId||'lake-boat').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,40)||'lake-boat';
  if(!connected||!user||!api)return{ok:true,offline:true,boatId};
  const ref=api.ref(db,`${ROOT}/${WORLD}/boats/${boatId}`),nowClient=Date.now();
  try{
    const result=await api.runTransaction(ref,current=>{
      const stale=!current||current.driverUid===user.uid||Number(current.updatedAtClient||0)<nowClient-20000;
      if(!stale)return;
      return{boatId,driverUid:user.uid,driverName:ownName(),room:currentRoom(),claimedAt:current?.driverUid===user.uid?(current.claimedAt||api.serverTimestamp()):api.serverTimestamp(),updatedAt:api.serverTimestamp(),updatedAtClient:nowClient};
    },{applyLocally:false});
    if(!result.committed)return{ok:false,error:`O barco já está sendo usado por ${String(result.snapshot?.val()?.driverName||'outro jogador').slice(0,24)}.`};
    activeBoatLock=boatId;boatTouchAt=performance.now();await api.onDisconnect(ref).remove().catch(()=>{});boatCache[boatId]=result.snapshot.val()||{};return{ok:true,boatId,lock:boatCache[boatId]};
  }catch(error){listenerError('reserva do barco')(error);return{ok:false,error:error?.message||'Não foi possível reservar o barco'}}
}
async function releaseBoat(boatId=activeBoatLock||'lake-boat'){
  if(TEST_MODE){activeBoatLock='';return true;}
  boatId=String(boatId||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,40);if(!boatId)return false;
  if(!connected||!user||!api){if(activeBoatLock===boatId)activeBoatLock='';return true;}
  const ref=api.ref(db,`${ROOT}/${WORLD}/boats/${boatId}`);
  try{const result=await api.runTransaction(ref,current=>current?.driverUid===user.uid?null:undefined,{applyLocally:false});if(activeBoatLock===boatId)activeBoatLock='';delete boatCache[boatId];return!!result.committed}catch{return false}
}
async function sendGameChallenge(targetUid,gameType='math',level=1,targetName='Jogador'){
  if(!connected||!communicationAllowed()||!targetUid||targetUid===user.uid||isBlocked(targetUid)||!taggedPeer(targetUid))return{ok:false,error:'Interações online desativadas ou jogador indisponível'};
  const allowed=['math','portuguese','english'];if(!allowed.includes(gameType))gameType='math';
  const challengeRef=api.push(api.ref(db,`${ROOT}/users/${targetUid}/challenges`)),id=challengeRef.key,seed=(Date.now()+Math.floor(Math.random()*999999))%2147483647;
  level=Math.max(1,Math.min(6,Number(level)||1));const toName=sanitizePublicName(targetName),challenge={fromUid:user.uid,fromName:ownName(),toUid:targetUid,toName,type:gameType,level,seed,rounds:5,status:'pending',...sessionFields(),createdAt:api.serverTimestamp()};
  const session={fromUid:user.uid,fromName:ownName(),toUid:targetUid,toName,type:gameType,level,seed,rounds:5,status:'pending',...sessionFields(),createdAt:api.serverTimestamp(),players:{[user.uid]:{name:ownName(),score:0,total:5,finished:false,updatedAt:api.serverTimestamp()}}};
  try{const updates={};updates[`${ROOT}/users/${targetUid}/challenges/${id}`]=challenge;updates[`${ROOT}/${WORLD}/gameSessions/${id}`]=session;await api.update(api.ref(db),updates);recordActivity('challenge',gameType,{direction:'sent',peerUid:targetUid,eventId:`challenge-out-${id}`});return{ok:true,id,...challenge}}catch(error){listenerError('desafio')(error);return{ok:false,error:error?.message||String(error)}}
}
async function respondGameChallenge(challengeId,accepted){
  if(!connected||!challengeId)return{ok:false,error:'Convite indisponível'};const chRef=api.ref(db,`${ROOT}/users/${user.uid}/challenges/${challengeId}`),snap=await api.get(chRef),challenge=snap.val();if(!challenge||!sameSession(challenge))return{ok:false,error:'Convite não encontrado'};if(isBlocked(challenge.fromUid))return{ok:false,error:'Jogador bloqueado'};
  const status=accepted?'active':'declined',sessionRef=api.ref(db,`${ROOT}/${WORLD}/gameSessions/${challengeId}`),updates={};updates[`${ROOT}/users/${user.uid}/challenges/${challengeId}/status`]=accepted?'accepted':'declined';updates[`${ROOT}/users/${user.uid}/challenges/${challengeId}/respondedAt`]=api.serverTimestamp();updates[`${ROOT}/${WORLD}/gameSessions/${challengeId}/status`]=status;if(accepted)updates[`${ROOT}/${WORLD}/gameSessions/${challengeId}/players/${user.uid}`]={name:ownName(),score:0,total:5,finished:false,updatedAt:api.serverTimestamp()};
  try{await api.update(api.ref(db),updates);recordActivity('challenge',accepted?'accepted':'declined',{direction:'performed',peerUid:challenge.fromUid,eventId:`challenge-response-${challengeId}-${status}`});await sendInteraction(challenge.fromUid,{type:accepted?'challengeAccepted':'challengeDeclined',challengeId,gameType:challenge.type});const sessionSnap=await api.get(sessionRef),session={id:challengeId,...(sessionSnap.val()||{})};sessionCache[challengeId]=session;dispatch('otthos:game-session',session);return{ok:true,id:challengeId,...challenge,status,session}}catch(error){listenerError('resposta ao desafio')(error);return{ok:false,error:error?.message||String(error)}}
}
async function finalizeGameSession(sessionId){
  if(!connected||!sessionId)return{ok:false};const ref=api.ref(db,`${ROOT}/${WORLD}/gameSessions/${sessionId}`);
  try{
    const snapshot=await api.get(ref),current=snapshot.val();if(!current||!sameSession(current)||(current.fromUid!==user.uid&&current.toUid!==user.uid))return{ok:false};const entries=Object.entries(current.players||{}).filter(([uid])=>uid===current.fromUid||uid===current.toUid);if(entries.length!==2||!entries.every(([,p])=>p?.finished))return{ok:false,pending:true};const sorted=entries.sort((a,b)=>Number(b[1].score||0)-Number(a[1].score||0)||Number(a[1].elapsed||0)-Number(b[1].elapsed||0)),a=sorted[0],b=sorted[1],draw=Number(a[1].score||0)===Number(b[1].score||0)&&Number(a[1].elapsed||0)===Number(b[1].elapsed||0),result={finalized:true,draw,winnerUid:draw?'':a[0],winnerName:draw?'Empate':String(a[1].name||'Jogador').slice(0,24),loserUid:draw?'':b[0],loserName:draw?'':String(b[1].name||'Jogador').slice(0,24),winnerScore:Number(a[1].score||0),loserScore:Number(b[1].score||0),winnerElapsed:Number(a[1].elapsed||0),loserElapsed:Number(b[1].elapsed||0),type:current.type,completedAt:api.serverTimestamp()},resultRef=api.child(ref,'result');
    const tx=await api.runTransaction(resultRef,existing=>existing?.finalized?undefined:result,{applyLocally:false});if(!tx.committed&&!tx.snapshot.val()?.finalized)return{ok:false};await api.update(ref,{status:'completed',completedAt:api.serverTimestamp()});const value=(await api.get(ref)).val();if(value){sessionCache[sessionId]=value;dispatch('otthos:game-session',{id:sessionId,...value})}return{ok:true,session:value};
  }catch(error){listenerError('finalização da partida')(error);return{ok:false,error:error?.message||String(error)}}
}
async function submitGameResult(sessionId,result){
  if(!connected||!sessionId||(TEST_MODE&&!sameSession(sessionCache[sessionId])))return false;const path=`${ROOT}/${WORLD}/gameSessions/${sessionId}/players/${user.uid}`;try{await api.update(api.ref(db,path),{name:ownName(),score:Number(result.score||0),total:Number(result.total||5),elapsed:Number(result.elapsed||0),finished:true,updatedAt:api.serverTimestamp()});await finalizeGameSession(sessionId);return true}catch(error){listenerError('resultado')(error);return false}
}
async function getGameSession(sessionId){if(!db||!api||!sessionId)return null;try{const s=await api.get(api.ref(db,`${ROOT}/${WORLD}/gameSessions/${sessionId}`));return s.exists()&&sameSession(s.val()||{})?{id:sessionId,...(s.val()||{})}:null}catch{return null}}
async function closeGameSession(sessionId){const result=await finalizeGameSession(sessionId);return!!result?.ok}

function sanitizePublicItems(items,kind){const out={};for(const item of Array.isArray(items)?items:[]){if(!item?.id)continue;const id=String(item.id).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,80);if(!id)continue;if(kind==='campfire')out[id]={id,ownerUid:user.uid,ownerName:ownName(),x:Number(item.x||0),z:Number(item.z||0),createdAt:Number(item.createdAt||Date.now()),expiresAt:Number(item.expiresAt||Date.now()),cooking:item.cooking?{id:String(item.cooking.id||'').slice(0,80),endsAt:Number(item.cooking.endsAt||0)}:null,updatedAt:api.serverTimestamp()};else out[id]={id,ownerUid:user.uid,ownerName:ownName(),houseId:String(item.houseId||'home').slice(0,40),type:String(item.type||'storage').slice(0,24),x:Number(item.x||0),z:Number(item.z||0),rotation:Number(item.rotation||0),createdAt:Number(item.createdAt||Date.now()),updatedAt:api.serverTimestamp()};}return out}
async function syncCampfires(items){if(TEST_MODE)return false;if(!connected||!user)return false;try{await api.set(api.ref(db,`${ROOT}/${WORLD}/campfires/${user.uid}`),sanitizePublicItems(items,'campfire'));return true}catch(error){listenerError('sincronização de fogueiras')(error);return false}}
async function syncHouseExtensions(items){if(TEST_MODE)return false;if(!connected||!user)return false;try{await api.set(api.ref(db,`${ROOT}/${WORLD}/houseExtensions/${user.uid}`),sanitizePublicItems(items,'extension'));return true}catch(error){listenerError('sincronização de ampliações')(error);return false}}
async function claimHouse(houseId,data={}){if(TEST_MODE)return{ok:false,error:'Casas online desativadas na sala de teste.'};if(!connected)return{ok:false};houseId=String(houseId||'');if(!['home','blue','pink','cabin'].includes(houseId))return{ok:false};const ref=api.ref(db,`${ROOT}/${WORLD}/houses/${houseId}`);const result=await api.runTransaction(ref,current=>{if(current?.ownerUid&&current.ownerUid!==user.uid)return;return canonicalHouseRecord(houseId,current,{x:data.x,z:data.z,locked:false})});const value=result.snapshot.val();return{ok:result.committed&&value?.ownerUid===user.uid,ownerName:value?.ownerUid?neutralPublicName(value.ownerUid):''}}
async function setHouseLock(houseId,locked){if(TEST_MODE)return false;houseId=String(houseId||'');const current=housesCache[houseId];if(!connected||!['home','blue','pink','cabin'].includes(houseId)||!current||current.ownerUid!==user.uid)return false;const ref=api.ref(db,`${ROOT}/${WORLD}/houses/${houseId}`);const result=await api.runTransaction(ref,value=>value?.ownerUid===user.uid?canonicalHouseRecord(houseId,value,{locked}):undefined,{applyLocally:false});if(result.committed)housesCache[houseId]=result.snapshot.val()||{};return!!(result.committed&&result.snapshot.val()?.ownerUid===user.uid)}
function setDisplayName(name=''){if(name)displayNameOverride=String(name);lastPresence={...(lastPresence||{}),name:ownName()};if(connected){if(!TEST_MODE)api.update(refs.profile,{name:lastPresence.name,updatedAt:api.serverTimestamp()});publish(lastPresence,true)}return true}
const COOP_MISSION_TYPES=Object.freeze(['firefighter','paramedic','police','fishing','school','streetRace','ovalRace']);
const COOP_ROLES=Object.freeze(['driver','hose','rescuer','medic','stretcher','officer','fisher','cook','guide','teacher','runner','helper']);
function coopPublicRecord(value={}){const participants={};for(const[uid,item]of Object.entries(value.participants||{})){if(item&&typeof item==='object')participants[uid]={uid,name:neutralPublicName(uid),role:String(item.role||'helper').slice(0,20),ready:item.ready===true,joinedAtClient:Number(item.joinedAtClient||0),updatedAtClient:Number(item.updatedAtClient||0)}}return{...value,participants}}
async function armCoopParticipantDisconnect(participantRef){
  try{await api.onDisconnect(participantRef).update({ready:false,updatedAtClient:api.serverTimestamp()});return true}catch{return false}
}
async function createCoopMission(type,options={}){
  if(!connected||!communicationAllowed()||!refs.coopMissions||!user)return{ok:false,error:'Ative as interações online para criar uma equipe.'};
  type=String(type||'');if(!COOP_MISSION_TYPES.includes(type))return{ok:false,error:'Tipo de missão cooperativa inválido.'};
  const now=Date.now(),missionRef=api.push(refs.coopMissions),id=missionRef.key,maxPlayers=Math.max(1,Math.min(3,Number(options.maxPlayers||3))),role=COOP_ROLES.includes(options.role)?options.role:'helper';
  const mode=options.mode==='solo'?'solo':options.mode==='competitive'?'competitive':'coop';
  const record={id,type,...sessionFields(),difficulty:['easy','normal','hard'].includes(options.difficulty)?options.difficulty:'normal',title:String(options.title||type).slice(0,60),icon:String(options.icon||'🤝').slice(0,8),hostUid:user.uid,room:currentRoom(),status:'lobby',mode,minPlayers:Math.max(1,Math.min(maxPlayers,Number(options.minPlayers||1))),maxPlayers,createdAt:api.serverTimestamp(),createdAtClient:now,updatedAt:api.serverTimestamp(),updatedAtClient:now,participants:{[user.uid]:{uid:user.uid,name:ownName(),role,ready:mode==='solo',joinedAt:api.serverTimestamp(),joinedAtClient:now,updatedAtClient:now}},progress:{phase:0,counter:0,target:Number(options.target||1),events:{},updatedAt:api.serverTimestamp(),updatedAtClient:now}};
  try{await api.set(missionRef,record);const participantRef=api.ref(db,`${ROOT}/${WORLD}/coopMissions/${id}/participants/${user.uid}`);await armCoopParticipantDisconnect(participantRef);coopMissionCache[id]=coopPublicRecord(record);dispatch('otthi:coop-missions',{missions:{...coopMissionCache}});recordActivity('coop',`create-${type}`,{direction:'performed',eventId:`coop-create-${id}`});return{ok:true,id,mission:coopMissionCache[id]}}catch(error){listenerError('criação de missão cooperativa')(error);return{ok:false,error:error?.message||String(error)}}
}
async function joinCoopMission(missionId,role='helper'){
  if(!connected||!communicationAllowed()||!user||!missionId)return{ok:false,error:'Missão cooperativa indisponível.'};role=COOP_ROLES.includes(role)?role:'helper';const ref=api.ref(db,`${ROOT}/${WORLD}/coopMissions/${missionId}`),now=Date.now();
  try{const tx=await api.runTransaction(ref,current=>{if(!current||!sameSession(current)||current.mode==='solo'||current.status!=='lobby'||current.room!==currentRoom())return;const participants=current.participants&&typeof current.participants==='object'?{...current.participants}:{};const existing=participants[user.uid],count=Object.keys(participants).filter(uid=>participants[uid]).length;if(!existing&&count>=Math.max(1,Math.min(3,Number(current.maxPlayers||3))))return;participants[user.uid]={uid:user.uid,name:ownName(),role,ready:existing?.ready===true,joinedAt:existing?.joinedAt||api.serverTimestamp(),joinedAtClient:Number(existing?.joinedAtClient||now),updatedAtClient:now};return{...current,participants,updatedAt:api.serverTimestamp(),updatedAtClient:now}},{applyLocally:false});if(!tx.committed)return{ok:false,error:'A equipe já começou ou está completa.'};const participantRef=api.ref(db,`${ROOT}/${WORLD}/coopMissions/${missionId}/participants/${user.uid}`);await armCoopParticipantDisconnect(participantRef);const mission={id:missionId,...tx.snapshot.val()};coopMissionCache[missionId]=coopPublicRecord(mission);recordActivity('coop',`join-${mission.type||'mission'}`,{direction:'performed',peerUid:mission.hostUid,eventId:`coop-join-${missionId}`});return{ok:true,id:missionId,mission:coopMissionCache[missionId]}}catch(error){return{ok:false,error:error?.message||String(error)}}
}
async function updateCoopParticipant(missionId,patch={}){if(TEST_MODE&&!sameSession(coopMissionCache[missionId]))return{ok:false,error:'Equipe indisponível.'};if(!connected||!user||!missionId)return{ok:false,error:'Equipe indisponível.'};const safe={};if(COOP_ROLES.includes(patch.role))safe.role=patch.role;if(typeof patch.ready==='boolean')safe.ready=patch.ready;safe.updatedAtClient=Date.now();try{await api.update(api.ref(db,`${ROOT}/${WORLD}/coopMissions/${missionId}/participants/${user.uid}`),safe);return{ok:true}}catch(error){return{ok:false,error:error?.message||String(error)}}}
function coopOnlineTeamPresent(mission,requireReady=false){
  if(mission?.mode==='solo')return true;const people=Object.values(mission?.participants||{}).filter(Boolean),min=Number(mission?.minPlayers||2),max=Number(mission?.maxPlayers||3);
  return people.length>=min&&people.length<=max&&people.every(p=>(!requireReady||p.ready===true)&&(p.uid===user?.uid||presenceIsFresh(presenceCache[p.uid]||{})));
}
async function setCoopMissionStatus(missionId,status,options={}){
  if(!connected||!user||!missionId)return{ok:false,error:'Equipe indisponível.'};if(!['lobby','active','completed','cancelled'].includes(status))return{ok:false,error:'Estado inválido.'};
  try{
    const ref=api.ref(db,`${ROOT}/${WORLD}/coopMissions/${missionId}`),tx=await api.runTransaction(ref,mission=>{
      if(!mission||!sameSession(mission)||mission.hostUid!==user.uid)return;
      if(status==='active'&&(mission.status!=='lobby'||!coopOnlineTeamPresent(mission,true)))return;
      if(status==='completed'&&!coopOnlineTeamPresent(mission))return;
      return{...mission,status,startedAt:status==='active'?api.serverTimestamp():mission.startedAt||null,completedAt:status==='completed'?api.serverTimestamp():mission.completedAt||null,updatedAt:api.serverTimestamp(),updatedAtClient:Date.now()};
    },{applyLocally:false});
    if(!tx.committed)return{ok:false,error:'A equipe mudou ou não está pronta. Confira os participantes conectados.'};
    const mission={id:missionId,...tx.snapshot.val()};coopMissionCache[missionId]=coopPublicRecord(mission);dispatch('otthi:coop-missions',{missions:{...coopMissionCache}});recordActivity('coop',status,{direction:'performed',eventId:`coop-status-${missionId}-${status}`});return{ok:true,mode:mission.mode};
  }catch(error){return{ok:false,error:error?.message||String(error)}}
}
async function updateCoopMissionProgress(missionId,patch={}){
  if(!connected||!user||!missionId)return{ok:false,error:'Missão cooperativa indisponível.'};
  const ref=api.ref(db,`${ROOT}/${WORLD}/coopMissions/${missionId}/progress`),now=Date.now();
  try{
    const tx=await api.runTransaction(ref,current=>{
      const mission=coopMissionCache[missionId];if(!sameSession(mission)||!mission?.participants?.[user.uid]||mission.status!=='active'||!coopOnlineTeamPresent(mission))return;
      const id=patch.eventId?String(patch.eventId).replace(/[^A-Za-z0-9_-]/g,'').slice(0,80):'';
      const existing=id?current?.events?.[id]:null;
      if(existing&&(patch.reserveEvent||existing.uid===user.uid))return current;
      if(existing)return;
      const next={...(current||{}),updatedAt:api.serverTimestamp(),updatedAtClient:now};
      if(Number.isFinite(Number(patch.phase)))next.phase=Math.max(Number(current?.phase||0),Math.min(12,Number(patch.phase)));
      if(Number.isFinite(Number(patch.counterSet)))next.counter=Math.max(0,Math.min(999,Number(patch.counterSet)));
      else if(Number.isFinite(Number(patch.counterDelta)))next.counter=Math.max(0,Number(current?.counter||0)+Math.max(0,Math.min(20,Number(patch.counterDelta))));
      if(Number.isFinite(Number(patch.target)))next.target=Math.max(1,Math.min(99,Number(patch.target)));
      if(id){next.events={...(current?.events||{})};next.events[id]={uid:user.uid,role:String(mission.participants[user.uid]?.role||'helper'),kind:String(patch.kind||'action').slice(0,24),value:Math.max(0,Math.min(99,Number(patch.value??1))),createdAt:api.serverTimestamp(),createdAtClient:now}}
      return next;
    },{applyLocally:false});
    const progress=tx.snapshot?.val()||null,eventId=patch.eventId?String(patch.eventId).replace(/[^A-Za-z0-9_-]/g,'').slice(0,80):'';
    return{ok:!!tx.committed,progress,eventOwner:eventId?String(progress?.events?.[eventId]?.uid||''):''};
  }catch(error){return{ok:false,error:error?.message||String(error)}}
}
async function leaveCoopMission(missionId){if(TEST_MODE&&!sameSession(coopMissionCache[missionId]))return false;if(!connected||!user||!missionId)return false;try{await api.remove(api.ref(db,`${ROOT}/${WORLD}/coopMissions/${missionId}/participants/${user.uid}`));recordActivity('coop','leave',{direction:'performed',eventId:`coop-leave-${missionId}`});return true}catch{return false}}
function getCoopMissions(){return Object.fromEntries(Object.entries(coopMissionCache).map(([id,value])=>[id,coopPublicRecord(value)]))}
async function setRoom(room){
  const next=sanitizeRoom(room),previous=ROOM_ID,name=ownName();if(next===ROOM_ID){dispatch('otthi:room-changed',{room:ROOM_ID,previousRoom:ROOM_ID,connected});return{ok:true,room:ROOM_ID,count:Number(roomCountsCache[ROOM_ID]||0),capacity:roomCapacity(ROOM_ID)}}
  let reservation=null;
  try{
    reservation=await reserveRoomSlot(next,name);if(!reservation.ok)return reservation;
    dispatch('otthi:room-changing',{room:next,previousRoom:previous});await disconnect();ROOM_ID=next;WORLD=`rooms/${physicalRoomId()}`;const cfg=getConfig();if(cfg?.apiKey)localStorage.setItem(CONFIG_KEY,JSON.stringify({...cfg,enabled:true,room:ROOM_ID}));
    const ok=await connect({name,room:ROOM_ID,slotReservation:reservation});if(!ok)throw new Error('Não foi possível conectar ao novo bairro.');
    dispatch('otthi:room-changed',{room:ROOM_ID,previousRoom:previous,connected:true,count:reservation.count,capacity:reservation.capacity});return{ok:true,room:ROOM_ID,count:reservation.count,capacity:reservation.capacity};
  }catch(error){
    if(reservation?.slotRef&&api)await rollbackRoomSlot(reservation);ROOM_ID=previous;WORLD=`rooms/${physicalRoomId()}`;await connect({name,room:ROOM_ID}).catch(()=>false);dispatch('otthi:room-changed',{room:ROOM_ID,previousRoom:next,connected});return{ok:false,room:ROOM_ID,error:error?.message||String(error)};
  }
}
async function syncLearning(payload={}){if(TEST_MODE)return false;if(!connected||!user||!refs.learning)return false;try{const clean={schema:1,subjects:payload.subjects||{},streak:Number(payload.streak||0),totalAnswered:Number(payload.totalAnswered||0),updatedAt:api.serverTimestamp(),updatedAtClient:Date.now()};await api.set(refs.learning,clean);return true}catch(error){listenerError('aprendizado')(error);return false}}
async function loadLearning(){if(TEST_MODE)return null;if(!db||!api||!user)return null;try{const snap=await api.get(api.ref(db,`${ROOT}/users/${user.uid}/learning`));return snap.exists()?snap.val():null}catch(error){listenerError('leitura do aprendizado')(error);return null}}
async function disconnect(){stopPresenceSweep();presencePending.clear();connectionRepairing=null;const reservation=refs.slot?{slotRef:refs.slot,uid:user?.uid}:null;if(activeBoatLock)await releaseBoat(activeBoatLock).catch(()=>{});for(const type of SPORT_V2_TYPES)await leaveSportMatchV2(type).catch(()=>{});for(const u of unsubs.splice(0)){try{u()}catch{}}for(const u of roomCountUnsubs.splice(0)){try{u()}catch{}}if(refs.presence&&api)await api.remove(refs.presence).catch(()=>{});if(refs.motionV2&&api)await api.remove(refs.motionV2).catch(()=>{});if(reservation)await rollbackRoomSlot(reservation);connected=false;refs={};presenceCache={};motionV2Cache={};worldV2Cache=null;worldAuthorityV2Cache=null;sportMatchesV2Cache={};housesCache={};challengeCache={};sessionCache={};requestCache={};campfireCache={};extensionCache={};boatCache={};coopMissionCache={};activeBoatLock='';dispatch('otthos:mp-status',status({mode:'offline',disabled:!multiplayerAllowed()}))}
window.OTTHOS_RTDB={configured:validConfig(getConfig()),uid:'',getConfig,configure,disable,connect,publish,publishMotionV2,publishWorldV2,claimWorldAuthorityV2,sendEventV2,claimSportAuthorityV2,joinSportMatchV2,leaveSportMatchV2,publishSportStateV2,publishSportInputV2,networkStats,serverNowMs:()=>serverNow(),syncProgress,loadGameAccount,saveGameAccount,accountStatus,setAccountPersistence,createPlayerAccount,signInPlayerAccount,reauthenticateAccount,signOutPlayerAccount,isCurrentUserGM,gmListUsers,gmReadUser,gmCreateGrant,gmCreateGrantBatch,gmSetUserBlocked,gmDeleteUserData,gmListAudit,claimGMGrant,completeGMGrant,normalizeUsername,sanitizePublicName,approvedPhrases:()=>APPROVED_CHAT_PHRASES.slice(),getGuardianSettings,saveGuardianSettings,blockPlayer,unblockPlayer,reportPlayer,isPlayerBlocked,getBlockedPlayers,recordActivity,getActivityAudit,sendChat,deleteOwnChatMessages,sendGift,sendInteraction,sendSocialRequest,respondSocialRequest,completeSocialRequest,cancelSocialRequest,expireSocialRequests,syncCampfires,syncHouseExtensions,claimBoat,releaseBoat,sendGameChallenge,respondGameChallenge,submitGameResult,finalizeGameSession,getGameSession,closeGameSession,claimHouse,setHouseLock,setDisplayName,createCoopMission,joinCoopMission,updateCoopParticipant,setCoopMissionStatus,updateCoopMissionProgress,leaveCoopMission,getCoopMissions,setRoom,getRoom:currentRoom,getRoomCounts:()=>({...roomCountsCache}),refreshRoomCounts,roomCapacity,syncLearning,loadLearning,disconnect,status,connected:()=>connected,getHouses:()=>({...housesCache}),getChallenges:()=>({...challengeCache}),getSessions:()=>({...sessionCache}),getSocialRequests:()=>({...requestCache}),getPresence:uid=>uid?(isBlocked(uid)?null:presenceCache[uid]||null):Object.fromEntries(Object.entries(presenceCache).filter(([id])=>!isBlocked(id))),getMotionV2:uid=>uid?(isBlocked(uid)?null:motionV2Cache[uid]||null):Object.fromEntries(Object.entries(motionV2Cache).filter(([id])=>!isBlocked(id))),getWorldV2:()=>worldV2Cache?{...worldV2Cache}:null,getWorldAuthorityV2:()=>worldAuthorityV2Cache?{...worldAuthorityV2Cache}:null,getSportMatchesV2:()=>({...sportMatchesV2Cache}),getCampfires:()=>({...campfireCache}),getHouseExtensions:()=>({...extensionCache}),getBoats:()=>({...boatCache}),__testing:Object.freeze({fixedRoomSlotKeys,slotIsFresh,roomSlotCount,reserveSlotSnapshot,reserveSlotRecord,markPresenceInterrupted,restorePresence,sweepStalePresence,presenceIsFresh,sameSession,physicalRoomId,sessionTag:SESSION_TAG,testMode:TEST_MODE})};dispatch('otthos:rtdb-ready',status());
