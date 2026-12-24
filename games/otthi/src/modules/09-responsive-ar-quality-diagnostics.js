/**
 * OTTHI World Edu V643 — módulo-fonte
 * Arquivo: 09-responsive-ar-quality-diagnostics.js
 * Escopo: Responsividade, AR, modos, qualidade, LOD e diagnóstico
 * Linhas de origem V642: 1360-1624
 *
 * Este arquivo é compilado em app.js por tools/build_project.py.
 * Não deve ser carregado diretamente por index.html.
 */
// @otthi-module-body
  function syncMobilePanels(){
    const compact=document.body.classList.contains('ui-compact')||document.body.classList.contains('ui-narrow')||document.body.classList.contains('ui-short');
    if(compact&&state.ui.quickOpen&&state.ui.skillsOpen)state.ui.skillsOpen=false;
    if(document.body.classList.contains('mode-fishing')){state.ui.quickOpen=false;state.ui.skillsOpen=false;state.ui.needsOpen=false;state.ui.missionOpen=false;els.game?.classList.remove('needs-expanded');els.missionCard?.classList.remove('expanded');}
    document.body.classList.toggle('skills-open',!!state.ui.skillsOpen);document.body.classList.toggle('quick-open',!!state.ui.quickOpen);
    els.skillsToggleBtn?.classList.toggle('active',!!state.ui.skillsOpen);els.quickToggleBtn?.classList.toggle('active',!!state.ui.quickOpen);if(els.quickBar)els.quickBar.hidden=!state.ui.quickOpen;
  }
  els.quickToggleBtn.onclick = () => { state.ui.quickOpen = !state.ui.quickOpen;if(state.ui.quickOpen)state.ui.skillsOpen=false;syncMobilePanels();saveState(); };
  els.skillsToggleBtn.onclick=()=>{state.ui.skillsOpen=!state.ui.skillsOpen;if(state.ui.skillsOpen)state.ui.quickOpen=false;syncMobilePanels();saveState();};
  els.needsToggleBtn.onclick = () => { state.ui.needsOpen = !state.ui.needsOpen; els.game.classList.toggle('needs-expanded', state.ui.needsOpen); saveState(); };
  const toggleMission = () => openObjectivesPanel();
  els.missionCard.onclick = toggleMission;
  els.missionCard.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleMission(); } };
  [els.avatarGameBtn,els.inventoryBtn,els.buildBtn,els.toolsBtn,els.mapBtn,els.dailyBtn,els.onlineBtn,els.newsQuickBtn,els.neighborhoodQuickBtn,els.gameSettingsBtn].forEach(btn => btn?.addEventListener('click', () => { state.ui.quickOpen=false; els.quickBar.hidden=true; els.quickToggleBtn.classList.remove('active'); }));
  async function ensureModelViewerReady({activateAR=false}={}) {
    if (!els.nativeViewer || !window.loadModelViewerLib) throw new Error('Visualizador indisponível');
    if (els.viewerStatus) els.viewerStatus.textContent = 'Carregando visualizador 3D…';
    if (els.viewerLoadBtn) els.viewerLoadBtn.disabled = true;
    els.nativeViewer.hidden = false;
    try {
      await window.loadModelViewerLib();
      await Promise.race([
        customElements.whenDefined('model-viewer'),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Tempo esgotado carregando model-viewer')), 15000))
      ]);
      if (!els.nativeViewer.loaded) {
        await Promise.race([
          new Promise((resolve, reject) => {
            const done = () => { cleanup(); resolve(true); };
            const fail = () => { cleanup(); reject(new Error('Falha carregando athos.glb')); };
            const cleanup = () => { els.nativeViewer.removeEventListener('load', done); els.nativeViewer.removeEventListener('error', fail); };
            els.nativeViewer.addEventListener('load', done, {once:true});
            els.nativeViewer.addEventListener('error', fail, {once:true});
          }),
          new Promise((_, reject) => setTimeout(() => reject(new Error('Tempo esgotado carregando o modelo 3D')), 20000))
        ]);
      }
      if (els.viewerPlaceholder) els.viewerPlaceholder.hidden = true;
      if (els.viewerShell) els.viewerShell.classList.add('viewer-ready');
      if (activateAR) await els.nativeViewer.activateAR();
      return true;
    } catch (error) {
      if (els.viewerPlaceholder) els.viewerPlaceholder.hidden = false;
      if (els.viewerStatus) els.viewerStatus.textContent = 'Não foi possível carregar. Toque para tentar novamente.';
      throw error;
    } finally {
      if (els.viewerLoadBtn) els.viewerLoadBtn.disabled = false;
    }
  }
  function otthiGameModelUrl() {
    return new URL('athos.glb', OTTHI_GAME_LIVE_BASE).href;
  }

  function androidSceneViewerUrl() {
    const sceneViewer = new URL('https://arvr.google.com/scene-viewer/1.0');
    sceneViewer.searchParams.set('file', otthiGameModelUrl());
    sceneViewer.searchParams.set('mode', 'ar_preferred');
    sceneViewer.searchParams.set('title', 'Otthos');
    sceneViewer.searchParams.set('link', OTTHI_GAME_LIVE_BASE);
    sceneViewer.searchParams.set('resizable', 'false');
    return sceneViewer.href;
  }

  function isAndroidDevice() {
    return /android/i.test(navigator.userAgent || '');
  }

  function openAndroidSceneViewer() {
    if (!isAndroidDevice()) return false;
    location.assign(androidSceneViewerUrl());
    return true;
  }

  if (els.viewerLoadBtn) els.viewerLoadBtn.onclick = () => ensureModelViewerReady().catch(() => toast('Visualizador 3D indisponível agora.','warn',2400));
  if (els.insideArBtn) els.insideArBtn.addEventListener('click', event => {
    if (!isAndroidDevice()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    openAndroidSceneViewer();
  }, true);
  els.arBtn.onclick = async () => {
    if (openAndroidSceneViewer()) return;
    try { await ensureModelViewerReady({activateAR:true}); }
    catch { openModal('Realidade aumentada', '<p>Não foi possível iniciar o AR agora. Verifique a internet e o suporte do aparelho e tente novamente.</p>'); }
  };

  /* THREE.JS GAME */
  let scene, camera, renderer, clock, worldGroup, playerGroup, playerModel, playerMixer, avatarLayer, contactShadow, vehicleVisual, toolVisual, sunLight;
  let activeVehicleRef = null;
  let running = false, paused = false, pauseMenuOpen = false, raf = 0, cameraYaw = 0, cameraPitch = clamp(Number(state.settings?.cameraPitch ?? .28),-.55,1.35), cameraZoom = Number(state.settings?.cameraZoom || 0), cameraMode = 'openworld';
  let currentHouse = null, buildMode = null, buildPreview = null, buildPanel = null, buildRotation = 0, buildPlacement = null, currentContext = null, currentVehicleContext = null, lastContextId = '', lastActionSource = 'none', actionLockedUntil = 0, activeRace = null, lastContextScanAt = 0, lastContextScanX = Infinity, lastContextScanZ = Infinity;
  const player = { x: 0, y: 0, z: 8, vx: 0, vy: 0, vz: 0, facing: Math.PI, grounded: true, vehicle: false, sitUntil: 0, lastGrounded: 0, lastSafeX: 0, lastSafeY: 0, lastSafeZ: 8, lastSafeAt: 0, invalidSince: 0, jumpBuffer: 0, airJumpAvailable: true, lastJumpWasAir: false, attackUntil: 0, damageUntil: 0, shieldUntil:0, skillDashUntil:0, scaleMode: state.abilities?.scaleMode || 'normal', crouched: !!state.abilities?.crouched, spinUntil: 0, preVehicleAbilities: null, hornUntil: 0, emoteUntil:0, emoteType:'', emoteSeq:0, boating:false, transit:{mode:'',busId:'',requestStop:false,metroUntil:0}, boat:{heading:0,speed:0,steerVisual:0,passengerOf:'',passengerUid:'',passengerBotId:'',hostMissingAt:0}, car: { id:'', kind:'car', label:'Carro', heading: Math.PI, speed: 0, steerVisual: 0, drift: 0, _prevSpeed: 0, turboUntil:0, sirenActive:false, utilityCooldownUntil:0, passengerOf:'', passengerUid:'', passengerUids:[], passengerBotId:'', hostMissingAt:0 } };
  const input = {
    x:0,z:0,targetX:0,targetZ:0,
    joyId:null,joyX:0,joyZ:0,
    gamepadX:0,gamepadZ:0,gamepadActive:false,
    virtualX:0,virtualZ:0,virtualActive:false,
    touchSprint:false,gamepadSprint:false,isSprinting:false,
    mobilityAccelerate:false,mobilityBrake:false,mobilityControlSource:'',
    keys:new Set(),cameraDrag:null,cameraPointers:new Map(),pinchDistance:0
  };
  const world = {
    houses: [], npcs: [], interactables: [], enemies: [], fireballs: [], resources: [], crystals: [], platforms: [], colliders: [], hazards: [], builds: [], ghosts: new Map(), navigationSigns: [],
    bridgeParts: [], secretChest: null, vehicle: null, activeVehicle:null, vehicles:[], buses:[], busStops:[], metroStations:[], policeCars:[], policeAlert:null, policeStations:[], school:null, schools:[], policeStation:null, fireStation:null, fireTrucks:[], ambulances:[], fires:[], trafficIncidents:[], activeIncident:null, nextFireAt:0, emergencySeq:0, mine:null, well:null, deliveryPoint: null, raceCoins: [], waypointMarker: null, gym: null, routeGuide: null, routeArrows: [], routeLastBuild: 0, routeLastX: Infinity, routeLastZ: Infinity, routePath: [], navCache: new Map(), landmarks: [], outlines: [], glows: [], criticalSurfaces: [], boat:null, campfires:[], animals:[], houseExtensions:[], extensionFurniture:[], remoteCampfires:new Map(), remoteExtensions:new Map(), challengeTokens:[], activeChallenge:null, activityAcc:0, shoreFishers:[], waterSurfaces:[]
  };
  const textures = {};
  const materials = {};


  const OTTHI_VISUAL_GOVERNOR_MIGRATION='otthi_visual_governor_r1681';
  function migrateLegacyAutoForcedQuality(){
    // R16.8.1: versões anteriores podiam gravar LOW automaticamente via performance-guardian.
    // Só desfazemos o caso inequivocamente automático (quality=low + autoTier=low), uma única vez.
    let migrated=false;try{migrated=localStorage.getItem(OTTHI_VISUAL_GOVERNOR_MIGRATION)==='1';}catch{}
    if(migrated)return false;
    const mobile=matchMedia('(pointer:coarse)').matches;
    // A manually selected economical profile belongs to the player. Only
    // migrate the recommendation used by an explicitly automatic profile.
    if(mobile&&state.settings?.quality==='auto'&&state.settings?.autoTier==='low')state.settings.autoTier='balanced';
    try{localStorage.setItem(OTTHI_VISUAL_GOVERNOR_MIGRATION,'1');}catch{}
    try{saveState();}catch{}
    return true;
  }
  migrateLegacyAutoForcedQuality();
  function detectStableAutoTier(){
    const memory=Number(navigator.deviceMemory||4),cores=Number(navigator.hardwareConcurrency||4),mobile=matchMedia('(pointer:coarse)').matches;
    // HardwareHint é apenas diagnóstico. No celular, a identidade visual automática começa sempre equilibrada;
    // RAM/núcleos reportados pelo navegador não podem decidir que um aparelho verá um mundo "mais pobre".
    if(mobile)return 'balanced';
    if(memory>=8&&cores>=8)return 'high';
    return 'balanced';
  }
  function resolvedStableAutoTier(saved=state.settings?.autoTier){
    const detected=detectStableAutoTier(),mobile=matchMedia('(pointer:coarse)').matches;
    if(mobile&&saved==='high')return 'balanced';
    if(mobile)return 'balanced';
    if(!['low','balanced','high'].includes(saved))return detected;
    return saved==='low'?'balanced':saved;
  }
  const initialAutoTier=resolvedStableAutoTier();
  const perf = {
    tier:initialAutoTier, sessionTier:initialAutoTier, fps:60, frameAcc:0, frameCount:0, sampleMs:0, lastNow:performance.now(),
    lowSamples:0, highSamples:0, recommendationSamples:0, aiAcc:0, trafficAcc:0, cloudAcc:0, lodAcc:0, uiAcc:0, panelAcc:0, modeAuditAcc:0, renderAcc:0, renderedFrames:0, aiTicks:0, trafficTicks:0, mobile:matchMedia('(pointer:coarse)').matches,
    appliedTier:'',appliedDpr:0,recommendation:initialAutoTier,lastRecommendationSaved:0,lastRenderW:0,lastRenderH:0,resizeTimer:0,cullingEnabled:0,cullingBypassed:0,criticalVisible:0,criticalHidden:0,dynamicVisible:0,dynamicHidden:0,
    renderScale:1,renderScaleMin:.4,renderScaleMax:1,governorPressure:0,governorRecoveries:0,governorProtections:0,governorReason:'boot',
    cameraAcc:0,loopAcc:0,rafHz:60,rafSampleAcc:0,rafFrames:0,simulationHz:0,simulationFrames:0,simulationSampleAcc:0
  };
  const distanceCullPosition=new THREE.Vector3(),distanceCullScale=new THREE.Vector3();
  const PLAYER_MODES=Object.freeze({
    WALKING:'walking',RUNNING:'running',INTERIOR:'interior',BUILDING:'building',FISHING:'fishing',
    CAR_DRIVER:'car-driver',CAR_PASSENGER:'car-passenger',BUS_PASSENGER:'bus-passenger',METRO_PASSENGER:'metro-passenger',
    BOAT_DRIVER:'boat-driver',BOAT_PASSENGER:'boat-passenger',MOTORCYCLE_DRIVER:'motorcycle-driver',MOTORCYCLE_PASSENGER:'motorcycle-passenger',
    BICYCLE:'bicycle',SKATE:'skate',SOCIAL_ACTION:'social-action',MISSION_ACTION:'mission-action',DISABLED_DURING_MODAL:'disabled-during-modal',
    ON_FOOT:'walking',VEHICLE_DRIVER:'car-driver',VEHICLE_PASSENGER:'car-passenger',BUS:'bus-passenger',METRO:'metro-passenger'
  });
  const playerModeMachine={state:PLAYER_MODES.WALKING,enteredAt:performance.now(),lastReason:'boot',conflicts:[],history:[],transitionCount:0};
  function vehiclePlayerMode(){
    const kind=String(player.car?.kind||'car');
    if(kind==='motorcycle'||kind==='moto')return player.car.passengerOf?PLAYER_MODES.MOTORCYCLE_PASSENGER:PLAYER_MODES.MOTORCYCLE_DRIVER;
    if(kind==='bicycle')return PLAYER_MODES.BICYCLE;
    if(kind==='skate')return PLAYER_MODES.SKATE;
    return player.car.passengerOf?PLAYER_MODES.CAR_PASSENGER:PLAYER_MODES.CAR_DRIVER;
  }
  function derivePlayerMode(){
    if(player.transit.mode==='metro')return PLAYER_MODES.METRO_PASSENGER;
    if(player.transit.mode==='bus')return PLAYER_MODES.BUS_PASSENGER;
    if(player.boating)return player.boat.passengerOf?PLAYER_MODES.BOAT_PASSENGER:PLAYER_MODES.BOAT_DRIVER;
    if(player.vehicle)return vehiclePlayerMode();
    if(currentHouse)return PLAYER_MODES.INTERIOR;
    if(buildMode)return PLAYER_MODES.BUILDING;
    if(fishingSession||fishingVisual?.active)return PLAYER_MODES.FISHING;
    if(performance.now()<Number(player.emoteUntil||0))return PLAYER_MODES.SOCIAL_ACTION;
    return sprintRequested?.()&&Math.hypot(input.x,input.z)>.12?PLAYER_MODES.RUNNING:PLAYER_MODES.WALKING;
  }
  function auditPlayerMode(reason='periodic'){
    const exclusive=[];
    if(player.vehicle)exclusive.push('vehicle');
    if(player.boating)exclusive.push('boat');
    if(player.transit.mode)exclusive.push(`transit:${player.transit.mode}`);
    if(currentHouse)exclusive.push('interior');
    if(buildMode)exclusive.push('building');
    if(fishingSession||fishingVisual?.active)exclusive.push('fishing');
    playerModeMachine.conflicts=exclusive.length>1?exclusive:[];
    const next=derivePlayerMode();
    if(next!==playerModeMachine.state){
      playerModeMachine.history.push({from:playerModeMachine.state,to:next,at:Date.now(),reason});
      playerModeMachine.history=playerModeMachine.history.slice(-40);playerModeMachine.state=next;playerModeMachine.enteredAt=performance.now();playerModeMachine.lastReason=reason;playerModeMachine.transitionCount++;
    }
    return{state:playerModeMachine.state,conflicts:[...playerModeMachine.conflicts],valid:playerModeMachine.conflicts.length===0};
  }
  function isOnFootMode(mode=derivePlayerMode()){return mode===PLAYER_MODES.WALKING||mode===PLAYER_MODES.RUNNING;}
  function canEnterMobility(next){
    const audit=auditPlayerMode(`request:${next}`);
    if(!audit.valid){console.warn('[OTTHOS] Estado de mobilidade conflitante bloqueado',audit);return false;}
    return isOnFootMode(audit.state);
  }
  function cameraRelativeVector(x,z,yaw){
    const length=Math.hypot(x,z),nx=length>1?x/length:x,nz=length>1?z/length:z;
    const forwardX=Math.sin(yaw),forwardZ=-Math.cos(yaw),rightX=Math.cos(yaw),rightZ=Math.sin(yaw);
    return{x:rightX*nx+forwardX*nz,z:rightZ*nx+forwardZ*nz};
  }
  function normalizeControlIntent(rawX=0,rawZ=0,mode=derivePlayerMode()){
    const x=Math.abs(rawX)<.055?0:clamp(rawX,-1,1),z=Math.abs(rawZ)<.055?0:clamp(rawZ,-1,1);
    const disabled=mode===PLAYER_MODES.DISABLED_DURING_MODAL||mode===PLAYER_MODES.BUS_PASSENGER||mode===PLAYER_MODES.METRO_PASSENGER||mode===PLAYER_MODES.CAR_PASSENGER||mode===PLAYER_MODES.BOAT_PASSENGER||mode===PLAYER_MODES.MOTORCYCLE_PASSENGER;
    if(disabled)return{x:0,z:0,moveX:0,moveZ:0,steer:0,throttle:0,disabled:true,mode};
    if([PLAYER_MODES.CAR_DRIVER,PLAYER_MODES.MOTORCYCLE_DRIVER,PLAYER_MODES.BICYCLE,PLAYER_MODES.SKATE,PLAYER_MODES.BOAT_DRIVER].includes(mode))return{x,z,moveX:0,moveZ:0,steer:x,throttle:z,disabled:false,mode};
    const yaw=mode===PLAYER_MODES.INTERIOR?clamp(cameraYaw,-1.18,1.18):cameraYaw,worldVector=cameraRelativeVector(x,z,yaw);
    return{x,z,moveX:worldVector.x,moveZ:worldVector.z,steer:0,throttle:0,disabled:false,mode};
  }
  function requestedQuality(){return ['high','low','auto'].includes(state.settings.quality)?state.settings.quality:'auto';}
  function qualityLabel(){return requestedQuality()==='high'?'Alta':requestedQuality()==='low'?'Econômica':`Automática inteligente • ${qualityTier()==='high'?'Alta':qualityTier()==='low'?'Proteção':'Equilibrada'}`;}
  function qualityTier(){if(soloLight)return 'low';const requested=requestedQuality();return requested==='high'?'high':requested==='low'?'low':perf.sessionTier;}
  function performanceGovernorState(){return{mode:requestedQuality(),tier:qualityTier(),renderScale:+Number(perf.renderScale||1).toFixed(3),pressure:Number(perf.governorPressure||0),protections:Number(perf.governorProtections||0),recoveries:Number(perf.governorRecoveries||0),reason:String(perf.governorReason||''),rafHz:+Number(perf.rafHz||0).toFixed(1),simulationHz:+Number(perf.simulationHz||0).toFixed(1)};}
  function performanceGovernorProtect(reason='runtime-pressure',strength=1){
    if(requestedQuality()==='high')return performanceGovernorState();
    const step=clamp(Number(strength||1),.5,2)*.055,before=perf.renderScale;
    // Pixel work scales with area. Severe mobile pressure must reduce that
    // work promptly instead of spending many samples at an overloaded size.
    // The HUD remains native CSS pixels; geometry, lights and physics stay put.
    const stressed=reason==='fps-pressure'&&perf.fps<24,desired=stressed?before*Math.sqrt(clamp(perf.fps/30,.25,1)):before-step;
    perf.renderScale=clamp(Math.min(before-step,desired),perf.renderScaleMin,perf.renderScaleMax);perf.governorPressure=Math.min(100,Number(perf.governorPressure||0)+Math.round(12*strength));perf.governorReason=reason;
    if(Math.abs(before-perf.renderScale)>.015){perf.governorProtections++;applyAdaptiveRenderSettings(true);}
    return performanceGovernorState();
  }
  function performanceGovernorRecover(reason='stable-runtime'){
    if(requestedQuality()!=='auto')return performanceGovernorState();
    const before=perf.renderScale;perf.renderScale=clamp(perf.renderScale+.025,perf.renderScaleMin,perf.renderScaleMax);perf.governorPressure=Math.max(0,Number(perf.governorPressure||0)-8);perf.governorReason=reason;
    if(Math.abs(before-perf.renderScale)>.01){perf.governorRecoveries++;applyAdaptiveRenderSettings(true);}
    return performanceGovernorState();
  }
  function targetDpr(){
    const tier=qualityTier(),mobile=perf.mobile;
    // Perfis manuais legados permanecem disponíveis exatamente como antes.
    if(requestedQuality()!=='auto'){
      if(tier==='high')return mobile?1.0:1.35;
      if(tier==='low') return (mobile?.50:.72)*clamp(Number(perf.renderScale||1),perf.renderScaleMin,1);
      return mobile?.72:1.08;
    }
    // Automático R16.8.1 preserva o perfil visual equilibrado e regula somente a resolução interna.
    const autoScale=clamp(Number(perf.renderScale||1),perf.renderScaleMin,perf.renderScaleMax),base=mobile?.70:1.08;
    return base*autoScale;
  }
  function applyAdaptiveRenderSettings(force=false){
    if(!renderer)return;
    const tier=qualityTier(),dpr=Math.min(devicePixelRatio||1,targetDpr());
    if(force||!running||Math.abs(perf.appliedDpr-dpr)>.035){const size=viewportMetrics();queueRenderBuffer(size.w,size.h,dpr);}
    renderer.shadowMap.enabled=tier==='high'&&!perf.mobile;
    // No automático móvel a iluminação-base não muda: o governor reduz custo por resolução, não por "empobrecer" a cena.
    renderer.toneMappingExposure=requestedQuality()==='auto'&&perf.mobile?.94:tier==='high'?.98:tier==='balanced'?.94:.92;
    if(sunLight){if(!perf.appliedTier){const size=tier==='high'?(perf.mobile?1024:1536):tier==='balanced'?768:512;sunLight.shadow.mapSize.set(size,size);}sunLight.castShadow=tier==='high'&&!perf.mobile;}
    if(perf.mobile&&camera&&!worldFlightHorizon()){
      const far=tier==='low'?320:tier==='balanced'?480:700;
      if(camera.far!==far){camera.far=far;camera.updateProjectionMatrix();}
      const weather=typeof rioClimate==='undefined'?'clear':rioClimate.kind;
      if(scene?.fog&&weather==='clear'){const fogNear=tier==='low'?105:tier==='balanced'?165:210,fogFar=tier==='low'?300:tier==='balanced'?450:520;if(scene.fog.near!==fogNear||scene.fog.far!==fogFar){scene.fog.near=fogNear;scene.fog.far=fogFar;}}
    }
    applyVisualQualityBudget(tier);try{if(worldGroup)lockStableSceneVisibility();}catch{}
    perf.appliedTier=tier;document.body.dataset.renderTier=tier;document.body.dataset.renderGovernor=String(Math.round((perf.renderScale||1)*100));scheduleStableResize(80,true);
  }
  function samplePerformance(dt){
    if(paused||document.hidden){perf.frameAcc=0;perf.frameCount=0;perf.sampleMs=0;perf.lastSampledPaint=Number(perf.renderedFrames||0);return;}
    perf.frameAcc+=dt;perf.sampleMs+=dt;perf.simulationSampleAcc+=dt;
    const painted=Number(perf.renderedFrames||0);if(perf.lastSampledPaint===undefined)perf.lastSampledPaint=painted;perf.frameCount+=Math.max(0,painted-perf.lastSampledPaint);perf.lastSampledPaint=painted;
    if(perf.simulationSampleAcc>=1.5){perf.simulationHz=perf.simulationFrames/Math.max(.001,perf.simulationSampleAcc);perf.simulationSampleAcc=0;perf.simulationFrames=0;}
    const estimatedFps=perf.frameCount/Math.max(.001,perf.frameAcc);
    if(perf.sampleMs<(perf.mobile?(estimatedFps<26?.8:2):3))return;
    perf.fps=perf.frameCount/Math.max(.001,perf.frameAcc);perf.frameAcc=0;perf.frameCount=0;perf.sampleMs=0;
    if(requestedQuality()==='high')return;
    const lowRecommendationFps=perf.mobile?26:28,lowProtectionFps=perf.mobile?24:26;
    const target=perf.mobile?30:60,protectFps=Math.max(lowProtectionFps,perf.mobile?26:48),severeFps=perf.mobile?20:24;
    const recommendation=perf.mobile?'balanced':perf.fps<lowRecommendationFps?'balanced':perf.fps>55?'high':'balanced';
    if(recommendation===perf.recommendation)perf.recommendationSamples++;else{perf.recommendation=recommendation;perf.recommendationSamples=1;}
    perf.lowSamples=perf.fps<protectFps?perf.lowSamples+1:Math.max(0,perf.lowSamples-1);
    perf.highSamples=perf.fps>=target*.96?perf.highSamples+1:Math.max(0,perf.highSamples-1);
    if(perf.lowSamples>=(perf.mobile||perf.fps<severeFps?1:2)){
      // Proteção normal atua na resolução interna. LOW visual fica reservado para colapso real de desempenho.
      performanceGovernorProtect('fps-pressure',perf.fps<target*.7?1.5:1);perf.lowSamples=0;
      if(perf.fps<severeFps&&(perf.fps<16||perf.renderScale<=perf.renderScaleMin+.15)&&perf.sessionTier!=='low'){
        perf.sessionTier=perf.mobile?'low':perf.sessionTier==='high'?'balanced':'low';applyAdaptiveRenderSettings(true);lockStableSceneVisibility();
      }
    }else if(perf.highSamples>=7){
      if(perf.sessionTier==='low')perf.sessionTier='balanced';
      performanceGovernorRecover('fps-stable');perf.highSamples=0;lockStableSceneVisibility();
    }
    if(perf.recommendationSamples>=5&&recommendation!==state.settings.autoTier&&performance.now()-perf.lastRecommendationSaved>30000){
      perf.lastRecommendationSaved=performance.now();state.settings.autoTier=recommendation;saveState();
    }
  }
  function performanceDistanceRanges(){
    const tier=qualityTier(),mobile=perf.mobile;
    if(mobile){
      if(tier==='low')return{critical:44,npc:28,resource:44,enemy:40,crystal:46,animal:30,vehicle:44};
      if(tier==='high')return{critical:104,npc:82,resource:98,enemy:92,crystal:104,animal:86,vehicle:190};
      return{critical:64,npc:50,resource:64,enemy:58,crystal:70,animal:54,vehicle:92};
    }
    if(tier==='low')return{critical:88,npc:68,resource:84,enemy:80,crystal:90,animal:74,vehicle:130};
    if(tier==='high')return{critical:175,npc:130,resource:155,enemy:145,crystal:165,animal:135,vehicle:300};
    return{critical:122,npc:96,resource:112,enemy:106,crystal:120,animal:100,vehicle:200};
  }
  function worldFlightHorizon(){
    if(typeof otGames==='undefined'||!otGames.active||!['plane','helicopter','balloon'].includes(otGames.mode)||!otGames.body)return 0;
    const bounds=v704WorldSize();
    // Fixed projection throughout the flight; no resize/recompile on each change of altitude.
    return Math.ceil(Math.hypot(bounds.w,bounds.d)+900);
  }
  let previousFlightHorizon=null;
  function syncWorldFlightHorizon(){
    if(!camera||!scene)return;
    const range=worldFlightHorizon(),fog=scene.fog,weather=typeof rioClimate==='undefined'?'clear':rioClimate.kind;
    if(range){
      if(!previousFlightHorizon)previousFlightHorizon={cameraFar:camera.far,fog,near:fog?.near,far:fog?.far,weather};
      if(camera.far!==range){camera.far=range;camera.updateProjectionMatrix();}
      if(fog&&weather==='clear'){fog.near=range*.8;fog.far=range;}
    }else if(previousFlightHorizon){
      const old=previousFlightHorizon;previousFlightHorizon=null;
      camera.far=old.cameraFar;camera.updateProjectionMatrix();
      if(fog&&fog===old.fog){
        if(weather===old.weather){fog.near=old.near;fog.far=old.far;}
        else{fog.near=weather==='clear'?210:92;fog.far=weather==='clear'?520:315;}
      }
    }
  }
  function updateCriticalSurfaceDistanceVisibility(){
    const focus=typeof otGamesFocus==='function'?otGamesFocus():player;
    const flightRange=worldFlightHorizon(),range=flightRange||Math.max(performanceDistanceRanges().critical,typeof soloLight!=='undefined'&&soloLight?125:0),visited=new Set();let visible=0,hidden=0;
    for(const mesh of world.criticalSurfaces||[]){
      if(!mesh?.parent)continue;
      if(mesh.userData?.otthiSplitCells||mesh.userData?.otthiMergedStatic){mesh.visible=false;hidden++;continue;}
      if(mesh.userData?.alwaysVisible===true||Number(mesh.renderOrder||0)>=900){mesh.visible=true;visible++;continue;}
      let radius=0;
      try{if(mesh.geometry&&!mesh.geometry.boundingSphere)mesh.geometry.computeBoundingSphere();radius=Number(mesh.geometry?.boundingSphere?.radius||0);const matrix=visualWorldMatrix(mesh,visited);distanceCullPosition.copy(mesh.geometry?.boundingSphere?.center||distanceCullPosition.set(0,0,0)).applyMatrix4(matrix);distanceCullScale.setFromMatrixScale(matrix);radius*=Math.max(Math.abs(distanceCullScale.x)||1,Math.abs(distanceCullScale.y)||1,Math.abs(distanceCullScale.z)||1);}catch{mesh.visible=true;visible++;continue;}
      // Superfície gigante (oceano 28,7k tri, praia): distância pelo ponto
      // mais próximo da caixa, não centro-raio — centro-raio nunca escondia
      // o oceano, desenhado todo frame mesmo do Central. Alcance = fog/far,
      // pra não pipocar antes de ser visível.
      if(radius>170&&mesh.geometry){
        try{
          if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
          const bb=mesh.geometry.boundingBox,matrix=visualWorldMatrix(mesh,visited);
          let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
          for(const cx of[bb.min.x,bb.max.x])for(const cz of[bb.min.z,bb.max.z]){
            distanceCullPosition.set(cx,0,cz).applyMatrix4(matrix);
            minX=Math.min(minX,distanceCullPosition.x);maxX=Math.max(maxX,distanceCullPosition.x);
            minZ=Math.min(minZ,distanceCullPosition.z);maxZ=Math.max(maxZ,distanceCullPosition.z);
          }
          const dx=Math.max(minX-focus.x,0,focus.x-maxX),dz=Math.max(minZ-focus.z,0,focus.z-maxZ);
          const tierReach=qualityTier()==='low'?300:qualityTier()==='balanced'?450:520;
          const reach=flightRange||Math.max(range,tierReach);
          const showGiant=Math.hypot(dx,dz)<=reach+(mesh.userData.otthiDistanceCulled?0:24);
          mesh.visible=showGiant;mesh.frustumCulled=false;mesh.userData.otthiDistanceCulled=!showGiant;
          if(showGiant)visible++;else hidden++;
          continue;
        }catch{mesh.visible=true;visible++;continue;}
      }
      const d=Math.hypot(focus.x-distanceCullPosition.x,focus.z-distanceCullPosition.z),margin=mesh.userData.otthiDistanceCulled?0:Math.max(12,range*.15),show=!Number.isFinite(d)||!Number.isFinite(radius)||d<=range+Math.max(1,radius)+margin;
      mesh.visible=show;mesh.frustumCulled=!!flightRange&&mesh.isMesh&&!mesh.isInstancedMesh&&!mesh.isSkinnedMesh&&Number.isFinite(radius)&&radius<=170;mesh.userData.otthiDistanceCulled=!show;if(show)visible++;else hidden++;
    }
    perf.criticalVisible=visible;perf.criticalHidden=hidden;return{visible,hidden,range};
  }
  function updateDynamicEntityVisibility(){
    const focus=typeof otGamesFocus==='function'?otGamesFocus():player;
    if(soloLight){
      // Solo leve: nenhum ator simulado é desenhado. Recursos/cristais
      // (missão/inventário) e o veículo do jogador ficam de fora daqui.
      let hidden=0;
      const hide=group=>{if(group){group.visible=false;hidden++;}};
      for(const npc of world.npcs||[])hide(npc?.group);
      for(const enemy of world.enemies||[])hide(enemy?.group);
      for(const animal of world.animals||[])hide(animal?.group||animal?.mesh);
      for(const actor of world.ottoviasTraffic||[])hide(actor?.group);
      for(const bus of world.buses||[])hide(bus?.group);
      for(const list of [world.policeCars,world.fireTrucks,world.ambulances])for(const v of list||[])if(!v?.occupied&&!(player.vehicle&&player.car.id===v?.id))hide(v?.group);
      for(const air of world.airTraffic||[])hide(air?.group);
      // Companheiros da família: rigs HQ (censo solo: 4 SkinnedMesh,
      // 268k tri com visible=true) — o loop nem chama updateFamilyAdventure
      // no solo, então esconder aqui, no passe de visibilidade.
      if(typeof familyWorld!=='undefined')for(const a of Object.values(familyWorld.actors||{})){hide(a.group);hide(a.shadow);hide(a.label);}
      const ranges=performanceDistanceRanges(),distance=(x,z)=>Math.hypot(focus.x-Number(x||0),focus.z-Number(z||0));let visible=0;
      // Jogadores reais não são NPCs. No leve, preservar os avatares próximos
      // da sala válida; apenas ocultar os remotos distantes a fim de evitar gasto de GPU.
      const peerRange=Math.max(48,ranges.vehicle);
      for(const [uid,ghost] of world.ghosts||[]){
        if(!ghost?.userData)continue;
        const target=remotePresence.get(String(uid))||ghost.userData.target;
        const near=!!target&&(Math.min(distance(ghost.position.x,ghost.position.z),distance(target.x,target.z))<=peerRange+(ghost.visible?8:0));
        ghost.visible=near;ghost.userData.otthiLiteHidden=!near;
        if(near)visible++;else hidden++;
      }
      for(const resource of world.resources||[]){const object=resource?.mesh;if(!object)continue;const show=!resource.collected&&distance(resource.x,resource.z)<=ranges.resource;object.visible=show;if(show)visible++;else hidden++;}
      for(const crystal of world.crystals||[]){const object=crystal?.mesh;if(!object)continue;const show=!crystal.got&&distance(crystal.x,crystal.z)<=ranges.crystal;object.visible=show;if(show)visible++;else hidden++;}
      perf.trafficVisible=0;perf.trafficHidden=hidden;perf.dynamicVisible=visible;perf.dynamicHidden=hidden;
      return{visible,hidden,ranges};
    }
    // Voltar ao mundo normal não herda a ocultação da rodada leve.
    for(const ghost of world.ghosts?.values?.()||[])if(ghost?.userData?.otthiLiteHidden){ghost.visible=true;ghost.userData.otthiLiteHidden=false;}
    const ranges=performanceDistanceRanges(),distance=(x,z)=>Math.hypot(focus.x-Number(x||0),focus.z-Number(z||0));let visible=0,hidden=0;
    for(const npc of world.npcs||[]){if(!npc?.group)continue;if(npc.coopRaceBot&&!npc.coopRaceMode){npc.group.visible=false;hidden++;continue;}const keep=!!npc.passengerMode||!!npc.following||!!npc.coopRaceMode,insideOk=!npc.interiorOnlyHouseId||currentHouse?.id===npc.interiorOnlyHouseId,show=insideOk&&(keep||distance(npc.group.position.x,npc.group.position.z)<=ranges.npc);npc.group.visible=show;if(show)visible++;else hidden++;}
    for(const resource of world.resources||[]){const object=resource?.mesh;if(!object)continue;const show=!resource.collected&&distance(resource.x,resource.z)<=ranges.resource;object.visible=show;if(show)visible++;else hidden++;}
    for(const enemy of world.enemies||[]){if(!enemy?.group)continue;const show=!enemy.dead&&distance(enemy.group.position.x,enemy.group.position.z)<=ranges.enemy;enemy.group.visible=show;if(show)visible++;else hidden++;}
    for(const crystal of world.crystals||[]){const object=crystal?.mesh;if(!object)continue;const show=!crystal.got&&distance(crystal.x,crystal.z)<=ranges.crystal;object.visible=show;if(show)visible++;else hidden++;}
    for(const animal of world.animals||[]){const object=animal?.group||animal?.mesh;if(!object)continue;const x=animal.x??object.position?.x,z=animal.z??object.position?.z,show=animal.available!==false&&distance(x,z)<=ranges.animal;object.visible=show;if(show)visible++;else hidden++;}
    // Tráfego do catálogo, ônibus e serviço não tinham corte por distância:
    // os 44 modelos detalhados eram desenhados no mapa inteiro (medido:
    // drawCalls 92->406 e triângulos 130k->363k após o catálogo completar).
    // A simulação continua; só o grupo some além do alcance (antes do fog).
    let trafficVisible=0,trafficHidden=0;
    const cullVehicleGroup=(group,keep,forceHide)=>{
      if(!group)return;
      const show=!forceHide&&(keep||distance(group.position.x,group.position.z)<=ranges.vehicle+(group.visible?Math.max(5,ranges.vehicle*.1):0));
      group.visible=show;if(show)trafficVisible++;else trafficHidden++;
    };
    for(const actor of world.ottoviasTraffic||[])cullVehicleGroup(actor?.group,false,!!actor?.taken);
    for(const bus of world.buses||[])cullVehicleGroup(bus?.group,player.transit?.mode==='bus'&&player.transit?.busId===bus?.id,!!currentHouse);
    for(const list of [world.policeCars,world.fireTrucks,world.ambulances])
      for(const v of list||[])cullVehicleGroup(v?.group,!!v?.occupied||(player.vehicle&&player.car.id===v?.id),!!currentHouse&&!v?.occupied);
    for(const air of world.airTraffic||[]){if(!air?.group)continue;const show=distance(air.group.position.x,air.group.position.z)<=(qualityTier()==='low'?140:qualityTier()==='balanced'?300:Infinity);air.group.visible=show;if(show)trafficVisible++;else trafficHidden++;}
    perf.trafficVisible=trafficVisible;perf.trafficHidden=trafficHidden;
    perf.dynamicVisible=visible;perf.dynamicHidden=hidden;return{visible,hidden,ranges};
  }
  // Camada GPU do econômico. Medido: canvas já nasce 90x201 (DPR 0,22 no
  // piso do governor), então fragmento não é o gargalo — é vértice de
  // superfícies fundidas do mapa inteiro (oceano 28,7k tri, redes viárias,
  // grama) desenhadas todo frame com frustumCulled=false. Lambert foi
  // testado e piorou no headless (5,8 -> 3,5 rAF): fora.
  // Aqui: descoberta de superfícies críticas tardias (oceano/praia nascem
  // depois do freeze) e divisão das gigantes opacas em células de 128m
  // com frustum culling — mesmo material/renderOrder, sem costura porque
  // cada triângulo inteiro cai numa célula só.
  const lowGpu={lastPass:0,criticalKnown:new Set(),splitCells:0,splitTriangles:0};
  function splitGiantSurfaceCells(mesh){
    const geo=mesh.geometry;
    if(!geo?.attributes?.position||mesh.userData.otthiSplitCells)return false;
    if(mesh.position.lengthSq()>0||mesh.rotation.x||mesh.rotation.y||mesh.rotation.z||mesh.scale.x!==1||mesh.scale.y!==1||mesh.scale.z!==1)return false;
    const material=Array.isArray(mesh.material)?null:mesh.material;
    if(!material||material.transparent||Object.prototype.hasOwnProperty.call(material,'onBeforeCompile'))return false;
    if(!geo.boundingSphere)geo.computeBoundingSphere();
    const triCount=(geo.index?geo.index.count:geo.attributes.position.count)/3;
    if(geo.boundingSphere.radius<=170||triCount<4000)return false;
    const pos=geo.attributes.position,cellSize=128,cells=new Map();
    const vertexIndex=i=>geo.index?geo.index.getX(i):i;
    for(let t=0;t<triCount;t++){
      let cx=0,cz=0;
      for(let k=0;k<3;k++){const vi=vertexIndex(t*3+k);cx+=pos.getX(vi);cz+=pos.getZ(vi);}
      const key=Math.floor(cx/3/cellSize)+'_'+Math.floor(cz/3/cellSize);
      if(!cells.has(key))cells.set(key,[]);
      cells.get(key).push(t);
    }
    if(cells.size<4)return false;
    const attrNames=Object.keys(geo.attributes);
    for(const [key,tris] of cells){
      const cellGeo=new THREE.BufferGeometry();
      for(const name of attrNames){
        const attr=geo.attributes[name],itemSize=attr.itemSize,out=new Float32Array(tris.length*3*itemSize);
        let o=0;
        for(const t of tris)for(let k=0;k<3;k++){const vi=vertexIndex(t*3+k);for(let c=0;c<itemSize;c++)out[o++]=attr.array[vi*itemSize+c];}
        cellGeo.setAttribute(name,new THREE.BufferAttribute(out,itemSize));
      }
      cellGeo.computeBoundingSphere();
      const cell=new THREE.Mesh(cellGeo,material);
      cell.name=mesh.name+'_CELL_'+key;
      cell.frustumCulled=true;
      cell.renderOrder=mesh.renderOrder;
      cell.receiveShadow=mesh.receiveShadow;
      cell.castShadow=false;
      cell.userData.otthiSurfaceCell=true;
      mesh.parent.add(cell);
      lowGpu.splitCells++;
    }
    lowGpu.splitTriangles+=Math.round(triCount);
    mesh.userData.otthiSplitCells=true;
    mesh.visible=false;
    return true;
  }
  function applyLowGpuMaterials(force=false){
    if(!scene||(!running&&!force))return;
    const now=performance.now();
    // .13: varrer a cena inteira a cada 4s custava ~87ms/20s no profile;
    // superfície crítica nova é rara, no econômico 15s basta.
    if(!force&&lowGpu.lastPass>0&&now-lowGpu.lastPass<(soloLight?60000:perf.mobile&&qualityTier()==='low'?15000:4000))return;
    lowGpu.lastPass=now;
    const split=perf.mobile&&qualityTier()==='low';
    const pendingSplit=[];
    // .15: censo da .14 mediu 2.620 de 2.660 meshes visíveis (<=120m) em
    // MeshStandardMaterial — PBR por fragmento em todo o cenário no
    // econômico. Troca por Lambert em cache (cor/mapa/vertexColors/
    // transparência preservados), restaura fora do low. SwiftShader da
    // bancada não representa GPU de celular; o veredito é do aparelho.
    if(!lowGpu.lambertCache)lowGpu.lambertCache=new Map();
    let swapped=0;
    scene.traverse(obj=>{
      if(!obj.isMesh||Array.isArray(obj.material))return;
      if(split){
        if(obj.userData.otthiOrigMaterial)return;
        const m=obj.material;
        if(!m||(m.type!=='MeshStandardMaterial'&&m.type!=='MeshPhysicalMaterial'))return;
        let lambert=lowGpu.lambertCache.get(m.uuid);
        if(!lambert){
          lambert=new THREE.MeshLambertMaterial({color:m.color?m.color.clone():0xffffff,map:m.map||null,vertexColors:!!m.vertexColors,transparent:!!m.transparent,opacity:m.opacity,alphaTest:m.alphaTest||0,side:m.side,emissive:m.emissive?m.emissive.clone():0x000000,emissiveIntensity:m.emissiveIntensity??1});
          // A simplificação de iluminação não pode remover o deslocamento de
          // profundidade das faixas, fachadas e texturas em camadas.
          for(const key of ['polygonOffset','polygonOffsetFactor','polygonOffsetUnits','depthTest','depthWrite','depthFunc','colorWrite','blending','blendSrc','blendDst','blendEquation','blendSrcAlpha','blendDstAlpha','blendEquationAlpha','premultipliedAlpha','alphaMap','aoMap','aoMapIntensity','lightMap','lightMapIntensity','emissiveMap','fog','shadowSide','dithering','wireframe'])if(key in m&&key in lambert)lambert[key]=m[key];
          lambert.needsUpdate=true;
          lowGpu.lambertCache.set(m.uuid,lambert);
        }
        obj.userData.otthiOrigMaterial=m;obj.material=lambert;swapped++;
      }else if(obj.userData.otthiOrigMaterial){
        obj.material=obj.userData.otthiOrigMaterial;delete obj.userData.otthiOrigMaterial;swapped++;
      }
    });
    perf.lambertSwapped=swapped;
    scene.traverse(obj=>{
      if(obj.isMesh&&obj.userData?.criticalSurface===true){
        if(!lowGpu.criticalKnown.has(obj)){
          lowGpu.criticalKnown.add(obj);
          if(!(world.criticalSurfaces||[]).includes(obj))world.criticalSurfaces.push(obj);
        }
        if(split&&!obj.userData.otthiSplitCells)pendingSplit.push(obj);
      }
    });
    for(const mesh of pendingSplit)splitGiantSurfaceCells(mesh);
    perf.lowGpuSplitCells=lowGpu.splitCells;perf.lowGpuSplitTriangles=lowGpu.splitTriangles;
  }
  function lockStableSceneVisibility(){
    applyLowGpuMaterials();
    updateCriticalSurfaceDistanceVisibility();updateDynamicEntityVisibility();
    updateManagedOutlineVisibility();
    const glowVisible=visualQualityProfile(qualityTier()).glows;for(const light of world.glows){if(light?.parent)light.visible=glowVisible;}
    if(world.clouds){const max=soloLight?0:qualityTier()==='high'?8:qualityTier()==='balanced'?6:4;world.clouds.forEach((cloud,i)=>cloud.group.visible=i<max);}
  }

  function configureHiddenWorldTransforms(){
    const prototype=THREE.Object3D.prototype;if(prototype.updateMatrixWorld.otthiHiddenBranches)return;
    const original=prototype.updateMatrixWorld,pending=new WeakSet();
    function updateVisibleWorldMatrices(force){
      // Hidden groups still simulate. Their world matrices are calculated on
      // demand by updateWorldMatrix/getWorldPosition, or refreshed in full on
      // reappearance. Traversing every hidden dealership/house/NPC on every
      // paint does not contribute a pixel to that paint.
      // matrixAutoUpdate de qualquer pai força os filhos no Three r128, então
      // respeitar `force` anularia a poda. Estático registrado é imóvel por
      // definição do culling; o re-registro periódico recalcula a matriz
      // mundial e corrige qualquer reposicionamento tardio.
      if(this.userData?.otthiMatrixFrozen)return;
      if(!this.visible&&!this.isCamera){pending.add(this);return;}
      if(pending.has(this)){pending.delete(this);force=true;}
      return original.call(this,force);
    }
    updateVisibleWorldMatrices.otthiHiddenBranches=true;prototype.updateMatrixWorld=updateVisibleWorldMatrices;
  }
  function freezeWorldFrustumCulling(){
    if(!worldGroup)return;
    let enabled=0,bypassed=0,total=0;const criticalSet=new Set(world.criticalSurfaces);
    worldGroup.traverse(obj=>{
      if(!(obj.isMesh||obj.isLine||obj.isLineSegments||obj.isPoints||obj.isSprite))return;
      total++;
      if(obj.geometry&&!obj.geometry.boundingSphere){try{obj.geometry.computeBoundingSphere();}catch(_){}}
      const radius=Number(obj.geometry?.boundingSphere?.radius||0),critical=criticalSet.has(obj),overlay=obj.isSprite||Number(obj.renderOrder||0)>=900||obj.userData?.alwaysVisible===true;
      // Instâncias distribuídas pelo mundo não podem usar apenas a esfera da geometria-base no Three r128.
      // Superfícies críticas, overlays, lotes instanciados e objetos enormes permanecem protegidos.
      const keepAlwaysVisible=critical||overlay||obj.isInstancedMesh&&!obj.userData.otthiBoundedInstances||radius>170;
      obj.frustumCulled=!keepAlwaysVisible;
      if(obj.frustumCulled)enabled++;else bypassed++;
    });
    worldGroup.frustumCulled=false;worldGroup.updateMatrixWorld(true);world.staticRenderObjects=total;perf.cullingEnabled=enabled;perf.cullingBypassed=bypassed;
    registerStaticDistanceCullObjects();
  }
  // O núcleo antigo (casas, district, fazenda, props) não tinha corte por
  // distância: tudo no frustum até o far era desenhado, mesmo atrás do fog.
  // Registramos objetos estáticos com posição/raio do freeze e alternamos
  // visible no passe de LOD. Dinâmicos e visibilidade gerenciada ficam fora.
  function registerStaticDistanceCullObjects(){
    if(!worldGroup)return;
    // Re-registro (objetos tardios): restaura quem estava oculto pelo passe
    // anterior antes de reconstruir a lista, pra ninguém ficar invisível.
    for(const rec of world.distanceCullObjects||[])if(rec.obj.userData.otthiDistCulled){rec.obj.visible=true;rec.obj.userData.otthiDistCulled=false;}
    const excluded=new Set();
    const addRoot=root=>{if(root)excluded.add(root);};
    addRoot(playerGroup);addRoot(vehicleVisual);addRoot(toolVisual);addRoot(avatarLayer);
    addRoot(world.routeGuide);addRoot(world.waypointMarker);addRoot(world.boat?.group);
    for(const list of [world.npcs,world.enemies,world.animals,world.vehicles,world.buses,world.policeCars,world.fireTrucks,world.ambulances,world.campfires,world.clouds])
      for(const item of list||[])addRoot(item?.group||item?.mesh||item);
    for(const ghost of world.ghosts?.values?.()||[])addRoot(ghost);
    for(const house of world.houses||[]){addRoot(house.front);addRoot(house.roof);for(const item of house.interiorObjects||[])addRoot(item);}
    for(const item of [...(world.resources||[]),...(world.crystals||[]),...(world.raceCoins||[]),...(world.challengeTokens||[]),...(world.fireballs||[]),...(world.waterSurfaces||[])])
      addRoot(item?.mesh||item?.group||item);
    const dynamicName=/npc|vehicle|carro|bus|onibus|metro|trem|train|boat|barco|plane|aviao|heli|balloon|balao|cable|teleferico|ferris|animal|enemy|inimigo|ghost|player|cloud|nuvem|water|agua|route|rota|waypoint|campfire|fogueira|police|policia|ambulance|ambulancia|kart|sport|family|familia|actor|traffic|transito|fireball|sky|ceu|sun|sol/i;
    const records=[],criticalObjects=new Set(world.criticalSurfaces||[]);
    worldGroup.traverse(obj=>{
      if(!(obj.isMesh||obj.isLine||obj.isLineSegments||obj.isPoints))return;
      if(!obj.visible||criticalObjects.has(obj)||obj.userData?.criticalSurface||obj.userData?.otthiSplitCells||obj.userData?.otthiSurfaceCell)return;
      if(!obj.frustumCulled||obj.isSkinnedMesh||obj.isInstancedMesh||obj.userData?.otthiMergedStatic||obj.userData?.otthiStaticCell)return;
      if(obj.userData?.alwaysVisible===true||obj.userData?.houseId||Number(obj.renderOrder||0)>=900)return;
      let node=obj,skip=false;
      while(node&&node!==worldGroup){if(!node.visible||excluded.has(node)||dynamicName.test(node.name||'')){skip=true;break;}node=node.parent;}
      if(skip)return;
      const radius=Number(obj.geometry?.boundingSphere?.radius||0);
      if(!Number.isFinite(radius)||radius>60)return;
      obj.updateWorldMatrix(true,false);
      distanceCullScale.setFromMatrixScale(obj.matrixWorld);
      const scale=Math.max(Math.abs(distanceCullScale.x)||1,Math.abs(distanceCullScale.y)||1,Math.abs(distanceCullScale.z)||1);
      distanceCullPosition.copy(obj.geometry?.boundingSphere?.center||distanceCullPosition.set(0,0,0)).applyMatrix4(obj.matrixWorld);
      records.push({obj,x:distanceCullPosition.x,z:distanceCullPosition.z,r:radius*scale});
    });
    world.distanceCullObjects=records;perf.staticCullRegistered=records.length;perf.staticCullActive=false;
    // Estático registrado já é tratado como imóvel pelo culling (posição
    // gravada no registro): congela a matriz local e poda a travessia de
    // updateMatrixWorld nesses nós (27,9 mil objetos eram atravessados por
    // frame; updateVisibleWorldMatrices era o topo do profile JS na .5).
    // force=true (reaparecimento/teleporte) continua recalculando.
    let frozen=0;
    for(const rec of records){rec.obj.userData.otthiMatrixFrozen=false;rec.obj.updateMatrix();rec.obj.updateWorldMatrix(true,false);rec.obj.matrixAutoUpdate=false;rec.obj.userData.otthiMatrixFrozen=true;frozen++;}
    // Sobe a poda: grupo cuja subárvore inteira é estática registrada (sem
    // dinâmico/skinned/instanciado/nome animado) congela como um nó só —
    // a travessia nem desce nos filhos.
    const registeredSet=new Set(records.map(rec=>rec.obj));
    const animatedName=/door|porta|gate|portao|elevator|lift|wind|moinho|rotor|helice|flag|bandeira|swing|balanco|carousel|carrossel|crane|guindaste|conveyor|esteira|fountain|fonte|semaforo|traffic|sign|placa|banner|anim/i;
    const eligible=new WeakMap();let frozenGroups=0;
    const stack=[[worldGroup,false]];
    while(stack.length){
      const [node,expanded]=stack.pop();
      if(!expanded){stack.push([node,true]);for(const child of node.children||[])stack.push([child,false]);continue;}
      if(node===worldGroup){eligible.set(node,false);continue;}
      let ok=!excluded.has(node)&&!dynamicName.test(node.name||'')&&!animatedName.test(node.name||'')
        &&!node.isSkinnedMesh&&!node.isInstancedMesh&&node.userData?.alwaysVisible!==true&&!node.userData?.houseId&&Number(node.renderOrder||0)<900;
      if(ok&&(node.isMesh||node.isLine||node.isLineSegments||node.isPoints))ok=registeredSet.has(node);
      if(ok)for(const child of node.children||[])if(!eligible.get(child)){ok=false;break;}
      eligible.set(node,ok);
      if(ok&&!node.isMesh&&node.children?.length){node.userData.otthiMatrixFrozen=false;node.updateMatrix();node.updateWorldMatrix(true,false);node.matrixAutoUpdate=false;node.userData.otthiMatrixFrozen=true;frozenGroups++;}
    }
    perf.matrixFrozen=frozen;perf.matrixFrozenGroups=frozenGroups;perf.staticCullRegisteredAt=performance.now();
    updateStaticDistanceVisibility();
  }
  function updateStaticDistanceVisibility(){
    const records=world.distanceCullObjects||[];
    if(!records.length)return;
    const tier=qualityTier();
    const range=!perf.mobile||worldFlightHorizon()?Infinity:tier==='low'?105:tier==='balanced'?175:Infinity;
    if(!Number.isFinite(range)){
      if(perf.staticCullActive){for(const rec of records)if(rec.obj.userData.otthiDistCulled&&!rec.obj.userData.otthiMergedStatic&&!rec.obj.userData.otthiSplitCells){rec.obj.visible=true;rec.obj.userData.otthiDistCulled=false;}perf.staticCullActive=false;perf.staticCulled=0;}
      return;
    }
    perf.staticCullActive=true;
    const focus=typeof otGamesFocus==='function'?otGamesFocus():player;
    let culled=0;
    for(const rec of records){
      if(rec.obj.userData.otthiMergedStatic||rec.obj.userData.otthiSplitCells){rec.obj.visible=false;continue;}if(rec.obj.userData.criticalSurface)continue;
      const margin=rec.obj.userData.otthiDistCulled?0:12;
      const show=Math.hypot(focus.x-rec.x,focus.z-rec.z)<=range+rec.r+margin;
      rec.obj.visible=show;rec.obj.userData.otthiDistCulled=!show;
      if(!show)culled++;
    }
    perf.staticCulled=culled;
  }
  // LOD leve de veículo próximo (.8). Medido na .7 (Central, low): 6 veículos
  // detalhados visíveis somavam ~274k tri no censo — rodas 98k, fixed 87k,
  // paint 62k, glass 27k — 42% da cena visível, mesmo com interior/cromo/
  // lente já ocultos além de 20m. Além do alcance leve, o corpo vira 1 mesh
  // fundido decimado por cluster de vértices (cor do paint/vidro assada no
  // vertex color, material Standard único no lugar do Physical clearcoat) e
  // cada roda vira cilindro proxy de 14 lados (giro preservado). Perto,
  // ocupado ou do jogador: detalhe completo original, sem tocar em física,
  // entrada, carona ou missão — é só troca de geometria/visibilidade.
  // .12: construir o corpo leve decima ~57k tri (~171k vértices, chave de
  // string por vértice) — dezenas a centenas de ms por veículo. Na .11 o
  // alcance leve caiu pra 7m e todo veículo visível sem corpo leve entrava
  // na fila a até 2,5 builds/s (1 por passe de LOD), comendo a CPU que o
  // corte deveria devolver (medido: .10 13 FPS -> .11 5-6 FPS). Agora:
  // geometria decimada em cache por modelo+cor (mesmo carro não decima de
  // novo) e orçamento de tempo entre builds (2s, 4s sob pressão de FPS).
  const vehicleLite={material:null,wheelGeometries:new Map(),bodyGeometries:new Map(),buildsThisPass:0,builds:0,buildMs:0,cacheHits:0,lastBuildAt:0};
  function vehicleLiteWheelGeometry(radius){
    const key=Math.round(radius*100);
    if(!vehicleLite.wheelGeometries.has(key)){
      const geo=new THREE.CylinderGeometry(radius,radius,Math.max(.16,radius*.82),14);
      geo.rotateZ(Math.PI/2);
      const count=geo.attributes.position.count,colors=new Float32Array(count*3);
      for(let i=0;i<count;i++){colors[i*3]=.055;colors[i*3+1]=.07;colors[i*3+2]=.085;}
      geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
      vehicleLite.wheelGeometries.set(key,geo);
    }
    return vehicleLite.wheelGeometries.get(key);
  }
  function vehicleLiteCacheKey(bodyParts){
    const paint=bodyParts.find(o=>o.name==='paint');
    return bodyParts.map(o=>o.geometry?.uuid||'').join('|')+'#'+(paint?.material?.color?.getHexString?.()||'');
  }
  function buildVehicleLiteBody(group,bodyParts,cellSize=.075){
    const cacheKey=vehicleLiteCacheKey(bodyParts)+'@'+cellSize;
    const cached=vehicleLite.bodyGeometries.get(cacheKey);
    if(cached){
      vehicleLite.cacheHits++;
      if(!vehicleLite.material)vehicleLite.material=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
      const mesh=new THREE.Mesh(cached,vehicleLite.material);
      mesh.name='vehicle-lite-body';mesh.castShadow=false;mesh.receiveShadow=true;
      mesh.userData.otthiVehicleLite=true;
      bodyParts[0].parent.add(mesh);
      return mesh;
    }
    const buildStarted=performance.now();
    // Decimação por cluster: vértices na mesma célula colapsam no
    // centroide; triângulo degenerado cai. Normal original do 1º vértice do
    // cluster preserva o sombreamento aproximado da silhueta.
    // .14: profile da .13 (Central, econômico, andando) mediu o corpo leve
    // como 34k dos 47,8k triângulos desenhados (71%) — 5,6k/car com célula
    // de 7,5cm ainda é detalhe de perto pra carro longe. No econômico:
    // 12cm perto, 18cm além de 18m; material Lambert no lugar do Standard.
    const cell=cellSize,clusters=new Map(),positions=[],normals=[],colors=[];
    const clusterOf=(x,y,z,nx,ny,nz)=>{
      const key=Math.round(x/cell)+'_'+Math.round(y/cell)+'_'+Math.round(z/cell);
      let rec=clusters.get(key);
      if(!rec){rec={x:0,y:0,z:0,n:0,nx,ny,nz};clusters.set(key,rec);}
      rec.x+=x;rec.y+=y;rec.z+=z;rec.n++;
      return rec;
    };
    for(const part of bodyParts){
      const geo=part.geometry,pos=geo.attributes.position,nor=geo.attributes.normal,col=geo.attributes.color;
      const index=geo.index?geo.index.array:null,count=index?index.length:pos.count;
      const tint=part.name==='glass'?{r:.10,g:.16,b:.20}:(part.material?.color||{r:1,g:1,b:1});
      const tri=[];
      for(let i=0;i<count;i++){
        const vi=index?index[i]:i;
        tri.push({rec:clusterOf(pos.getX(vi),pos.getY(vi),pos.getZ(vi),nor?nor.getX(vi):0,nor?nor.getY(vi):1,nor?nor.getZ(vi):0),
          r:(col?col.getX(vi):1)*tint.r,g:(col?col.getY(vi):1)*tint.g,b:(col?col.getZ(vi):1)*tint.b});
        if(tri.length===3){
          if(tri[0].rec!==tri[1].rec&&tri[1].rec!==tri[2].rec&&tri[0].rec!==tri[2].rec)
            for(const v of tri){positions.push(v.rec);normals.push(v.rec);colors.push(v.r,v.g,v.b);}
          tri.length=0;
        }
      }
    }
    if(!positions.length)return null;
    const posOut=new Float32Array(positions.length*3),norOut=new Float32Array(positions.length*3);
    positions.forEach((rec,i)=>{
      posOut[i*3]=rec.x/rec.n;posOut[i*3+1]=rec.y/rec.n;posOut[i*3+2]=rec.z/rec.n;
      const len=Math.hypot(rec.nx,rec.ny,rec.nz)||1;
      norOut[i*3]=rec.nx/len;norOut[i*3+1]=rec.ny/len;norOut[i*3+2]=rec.nz/len;
    });
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(posOut,3));
    geo.setAttribute('normal',new THREE.BufferAttribute(norOut,3));
    geo.setAttribute('color',new THREE.BufferAttribute(new Float32Array(colors),3));
    geo.computeBoundingSphere();
    vehicleLite.bodyGeometries.set(cacheKey,geo);
    vehicleLite.builds++;vehicleLite.buildMs+=Math.round(performance.now()-buildStarted);vehicleLite.lastBuildAt=performance.now();
    if(!vehicleLite.material)vehicleLite.material=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
    const mesh=new THREE.Mesh(geo,vehicleLite.material);
    mesh.name='vehicle-lite-body';
    mesh.castShadow=false;mesh.receiveShadow=true;
    mesh.userData.otthiVehicleLite=true;
    bodyParts[0].parent.add(mesh);
    return mesh;
  }
  function updateVehicleDetailLOD(){
    // Cada veículo detalhado tem ~57k triângulos; interior/cromo/lente são
    // ~1/3 disso e invisíveis de longe. Além do alcance, só silhueta
    // (paint/fixed/glass/rodas). Ocupado/do jogador sempre detalhado.
    const tier=qualityTier(),range=!perf.mobile?Infinity:tier==='low'?12:tier==='balanced'?38:Infinity;
    const liteRange=!perf.mobile?Infinity:tier==='low'?7:tier==='balanced'?24:Infinity;
    const focus=typeof otGamesFocus==='function'?otGamesFocus():player;
    let hidden=0,shown=0,liteShown=0,liteTriangles=0;
    vehicleLite.buildsThisPass=0;
    const apply=(group,keep)=>{
      if(!group)return;
      if(!group.userData.otthiDetailParts){
        const detail=[],body=[],wheels=[];
        group.traverse(o=>{
          if(!o.isMesh)return;
          if(['interior','chrome','lens'].includes(o.name))detail.push(o);
          else if(['paint','fixed','glass'].includes(o.name))body.push(o);
          else if(/^wheel-\d+-mesh$/.test(o.name))wheels.push(o);
        });
        // Só corpo BR fundido (paint+fixed no mesmo pai) entra no LOD leve;
        // ônibus/serviço com outra estrutura ficam no detalhe de sempre.
        const paint=body.find(o=>o.name==='paint');
        const liteBody=paint&&body.some(o=>o.name==='fixed'&&o.parent===paint.parent)
          ?body.filter(o=>o.parent===paint.parent):[];
        group.userData.otthiDetailParts=detail;
        group.userData.otthiLiteBodyParts=liteBody;
        group.userData.otthiLiteWheels=wheels;
        group.userData.otthiLiteMesh=null;
        group.userData.otthiLiteActive=false;
      }
      const parts=group.userData.otthiDetailParts;
      const dist=Math.hypot(focus.x-group.position.x,focus.z-group.position.z);
      const showDetail=keep||!Number.isFinite(range)||dist<=range;
      // Histerese: entra no leve além do alcance, sai 2m antes — sem piscar
      // na borda quando o tráfego passa devagar.
      const wantLite=!keep&&Number.isFinite(liteRange)&&group.visible!==false
        &&group.userData.otthiLiteBodyParts.length>0
        &&dist>liteRange-(group.userData.otthiLiteActive?2:0);
      // Orçamento de build (.12): no máximo 1 decimação a cada 2s (4s se o
      // FPS já está baixo); reaproveitar geometria do cache é barato e não
      // espera. Sem isso a fila de builds da .11 comia o ganho do corte.
      const liteCooldown=perf.fps>0&&perf.fps<12?4000:2000;
      const liteCell=tier==='low'?(dist>18?.18:.12):.075;
      const liteKey=vehicleLiteCacheKey(group.userData.otthiLiteBodyParts)+'@'+liteCell;
      if(wantLite&&group.userData.otthiLiteCell!==liteCell&&vehicleLite.buildsThisPass<1
        &&(performance.now()-vehicleLite.lastBuildAt>=liteCooldown
          ||vehicleLite.bodyGeometries.has(liteKey))){
        vehicleLite.buildsThisPass++;
        const built=buildVehicleLiteBody(group,group.userData.otthiLiteBodyParts,liteCell);
        if(built){
          if(group.userData.otthiLiteMesh&&group.userData.otthiLiteMesh!==built){
            group.userData.otthiLiteMesh.geometry=built.geometry;
            built.parent?.remove(built);
          }else group.userData.otthiLiteMesh=built;
          group.userData.otthiLiteCell=liteCell;
        }
      }
      const liteActive=wantLite&&!!group.userData.otthiLiteMesh;
      if(group.userData.otthiLiteMesh)group.userData.otthiLiteMesh.visible=liteActive;
      group.userData.otthiLiteActive=liteActive;
      if(liteActive){liteShown++;liteTriangles+=group.userData.otthiLiteMesh.geometry.attributes.position.count/3;}
      for(const part of group.userData.otthiLiteBodyParts)part.visible=!liteActive;
      for(const part of parts)part.visible=!liteActive&&showDetail;
      for(const wheel of group.userData.otthiLiteWheels){
        if(liteActive&&!wheel.userData.otthiOriginalGeometry){
          wheel.userData.otthiOriginalGeometry=wheel.geometry;
          wheel.geometry=vehicleLiteWheelGeometry(Number(wheel.parent?.userData?.radius)||.285);
        }else if(!liteActive&&wheel.userData.otthiOriginalGeometry){
          wheel.geometry=wheel.userData.otthiOriginalGeometry;
          wheel.userData.otthiOriginalGeometry=null;
        }
      }
      if(parts.length){if(showDetail&&!liteActive)shown++;else hidden++;}
    };
    for(const v of world.vehicles||[])apply(v?.group,!!v?.occupied||(player.vehicle&&player.car.id===v?.id));
    for(const actor of world.ottoviasTraffic||[])apply(actor?.group,false);
    for(const bus of world.buses||[])apply(bus?.group,player.transit?.mode==='bus'&&player.transit?.busId===bus?.id);
    for(const list of [world.policeCars,world.fireTrucks,world.ambulances])
      for(const v of list||[])apply(v?.group,!!v?.occupied||(player.vehicle&&player.car.id===v?.id));
    perf.vehicleDetailHidden=hidden;perf.vehicleDetailShown=shown;
    perf.vehicleLiteShown=liteShown;perf.vehicleLiteTriangles=Math.round(liteTriangles);
  }

  // Merge de cenário repetido por célula/material (.9). Medido na .8
  // (Central, low): draw calls ~395 com 4.019 meshes na cadeia visível —
  // 1.545 meshes sem nome somavam só 25,4k tri perto do jogador: é custo
  // por desenho (árvore/poste/flor/cerca/pedra), não triângulo. Instancing
  // global desenharia o mapa inteiro (sem frustum por instância no r128);
  // merge por célula de 32m + material mantém frustum/distance culling
  // por célula e corta os desenhos. Só mesh estático já registrado no
  // culling (mesma premissa de imóvel), opaco, material único, perto do
  // foco (<=176m, progressivo, máx. 3 grupos/passe p/ não virar hitch).
  // Colisão é dado separado (não lê mesh): intacta. Fora do low mobile,
  // originais voltam e células somem.
  const staticMerge={cells:new Map(),active:false,meshes:0,triangles:0};
  function buildStaticMergeGroup(records,material){
    const positions=[],normals=[],colors=[],uvs=[];
    const hasColor=records.every(r=>r.obj.geometry.attributes.color);
    const hasUv=records.every(r=>r.obj.geometry.attributes.uv);
    const v=new THREE.Vector3(),n=new THREE.Vector3(),nm=new THREE.Matrix3();
    for(const rec of records){
      const geo=rec.obj.geometry,pos=geo.attributes.position,nor=geo.attributes.normal,
        col=geo.attributes.color,uv=geo.attributes.uv,index=geo.index?geo.index.array:null,
        count=index?index.length:pos.count;
      nm.getNormalMatrix(rec.obj.matrixWorld);
      for(let i=0;i<count;i++){
        const vi=index?index[i]:i;
        v.fromBufferAttribute(pos,vi).applyMatrix4(rec.obj.matrixWorld);
        positions.push(v.x,v.y,v.z);
        if(nor){n.fromBufferAttribute(nor,vi).applyMatrix3(nm).normalize();normals.push(n.x,n.y,n.z);}
        else normals.push(0,1,0);
        if(hasColor)colors.push(col.getX(vi),col.getY(vi),col.getZ(vi));
        if(hasUv)uvs.push(uv.getX(vi),uv.getY(vi));
      }
    }
    if(!positions.length)return null;
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(positions),3));
    geo.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(normals),3));
    if(hasColor)geo.setAttribute('color',new THREE.BufferAttribute(new Float32Array(colors),3));
    if(hasUv)geo.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(uvs),2));
    geo.computeBoundingSphere();
    const mesh=new THREE.Mesh(geo,material);
    mesh.name='static-merge-cell';
    mesh.frustumCulled=true;
    mesh.renderOrder=records[0].obj.renderOrder||0;
    mesh.castShadow=false;mesh.receiveShadow=records[0].obj.receiveShadow;
    mesh.userData.otthiStaticCell=true;
    mesh.matrixAutoUpdate=false;
    worldGroup.add(mesh);
    return mesh;
  }
  function setStaticMergeActive(active){
    if(staticMerge.active===active)return;
    staticMerge.active=active;
    for(const cell of staticMerge.cells.values()){
      cell.mesh.visible=active;
      for(const rec of cell.records){
        rec.obj.userData.otthiMergedStatic=active;
        rec.obj.visible=!active;
        if(!active)rec.obj.userData.otthiDistCulled=false;
      }
    }
    if(!active)registerStaticDistanceCullObjects();
  }
  function updateStaticCellMerge(){
    const desired=!!perf.mobile&&qualityTier()==='low';
    setStaticMergeActive(desired);
    if(!desired)return;
    const focus=typeof otGamesFocus==='function'?otGamesFocus():player;
    // Visibilidade das células por distância (frustum cuida do resto).
    for(const cell of staticMerge.cells.values()){
      const d=Math.hypot(focus.x-cell.x,focus.z-cell.z);
      cell.mesh.visible=d<=105+cell.r+(cell.mesh.visible?16:0);
    }
    // Agrupa candidatos perto do foco ainda não fundidos.
    const groups=new Map(),cellSize=32;
    for(const rec of world.distanceCullObjects||[]){
      const obj=rec.obj;
      if(!obj.isMesh||!obj.visible||obj.userData.otthiMergedStatic||obj.userData.otthiSplitCells||obj.userData.otthiSurfaceCell||obj.userData.criticalSurface||(world.criticalSurfaces||[]).includes(obj))continue;let parent=obj.parent,hiddenParent=false;while(parent&&parent!==worldGroup){if(!parent.visible){hiddenParent=true;break;}parent=parent.parent;}if(hiddenParent)continue;
      if(Math.hypot(focus.x-rec.x,focus.z-rec.z)>150)continue; // .15: célula só é visível até 105+r; fundir além disso é hitch sem desenho
      const material=Array.isArray(obj.material)?null:obj.material;
      if(!material||material.transparent||material.alphaTest>0)continue;
      if(material.vertexColors&&!obj.geometry.attributes.color)continue;
      if(material.map&&!obj.geometry.attributes.uv)continue;
      if(obj.geometry?.morphAttributes&&Object.keys(obj.geometry.morphAttributes).length)continue;
      const key=Math.floor(rec.x/cellSize)+'_'+Math.floor(rec.z/cellSize)+'|'+material.uuid+'|'+(obj.renderOrder||0)+'|'+(obj.receiveShadow?1:0);
      if(staticMerge.cells.has(key))continue;
      if(!groups.has(key))groups.set(key,{material,records:[]});
      groups.get(key).records.push(rec);
    }
    let built=0;
    for(const [key,group] of groups){
      if(built>=2)break; // .15: 2 células/passe (grupo pequeno, limiar 2) — .13 era 1
      if(group.records.length<2)continue; // .15: limiar 4->2; par do mesmo material/célula já economiza 1 draw call
      const mesh=buildStaticMergeGroup(group.records,group.material);
      if(!mesh)continue;
      const center=mesh.geometry.boundingSphere?.center;let x=center?.x||0,z=center?.z||0;
      const r=mesh.geometry.boundingSphere?.radius||cellSize;
      staticMerge.cells.set(key,{mesh,records:group.records,x,z,r});
      for(const rec of group.records){rec.obj.userData.otthiMergedStatic=true;rec.obj.visible=false;}
      staticMerge.meshes+=group.records.length;
      staticMerge.triangles+=Math.round(mesh.geometry.attributes.position.count/3);
      built++;
    }
    perf.staticMergeCells=staticMerge.cells.size;
    perf.staticMergeMeshes=staticMerge.meshes;
    perf.staticMergeTriangles=staticMerge.triangles;
  }
  // Zonas/streaming (.10, primeiro incremento): a cena não é agrupada por
  // bairro — são 2.406 filhos diretos do worldGroup, vários mega-grupos na
  // origem (RIO_PRETO_CENTRO 1.802 objetos, FARM 1.001, OTTOVIAS 859) e
  // 28,4 mil objetos no total. Medido na .9 (Central, low): 1.047 meshes
  // visíveis além de 175m somando 139k tri no censo, porque escapam do
  // culling estático (nome dinâmico, raio>60, casa, instanciado). A zona
  // aqui é subárvore estática com bbox próprio (raio<=75m, >=6 objetos),
  // em qualquer profundidade: longe do foco ela dorme inteira (visible=
  // false na raiz poda travessia de matrizes e desenho dos filhos), perto
  // acorda com histerese. Subárvore com qualquer raiz dinâmica/gerenciada
  // (veículo, NPC, ônibus, casa, rota, waypoint, missão visual) nunca é
  // candidata — desce pros filhos. Colisão/GPS/mapa são dados separados.
  const zoneSleep={roots:[],registeredAt:0,active:false};
  function registerZoneSleepRoots(){
    if(!worldGroup)return;
    const started=performance.now();
    for(const rec of zoneSleep.roots)if(rec.obj.userData.otthiZoneSleeping){rec.obj.visible=true;rec.obj.userData.otthiZoneSleeping=false;}
    const excluded=new Set();
    const addRoot=root=>{if(root)excluded.add(root);};
    addRoot(playerGroup);addRoot(vehicleVisual);addRoot(toolVisual);addRoot(avatarLayer);
    addRoot(world.routeGuide);addRoot(world.waypointMarker);addRoot(world.boat?.group);
    for(const list of [world.npcs,world.enemies,world.animals,world.vehicles,world.buses,world.policeCars,world.fireTrucks,world.ambulances,world.campfires,world.clouds,world.airTraffic])
      for(const item of list||[])addRoot(item?.group||item?.mesh||item);
    for(const ghost of world.ghosts?.values?.()||[])addRoot(ghost);
    for(const house of world.houses||[]){addRoot(house.front);addRoot(house.roof);for(const item of house.interiorObjects||[])addRoot(item);}
    for(const item of [...(world.resources||[]),...(world.crystals||[]),...(world.raceCoins||[]),...(world.challengeTokens||[]),...(world.fireballs||[]),...(world.waterSurfaces||[]),...(world.navigationSigns||[])])
      addRoot(item?.mesh||item?.group||item);
    const criticalSet=new Set(world.criticalSurfaces||[]);
    const info=new WeakMap(),candidates=[];
    const stack=[[worldGroup,false]];
    while(stack.length){
      const [node,expanded]=stack.pop();
      if(!expanded){stack.push([node,true]);for(const child of node.children||[])stack.push([child,false]);continue;}
      let objects=1,meshes=0,triangles=0,minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
      let bad=node!==worldGroup&&((!node.visible&&!node.userData?.otthiDistCulled)||excluded.has(node)||criticalSet.has(node)||node.userData?.criticalSurface||node.userData?.otthiSplitCells||node.userData?.otthiMergedStatic||node.isSkinnedMesh||node.isInstancedMesh||node.isSprite
        ||node.userData?.alwaysVisible===true||node.userData?.otthiStaticCell||Number(node.renderOrder||0)>=900);
      if(node.isMesh){
        meshes=1;
        const geo=node.geometry;
        triangles=geo?(geo.index?geo.index.count:geo.attributes.position.count)/3:0;
        if(geo&&!geo.boundingSphere){try{geo.computeBoundingSphere();}catch(_){bad=true;}}
        if(geo?.boundingSphere){
          distanceCullPosition.copy(geo.boundingSphere.center).applyMatrix4(node.matrixWorld);
          distanceCullScale.setFromMatrixScale(node.matrixWorld);
          const r=geo.boundingSphere.radius*Math.max(Math.abs(distanceCullScale.x)||1,Math.abs(distanceCullScale.z)||1);
          minX=distanceCullPosition.x-r;maxX=distanceCullPosition.x+r;minZ=distanceCullPosition.z-r;maxZ=distanceCullPosition.z+r;
        }else bad=true;
      }
      for(const child of node.children||[]){
        const ci=info.get(child);if(!ci)continue;
        objects+=ci.objects;meshes+=ci.meshes;triangles+=ci.triangles;bad=bad||ci.bad;
        if(ci.minX<minX)minX=ci.minX;if(ci.maxX>maxX)maxX=ci.maxX;if(ci.minZ<minZ)minZ=ci.minZ;if(ci.maxZ>maxZ)maxZ=ci.maxZ;
      }
      const rec={objects,meshes,triangles,bad,minX,maxX,minZ,maxZ};
      info.set(node,rec);
      if(node===worldGroup||bad||!Number.isFinite(minX))continue;
      const radius=Math.hypot(maxX-minX,maxZ-minZ)/2;
      const groupOk=!node.isMesh&&objects>=4&&meshes>=2&&radius<=95;
      const meshOk=node.isMesh&&triangles>=1500&&radius<=90;
      if(groupOk||meshOk)candidates.push({obj:node,x:(minX+maxX)/2,z:(minZ+maxZ)/2,r:radius,objects,meshes,triangles:Math.round(triangles)});
    }
    // Só a candidata mais alta de cada ramo: quem tem ancestral candidata
    // já dorme junto com ela.
    const candidateSet=new Set(candidates.map(c=>c.obj));
    zoneSleep.roots=candidates.filter(c=>{let n=c.obj.parent;while(n&&n!==worldGroup){if(candidateSet.has(n))return false;n=n.parent;}return true;});
    zoneSleep.registeredAt=performance.now();
    perf.zoneRoots=zoneSleep.roots.length;
    perf.zoneRootObjects=zoneSleep.roots.reduce((s,c)=>s+c.objects,0);
    perf.zoneRegisterMs=Math.round(performance.now()-started);
  }
  function updateZoneSleep(){
    if(performance.now()-zoneSleep.registeredAt>(soloLight?120000:qualityTier()==='low'?30000:12000))registerZoneSleepRoots(); // .13: re-registro varre a cena; 30s no econômico
    const tier=qualityTier();
    const range=!perf.mobile||worldFlightHorizon()?Infinity:tier==='low'?120:tier==='balanced'?230:Infinity;
    if(!Number.isFinite(range)){
      if(zoneSleep.active){for(const rec of zoneSleep.roots)if(rec.obj.userData.otthiZoneSleeping){rec.obj.visible=true;rec.obj.userData.otthiZoneSleeping=false;}
        for(const house of world.houses||[])for(const part of [house?.front,house?.roof,house?.exteriorGroup])if(part?.userData.otthiZoneSleeping){part.visible=true;part.userData.otthiZoneSleeping=false;}
        zoneSleep.active=false;perf.zoneSleeping=0;perf.zoneSleepObjects=0;perf.zoneHouseSleeping=0;}
      return;
    }
    zoneSleep.active=true;
    const focus=typeof otGamesFocus==='function'?otGamesFocus():player;
    // Casca de casa (front/roof/exterior) é excluída do culling estático e
    // ficava visível no mapa inteiro: medido na .9, ~832 meshes voxel de
    // casas além de 175m. Longe ela dorme; a casa atual nunca é tocada
    // (enterHouse/exitHouse mandam na visibilidade dela).
    let houseSleeping=0;
    for(const house of world.houses||[]){
      if(!house||currentHouse===house)continue;
      const d=Math.hypot(focus.x-house.x,focus.z-house.z);
      for(const part of [house.front,house.roof,house.exteriorGroup]){
        if(!part)continue;
        const margin=part.userData.otthiZoneSleeping?0:24;
        const show=d-14<=range+margin;
        if(show&&part.userData.otthiZoneSleeping){part.visible=true;part.userData.otthiZoneSleeping=false;}
        else if(!show&&!part.userData.otthiZoneSleeping&&part.visible){part.visible=false;part.userData.otthiZoneSleeping=true;}
        if(part.userData.otthiZoneSleeping)houseSleeping++;
      }
    }
    perf.zoneHouseSleeping=houseSleeping;
    let sleeping=0,sleepObjects=0;
    for(const rec of zoneSleep.roots){
      const d=Math.hypot(focus.x-rec.x,focus.z-rec.z);
      const margin=rec.obj.userData.otthiZoneSleeping?0:24;
      const show=d-rec.r<=range+margin;
      if(show&&rec.obj.userData.otthiZoneSleeping){rec.obj.visible=true;rec.obj.userData.otthiZoneSleeping=false;}
      else if(!show&&!rec.obj.userData.otthiZoneSleeping&&rec.obj.visible){rec.obj.visible=false;rec.obj.userData.otthiZoneSleeping=true;}
      if(!show){sleeping++;sleepObjects+=rec.objects;}
    }
    perf.zoneSleeping=sleeping;perf.zoneSleepObjects=sleepObjects;
  }
  // Banda perto (.11): a .10 dormiu o longe, mas no celular do Thiago
  // travou igual — o custo que sobra está em 0-60m. Cortes no econômico
  // sem sumir nada perto: veículo detalhado só até 7m (leve decimado além,
  // interior/cromo/lente só até 12m; ocupado/do jogador sempre completo),
  // NPC/animal/tráfego com alcance menor, estático/merge/zonas alinhados
  // ao início do fog (105-120m, sem pipocar antes de ser visível), placas
  // e tráfego aéreo mais curtos e DPR econômico .55->.50. Colisão, missão,
  // interação e multiplayer são dados separados: intactos.
  const nearBandCache={at:0,bands:null};
  function nearBandCensus(){
    // Só sob demanda (diagnóstico), nunca por frame; cache de 5s pra painel
    // técnico aberto não varrer a cena a cada refresh (.12).
    if(nearBandCache.bands&&performance.now()-nearBandCache.at<5000)return nearBandCache.bands;
    const focus=typeof otGamesFocus==='function'?otGamesFocus():player;
    const bands=[[0,15],[15,30],[30,60],[60,120],[120,1e9]].map(([a,b])=>({from:a,to:b===1e9?null:b,meshes:0,triangles:0}));
    if(!worldGroup)return bands;
    const stack=[[worldGroup,true]];
    while(stack.length){
      const [node,parentVisible]=stack.pop();
      const visible=parentVisible&&node.visible!==false;
      if(visible&&node.isMesh&&node.geometry){
        const tri=(node.geometry.index?node.geometry.index.count:node.geometry.attributes.position?.count||0)/3;
        const x=node.matrixWorld.elements[12],z=node.matrixWorld.elements[14];
        const d=Math.hypot(focus.x-x,focus.z-z);
        const band=bands.find(b=>d>=b.from&&(b.to===null||d<b.to));
        if(band){band.meshes++;band.triangles+=Math.round(tri);}
      }
      for(const child of node.children||[])stack.push([child,visible]);
    }
    nearBandCache.at=performance.now();nearBandCache.bands=bands;
    return bands;
  }
  function updateVisualLOD(){
    // Objetos criados depois do freeze inicial (expansão do mundo, catálogo)
    // nunca entravam no culling estático: re-registra a cada 12s.
    if(performance.now()-(perf.staticCullRegisteredAt||0)>(soloLight?120000:qualityTier()==='low'?30000:12000))registerStaticDistanceCullObjects(); // .13 idem
    applyLowGpuMaterials();
    updateStaticDistanceVisibility();
    updateStaticCellMerge();
    updateVehicleDetailLOD();
    updateManagedVisualLODs(camera);
    updateManagedOutlineVisibility();
    updateCriticalSurfaceDistanceVisibility();
    updateDynamicEntityVisibility();
    updateZoneSleep();
    if(typeof updateParkedVehicleVisibility==='function')updateParkedVehicleVisibility();
    const signRange=qualityTier()==='low'?20:qualityTier()==='high'?58:42;
    for(const sign of world.navigationSigns||[]){
      if(!sign?.group)continue;
      const range=sign.kind==='highway'?signRange+(qualityTier()==='low'?20:28):signRange;
      sign.group.visible=Math.hypot(player.x-sign.x,player.z-sign.z)<=range;
    }
  }

  // .15: censo do que está na cadeia visível por tipo de material, só sob
  // demanda no diagnóstico (cache 5s). Profile da .14: ~300 draw calls e
  // 74,7% do tempo em raster no SwiftShader — sem saber a composição dos
  // desenhos, o próximo corte seria chute.
  const drawCensusCache={at:0,data:null};
  function drawCensus(){
    if(drawCensusCache.data&&performance.now()-drawCensusCache.at<5000)return drawCensusCache.data;
    const byType={},focus=typeof otGamesFocus==='function'?otGamesFocus():player;
    let meshes=0,triangles=0,transparent=0;
    if(worldGroup){
      const stack=[[worldGroup,true]];
      while(stack.length){
        const [node,parentVisible]=stack.pop();
        const visible=parentVisible&&node.visible!==false;
        if(visible&&node.isMesh&&node.geometry){
          const d=Math.hypot(focus.x-node.matrixWorld.elements[12],focus.z-node.matrixWorld.elements[14]);
          if(d<=120){
            const tri=Math.round((node.geometry.index?node.geometry.index.count:node.geometry.attributes.position?.count||0)/3);
            const type=Array.isArray(node.material)?'multi':(node.material?.type||'?');
            const rec=byType[type]||(byType[type]={meshes:0,triangles:0});
            rec.meshes++;rec.triangles+=tri;meshes++;triangles+=tri;
            if(node.material?.transparent)transparent++;
          }
        }
        for(const child of node.children||[])stack.push([child,visible]);
      }
    }
    drawCensusCache.at=performance.now();
    drawCensusCache.data={meshes,triangles,transparent,byType};
    return drawCensusCache.data;
  }
  let technicalPanel=null,technicalPanelVisible=false,technicalPanelTapCount=0,technicalPanelTapTimer=0;
  function pwaInstalled(){return matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;}
  function activeVehicleCount(){return world.vehicles.filter(v=>v?.group?.visible!==false).length+world.buses.filter(v=>v?.group?.visible!==false).length+world.policeCars.filter(v=>v?.group?.visible!==false).length+world.fireTrucks.filter(v=>v?.group?.visible!==false).length+world.ambulances.filter(v=>v?.group?.visible!==false).length;}
  function runtimeDiagnostics(){
    const mode=auditPlayerMode('diagnostics'),render=renderer?.info?.render||{},memory=renderer?.info?.memory||{};
    return{version:APP_VERSION,running,paused,mode:mode.state,modeValid:mode.valid,modeConflicts:mode.conflicts,fps:+perf.fps.toFixed(1),frameMs:+(1000/Math.max(1,perf.fps)).toFixed(1),drawCalls:Number(render.calls||0),triangles:Number(render.triangles||0),geometries:Number(memory.geometries||0),textures:Number(memory.textures||0),npcs:world.npcs.length,vehicles:activeVehicleCount(),aiTicks:perf.aiTicks,trafficTicks:perf.trafficTicks,governor:performanceGovernorState(),nearBand:nearBandCensus(),drawCensus:drawCensus(),culling:{enabled:perf.cullingEnabled,bypassed:perf.cullingBypassed,total:world.staticRenderObjects||0,criticalVisible:perf.criticalVisible,criticalHidden:perf.criticalHidden,dynamicVisible:perf.dynamicVisible,dynamicHidden:perf.dynamicHidden,staticRegistered:perf.staticCullRegistered||0,staticCulled:perf.staticCulled||0,trafficVisible:perf.trafficVisible||0,trafficHidden:perf.trafficHidden||0,matrixFrozen:perf.matrixFrozen||0,matrixFrozenGroups:perf.matrixFrozenGroups||0,vehicleDetailHidden:perf.vehicleDetailHidden||0,vehicleDetailShown:perf.vehicleDetailShown||0,vehicleLiteShown:perf.vehicleLiteShown||0,vehicleLiteTriangles:perf.vehicleLiteTriangles||0,vehicleLiteBuilds:vehicleLite.builds,vehicleLiteBuildMs:vehicleLite.buildMs,vehicleLiteCacheHits:vehicleLite.cacheHits,lowGpuSplitCells:perf.lowGpuSplitCells||0,lowGpuSplitTriangles:perf.lowGpuSplitTriangles||0,staticMergeCells:perf.staticMergeCells||0,staticMergeMeshes:perf.staticMergeMeshes||0,staticMergeTriangles:perf.staticMergeTriangles||0,zoneRoots:perf.zoneRoots||0,zoneRootObjects:perf.zoneRootObjects||0,zoneSleeping:perf.zoneSleeping||0,zoneSleepObjects:perf.zoneSleepObjects||0,zoneRegisterMs:perf.zoneRegisterMs||0,zoneHouseSleeping:perf.zoneHouseSleeping||0},visual:visualFoundationDiagnostics(),avatar:avatarFoundationDiagnostics(),pwaInstalled:pwaInstalled(),online:navigator.onLine,browser:navigator.userAgent,save:{version:state.version,lastSaved:Number(state.lastSaved||0),database:window.OTTHOS_DB?.name||'',schema:window.OTTHOS_DB?.schema||0},multiplayer:window.OTTHOS_RTDB?.status?.()||{configured:false,connected:false}};
  }
  function ensureTechnicalPanel(){
    if(technicalPanel)return technicalPanel;const style=document.createElement('style');style.id='otthosTechnicalPanelStyle';style.textContent='.otthos-tech-panel{position:fixed;z-index:100000;right:max(8px,env(safe-area-inset-right));top:max(8px,env(safe-area-inset-top));width:min(330px,calc(100vw - 16px));max-height:calc(100vh - 16px);overflow:auto;padding:12px;border:1px solid rgba(116,220,255,.65);border-radius:14px;background:rgba(4,13,25,.94);color:#eaf8ff;font:700 12px/1.45 ui-monospace,SFMono-Regular,Consolas,monospace;box-shadow:0 16px 45px rgba(0,0,0,.45);backdrop-filter:blur(10px)}.otthos-tech-panel[hidden]{display:none!important}.otthos-tech-panel header{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}.otthos-tech-panel h2{font:900 14px/1.2 system-ui,sans-serif;margin:0}.otthos-tech-panel button{border:0;border-radius:8px;background:#dff7ff;color:#082032;padding:5px 9px;font-weight:900}.otthos-tech-panel pre{white-space:pre-wrap;word-break:break-word;margin:0;color:#c9edff}';document.head.appendChild(style);technicalPanel=document.createElement('aside');technicalPanel.className='otthos-tech-panel';technicalPanel.hidden=true;technicalPanel.setAttribute('aria-label','Painel técnico OTTHOS');technicalPanel.innerHTML='<header><h2>OTTHI • diagnóstico V702</h2><button type="button" data-tech-close>Fechar</button></header><pre data-tech-data></pre>';document.body.appendChild(technicalPanel);technicalPanel.querySelector('[data-tech-close]').onclick=()=>toggleTechnicalPanel(false);return technicalPanel;
  }
  function refreshTechnicalPanel(){if(!technicalPanelVisible)return;const panel=ensureTechnicalPanel(),d=runtimeDiagnostics(),mp=typeof multiplayerV2Diagnostics==='function'?multiplayerV2Diagnostics():null;panel.querySelector('[data-tech-data]').textContent=[`FPS: ${d.fps} • frame: ${d.frameMs} ms`,`Draw calls: ${d.drawCalls} • triângulos: ${d.triangles}`,`Geometrias: ${d.geometries} • texturas: ${d.textures}`,`Materiais cache: ${d.visual.materials.immutable} • acertos: ${d.visual.materials.hits}`,`LOD: ${d.visual.lod.registered} • perto: ${d.visual.lod.near} • longe: ${d.visual.lod.far}`,`Contornos: ${d.visual.outlines.visible} visíveis • ${d.visual.outlines.hidden} distantes`,`NPCs: ${d.npcs} • veículos ativos: ${d.vehicles}`,`IA: ${d.aiTicks} ticks • trânsito: ${d.trafficTicks} ticks`,`Culling: ${d.culling.enabled} ativo • ${d.culling.bypassed} protegido • superfícies ${d.culling.criticalVisible}/${d.culling.criticalHidden} • dinâmicos ${d.culling.dynamicVisible}/${d.culling.dynamicHidden} • estáticos ${d.culling.staticRegistered} reg/${d.culling.staticCulled} ocultos • tráfego ${d.culling.trafficVisible} vis/${d.culling.trafficHidden} ocultos • GPU low ${d.culling.lowGpuSplitCells} células/${d.culling.lowGpuSplitTriangles} tri divididos • veículo leve ${d.culling.vehicleLiteShown} (${d.culling.vehicleLiteTriangles} tri) • merge cenário ${d.culling.staticMergeCells} células/${d.culling.staticMergeMeshes} meshes • zonas ${d.culling.zoneSleeping}/${d.culling.zoneRoots} dormindo (${d.culling.zoneSleepObjects} objetos)`,`Avatar: schema V${d.avatar.stateVersion} • fallback ${d.avatar.fallbackActive?'ativo':'inativo'}`,`Modo: ${d.mode}${d.modeValid?'':' • CONFLITO '+d.modeConflicts.join(', ')}`,`Qualidade: ${qualityTier()} • DPR: ${renderer?.getPixelRatio?.().toFixed?.(2)||0}`,`Governor: escala ${d.governor.renderScale} • pressão ${d.governor.pressure}% • RAF ${d.governor.rafHz} Hz • sim ${d.governor.simulationHz} Hz`,`PWA instalada: ${d.pwaInstalled?'sim':'não'} • online: ${d.online?'sim':'não'}`,`Save: schema ${d.save.schema||'n/d'} • V${d.save.version}`,`Multiplayer: ${d.multiplayer.connected?'conectado':d.multiplayer.configured?'configurado/offline':'não configurado'}`,mp?`MP Core V2: protocolo ${mp.protocol} • peers ${mp.motionPeers} • buffer ${mp.bufferAvg.toFixed(1)}/${mp.bufferMax}`:'MP Core V2: indisponível',mp?`Rede V2: snapshot ${mp.snapshotMs} ms • jitter ${mp.jitterMs} ms • extrapolações ${mp.extrapolated} • correções ${mp.corrections}`:'',mp?`Autoridade: ${mp.isAuthority?'este aparelho':mp.authority||'aguardando'} • esporte ${mp.sport||'nenhum'} • host ${mp.sportHost||'-'}`:'',mp?`Dados estimados V2: ↑ ${(mp.bytesUp/1024).toFixed(1)} KB • ↓ ${(mp.bytesDown/1024).toFixed(1)} KB • writes ${mp.writes}`:'',`Navegador: ${navigator.userAgent}`].filter(Boolean).join('\n');}
  function toggleTechnicalPanel(force){technicalPanelVisible=typeof force==='boolean'?force:!technicalPanelVisible;const panel=ensureTechnicalPanel();panel.hidden=!technicalPanelVisible;if(technicalPanelVisible)refreshTechnicalPanel();}
  function initTechnicalPanel(){
    window.addEventListener('keydown',event=>{if(event.code==='F3'){event.preventDefault();toggleTechnicalPanel();}});
    document.querySelector('.brand-card')?.addEventListener('pointerup',()=>{technicalPanelTapCount++;clearTimeout(technicalPanelTapTimer);technicalPanelTapTimer=setTimeout(()=>technicalPanelTapCount=0,1400);if(technicalPanelTapCount>=5){technicalPanelTapCount=0;toggleTechnicalPanel();}});
  }
