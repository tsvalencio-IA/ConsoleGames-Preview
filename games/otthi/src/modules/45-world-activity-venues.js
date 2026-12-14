/** Physical activity venues reuse original games without changing their access policy. */
// @otthi-module-body
  const worldVenues={ready:false,landmarks:[],session:null};
  const WORLD_ACTIVITY_VENUES=Object.freeze({...WORLD_LAYOUT_V704.activityVenues,
    aviation:Object.freeze({id:'aviation',activity:'Academia de Aviação OT',label:'Hangar de pilotos · Aeroporto OT',
      icon:'✈️',slug:'voo',gameId:'usarmy_flight_sim',
      x:WORLD_CAMPAIGN_SITES.airbase.x-25,z:WORLD_CAMPAIGN_SITES.airbase.z-12.5,
      navX:WORLD_CAMPAIGN_SITES.airbase.x-25,navZ:WORLD_CAMPAIGN_SITES.airbase.z-7.2}),
    ...Object.fromEntries([...Object.values(WORLD_LAYOUT_V704.circuits),...Object.values(typeof RIO_REGIONAL_CIRCUITS==='undefined'?{}:RIO_REGIONAL_CIRCUITS)].map(c=>['kart-'+c.id,{...c,id:'kart-'+c.id,activity:'Kart Legends',icon:'🏁',slug:'kart',gameId:'drive'}]))});
  function venueMapLocations(){return Object.values(WORLD_ACTIVITY_VENUES).map(v=>({id:'venue-'+v.id,name:v.label,icon:v.icon,group:'Esportes e dança',x:v.x,z:v.z,navX:v.navX,navZ:v.navZ,missionTarget:true,description:v.activity+' dentro do bairro. Vá até a entrada para jogar e depois continuar o passeio.',actions:['Marque a rota no GPS','Caminhe até a entrada','Use a ação Entrar']}));}
  function venueDirectoryHtml(){return '<h3>Academias e ginásios</h3>'+Object.values(WORLD_ACTIVITY_VENUES).map(v=>'<section class="venue-directory"><b>'+v.icon+' '+v.label+'</b><p>'+Math.round(Math.hypot(player.x-v.navX,player.z-v.navZ))+' m · '+v.activity+'</p><button class="btn" data-venue-route="'+v.id+'">ROTA NO GPS</button></section>').join('')+'<p>Os autódromos abrem o mesmo Kart Legends do console. O estádio e as quadras continuam no mapa.</p>';}
  function venueBindDirectory(root){root.querySelectorAll('[data-venue-route]').forEach(b=>b.onclick=()=>setWaypoint('venue-'+b.dataset.venueRoute));}
  function venueCollider(v,x,z,w,d,height){const c={x:v.x+x,z:v.z+z*v.face,w,d,height,activityVenue:v.id};(worldVenues.colliders||(worldVenues.colliders=[])).push(c);world.colliders.push(c);}
  function venueDraw(v){
    const root=new THREE.Group();root.name='ACTIVITY_VENUE_'+v.id;root.position.set(v.x,groundHeightAt(v.x,v.z),v.z);root.rotation.y=v.face===-1?Math.PI:0;
    const wall=campaignMaterial(v.id==='boxing'?0x8b5150:v.id==='dance'?0x776497:0x527e92,.05,'concrete'),floor=campaignMaterial(0xd9ccae,.02,'wood'),steel=campaignMaterial(0x233948,.4),glass=campaignMaterial(0x87c4ce,.25,'city-glass'),white=campaignMaterial(0xf1e2c7),accent=campaignMaterial(v.id==='boxing'?0xd76e57:v.id==='dance'?0xcaa5eb:0x85c9cb);
    const box=(m,x,y,z,w,h,d)=>campaignBox(root,m,x,y,z,w,h,d);
    box(floor,0,.08,0,v.w,.16,v.d);box(wall,0,2.5,-v.d/2+.2,v.w,5,.4);venueCollider(v,0,-v.d/2+.2,v.w,.4,5);
    for(const x of [-v.w/2+.2,v.w/2-.2]){box(wall,x,2.5,0,.4,5,v.d);venueCollider(v,x,0,.4,v.d,5);}
    const front=v.d/2-.2;
    for(const side of [-1,1]){const x=side*(v.w/4+.8),w=v.w/2-1.6;box(steel,x,2.5,front,w,5,.2);box(glass,x,2.5,front+.13,w-.35,3.1,.08);venueCollider(v,x,front,w,.2,5);}
    box(accent,0,5.25,0,v.w+.3,.45,v.d+.3);box(white,0,4.5,front+.3,3.2,.8,.3);box(floor,0,.08,v.d/2+1.3,3,.16,2.6);
    if(v.id==='boxing'){
      box(steel,0,.35,0,6,.6,6);box(white,0,.69,0,5.8,.08,5.8);
      const rope=campaignMaterial(0xc15050),blue=campaignMaterial(0x4177a6);
      for(const x of [-2.8,2.8])for(const z of [-2.8,2.8])campaignCylinder(root,x<0?rope:blue,x,1.5,z,.13,2.3);
      for(const y of [1.1,1.55,2]){for(const z of [-2.8,2.8])box(rope,0,y,z,5.6,.07,.07);for(const x of [-2.8,2.8])box(blue,x,y,0,.07,.07,5.6);}
      for(const x of [-5,5]){campaignCylinder(root,steel,x,2.2,-2,.43,1.8);box(steel,x,3.8,-2,.07,1.5,.07);}
    }else if(v.id==='pingpong'){
      const top=campaignMaterial(0x327eac);box(top,0,1.1,0,3.05,.12,5.5);for(const x of [-1.25,1.25])for(const z of [-2.3,2.3])box(steel,x,.55,z,.14,1.1,.14);
      box(white,0,1.18,0,.035,.025,5.4);for(const z of [-2.65,2.65])box(white,0,1.18,z,2.95,.025,.035);
      box(steel,0,1.38,0,3.3,.5,.035);for(let x=-1.5;x<=1.5;x+=.15)box(white,x,1.39,.023,.016,.43,.01);
      for(const x of [-4.6,4.6]){box(steel,x,.45,-1,1,.8,5);box(floor,x,.9,-1,1.1,.12,5.1);}
    }else{
      for(let x=-3;x<=3;x+=2)for(let z=-3;z<=3;z+=2)box((x+z)%4?accent:steel,x,.19,z,1.85,.05,1.85);
      box(glass,0,2.2,-v.d/2+.43,v.w-1.2,3.5,.06);
      for(const x of [-4.7,4.7]){box(steel,x,1,-4,1.1,2,1);campaignCylinder(root,white,x,3.3,-4,.18,.3);}
    }
    const sign=campaignSign(root,v.activity.toUpperCase(),v.label.toUpperCase(),6.3);sign.position.z=v.d/2+.3;campaignBatch(root);worldGroup.add(root);worldVenues.landmarks.push({root,venue:v});
    registerInteractable({id:'activity-venue-'+v.id,type:'activity-venue',icon:v.icon,label:'Entrar · '+v.activity,x:v.navX,z:v.navZ,radius:4.5,priority:205,available:()=>!otGames.active&&!worldVenues.session,action:()=>venueOpen(v.id)});
  }
  function venueEnsure(){
    if(!running||!worldGroup)return;
    if(worldVenues.ready){
      if(worldVenues.ensureWorldGroup!==worldGroup){worldVenues.ensureWorldGroup=worldGroup;for(const {root}of worldVenues.landmarks)if(root.parent!==worldGroup)worldGroup.add(root);}
      if(worldVenues.collidersRegisteredFor!==world.colliders){worldVenues.collidersRegisteredFor=world.colliders;for(const c of worldVenues.colliders||[])if(!world.colliders.includes(c))world.colliders.push(c);}
      return;
    }
    Object.values(WORLD_LAYOUT_V704.activityVenues).forEach(venueDraw);world.navCache?.clear?.();worldVenues.ready=true;
  }
  function updateWorldVenues(){venueEnsure();if(performance.now()-Number(worldVenues.visAt||0)<250)return;worldVenues.visAt=performance.now();const focus=otGamesFocus();for(const {root,venue}of worldVenues.landmarks)root.visible=Math.hypot(focus.x-venue.x,focus.z-venue.z)<170;}
  function venueRecordKey(){return 'thia:otthi:venues:v1:'+(state.profile?.playerId||'local');}
  function venueRecords(){try{return JSON.parse(safeLocalGet(venueRecordKey())||'{}')||{};}catch{return {};}}
  function venueClose(){
    const s=worldVenues.session;if(!s)return;
    s.cleanup?.();try{s.frame?.contentWindow?.ConsolePractice?.save();s.frame?.contentWindow?.System?.stopGame();s.frame?.contentWindow?.Sfx?.ctx?.close?.();}catch{}
    s.danceGame?.close();s.ui.remove();worldVenues.session=null;paused=s.wasPaused;clearMovementInputs();document.body.classList.remove('world-venue-active');updateContext(true);
    if(s.historyEntry&&history.state?.otVenueDialog===s.token)history.back();
  }
  // Keep the original 2D game in this tab. A failed activity request must leave
  // the city and its return button available, rather than a browser error page.
  function venueOpenDocument(s){
    const baseUrl=window.OTTHI_CANONICAL?.game(s.venue.slug) || new URL('../'+s.venue.slug+'/',OTTHI_GAME_LIVE_BASE);
    const url=new URL('index.html',baseUrl);url.searchParams.set('otVenue',s.token);
    let request=null,timer=0,attempt=0,closed=false;
    const main=s.ui.querySelector('main'),status=s.ui.querySelector('[data-venue-loading]');
    const account=document.createElement('button');account.type='button';account.dataset.venueAccount='';account.textContent='CONTA ONLINE';account.disabled=true;s.ui.querySelector('header').insertBefore(account,s.ui.querySelector('[data-venue-close]'));
    account.onclick=async()=>{const practice=s.frame?.contentWindow?.ConsolePractice;if(!practice)return;account.disabled=true;try{if(practice.active)practice.account();else await practice.enter(state.profile.name);account.textContent=practice.active?'CONTA ONLINE':'JOGAR SOLO';}catch(error){status.textContent='Não foi possível trocar o modo. Tente novamente.';main.prepend(status);}finally{if(!closed)account.disabled=false;}};
    const failed=message=>{if(closed||worldVenues.session!==s)return;clearTimeout(timer);request?.abort();s.frame?.remove();s.frame=null;main.replaceChildren(status);status.textContent=message;const retry=document.createElement('button');retry.type='button';retry.dataset.venueRetry='';retry.textContent='TENTAR NOVAMENTE';retry.onclick=load;main.append(retry);};
    const receive=e=>{
      const d=e.data;if(closed||worldVenues.session!==s||e.origin!==location.origin||e.source!==s.frame?.contentWindow||d?.token!==s.token)return;
      if(d.type==='ot-venue-ready'){e.source.postMessage({type:'ot-venue-start',token:s.token,name:state.profile.name},location.origin);return;}
      if(d.type==='ot-venue-playing'){clearTimeout(timer);status.remove();account.disabled=false;return;}
      if(d.type==='ot-venue-close'){venueClose();return;}
      if(d.type!=='ot-venue-result'||s.recorded||!Number.isFinite(d.score)||typeof d.won!=='boolean')return;
      s.recorded=true;const records=venueRecords(),record=records[s.id]||{played:0,wins:0,best:0};record.played++;if(d.won)record.wins++;record.best=Math.max(record.best,Math.max(0,Math.min(1000000,Math.floor(d.score))));records[s.id]=record;safeLocalSet(venueRecordKey(),JSON.stringify(records));
    };
    const pop=()=>{if(history.state?.otVenueDialog!==s.token){s.historyEntry=false;venueClose();}};
    s.cleanup=()=>{closed=true;attempt++;clearTimeout(timer);request?.abort();window.removeEventListener('message',receive);window.removeEventListener('popstate',pop);};
    window.addEventListener('message',receive);window.addEventListener('popstate',pop);
    history.pushState({...history.state,otVenueDialog:s.token},'');s.historyEntry=true;
    async function load(){
      const current=++attempt;request?.abort();request=new AbortController();account.disabled=true;account.textContent='CONTA ONLINE';main.replaceChildren(status);status.textContent='Carregando '+s.venue.activity+'…';
      clearTimeout(timer);timer=setTimeout(()=>failed('A atividade não respondeu. Seu passeio continua salvo. Tente novamente.'),25000);
      try{
        const response=await fetch(url.href,{cache:'no-store',credentials:'same-origin',signal:request.signal});
        if(!response.ok)throw Error('HTTP '+response.status);
        const html=await response.text();if(closed||current!==attempt||worldVenues.session!==s)return;
        const doc=new DOMParser().parseFromString(html,'text/html');
        if(!doc.querySelector('script[src*="js/game_tennis.js"]')||!html.includes('CONSOLE_GAME_ID="tennis"'))throw Error('Documento de atividade inválido');
        // Relative scripts, sprites and audio still belong to the original game.
        doc.querySelectorAll('base').forEach(x=>x.remove());const base=doc.createElement('base');base.href=new URL('./',url).href;doc.head.prepend(base);
        const frame=s.frame=document.createElement('iframe');frame.title=s.venue.activity+' · jogo original';frame.allow='camera; fullscreen; autoplay';frame.dataset.otVenue=s.token;frame.srcdoc='<!doctype html>'+doc.documentElement.outerHTML;main.append(frame);
      }catch(error){if(!closed&&current===attempt)failed('Não foi possível carregar o pingue-pongue. Seu passeio continua salvo. Tente novamente.');}
    }
    load();
  }
  async function venueLaunchPage(s){
    if(worldVenues.session!==s||s.leaving)return;s.leaving=true;
    const status=s.ui.querySelector('[data-venue-loading]');if(status)status.textContent='Abrindo '+s.venue.activity+'…';
    savePlayerPosition(true);await saveState(true);
    if(worldVenues.session!==s)return;
    const trip=window.WorldVenueTrip?.begin({token:s.token,id:s.id,gameId:s.venue.gameId||(s.id==='pingpong'?'tennis':'box_pro'),label:s.venue.label,name:state.profile.name,playerId:state.profile.playerId||'local',recordKey:venueRecordKey(),returnUrl:location.href});
    if(!trip){s.leaving=false;if(status)status.textContent='Não foi possível guardar o retorno. Volte ao mundo e tente novamente.';return;}
    s.cleanup?.();const url=new URL(window.OTTHI_CANONICAL?.game(s.venue.slug) || '../'+s.venue.slug+'/',OTTHI_GAME_LIVE_BASE);url.searchParams.set('otVenue',s.token);url.searchParams.set('venuePage','1');location.assign(url.href);
  }
  function venueOpen(id){
    const v=inRioMap()?rioVenues.get(id):WORLD_ACTIVITY_VENUES[id];
    if(!v||!running||paused||worldVenues.session||otGames.active||currentHouse||player.vehicle||player.boating||player.transit.mode||activeRace||buildMode||SPORTS_V705.active||window.OTTHI_COOP?.active?.())return false;
    if(Math.hypot(player.x-v.navX,player.z-v.navZ)>4.5){setWaypoint('venue-'+id);toast('Siga o GPS até a entrada de '+v.label+'.','info',3000);return false;}
    closeModal();clearMovementInputs();savePlayerPosition(true);
    const ui=document.createElement('section');ui.id='worldVenueDialog';ui.setAttribute('role','dialog');ui.setAttribute('aria-modal','true');ui.setAttribute('aria-label',v.label);
    ui.innerHTML='<header><b>'+v.icon+' '+v.label+'</b><button type="button" data-venue-close>VOLTAR AO MUNDO</button></header><main><p data-venue-loading role="status">Preparando '+v.activity+'…</p></main>';
    const s={id,venue:v,ui,wasPaused:paused,entry:{x:player.x,y:player.y,z:player.z},token:crypto.randomUUID?.()||String(Math.random()),recorded:false};worldVenues.session=s;paused=true;document.body.append(ui);document.body.classList.add('world-venue-active');ui.querySelector('[data-venue-close]').onclick=venueClose;ui.querySelector('button').focus();
    if(id==='dance'){venueDanceMenu(s);return true;}
    if(id==='pingpong'){venueOpenDocument(s);return true;}
    // On phones the original activity owns the page. The city is saved before
    // leaving; it is not kept active behind a second browser document.
    if(v.gameId==='drive'||(matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0)&&Math.min(screen.width||innerWidth,screen.height||innerHeight)<900){venueLaunchPage(s);return true;}
    const frame=s.frame=document.createElement('iframe');frame.title=v.activity+' · jogo original';frame.allow='camera; fullscreen; autoplay';frame.src=new URL('../'+v.slug+'/?otVenue='+encodeURIComponent(s.token),OTTHI_GAME_LIVE_BASE).href;frame.addEventListener('load',()=>{try{if(!frame.contentDocument?.documentElement){venueLaunchPage(s);return;}const script=frame.contentDocument.createElement('script');script.src=new URL('assets/js/world-venue-bridge.js',OTTHI_GAME_LIVE_BASE).href;frame.contentDocument.head.append(script);}catch(e){console.warn('A atividade não abriu no quadro:',e.message);venueLaunchPage(s);}});ui.querySelector('main').append(frame);
    const message=e=>{
      const d=e.data;if(worldVenues.session!==s||e.origin!==location.origin||e.source!==frame.contentWindow||d?.token!==s.token)return;
      if(d.type==='ot-venue-ready'){frame.contentWindow.postMessage({type:'ot-venue-start',token:s.token,name:state.profile.name},location.origin);return;}
      if(d.type==='ot-venue-playing'){clearTimeout(s.loadTimer);ui.querySelector('[data-venue-loading]')?.remove();return;}
      if(d.type==='ot-venue-close'){venueClose();return;}
      if(d.type!=='ot-venue-result'||s.recorded||!Number.isFinite(d.score)||typeof d.won!=='boolean')return;
      s.recorded=true;const records=venueRecords(),record=records[id]||{played:0,wins:0,best:0};record.played++;if(d.won)record.wins++;record.best=Math.max(record.best,Math.max(0,Math.min(1000000,Math.floor(d.score))));records[id]=record;safeLocalSet(venueRecordKey(),JSON.stringify(records));
    };
    const watchLoad=()=>{clearTimeout(s.loadTimer);s.loadTimer=setTimeout(()=>{if(ui.querySelector('[data-venue-loading]')&&worldVenues.session===s)venueLaunchPage(s);},15000);};watchLoad();
    window.addEventListener('message',message);s.cleanup=()=>{clearTimeout(s.loadTimer);window.removeEventListener('message',message);};return true;
  }
  async function venueDanceMenu(s){
    try{
      const {createDanceGame}=await import(new URL('assets/js/controls/dance-game.js?v=youtube1',OTTHI_GAME_LIVE_BASE));
      if(worldVenues.session!==s)return;
      s.danceGame||=createDanceGame({session:s,WorldDanceBody,THREE,base:OTTHI_GAME_LIVE_BASE,settings:state.settings,readRecords:venueRecords,writeRecords:records=>safeLocalSet(venueRecordKey(),JSON.stringify(records)),saveSettings:saveState});
      s.danceGame.menu();
    }catch(error){if(worldVenues.session===s)s.ui.querySelector('main').textContent='Não foi possível carregar a dança. Volte ao mundo e tente novamente.';}
  }
  window.OTTHI_VENUES={enter:venueOpen,leave:venueClose,locations:()=>venueMapLocations(),diagnostics:()=>({ready:worldVenues.ready,active:worldVenues.session?.id||null,position:{x:player.x,y:player.y,z:player.z},records:venueRecords(),music:worldVenues.session?.danceMusic?.diagnostics()||null,dance:worldVenues.session?.chart?{...worldVenues.session.chart.snapshot(),time:worldVenues.session.danceTime()}:worldVenues.session?.lastDance||null,landmarks:worldVenues.landmarks.map(x=>({id:x.venue.id,attached:x.root.parent===worldGroup,visible:x.root.visible}))})};
  function venueResumeTrip(){
    const trip=window.WorldVenueTrip?.current();if(!trip||trip.playerId!==(state.profile.playerId||'local'))return;
    if(!window.WorldVenueTrip.applyResult(trip.token))return;
    if(worldVenues.session)venueClose();
    window.WorldVenueTrip.finish(trip.token);const clean=new URL(location.href);clean.searchParams.delete('otVenueReturn');history.replaceState(null,'',clean.href);
    if(!running)startGame(false,new URL(trip.returnUrl).searchParams.get('map')==='rio-preto'?'rio-preto':null);else{paused=false;clearMovementInputs();updateContext(true);}
  }
  window.addEventListener('pageshow',()=>dbReady.then(venueResumeTrip));
  dbReady.then(venueResumeTrip);
