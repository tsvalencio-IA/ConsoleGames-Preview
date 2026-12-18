// Regression: deployed RTDB rules whitelist only production rooms, so the
// teste-muse build must transport through a permitted physical room while
// filtering every peer record by sessionTag.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=path.resolve(__dirname,'..');
const config=fs.readFileSync(path.join(root,'assets/js/core/runtime-config.js'),'utf8');
assert(config.includes("physicalRoom: 'bairro-montanha'"));
assert(config.includes("sessionTag: 'teste-muse.2'"));
const deployedWhitelist=['bairro-central','bairro-floresta','bairro-lago','bairro-montanha','bairro-escola'];
assert(deployedWhitelist.includes('bairro-montanha'));
assert(!deployedWhitelist.includes('teste-muse'));
const store=new Map();
const window={
  OTTHI_CONFIG:{testMode:true,build:'705.28.53-teste-muse.15',defaultRoom:'teste-muse',physicalRoom:'bairro-montanha',sessionTag:'teste-muse.2',storagePrefix:'otthi-teste-muse:',firebaseRoot:'otthosWorld',rooms:[{id:'teste-muse',capacity:10}]},
  OTTHOS_FIREBASE_CONFIG:{enabled:true,apiKey:'x',authDomain:'x',databaseURL:'https://example.firebaseio.com',projectId:'x',appId:'x'},
  addEventListener(){},dispatchEvent(){return true}
};
const context={window,localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},CustomEvent:class{constructor(name,init){this.type=name;this.detail=init?.detail}},console,performance,TextEncoder,document:undefined,setTimeout,clearTimeout,setInterval,clearInterval,Date,Math,JSON,Object,Array,String,Number,Boolean,Set,Map,Promise,Error,RegExp};
context.globalThis=context;window.window=window;
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root,'assets/js/multiplayer-rtdb.js'),'utf8'),context);
const t=window.OTTHOS_RTDB.__testing;
assert.strictEqual(t.testMode,true);
assert.strictEqual(t.sessionTag,'teste-muse.2');
assert.strictEqual(t.physicalRoomId('teste-muse'),'bairro-montanha');
assert.strictEqual(window.OTTHOS_RTDB.getRoom(),'teste-muse');
assert.strictEqual(t.sameSession({sessionTag:'teste-muse.2'}),true);
assert.strictEqual(t.sameSession({sessionTag:'outra'}),false);
assert.strictEqual(t.sameSession({}),false);
const now=Date.now();
const rec=t.reserveSlotRecord(null,{slotKey:'slot-01',uid:'uid-teste',name:'Muse',room:'teste-muse',nowClient:now,nowServer:now,serverTimestamp:now});
assert.strictEqual(rec.sessionTag,'teste-muse.2');
assert.strictEqual(rec.room,'teste-muse');
const slots={'slot-01':rec,'slot-02':{uid:'real',room:'bairro-montanha',updatedAt:now,updatedAtClient:now}};
assert.strictEqual(t.roomSlotCount(slots,10),1,'real-room occupant must not count as test peer');
const src=fs.readFileSync(path.join(root,'assets/js/multiplayer-rtdb.js'),'utf8');
for(const needle of ['sameSession(value)','taggedPeer(targetUid)','if(TEST_MODE)return false;pendingProgress','physicalRoomId(roomId)'])assert(src.includes(needle),needle);
console.log('teste-muse multiplayer isolation: OK');
