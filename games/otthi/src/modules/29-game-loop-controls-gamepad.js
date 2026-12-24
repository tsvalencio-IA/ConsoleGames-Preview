/**
 * OTTHI World Edu V643 — módulo-fonte
 * Arquivo: 29-game-loop-controls-gamepad.js
 * Escopo: Loop principal, controles, gamepad e início do jogo
 * Linhas de origem V642: 4305-4377
 *
 * Este arquivo é compilado em app.js por tools/build_project.py.
 * Não deve ser carregado diretamente por index.html.
 */
// @otthi-module-body
  let usageLastTickAt=Date.now(),usageLastSaveAt=Date.now(),sessionLimitHandled=false,worldInitializationReady=false;
  // Read-only preparation timings for physical-device comparisons.
  const otthiBootMetrics={startedAt:performance.now(),lighting:[],views:[],events:[]};
  window.OTTHI_BOOT_METRICS={snapshot:()=>JSON.parse(JSON.stringify(otthiBootMetrics))};
  function updatePlayUsage(){
    const now=Date.now(),elapsed=clamp((now-usageLastTickAt)/1000,0,5);usageLastTickAt=now;
    if(!running||paused||document.hidden)return;
    const usage=state.usage||(state.usage={totalSeconds:0,sessionSeconds:0,sessionStartedAt:0,lastPlayedAt:0,sessionLockedAt:0});
    usage.totalSeconds=Number(usage.totalSeconds||0)+elapsed;
    usage.sessionSeconds=Number(usage.sessionSeconds||0)+elapsed;
    usage.lastPlayedAt=now;
    if(now-usageLastSaveAt>=30000){usageLastSaveAt=now;saveState();}
    const limit=Math.max(0,Number(state.guardian?.sessionLimitMinutes||0))*60;
    if(limit>0&&state.usage.sessionSeconds>=limit&&!sessionLimitHandled){
      sessionLimitHandled=true;state.usage.sessionLockedAt=now;saveState(true);stopGame();
      openModal('Tempo de jogo concluído','<div class="parent-gate"><span>⏰</span><h3>Hora de fazer uma pausa</h3><p>O limite definido na Área dos responsáveis foi alcançado. Um responsável pode alterar esse tempo usando a senha da conta.</p><button class="btn primary xl" data-session-close>Voltar ao menu</button></div>',root=>{
        $('[data-session-close]',root).onclick=closeModal;
      });
    }
  }
  document.addEventListener('visibilitychange',()=>{usageLastTickAt=Date.now();perf.loopAcc=perf.renderAcc=perf.cameraAcc=0;clock?.getDelta();if(typeof familyWorld!=='undefined')familyWorld.lastWall=performance.now();},{passive:true});
  const nextPaint=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve()));
  async function prepareExpandedWorldForRendering(){
    const started=performance.now();
    const prepare=action=>{const wasRunning=running;try{running=true;return action();}finally{running=wasRunning;}};
    showWorldLoading(85,'Preparando bairros, moradores e trânsito...');await nextPaint();
    prepare(()=>updateWorldExpansion());
    // Traffic is normally populated over several playing frames. During the
    // loading screen its already-prepared models can be placed in short batches
    // through the same clear-pose constructor, without advancing simulation.
    const expected=typeof completeTraffic!=='undefined'?Object.keys(window.OTBrazilVehicles?.catalog||{}).length:0;
    for(let i=0;i<expected;i++){
      const before=completeTraffic.created.size;completeTraffic.nextAt=0;prepare(()=>ensureCompleteBrazilTraffic());
      if(completeTraffic.created.size===before)break;
      if(i%4===3)await nextPaint();
    }
    lockStableSceneVisibility();freezeWorldFrustumCulling();updateCamera(1);
    perf.expandedScenePreparation={ms:Math.round(performance.now()-started),npcs:world.npcs.length,trafficModels:typeof completeTraffic!=='undefined'?completeTraffic.created.size:0};
  }
  // Production entry: use the existing world and vehicle constructors, but
  // do not force the entire catalog or speculative camera views into the boot.
  // create(T,key) already prepares a missing vehicle template on first use.
  // Normal expansion keeps filling the same traffic catalog during play.
  async function preparePlayableWorld(){
    const started=performance.now(),wasRunning=running;
    showWorldLoading(85,'Preparando o entorno e os controles...');await nextPaint();
    try{running=true;updateWorldExpansion();}finally{running=wasRunning;}
    // Economy material conversion belongs to loading, not a late playing frame.
    if(typeof applyLowGpuMaterials==='function')applyLowGpuMaterials(true);
    lockStableSceneVisibility();freezeWorldFrustumCulling();updateCamera(1);updateVisualLOD();
    const expanded={ms:Math.round(performance.now()-started),npcs:world.npcs.length,trafficModels:completeTraffic.created.size};
    perf.expandedScenePreparation=expanded;
    otthiBootMetrics.events.push({event:'entry-expansion',...expanded});
    const plan=worldLightingPreparationPlan();
    // The live profile showed shader linking stalls with zero point lights,
    // even after all twelve nearby camera views. Prepare that single real
    // lighting variant while loading owns the screen, not all light buckets.
    // No fleet templates, material substitution or reduced visibility.
    worldLightBudget.preparation={...plan,criticalBuckets:[],mode:'progressive'};
    showWorldLoading(90,'Preparando materiais gráficos...');await nextPaint();
    const shaderStart=performance.now(),programsBefore=renderer.info.programs.length;
    precompileWorldLighting({pointLights:0,includeVehicleTemplates:false});
    markLightingBucketPrepared(0);
    const shaderWarmup={bucket:0,ms:Math.round(performance.now()-shaderStart),programsBefore,programsAfter:renderer.info.programs.length};
    otthiBootMetrics.events.push({event:'entry-shader-warmup',...shaderWarmup});
    // Upload nearby geometry, textures and shaders before enabling movement.
    // Reuse the existing adaptive 12-view path rather than compiling hidden interiors.
    const gpuWarmup=await warmWorldCameraViews();
    showWorldLoading(99,'Renderizando a primeira imagem...');await nextPaint();
    const first=performance.now(),restoreHome=prepareHomeRender(),restoreLights=prepareWorldPointLights(camera);
    try{renderer.render(scene,camera);}finally{restoreLights?.();restoreHome?.();}
    const firstMs=Math.round(performance.now()-first);
    otthiBootMetrics.events.push({event:'first-world-frame',ms:firstMs,sinceBootMs:Math.round(performance.now()-otthiBootMetrics.startedAt)});
    perf.scenePreparation={mode:'progressive',ms:Math.round(performance.now()-started),programs:renderer.info.programs.length,lightingVariants:1,pointLightBuckets:plan.pointLightBuckets,criticalLightBuckets:[],expanded,gpuWarmup,shaderWarmup};
    perf.vehiclePreparation={mode:'on-demand',models:Object.keys(window.OTBrazilVehicles?.catalog||{}).length,ms:0};
    otthiBootMetrics.events.push({event:'entry-ready',mode:'progressive',ms:perf.scenePreparation.ms});
  }
  async function prepareWorldFirstFrame(){
    await prepareExpandedWorldForRendering();
    showWorldLoading(86,'Preparando os ângulos da câmera...');await nextPaint();
    const start=performance.now();updateCamera(1);
    const plan=worldLightingPreparationPlan(),scan=scanWorldCameraLightCounts();
    // Explicit reversible comparison switch. Fast is used only in this isolated preview.
    const forceFull=new URLSearchParams(location.search).get('cameraFull')==='1';
    const critical=forceFull?plan.pointLightBuckets:criticalWorldLightingBuckets(plan,scan);
    const preparationStart=performance.now();let lightingVariants=0;
    for(const[countIndex,count]of critical.entries()){
      showWorldLoading(86+Math.round(countIndex/Math.max(1,critical.length)*9),`Preparando câmera · ${countIndex+1}/${critical.length}`);await nextPaint();
      const started=performance.now(),programs=renderer.info.programs.length;
      const prepared=precompileWorldLighting({pointLights:count,includeVehicleTemplates:countIndex===0});
      if(countIndex===0)perf.vehicleShaderTemplates=prepared.templates;
      lightingVariants++;
      markLightingBucketPrepared(count);
      otthiBootMetrics.lighting.push({index:countIndex+1,total:critical.length,lights:count,ms:Math.round(performance.now()-started),templates:prepared.templates,...prepared.timings,programs:renderer.info.programs.length-programs});
    }
    const lightingMs=Math.round(performance.now()-preparationStart);
    worldLightBudget.preparation={...plan,criticalBuckets:[...critical],scan,ms:lightingMs,mode:forceFull?'full':'fast-preview'};
    otthiBootMetrics.events.push({event:'camera-precompile',ms:lightingMs,total:critical.length,possible:plan.pointLightBuckets.length});
    const gpuWarmup=await warmWorldCameraViews();
    const firstFrameStart=performance.now(),restoreHome=prepareHomeRender(),restoreLights=prepareWorldPointLights(camera);
    try{renderer.render(scene,camera);}finally{restoreLights?.();restoreHome?.();}
    otthiBootMetrics.events.push({event:'first-world-frame',ms:Math.round(performance.now()-firstFrameStart),sinceBootMs:Math.round(performance.now()-otthiBootMetrics.startedAt)});
    perf.scenePreparation={ms:Math.round(performance.now()-start),programs:renderer.info.programs.length,lightingVariants,pointLightBuckets:[...plan.pointLightBuckets],criticalLightBuckets:[...critical],expanded:perf.expandedScenePreparation,gpuWarmup};
  }
  // Count lights in all twelve startup views without drawing a pixel or
  // mutating the scene. Used to choose an initial shader subset only.
  function scanWorldCameraLightCounts(){
    const saved={yaw:cameraYaw,pitch:cameraPitch,zoom:cameraZoom,position:camera.position.clone(),quaternion:camera.quaternion.clone(),fov:camera.fov},samples=[];let maxActive=0;
    try{
      for(const pitch of[-.55,.28,1.35])for(const yaw of[0,Math.PI/2,Math.PI,Math.PI*1.5]){
        cameraYaw=yaw;cameraPitch=pitch;cameraZoom=saved.zoom;updateCamera(1);
        const active=countWorldPointLightsForView(camera);
        samples.push({pitch,yaw,active});maxActive=Math.max(active,maxActive);
      }
    }finally{
      cameraYaw=saved.yaw;cameraPitch=saved.pitch;cameraZoom=saved.zoom;
      camera.position.copy(saved.position);camera.quaternion.copy(saved.quaternion);camera.fov=saved.fov;
      camera.updateProjectionMatrix();camera.updateMatrixWorld(true);updateVisualLOD();
    }
    return{maxActive,samples};
  }
  function criticalWorldLightingBuckets(plan,scan){
    // Higher buckets remain available on demand; no light or object is capped.
    const limit=Math.max(64,lightingBucketFor(scan.maxActive+16));
    const critical=plan.pointLightBuckets.filter(x=>x<=limit);
    return critical.length?critical:[0];
  }
  function warmDeferredWorldLighting(){
    if(!running||!paused||!pauseMenuOpen)return null;
    const plan=worldLightBudget.preparation;
    if(plan?.mode==='progressive')return null;
    const pending=plan?.pointLightBuckets?.find(count=>!worldLightBudget.preparedBuckets.has(count));
    if(pending===undefined)return null;
    const started=performance.now();
    try{precompileWorldLighting({pointLights:pending,includeVehicleTemplates:false});markLightingBucketPrepared(pending);}
    catch(error){console.warn('[OTTHI CAMERA] Falha preparando variante adiada:',error);return null;}
    const result={event:'deferred-lighting',lights:pending,ms:Math.round(performance.now()-started)};
    otthiBootMetrics.events.push(result);return result;
  }
  async function warmWorldCameraViews(){
    // compile() does not necessarily upload geometry/textures or finish driver
    // pipelines. Paint the actual nearby views while loading owns the screen.
    // A tiny viewport keeps pixel work small; the context/framebuffer, objects,
    // lights and materials are the same ones the first playable frame uses.
    const started=performance.now(),saved={yaw:cameraYaw,pitch:cameraPitch,zoom:cameraZoom,position:camera.position.clone(),quaternion:camera.quaternion.clone(),fov:camera.fov},viewport=renderer.getViewport(new THREE.Vector4()),scissor=renderer.getScissor(new THREE.Vector4()),scissorTest=renderer.getScissorTest(),before={...renderer.info.memory,programs:renderer.info.programs.length};
    const views=[];for(const pitch of[-.55,.28,1.35])for(const yaw of[0,Math.PI/2,Math.PI,Math.PI*1.5])views.push({pitch,yaw});
    // Preserve all 12 angles, but compile the player's ACTUAL entry view first.
    // The adaptive stop must not waste the fast path on a far-away pitch.
    const yawDistance=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
    const priority=view=>Math.abs(view.pitch-saved.pitch)*4+yawDistance(view.yaw,saved.yaw);
    views.sort((a,b)=>priority(a)-priority(b));
    // The same complete 12-view grid remains available for diagnostics.
    // Adaptive preheat can stop only after sampling at least seven views.
    const fullWarmup=new URLSearchParams(location.search).get('cameraFull')==='1';
    let quietViews=0,skippedViews=0;
    const gl=renderer.getContext();
    try{
      renderer.setScissorTest(false);
      for(const[index,view]of views.entries()){
        showWorldLoading(96+Math.floor(index/views.length*3),`Preparando imagens · ${index+1}/${views.length}`);await nextPaint();
        cameraYaw=view.yaw;cameraPitch=view.pitch;cameraZoom=saved.zoom;updateCamera(1);updateVisualLOD();
        renderer.setViewport(0,0,2,2);
        const restoreHome=prepareHomeRender(),restoreLights=prepareWorldPointLights(camera);
        const viewStart=performance.now(),memoryBefore={...renderer.info.memory},programsBefore=renderer.info.programs.length;
        try{renderer.render(scene,camera);if((index+1)%4===0||index===views.length-1)gl.finish();}finally{restoreLights?.();restoreHome?.();}
        const added={programs:renderer.info.programs.length-programsBefore,geometries:renderer.info.memory.geometries-memoryBefore.geometries,textures:renderer.info.memory.textures-memoryBefore.textures};
        otthiBootMetrics.views.push({view:index+1,total:views.length,ms:Math.round(performance.now()-viewStart),...added});
        quietViews=(added.programs===0&&added.geometries===0&&added.textures===0)?quietViews+1:0;
        // Avoid assuming the remaining directions are redundant before 7 views;
        // this deliberately follows the measured Manus baseline (12 -> 7)
        // while allowing comparison against the original via ?cameraFull=1.
        if(!fullWarmup&&index>=6&&quietViews>=3){
          gl.finish();skippedViews=views.length-index-1;
          showWorldLoading(99,'Finalizando imagens e controles...');await nextPaint();break;
        }
      }
    }finally{
      cameraYaw=saved.yaw;cameraPitch=saved.pitch;cameraZoom=saved.zoom;camera.position.copy(saved.position);camera.quaternion.copy(saved.quaternion);camera.fov=saved.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);updateVisualLOD();lockStableSceneVisibility();
      renderer.setViewport(viewport);renderer.setScissor(scissor);renderer.setScissorTest(scissorTest);
    }
    otthiBootMetrics.events.push({event:'camera-views',preparedViews:views.length-skippedViews,skippedViews,fullWarmup});
    return{views:views.length,preparedViews:views.length-skippedViews,skippedViews,ms:Math.round(performance.now()-started),before,after:{...renderer.info.memory,programs:renderer.info.programs.length}};
  }
  async function prepareVehicleTemplates(){
    const fleet=window.OTBrazilVehicles;if(!fleet?.prepare||perf.vehicleTemplatesReady)return;
    const keys=Object.keys(fleet.catalog),start=performance.now();
    // Imported assets keep their original loader and failure/retry behaviour.
    // A slow download must not indefinitely block entry into an offline world.
    const imported=keys.filter(key=>window.OTBrazilImports?.requires(key));let timer;
    if(imported.length)await Promise.race([Promise.all(imported.map(key=>requestBrazilModel(key))).finally(()=>clearTimeout(timer)),new Promise(resolve=>{timer=setTimeout(resolve,4000);})]);
    const geometryStart=performance.now(),assetMs=Math.round(geometryStart-start);
    let prepared=0;
    for(const key of keys){
      // Keep every vehicle; update the loading progress once every four models.
      if(prepared%4===0){showWorldLoading(50+Math.floor(prepared/Math.max(1,keys.length)*34),'Preparando veículos · '+(prepared+1)+' a '+Math.min(keys.length,prepared+4)+' de '+keys.length);await nextPaint();}
      if(!window.OTBrazilImports?.requires(key)||window.OTBrazilImports.ready(key))fleet.prepare(THREE,key);
      prepared++;
    }
    const geometryMs=Math.round(performance.now()-geometryStart);
    await prepareWorldFirstFrame();
    perf.vehicleTemplatesReady=true;perf.vehiclePreparation={models:keys.length,assetMs,geometryMs,ms:Math.round(performance.now()-start)};
  }
  function showWorldLoading(progress,label){
    const value=clamp(Math.round(Number(progress)||0),0,100);
    const loading=els.modalBody?.querySelector('[data-world-loading]');
    if(loading&&!els.modal.hidden&&els.modalTitle.textContent==='Preparando o mundo'){
      loading.querySelector('h3').textContent=label;
      const bar=loading.querySelector('[role="progressbar"]');
      bar.setAttribute('aria-valuenow',String(value));
      bar.firstElementChild.style.width=value+'%';
      loading.querySelector('small').textContent=value+'%';
    }else{
      openModal('Preparando o mundo',`<div class="parent-gate" data-world-loading><span>🌎</span><h3>${escapeHtml(label)}</h3><p>Seu progresso já está protegido neste aparelho.</p><div class="mission-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${value}"><i style="width:${value}%"></i></div><small>${value}%</small></div>`);
    }
    if(els.modalClose)els.modalClose.hidden=true;
  }
  function showWorldLoadFailure(error,resetPosition){
    console.error('[OTTHI START] Falha ao preparar o mundo:',error);
    running=false;showScreen('lobby');if(els.modalClose)els.modalClose.hidden=false;
    openModal('Não foi possível abrir o mundo',`<div class="parent-gate"><span>🛠️</span><h3>O progresso não foi apagado</h3><p>${escapeHtml(error?.message||'Falha ao carregar o ambiente 3D. Verifique a conexão e tente novamente.')}</p><button class="btn primary xl" data-retry-world>Recarregar e tentar novamente</button><button class="btn" data-close-world-error>Ficar no menu</button></div>`,root=>{
      $('[data-retry-world]',root).onclick=async()=>{await persistBeforeOtthiReload();location.reload();};
      $('[data-close-world-error]',root).onclick=closeModal;
    });
  }
  function targetRenderFrameRate(){
    if(paused)return 5;
    if(typeof otGames!=='undefined'&&otGames.active&&otGames.handSession){
      const now=performance.now();if(otGames.handSession.lastInferenceMs>180)otGames.cameraLowBudgetUntil=now+3000;
      if(now<(otGames.cameraLowBudgetUntil||0))return 15;
    }
    if(perf.mobile&&requestedQuality()==='auto')return 30;
    return perf.mobile?(qualityTier()==='low'?30:qualityTier()==='balanced'?45:60):60;
  }
  function targetSimulationFrameRate(){
    if(paused)return 15;
    // Sob pressão no celular, simular a 30 Hz libera metade da CPU do loop.
    // Passos de 1/30 já fazem parte do envelope atual do catch-up.
    if(perf.mobile&&(qualityTier()==='low'||perf.fps<24))return 30;
    return 60;
  }
  function advanceWorldFrameSimulation(elapsed){
    // Slow rendered frames must not turn a real minute into a few seconds of
    // driving. Keep normal60Hz steps; under pressure recover at most .6s with
    // bounded steps no larger than the existing30Hz physics interval.
    const pressured=perf.mobile&&(qualityTier()==='low'||perf.fps<24);
    const time=Number.isFinite(elapsed)?Math.max(0,elapsed):0,interval=Math.max(1/targetSimulationFrameRate(),Math.min(1/30,time/18)),available=Number(perf.loopAcc||0)+time;
    const backlogCap=pressured?.35:.6;
    perf.loopAcc=Math.min(backlogCap,available);perf.catchUpDroppedSeconds=Number(perf.catchUpDroppedSeconds||0)+Math.max(0,available-backlogCap);
    // Limit catch-up CPU work, not the physical timestep. Retain the remaining
    // accumulator for later frames, subject to the existing .6s safety cap.
    const now=()=>globalThis.performance?.now?.()??0,workStarted=now();
    perf.frameBuckets=new Set();let steps=0;const maxSteps=pressured?10:18,workBudgetMs=pressured?6:12;while(running&&perf.loopAcc+1e-9>=interval&&steps<maxSteps){
      perf.loopAcc=Math.max(0,perf.loopAcc-interval);stepWorldSimulation(interval);steps++;
      if(now()-workStarted>=workBudgetMs){perf.catchUpBudgetHits=Number(perf.catchUpBudgetHits||0)+1;break;}
    }
    perf.catchUpStepsMax=Math.max(Number(perf.catchUpStepsMax||0),steps);return steps;
  }
  function sampleRafCadence(rawDt){
    perf.rafSampleAcc+=rawDt;perf.rafFrames++;if(perf.rafSampleAcc>=1.5){perf.rafHz=perf.rafFrames/Math.max(.001,perf.rafSampleAcc);perf.rafSampleAcc=0;perf.rafFrames=0;}
  }
  function stepWorldSimulation(dt){
    beginWorldQueryFrame();try{
    perf.simulationFrames=Number(perf.simulationFrames||0)+1;
    updatePlayUsage();
    if(typeof inRioMap==='function'&&inRioMap()){rioMapStep(dt);return;}
    if(paused&&typeof familyWorld!=='undefined')familyWorld.lastWall=performance.now();
    if(paused&&typeof updateCivilPaused==='function')updateCivilPaused(dt);
    if(!paused){
      const tier=qualityTier();pollGamepad();
      // Movimento e câmera permanecem em todo quadro; sistemas pesados usam orçamento próprio.
      const compact=typeof rioCompactWorld==='function'&&rioCompactWorld();
      const before=compact?{x:player.x,z:player.z}:player;
      if(typeof otGames!=='undefined'&&otGames.active)updateOtGames(dt);else updatePlayer(dt);
      if(compact)updateCompactRio(dt,before);
      if(!perf.frameBuckets?.has('mp')){perf.frameBuckets?.add('mp');if(typeof updateMultiplayerNetworkV2==='function')updateMultiplayerNetworkV2(dt);if(typeof updateMultiplayerRenderV2==='function')updateMultiplayerRenderV2(dt);}perf.cameraAcc=Number(perf.cameraAcc||0)+dt;if(typeof updateOtthiWorldEnvironment==='function')updateOtthiWorldEnvironment(dt);if(typeof updateWorldCampaign==='function')updateWorldCampaign(dt);if(typeof updateWorldVenues==='function')updateWorldVenues();perf.expansionAcc=Number(perf.expansionAcc||0)+dt;const expansionRate=soloLight?1/2:tier==='low'?1/10:1/30;if(perf.expansionAcc>=expansionRate&&!(perf.frameBuckets?.has('expansion'))){perf.frameBuckets?.add('expansion');const accumulated=perf.expansionAcc;perf.expansionAcc%=expansionRate;perf.expansionStep=accumulated-perf.expansionAcc;try{if(typeof updateWorldExpansion==='function')updateWorldExpansion();}finally{perf.expansionStep=0;}}if(!soloLight&&typeof updateTrafficVehicleTaking==='function')updateTrafficVehicleTaking();if(typeof updateWorldHeroAdventure==='function')updateWorldHeroAdventure(dt);
      if(typeof updateFamilyCarry==='function')updateFamilyCarry();
      if(buildMode)updateBuildPreview();
      if(fishingSession||fishingVisual?.active)updateFishingVisual(dt);
      if(player.vehicle||player.boating||engineAudio)updateVehicleFX(dt);
      if(typeof updateWorkshopMechanicActions==='function')updateWorkshopMechanicActions(dt);if(!soloLight&&typeof updateSharedWorldReplica==='function')updateSharedWorldReplica(dt);
      if(typeof fxParticles!=='undefined'&&fxParticles.length)updateFX(dt);
      if(world.fireballs?.length)updateFireballs(dt);
      if(activeRace)updateRace(dt);if(!soloLight&&typeof updateCoopVisuals==='function')updateCoopVisuals(dt);if(typeof updateWorldSportsV704==='function')updateWorldSportsV704(dt);if(typeof updateOttoviasHighway==='function')updateOttoviasHighway(dt);

      perf.uiAcc+=dt;const uiRate=tier==='high'?1/20:tier==='balanced'?1/12:1/5;
      if(perf.uiAcc>=uiRate&&!(perf.frameBuckets?.has('ui'))){perf.frameBuckets?.add('ui');const step=perf.uiAcc;perf.uiAcc=0;updateCareerMissions();if(typeof updateCoopMissions==='function')updateCoopMissions(step);updateNeeds(step);updateNavigation(step);}

      perf.trafficAcc+=dt;const trafficRate=tier==='high'?1/24:tier==='balanced'?1/15:1/6;
      if(!soloLight&&perf.trafficAcc>=trafficRate&&!(perf.frameBuckets?.has('traffic'))){perf.frameBuckets?.add('traffic');const trafficStep=Math.min(tier==='low'?.18:.1,perf.trafficAcc);perf.trafficAcc=Math.max(0,perf.trafficAcc-trafficStep);if(typeof sharedWorldIsAuthority!=='function'||sharedWorldIsAuthority()){const trafficBefore=captureTrafficPositions();updateTransitWorld(trafficStep);perf.trafficTicks++;updatePoliceSystem(trafficStep);updateFireService(trafficStep);resolveTrafficOverlaps(trafficBefore);updateTrafficIncidents(trafficStep);}}

      perf.aiAcc+=dt;const aiRate=tier==='high'?1/20:tier==='balanced'?1/14:1/6;
      if(perf.aiAcc>=aiRate&&!(perf.frameBuckets?.has('ai'))){perf.frameBuckets?.add('ai');const step=Math.min(tier==='low'?.18:.11,perf.aiAcc);perf.aiAcc=Math.max(0,perf.aiAcc-step);if(!soloLight&&(typeof sharedWorldIsAuthority!=='function'||sharedWorldIsAuthority())){updateNPCs(step);perf.aiTicks++;updateNpcSociety(step);}if(!soloLight&&!(typeof otGames!=='undefined'&&otGames.active))updateEnemies(step);updateMultiplayer(step);updateLifeActivities(step);if(!(typeof otGames!=='undefined'&&otGames.active))updateAdventure(step);}

      perf.lodAcc+=dt;const lodRate=soloLight?1:tier==='high'?1/10:tier==='balanced'?1/6:1/2.5;
      if(perf.lodAcc>=lodRate&&!(perf.frameBuckets?.has('lod'))){perf.frameBuckets?.add('lod');const step=perf.lodAcc;perf.lodAcc=0;updateVisualLOD(step);}
      perf.cloudAcc+=dt;const cloudRate=soloLight?2:tier==='high'?1/12:tier==='balanced'?1/8:1/2;if(perf.cloudAcc>=cloudRate&&!(perf.frameBuckets?.has('cloud'))){perf.frameBuckets?.add('cloud');const step=perf.cloudAcc;perf.cloudAcc=0;updateClouds(step);}
      perf.modeAuditAcc+=dt;if(perf.modeAuditAcc>=.75){perf.modeAuditAcc=0;ensureViewportCoherence();auditPlayerMode('loop');}
      perf.panelAcc+=dt;if(perf.panelAcc>=1){perf.panelAcc=0;refreshTechnicalPanel();}
    }
    }finally{endWorldQueryFrame();}
  }
  function gameLoop(){
    if(!running)return;raf=requestAnimationFrame(gameLoop);
    beginWorldQueryFrame();try{
    const elapsed=Math.max(0,clock.getDelta());
    // Consume the clock while hidden, but neither simulate nor draw a covered
    // world. Visibility changes discard background time rather than replay it.
    if(document.hidden){perf.loopAcc=perf.renderAcc=perf.cameraAcc=0;return;}
    // A full-screen activity owns the GPU and input clock until the player exits.
    // Keeping the covered 3D city rendering competes with ping pong and rhythm.
    if((typeof worldVenues!=='undefined'&&worldVenues.session)||(typeof otGames!=='undefined'&&otGames.active&&otGames.state==='HAND_CALIBRATION')){perf.loopAcc=perf.renderAcc=perf.cameraAcc=0;return;}
    sampleRafCadence(Math.min(1,elapsed));samplePerformance(elapsed);
    // Fixed physics steps catch up with real time when a rendered frame is slow.
    // The cap prevents a long background pause from replaying minutes of input.
    advanceWorldFrameSimulation(elapsed);
    if(!running)return;
    if(otGames.active&&otGames.handSession?.busy&&performance.now()-Number(otGames.handSession.frameSent||0)<700)return;
    const renderInterval=1/targetRenderFrameRate();perf.renderAcc+=elapsed;if(perf.renderAcc+1e-9<renderInterval)return;perf.renderAcc=Math.max(0,perf.renderAcc-renderInterval)%renderInterval;perf.renderedFrames++;
    // Resizing clears WebGL. Commit it in the same task as the replacement
    // frame, and never clear the canvas merely for an unchanged viewport.
    applyPendingRenderBuffer();
    const renderW=Math.max(1,perf.lastRenderW||els.stage?.clientWidth||innerWidth),renderH=Math.max(1,perf.lastRenderH||els.stage?.clientHeight||innerHeight);renderer.setScissorTest(false);renderer.setViewport(0,0,renderW,renderH);renderer.autoClear=true;
    // The optional family portrait frames the four actors without the local
    // avatar covering their faces; restore visibility immediately after drawing.
    if(!paused&&!(typeof inRioMap==='function'&&inRioMap())&&typeof updateFamilyAdventure==='function')updateFamilyAdventure(Math.min(.1,elapsed));
    updateFamilyPlayableVisuals();
    if(!paused){updateCamera(Math.min(.15,Number(perf.cameraAcc||elapsed)));perf.cameraAcc=0;}
    if(otGames.active&&otGames.hudDirty){otGames.hudDirty=false;otGamesUpdateHUD();}
    const portrait=!(typeof otGames!=='undefined'&&otGames.active)&&window.OTTHI_FAMILY?.cameraFrame?.(),localVisible=playerGroup.visible;
    document.body.classList.toggle('family-portrait',!!portrait);if(portrait)playerGroup.visible=false;
    if(otGames.active){const navVisible=!!state.waypoint&&!(otGames.armed&&otGames.mode==='ground');if(world.routeGuide)world.routeGuide.visible=navVisible;if(world.waypointMarker)world.waypointMarker.visible=navVisible;}
    if(world.skyDome)world.skyDome.position.copy(camera.position);
    const drawStart=performance.now(),programsBefore=renderer.info.programs.length;
    const restoreHome=prepareHomeRender(),restoreLights=prepareWorldPointLights(camera);try{renderer.render(scene,camera);if(typeof rioCaptureLandmarkFrame==='function')rioCaptureLandmarkFrame(renderer.domElement);if(typeof rioFottoCaptureFrame==='function')rioFottoCaptureFrame();}finally{restoreLights?.();restoreHome?.();playerGroup.visible=localVisible;}
    const renderMs=performance.now()-drawStart,addedPrograms=renderer.info.programs.length-programsBefore;
    const lastView=perf.lastMeasuredView,view=camera.quaternion;
    const turning=!!lastView&&Math.abs(lastView.x*view.x+lastView.y*view.y+lastView.z*view.z+lastView.w*view.w)<.99995;
    if(!perf.lastMeasuredView)perf.lastMeasuredView=view.clone();else perf.lastMeasuredView.copy(view);
    const metrics=perf.renderCost??={samples:0,slowFrames:0,slowTurningFrames:0,maxMs:0,maxTurningMs:0,newPrograms:0};
    metrics.samples++;metrics.lastMs=Math.round(renderMs*10)/10;metrics.maxMs=Math.max(metrics.maxMs,metrics.lastMs);metrics.newPrograms+=Math.max(0,addedPrograms);
    if(renderMs>50)metrics.slowFrames++;
    if(turning){metrics.maxTurningMs=Math.max(metrics.maxTurningMs,metrics.lastMs);if(renderMs>50)metrics.slowTurningFrames++;}
    }finally{endWorldQueryFrame();}
  }

  function setupControls(){
    if(inRioMap()||rioCompactWorld())rioBindBuildingPointer();
    const resetJoy=(cancelled=false)=>{const hadJoy=input.joyId!==null&&input.joyId!==undefined;input.joyId=null;input.joyX=0;input.joyZ=0;els.joystickKnob.style.transform='translate(-50%,-50%)';if(hadJoy){if(cancelled)cancelFootMovement();else releaseFootMovement();}};
    window.addEventListener('blur',()=>{input.keys.clear();cancelFootMovement();});
    els.joystick.addEventListener('pointerdown',e=>{e.preventDefault();if(input.joyId!==null&&input.joyId!==undefined)return;input.joyId=e.pointerId;safePointerCapture(els.joystick,e.pointerId);updateJoy(e);});
    els.joystick.addEventListener('pointermove',e=>{if(e.pointerId===input.joyId)updateJoy(e);});
    els.joystick.addEventListener('pointerup',e=>{if(e.pointerId===input.joyId)resetJoy(false);});
    els.joystick.addEventListener('pointercancel',e=>{if(e.pointerId===input.joyId)resetJoy(true);});
    els.joystick.addEventListener('lostpointercapture',e=>{if(e.pointerId===input.joyId)resetJoy(false);});
    function updateJoy(e){const r=els.joystick.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,max=r.width*.32;let dx=e.clientX-cx,dy=e.clientY-cy;const mag=Math.hypot(dx,dy);if(mag>max){dx=dx/mag*max;dy=dy/mag*max;}input.joyX=dx/max;input.joyZ=-dy/max;captureFootMovement(input.joyX,input.joyZ);els.joystickKnob.style.transform=`translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px))`;}
    const press=(el,fn)=>el?.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();fn();},{passive:false});
    press(els.actionBtn,doAction);press(els.vehicleActionBtn,doVehicleContextAction);
    const setTouchSprint=active=>{input.touchSprint=!!active;updateRunUI();};
    const setAccelerate=active=>{if(typeof handleActiveSportRunControlV705==='function'&&handleActiveSportRunControlV705(active))return;if(mobilityDriverActive()){input.mobilityAccelerate=!!active;input.mobilityControlSource=active?'accelerator':'';if(active)input.mobilityBrake=false;updateMobilityControlLabels();}else setTouchSprint(active);};
    const setBrake=active=>{if(typeof handleActiveSportJumpControlV705==='function'&&handleActiveSportJumpControlV705(active))return;if(mobilityDriverActive()){input.mobilityBrake=!!active;input.mobilityControlSource=active?'brake':'';if(active)input.mobilityAccelerate=false;updateMobilityControlLabels();}else if(active)requestJump();};
    const holdTouch=(element,set)=>{const ids=new Set();element?.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();const first=!ids.size;ids.add(e.pointerId);safePointerCapture(element,e.pointerId);if(first)set(true);},{passive:false});for(const type of ['pointerup','pointercancel','lostpointercapture'])element?.addEventListener(type,e=>{if(!ids.delete(e.pointerId)||ids.size)return;set(false);});window.addEventListener('blur',()=>{ids.clear();set(false);});return ids;};
    let acceleratorFingers,brakeFingers;acceleratorFingers=holdTouch(els.runBtn,active=>setAccelerate(active&&!(mobilityDriverActive()&&brakeFingers?.size)));brakeFingers=holdTouch(els.jumpBtn,active=>{setBrake(active);if(!active&&acceleratorFingers.size)setAccelerate(true);});
    const adjustCamera=delta=>{cameraZoom=clamp(cameraZoom+delta,-4.5,9);state.settings.cameraZoom=+cameraZoom.toFixed(2);saveState();};
    press(els.cameraNearBtn,()=>adjustCamera(-1.6));press(els.cameraFarBtn,()=>adjustCamera(1.6));press(els.cameraResetBtn,()=>{cameraZoom=0;cameraPitch=.28;cameraYaw=currentHouse?0:player.facing;state.settings.cameraZoom=0;state.settings.cameraPitch=.28;saveState();toast('Câmera centralizada.','good',900);});
    els.miniNav?.addEventListener('click',openMap);press(els.specialBtn,firePower);press(els.crouchBtn,()=>toggleCrouch());press(els.miniBtn,()=>setScaleMode('mini'));press(els.normalBtn,()=>setScaleMode('normal'));press(els.giantBtn,()=>setScaleMode('giant'));press(els.spinBtn,spinPlayer);
    [els.quickBar,els.inventoryBtn,els.buildBtn,els.mapBtn,els.gameSettingsBtn].forEach(el=>el?.addEventListener('pointerdown',e=>e.stopPropagation()));
    window.addEventListener('keydown',e=>{input.keys.add(e.code);if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))captureFootMovement((input.keys.has('KeyD')||input.keys.has('ArrowRight')?1:0)-(input.keys.has('KeyA')||input.keys.has('ArrowLeft')?1:0),(input.keys.has('KeyW')||input.keys.has('ArrowUp')?1:0)-(input.keys.has('KeyS')||input.keys.has('ArrowDown')?1:0));if(e.code==='Space'&&e.repeat)return;if(['Space','KeyE','KeyF','KeyC','Digit1','Digit2','Digit3','KeyR','KeyQ','ShiftLeft','ShiftRight'].includes(e.code))e.preventDefault();if(mobilityDriverActive()&&e.code==='ShiftLeft'){input.mobilityAccelerate=true;input.mobilityBrake=false;}if(mobilityDriverActive()&&e.code==='Space'){input.mobilityBrake=true;input.mobilityAccelerate=false;}updateRunUI();updateMobilityControlLabels();if(e.code==='Space'&&!mobilityDriverActive())requestJump();if(e.code==='KeyE')doAction();if(e.code==='KeyF')firePower();if(e.code==='KeyC')toggleCrouch();if(e.code==='Digit1')setScaleMode('mini');if(e.code==='Digit2')setScaleMode('normal');if(e.code==='Digit3')setScaleMode('giant');if(e.code==='KeyR')spinPlayer();if(e.code==='KeyQ'&&buildMode)rotateBuildPreview();if(e.code==='Escape'){e.preventDefault();if(!running)return;if(buildMode){endBuildMode('cancelled');return;}if(pauseMenuOpen)closeModal();else if(!els.modal.hidden)closeModal();else openPauseMenu();}});window.addEventListener('keyup',e=>{input.keys.delete(e.code);if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)&&![...input.keys].some(k=>['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(k)))releaseFootMovement();if(e.code==='ShiftLeft'||e.code==='ShiftRight')input.mobilityAccelerate=false;if(e.code==='Space')input.mobilityBrake=false;updateRunUI();updateMobilityControlLabels();});
    els.stage.addEventListener('pointerdown',e=>{if(e.target!==renderer?.domElement||input.cameraDrag)return;input.cameraDrag={id:e.pointerId,x:e.clientX,y:e.clientY};safePointerCapture(els.stage,e.pointerId);});
    els.stage.addEventListener('pointermove',e=>{const d=input.cameraDrag;if(!d||d.id!==e.pointerId)return;const dx=e.clientX-d.x,dy=e.clientY-d.y;cameraYaw-=dx*.006;cameraPitch=clamp(cameraPitch+dy*.0042,-.55,1.35);state.settings.cameraPitch=+cameraPitch.toFixed(3);d.x=e.clientX;d.y=e.clientY;});
    const endDrag=e=>{if(input.cameraDrag?.id===e.pointerId)input.cameraDrag=null;};els.stage.addEventListener('pointerup',endDrag);els.stage.addEventListener('pointercancel',endDrag);
    els.stage.addEventListener('wheel',e=>{if(!running||!els.modal.hidden)return;e.preventDefault();cameraZoom=clamp(cameraZoom+Math.sign(e.deltaY)*.9,-4.5,9);state.settings.cameraZoom=+cameraZoom.toFixed(2);},{passive:false});
  }
  let gamepadJump=false,gamepadAction=false,gamepadPower=false,gamepadCrouch=false,gamepadSize=false;
  let gamepadSeen=false,gamepadPollAt=0;
  function pollGamepad(){
    // Sem gamepad, checar 2x/s basta; com gamepad, todo passo como antes.
    if(!gamepadSeen){const nowMs=performance.now();if(nowMs-gamepadPollAt<500)return;gamepadPollAt=nowMs;}
    const gp=[...(navigator.getGamepads?.()||[])].find(Boolean);gamepadSeen=!!gp;
    if(!gp){input.gamepadX=0;input.gamepadZ=0;input.gamepadActive=false;input.gamepadSprint=false;updateRunUI();return;}
    const ax=gp.axes[0]||0,az=-(gp.axes[1]||0);
    input.gamepadActive=Math.hypot(ax,az)>.16;input.gamepadX=input.gamepadActive?ax:0;input.gamepadZ=input.gamepadActive?az:0;input.gamepadSprint=!!gp.buttons[10]?.pressed;if(mobilityDriverActive()){input.mobilityAccelerate=gp.buttons[7]?.value>.18;input.mobilityBrake=gp.buttons[6]?.value>.18;}updateRunUI();updateMobilityControlLabels();
    const jump=!!gp.buttons[0]?.pressed,action=!!gp.buttons[2]?.pressed,power=!!gp.buttons[1]?.pressed,crouch=!!gp.buttons[4]?.pressed,size=!!gp.buttons[5]?.pressed;
    if(jump&&!gamepadJump)requestJump();if(action&&!gamepadAction)doAction();if(power&&!gamepadPower)firePower();if(crouch&&!gamepadCrouch)toggleCrouch();if(size&&!gamepadSize)setScaleMode(player.scaleMode==='normal'?'mini':player.scaleMode==='mini'?'giant':'normal');
    gamepadJump=jump;gamepadAction=action;gamepadPower=power;gamepadCrouch=crouch;gamepadSize=size;
    const camX=gp.axes[2]||0;if(Math.abs(camX)>.18)cameraYaw-=camX*.035;const camY=gp.axes[3]||0;if(Math.abs(camY)>.18)cameraPitch=clamp(cameraPitch+camY*.022,-.55,1.35);state.settings.cameraPitch=+cameraPitch.toFixed(3);
  }

  async function requestPreferredGameOrientation(){
    const mobile=matchMedia('(pointer:coarse)').matches&&Math.min(screen.width||innerWidth,screen.height||innerHeight)<900,orientation=window.screen?.orientation;
    if(!mobile)return false;
    const attempt=async action=>{let timer;try{await Promise.race([action(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('orientation-timeout')),700);})]);return true;}catch{return false;}finally{clearTimeout(timer);}};
    let free=false;
    // "any" overrides an installed app's old portrait default. Some browsers
    // permit this only after the player's tap enters fullscreen. Never wait
    // indefinitely or prevent the game opening on an unsupported WebView.
    if(orientation?.lock){
      free=await attempt(()=>orientation.lock('any'));
      if(!free&&!document.fullscreenElement&&navigator.userActivation?.isActive&&document.documentElement.requestFullscreen){
        const full=await attempt(()=>document.documentElement.requestFullscreen());
        if(full)free=await attempt(()=>orientation.lock('any'));
      }
    }
    if(!free){try{orientation?.unlock?.();}catch{}}
    perf.orientationMode=free?'any':'system';window.OTTHI_VIEWPORT?.measure?.();document.body.classList.remove('otthi-landscape-requested');scheduleStableResize?.(40,true);return free;
  }
  async function startGame(resetPosition=false,destination=null){
    await dbReady;
    if(await ensureCurrentOtthiBeforePlay())return;
    if(!window.OTTHI_RELEASE_COHERENT){openModal('Atualização incompleta','<p>Os arquivos do jogo pertencem a versões diferentes. Termine o envio da V700 e atualize a página; seu progresso está preservado.</p>');return;}
    state.usage={totalSeconds:0,sessionSeconds:0,sessionStartedAt:0,lastPlayedAt:0,sessionLockedAt:0,...(state.usage||{})};const sessionLimitSeconds=Math.max(0,Number(state.guardian?.sessionLimitMinutes||0))*60;
    if(sessionLimitSeconds>0&&(Number(state.usage.sessionLockedAt||0)>0||Number(state.usage.sessionSeconds||0)>=sessionLimitSeconds)){state.usage.sessionLockedAt=Number(state.usage.sessionLockedAt||Date.now());saveState(true);openModal('Tempo de jogo concluído','<div class="parent-gate"><span>⏰</span><h3>Nova sessão exige um responsável</h3><p>O limite continua bloqueado mesmo ao voltar ao menu. Um responsável pode liberar outra sessão usando a senha da conta.</p><button class="btn primary xl" data-session-parent>Área dos responsáveis</button><button class="btn" data-session-back>Ficar no menu</button></div>',root=>{$('[data-session-parent]',root).onclick=()=>openParentGate(false);$('[data-session-back]',root).onclick=closeModal;});return;}
    if(soloLight&&window.OTTHI_CONFIG?.testMode!==true&&!accountLinked()){openAccountCenter(true,()=>{if(accountLinked()){saveState(true);startGame(resetPosition,destination);}else{toast('O modo leve entra com a sua conta. Toque em Entrar ou Criar conta.','warn',3200);startGame(resetPosition,destination);}});return;} // Fora do teste, preservar exigência de conta.
    if(!soloLight&&(!hasValidPlayerName()||!accountLinked())&&!(accountPromptWasHandled())){openAccountCenter(true,()=>{state.flags.accountPromptedV635=true;saveState(true);startGame(resetPosition,destination);});return;}
    if(!hasValidPlayerName()){openPlayerNameModal(true,()=>startGame(resetPosition,destination));return;}
    const separateRio=destination==='rio-cartografia';
    const requestedMap=separateRio?'rio-preto':'rio-preto-compacto';
    if(typeof selectOtthiMap==='function'&&await selectOtthiMap(requestedMap))return;
    const entryStarted=performance.now();otthiBootMetrics.events.push({event:'entry-requested',at:Math.round(entryStarted)});
    await saveState(true);showWorldLoading(12,'Protegendo o progresso...');await nextPaint();showScreen('game');showWorldLoading(28,'Organizando o bairro...');await nextPaint();
    state.ui.quickOpen=false;state.ui.skillsOpen=false;state.ui.needsOpen=false;state.ui.missionOpen=false;syncMobilePanels();els.game.classList.remove('needs-expanded');els.missionCard.classList.remove('expanded');
    try{if(!worldInitializationReady){if(scene||renderer)throw new Error('A inicialização 3D anterior ficou incompleta. Recarregue com segurança para tentar novamente.');showWorldLoading(42,separateRio?'Carregando a malha de Rio Preto...':'Construindo ruas, casas e transportes...');await nextPaint();
      if(separateRio)await loadRioMap();
      if(typeof rioSceneMode==='function')rioSceneMode(requestedMap);
      if(rioCompactWorld())migrateCompactRioProgress();
      const initStarted=performance.now();
      if(!initThree())throw new Error('O navegador não conseguiu iniciar o ambiente 3D.');
      otthiBootMetrics.events.push({event:'scene-built',ms:Math.round(performance.now()-initStarted)});
      setupControls();
      if(!separateRio){
        if(new URLSearchParams(location.search).get('cameraFull')==='1')await prepareVehicleTemplates();
        else await preparePlayableWorld();
      }
      worldInitializationReady=true;showWorldLoading(97,'Ativando controles e personagens...');await nextPaint();}else{applyAvatarCustomization();showWorldLoading(88,'Restaurando seu personagem...');await nextPaint();}}catch(error){worldInitializationReady=false;showWorldLoadFailure(error,resetPosition);return;}
    if(els.toolsBtn){els.toolsBtn.firstChild.textContent=equippedTool().icon;$('span',els.toolsBtn).textContent=equippedTool().name;}
    if(resetPosition){player.x=0;player.z=8;player.y=0;}else restorePosition();player.scaleMode=state.abilities?.scaleMode||'normal';player.crouched=!!state.abilities?.crouched;updateAbilityUI();state.usage={totalSeconds:0,sessionSeconds:0,sessionStartedAt:0,lastPlayedAt:0,sessionLockedAt:0,...(state.usage||{}),sessionStartedAt:Number(state.usage?.sessionStartedAt||Date.now()),lastPlayedAt:Date.now()};sessionLimitHandled=false;usageLastTickAt=Date.now();running=true;paused=false;
    if(separateRio)rioResumeActivity();
    else compactRioArrive();
    state.settings.lastWorldMap='rio-preto';updateOtthiMapContinue();saveState();
    if(!separateRio)window.OTTHI_ROOM_WORLD?.apply?.(window.OTTHOS_RTDB?.getRoom?.()||window.OTTHI_CONFIG?.defaultRoom||'bairro-central',{toast:false,teleport:state.multiplayer.room!==(window.OTTHOS_RTDB?.getRoom?.()||window.OTTHI_CONFIG?.defaultRoom||'bairro-central')});
    clock.start();if(!separateRio)evaluateMissions();updateHUD();updateContext(true);updateNavigation(0,true);resize(true);if(els.modalClose)els.modalClose.hidden=false;closeModal();cancelAnimationFrame(raf);otthiBootMetrics.events.push({event:'controls-ready',ms:Math.round(performance.now()-entryStarted)});gameLoop();if(new URLSearchParams(location.search).has('ot-games')&&!otGames.linkShown){otGames.linkShown=true;setTimeout(otGamesChoose,500);}
    if(separateRio)toast('São José do Rio Preto · abra Mapa para escolher um local','good',3200);
    else toast(soloLight?(window.OTTHI_CONFIG?.testMode?'Modo leve: multiplayer de teste, progresso neste navegador.':'Modo leve com conta: outro jogador pode entrar com você.'):'Bem-vindo a São José do Rio Preto!','good',2200);if(typeof updateMultiplayerBadge==='function')updateMultiplayerBadge();
  }

  let consoleLeaving=false;
  window.OTTHI_NAVIGATION={async toConsole(){
    if(consoleLeaving)return;consoleLeaving=true;
    try{
      clearMovementInputs();
      if(otGames.active)otGamesLeave({preserveCampaign:true});
      if(typeof worldVenues!=='undefined'&&worldVenues.session)venueClose();
      savePlayerPosition(true);await saveState(true);
      location.assign(window.OTTHI_CANONICAL?.consoleUrl || new URL('../../arcade/',OTTHI_GAME_LIVE_BASE).href);
    }catch(error){consoleLeaving=false;toast('Não foi possível guardar a saída. Tente novamente.','warn',2500);}
  }};
