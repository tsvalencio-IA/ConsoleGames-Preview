/* thIAguinho ARCADE — escolha explícita: CONTROLES ou CÂMERA.
   Sem autorização automática de sensores. Mantém os IDs e Firebase originais.
   O modo manual usa os mesmos motores de jogo e os mesmos objetivos. */
(()=>{
"use strict";
const id=window.CONSOLE_GAME_ID;
const supported=new Set(["drive","box_pro","tennis","ar_truck_sim","usarmy_flight_sim"]);
if(!supported.has(id))return;
const key="thia-arcade:input-mode:"+id;
const $=(sel)=>document.querySelector(sel);
const hub={
 mode:null,buttons:null,activeId:id,
 choose(game){
  if(!game || game.id!==id)return Promise.resolve("controls");
  return new Promise(resolve=>{
   const overlay=document.createElement("section");
   overlay.className="input-mode-dialog";
   overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");
   overlay.setAttribute("aria-label","Escolha como jogar");
   const previous=document.activeElement;
   overlay.innerHTML='<div class="input-mode-panel"><div class="input-mode-eyebrow">thIAguinho ARCADE</div><h2>COMO VOCÊ QUER JOGAR?</h2><p>Você pode jogar sem câmera. Escolha a opção que preferir para esta partida.</p><div class="input-mode-options"><button type="button" data-mode="controls"><strong>🎮 CONTROLES</strong><small>Toque na tela ou use o teclado. Sem acesso à câmera.</small></button><button type="button" data-mode="camera"><strong>📷 CÂMERA</strong><small>Use seus movimentos. A câmera só será solicitada após esta escolha.</small></button></div><button type="button" data-mode="cancel" class="input-mode-cancel">VOLTAR ÀS FASES</button><span class="input-mode-foot">A escolha pode ser alterada antes da próxima partida.</span></div>';
   if(id==="ar_truck_sim"){overlay.querySelector('[data-mode="camera"] small').textContent="Combate com alvos virtuais sobre a câmera traseira. Use os joysticks para mover e mirar.";overlay.querySelector('[data-mode="controls"] small').textContent="Arena virtual, sem câmera. Dois joysticks e botões independentes.";}
   document.body.appendChild(overlay);
   const stored=(()=>{try{return localStorage.getItem(key)}catch{return null}})();
   const first=overlay.querySelector(stored==="camera"?'[data-mode="camera"]':'[data-mode="controls"]');
   first?.focus();
   let settled=false;
   const close=choice=>{
    if(settled)return;settled=true;
    overlay.remove();
    if(choice!=="cancel"){hub.mode=choice;try{localStorage.setItem(key,choice)}catch{}}
    if(previous?.isConnected)previous.focus({preventScroll:true});
    resolve(choice==="cancel"?null:choice);
   };
   overlay.addEventListener("click",e=>{const choice=e.target.closest("[data-mode]")?.dataset.mode;if(choice)close(choice)});
   overlay.addEventListener("keydown",e=>{
     if(e.key==="Escape"){e.preventDefault();close("cancel")}
     if(e.key==="Tab"){const a=[...overlay.querySelectorAll("button")];const pos=a.indexOf(document.activeElement);if(!e.shiftKey&&pos===a.length-1){e.preventDefault();a[0].focus()}else if(e.shiftKey&&pos===0){e.preventDefault();a.at(-1).focus()}}
   });
  });
 },
 setMode(mode){
  hub.mode=mode;
  if(mode==="controls")window.CONSOLE_FORCE_TOUCH_BOXE=true;
 },
 activate(game){
  if(!game||game.id!==id)return;
  hub.removeControls();
  const logic=game.logic;
  if(id==="ar_truck_sim"){hub.arControls(logic);return;}
  if(hub.mode!=="controls"){
   if(id==="box_pro")logic.touchMode=false;
   if(id==="usarmy_flight_sim")hub.flightCameraActions(logic);
   return;
  }
  if(id==="drive")return;
  if(id==="box_pro"){
   logic.touchMode=true;
   window.CONSOLE_FORCE_TOUCH_BOXE=true;
   return;
  }
  if(id==="tennis"){
   logic.isOnline=false;
   logic.useMouse=true;
   logic.handedness="right";
   if(typeof logic.startGame==="function")logic.startGame();
   hub.showTip("ARRASTE PARA MOVER A RAQUETE • TOQUE PARA SACAR");
   return;
  }
  if(id==="usarmy_flight_sim"){hub.flightControls(logic);return;}
  if(id==="ar_truck_sim"){hub.arControls(logic);return;}
 },
 showTip(message){
  const n=document.createElement("div");n.className="input-mode-tip";n.textContent=message;
  document.body.append(n);
  hub.tip=n;
  hub.tipTimer=setTimeout(()=>{n.remove();hub.tip=null},3800);
 },
 removeControls(){
  hub.buttons?.remove();hub.buttons=null;
  hub.tip?.remove();hub.tip=null;
  if(hub.tipTimer)clearTimeout(hub.tipTimer);
  for(const release of hub.releases.splice(0))release();
 },
 releases:[],
 createControls(kind,buttons){
   const root=document.createElement("div");root.className="input-game-controls "+kind;const cancellations=[];
   root.setAttribute("aria-label","Controles do jogo");
   for(const b of buttons){
    const btn=document.createElement("button");btn.type="button";btn.className="input-control "+(b.className||"");
    btn.textContent=b.text;btn.dataset.control=b.id;btn.setAttribute("aria-label",b.label||b.text);
    const pointers=new Set();
    const down=e=>{e.preventDefault();e.stopPropagation();if(btn.disabled||pointers.has(e.pointerId))return;const first=pointers.size===0;pointers.add(e.pointerId);btn.classList.add("held");try{if(e.isTrusted&&e.pointerId>=0)btn.setPointerCapture?.(e.pointerId)}catch{}if(first)b.down?.(e)};
    const up=e=>{e.preventDefault();e.stopPropagation();if(!pointers.delete(e.pointerId)||pointers.size)return;btn.classList.remove("held");b.up?.(e)};
    const cancel=()=>{if(!pointers.size)return;pointers.clear();btn.classList.remove("held");b.up?.()};cancellations.push(cancel);
    btn.addEventListener("pointerdown",down,{passive:false});
    for(const n of ["pointerup","pointercancel","lostpointercapture"])btn.addEventListener(n,up,{passive:false});
    btn.addEventListener("touchstart",e=>{e.stopPropagation();e.preventDefault()},{passive:false});
    root.append(btn);
   }
   document.body.append(root);hub.buttons=root;
   const watch=setInterval(()=>{
     const s=window.System;
     const visible=s?.activeGame?.id===id && !$("#game-ui")?.classList.contains("hidden") && (hub.mode==="controls"||id==="ar_truck_sim"||(kind==="flight-camera-actions"&&hub.mode==="camera"));
     root.hidden=!visible;
     if(!s?.activeGame){clearInterval(watch);root.remove();hub.buttons=null;}
   },200);
   hub.releases.push(()=>clearInterval(watch));
   const blur=()=>cancellations.forEach(cancel=>cancel());
   const visibility=()=>{if(document.hidden)blur()};document.addEventListener("visibilitychange",visibility);
   window.addEventListener("blur",blur);window.addEventListener("arcade:release-inputs",blur);
   hub.releases.push(()=>{blur();document.removeEventListener("visibilitychange",visibility);window.removeEventListener("blur",blur);window.removeEventListener("arcade:release-inputs",blur)});
   return root;
 },
 flightJoystick(logic,root){
   const stick=document.createElement('div'),knob=document.createElement('span'),caption=document.createElement('small');
   stick.className='flight-stick';stick.dataset.control='joystick';stick.setAttribute('role','group');stick.setAttribute('aria-label','Joystick analógico de voo: arraste para virar e subir ou descer');
   knob.className='flight-stick-knob';caption.textContent='JOYSTICK';stick.append(knob,caption);root.append(stick);
   const axis=logic.manualStick={x:0,y:0,active:false};let owner=null;
   const reset=()=>{owner=null;axis.x=axis.y=0;axis.active=false;stick.classList.remove('held');knob.style.transform='translate(-50%,-50%)';};
   const move=e=>{if(owner!==e.pointerId)return;e.preventDefault();e.stopPropagation();const r=stick.getBoundingClientRect(),radius=r.width*.34,dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,mag=Math.hypot(dx,dy),length=Math.min(radius,mag),strength=Math.max(0,(length/radius-.10)/.90);axis.x=mag?dx/mag*strength:0;axis.y=mag?-dy/mag*strength:0;axis.active=true;knob.style.transform=`translate(calc(-50% + ${mag?dx/mag*length:0}px),calc(-50% + ${mag?dy/mag*length:0}px))`;};
   stick.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();if(owner!==null)return;owner=e.pointerId;stick.classList.add('held');try{if(e.isTrusted)stick.setPointerCapture(e.pointerId)}catch{}move(e);},{passive:false});
   stick.addEventListener('pointermove',move,{passive:false});
   const end=e=>{if(owner===e.pointerId)reset()};for(const type of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(type,end);
   const hide=()=>{if(document.hidden)reset()};window.addEventListener('blur',reset);window.addEventListener('arcade:release-inputs',reset);window.addEventListener('resize',reset);document.addEventListener('visibilitychange',hide);
   hub.releases.push(()=>{reset();window.removeEventListener('blur',reset);window.removeEventListener('arcade:release-inputs',reset);window.removeEventListener('resize',reset);document.removeEventListener('visibilitychange',hide)});
 },
 helicopterCollective(logic,root){
   const lever=document.createElement('div'),thumb=document.createElement('span'),label=document.createElement('small');
   lever.className='heli-collective';lever.dataset.control='collective';lever.setAttribute('role','slider');lever.setAttribute('tabindex','0');lever.setAttribute('aria-label','Coletivo do helicóptero: centro para pairar, acima sobe, abaixo desce');lever.setAttribute('aria-valuemin','0');lever.setAttribute('aria-valuemax','100');
   thumb.className='heli-collective-thumb';label.textContent='COLETIVO';lever.append(thumb,label);root.append(lever);let owner=null;
   const move=e=>{if(owner!==e.pointerId)return;e.preventDefault();e.stopPropagation();const r=lever.getBoundingClientRect();let value=Math.max(0,Math.min(1,1-(e.clientY-r.top-16)/(r.height-32)));if(Math.abs(value-.5)<.045)value=.5;logic.manualThrottle=value;refresh();};
   const refresh=()=>{const value=logic.manualThrottle??.5;lever.setAttribute('aria-valuenow',Math.round(value*100));thumb.style.top=(16+(1-value)*Math.max(1,lever.clientHeight-32))+'px';label.textContent=value===.5?'PAIRAR 50%':'COLETIVO '+Math.round(value*100)+'%';};
   lever.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();if(owner!==null)return;owner=e.pointerId;try{if(e.isTrusted)lever.setPointerCapture(e.pointerId)}catch{}move(e);},{passive:false});lever.addEventListener('pointermove',move,{passive:false});
   for(const type of ['pointerup','pointercancel','lostpointercapture'])lever.addEventListener(type,e=>{if(owner===e.pointerId)owner=null;});
   lever.addEventListener('keydown',e=>{if(!['ArrowUp','ArrowDown','Home'].includes(e.key))return;e.preventDefault();e.stopPropagation();logic.manualThrottle=e.key==='Home'?.5:Math.max(0,Math.min(1,(logic.manualThrottle??.5)+(e.key==='ArrowUp'?.05:-.05)));refresh();});
   const release=()=>{owner=null;logic.manualPedal=0;if(logic.isHelicopter?.())logic.manualThrottle=.5;};
   window.addEventListener('blur',release);window.addEventListener('resize',release);window.addEventListener('arcade:release-inputs',release);const interval=setInterval(refresh,160);
   hub.releases.push(()=>{release();clearInterval(interval);window.removeEventListener('blur',release);window.removeEventListener('resize',release);window.removeEventListener('arcade:release-inputs',release)});refresh();
 },
 flightCameraActions(logic){
   const photo=()=>{const result=window.FlightOperations?.capturePhoto?.(logic);if(result&&!result.ok)window.System?.msg?.(result.reason,'#ffcf68');};
   const root=hub.createControls('flight-camera-actions',[
    {id:'fire',text:'ATIRAR',label:'Segure para disparar o canhão sem travar a mira',down:()=>logic.manualFireHeld=true,up:()=>logic.manualFireHeld=false},
    {id:'photo',text:'📷 FOTOGRAFAR',label:'Fotografar o objetivo do Repórter Aéreo',down:photo}
   ]);
   const refresh=()=>{const shutter=root.querySelector('[data-control="photo"]');if(shutter)shutter.hidden=logic.state!=='PLAYING'||logic.flightOperation?.kind!=='reporter'||logic.flightOperation?.stage!=='route';const gun=root.querySelector('[data-control="fire"]');if(gun)gun.hidden=logic.state!=='PLAYING';};
   refresh();const timer=setInterval(refresh,160);
   const reset=()=>{logic.manualFireHeld=false};
   window.addEventListener('blur',reset);window.addEventListener('arcade:release-inputs',reset);
   hub.releases.push(()=>{reset();clearInterval(timer);window.removeEventListener('blur',reset);window.removeEventListener('arcade:release-inputs',reset)});
   hub.showTip('JUNTE AS MÃOS OU SEGURE ATIRAR • MÍSSIL EXIGE TRAVA • FOTOGRAFE NO REPÓRTER');
 },
 flightControls(logic){
   const tapStart=()=>{
     // Do not hold Space for 350ms: that crosses two engine phases
     // (HANGAR->CALIBRATION->PLAYING), skipping the actual calibration UI.
     if(logic.state==="HANGAR" && (logic.mode==="SINGLE"||logic.mode==="FREE")){
       // Calibration once per session/input mode; later starts fly directly.
       if(logic._enterCalibrationOrStart)logic._enterCalibrationOrStart();
       else{logic.state="CALIBRATION";logic.timer=2.5;}
     }else if(logic.state==="CALIBRATION"){
       logic.manualStartState=logic.state;
     }else if(logic.state==="LOBBY"||logic.state==="HANGAR"){
       // Network modes retain the original host/ready rules.
       logic.manualStartState=logic.state;
     }
   };
   const key=(id,text,name)=>{
     const map={up:"ArrowUp",down:"ArrowDown",left:"ArrowLeft",right:"ArrowRight",boost:"Shift",missile:" "};
     const k=map[id];return {id,text,label:name||text,down:()=>{logic.keys[k]=true},up:()=>{logic.keys[k]=false}};
   };
   const photo=()=>{const result=window.FlightOperations?.capturePhoto?.(logic);if(result&&!result.ok)window.System?.msg?.(result.reason,'#ffcf68');};
   const pedals=new Set(),setPedal=()=>logic.manualPedal=(pedals.has('right')?1:0)-(pedals.has('left')?1:0);
   const flightRoot=hub.createControls("flight-input",[
     {id:'pedalLeft',text:'↶ PEDAL',label:'Pedal esquerdo: girar helicóptero à esquerda',down:()=>{pedals.add('left');setPedal();},up:()=>{pedals.delete('left');setPedal();}},
     {id:'pedalRight',text:'PEDAL ↷',label:'Pedal direito: girar helicóptero à direita',down:()=>{pedals.add('right');setPedal();},up:()=>{pedals.delete('right');setPedal();}},
     key("left","◀","Virar à esquerda"),key("up","▲","Subir"),
     key("down","▼","Descer"),key("right","▶","Virar à direita"),
     key("boost","⚡ TURBO","Acelerar com turbo"),key("missile","◎ MÍSSIL","Disparar míssil após travar a mira"),
     {id:"fire",text:"ATIRAR",label:"Segurar para atirar mesmo sem mira travada",down:()=>logic.manualFireHeld=true,up:()=>logic.manualFireHeld=false},
     {id:"photo",text:"📷 FOTO",label:"Fotografar o objetivo do Repórter Aéreo",down:photo},
     {id:"powerDown",text:"− POT",label:"Reduzir potência do motor",down:()=>logic.manualThrottle=Math.max(0,(logic.manualThrottle??1)-.15)},
     {id:"powerUp",text:"+ POT",label:"Aumentar potência do motor",down:()=>logic.manualThrottle=Math.min(1,(logic.manualThrottle??1)+.15)},
     {id:"hover",text:"PAIRAR",label:"Estabilizar altitude do helicóptero; solte o joystick para pairar",down:()=>{if(logic.isHelicopter?.()){logic.manualThrottle=.5;logic.ship.vy=0;}}},
     {id:"start",text:"▶ INICIAR",label:"Iniciar ou continuar voo",down:tapStart}
   ]);
   for(const name of ["left","right","up","down"])flightRoot.querySelector('[data-control="'+name+'"]').hidden=true;
   hub.flightJoystick(logic,flightRoot);hub.helicopterCollective(logic,flightRoot);
   const clearFlight=()=>{logic.manualStartState=null;logic.manualFireHeld=false;for(const key of ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Shift',' ','f'])logic.keys[key]=false};
   window.addEventListener('blur',clearFlight);window.addEventListener('arcade:release-inputs',clearFlight);hub.releases.push(()=>{clearFlight();window.removeEventListener('blur',clearFlight);window.removeEventListener('arcade:release-inputs',clearFlight)});
   const refreshFlight=()=>{const heli=!!logic.isHelicopter?.();flightRoot.classList.toggle('heli-controls',heli);for(const name of ['pedalLeft','pedalRight','collective'])flightRoot.querySelector('[data-control="'+name+'"]').hidden=!heli||logic.state!=='PLAYING';for(const name of ['powerUp','powerDown'])flightRoot.querySelector('[data-control="'+name+'"]').hidden=heli||logic.state!=='PLAYING';const caption=flightRoot.querySelector('.flight-stick small');if(caption)caption.textContent=heli?'MANCHE CÍCLICO':'JOYSTICK';const hover=flightRoot.querySelector('[data-control="hover"]');if(hover)hover.hidden=!heli||logic.state!=='PLAYING';const stick=flightRoot.querySelector('[data-control="joystick"]');stick?.setAttribute('aria-label',heli?'Manche cíclico: inclinar para os lados e avançar ou recuar; pedais giram, coletivo controla altitude':'Joystick de avião: virar e subir ou descer');for(const name of ["fire","missile","boost"])flightRoot.querySelector('[data-control="'+name+'"]').hidden=logic.state!=="PLAYING";const boost=flightRoot.querySelector('[data-control="boost"]');if(boost&&heli)boost.hidden=true;const shutter=flightRoot.querySelector('[data-control="photo"]');if(shutter)shutter.hidden=logic.state!=="PLAYING"||logic.flightOperation?.kind!=="reporter"||logic.flightOperation?.stage!=="route";const start=flightRoot.querySelector('[data-control="start"]');if(start)start.hidden=!["HANGAR","LOBBY","CALIBRATION"].includes(logic.state)};
   refreshFlight();
   const interval=setInterval(refreshFlight,160);
   hub.releases.push(()=>clearInterval(interval));
   hub.showTip("MANCHE + ATIRAR • MÍSSIL COM TRAVA");if(hub.tip)hub.tip.style.top="min(232px,55dvh)"; // below HUD cards/guide, never covering them
 },
 arControls(logic){
  const root=hub.createControls('ar-input combat-input',[
   {id:'fire',text:'ATIRAR',label:'Segurar para atirar',down:()=>logic.fireHeld=true,up:()=>logic.fireHeld=false},
   {id:'reload',text:'RECARREGAR',label:'Recarregar arma',down:()=>logic.reload()},
   {id:'cover',text:'COBERTURA',label:'Segurar para se proteger e reduzir dano',down:()=>logic.coverHeld=true,up:()=>logic.coverHeld=false}
  ]);
  for(const aim of [false,true]){
   const stick=document.createElement('div'),knob=document.createElement('span'),caption=document.createElement('small');
   stick.className='combat-stick '+(aim?'aim-stick':'move-stick');stick.dataset.control=aim?'aim':'joystick';stick.setAttribute('role','group');stick.setAttribute('aria-label',aim?'Joystick de mira: horizontal e vertical':'Joystick de movimento: andar e deslocar de lado');
   knob.className='combat-stick-knob';caption.textContent=aim?'MIRAR':'MOVER';stick.append(knob,caption);root.append(stick);
   const axis=logic[aim?'aimStick':'manualStick']={x:0,y:0,active:false};let owner=null;
   const reset=()=>{owner=null;axis.x=axis.y=0;axis.active=false;stick.classList.remove('held');knob.style.transform='translate(-50%,-50%)'};
   const move=e=>{if(owner!==e.pointerId)return;e.preventDefault();e.stopPropagation();const r=stick.getBoundingClientRect(),radius=r.width*.34,dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,mag=Math.hypot(dx,dy),length=Math.min(radius,mag),strength=Math.max(0,(length/radius-.08)/.92);axis.x=mag?dx/mag*strength:0;axis.y=mag?-dy/mag*strength:0;axis.active=true;knob.style.transform=`translate(calc(-50% + ${mag?dx/mag*length:0}px),calc(-50% + ${mag?dy/mag*length:0}px))`};
   stick.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();if(owner!==null)return;owner=e.pointerId;stick.classList.add('held');try{if(e.isTrusted)stick.setPointerCapture(e.pointerId)}catch{}move(e)},{passive:false});
   stick.addEventListener('pointermove',move,{passive:false});for(const type of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(type,e=>{if(owner===e.pointerId)reset()});
   const hidden=()=>{if(document.hidden)reset()};window.addEventListener('blur',reset);window.addEventListener('arcade:release-inputs',reset);window.addEventListener('resize',reset);document.addEventListener('visibilitychange',hidden);
   hub.releases.push(()=>{reset();window.removeEventListener('blur',reset);window.removeEventListener('arcade:release-inputs',reset);window.removeEventListener('resize',reset);document.removeEventListener('visibilitychange',hidden)});
  }
  hub.showTip('MOVER + MIRAR + ATIRAR • 3 TOQUES SIMULTÂNEOS • R RECARREGA • C PROTEGE');
 }

};
window.ArcadeControls=hub;
})();
