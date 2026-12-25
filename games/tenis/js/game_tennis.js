// =============================================================================
// THIAGUINHO WII PING PONG: V15.0 - ULTIMATE FEEL (TENSION ENGINE)
// ARQUITETO: SENIOR GAME ENGINE ARCHITECT (PlayStation / Nintendo Standard)
// STATUS: 100% COMPLETO. SPINE PHYSICS & CROWD CHEER.
// =============================================================================

(function() {
    "use strict";

    // -----------------------------------------------------------------
    // 1. CONFIGURAÇÕES FÍSICAS
    // -----------------------------------------------------------------
    const CONF = {
        TABLE_W: 1525, TABLE_L: 2740, TABLE_Y: 0, NET_H: 152, FLOOR_Y: 850,        
        BALL_R: 35, GRAVITY: 1.2, BOUNCE_LOSS: 0.85, PADDLE_SCALE: 2.8, PADDLE_HITBOX: 370, SWING_FORCE: 5.0,    
        CAM_X: 0, CAM_Y: -1500, CAM_Z: -3800, CAM_PITCH: 0.25, FOV: 900,           
        CALIB_TIME: 1500, HAND_SELECT_TIME: 1500 
    };

    // AI is beatable by design: it commits to a read of the incoming ball with
    // a human-sized error, corrects only once after a reaction delay, moves at
    // a capped speed and can aim its return off the table under pressure.
    // error/aimError are world units; maxSpeed is world units per 60fps frame.
    const AI_PROFILES = {
        easy:   { speed: 0.075, baseSpeed: 0.075, difficultyFactor: 1.8,  error: 520, aimError: 320, maxSpeed: 23, reaction: 15, swingCap: 95 },
        normal: { speed: 0.105, baseSpeed: 0.105, difficultyFactor: 1.0,  error: 410, aimError: 230, maxSpeed: 31, reaction: 11, swingCap: 130 },
        hard:   { speed: 0.14,  baseSpeed: 0.14,  difficultyFactor: 0.55, error: 330, aimError: 165, maxSpeed: 38, reaction: 9,  swingCap: 165 }
    };
    const aiProfile=forced=>{const d=forced||window.ArcadePlaySettings?.get().difficulty;return {...(AI_PROFILES[d]||AI_PROFILES.normal)};};

    // -----------------------------------------------------------------
    // 2. MATH CORE
    // -----------------------------------------------------------------
    const MathCore = {
        project: (x, y, z, w, h) => {
            let cx = x - CONF.CAM_X; let cy = y - CONF.CAM_Y; let cz = z - CONF.CAM_Z;
            let cosP = Math.cos(CONF.CAM_PITCH); let sinP = Math.sin(CONF.CAM_PITCH);
            let ry = cy * cosP - cz * sinP; let rz = cy * sinP + cz * cosP;
            if (rz <= 10 || !Number.isFinite(rz)) return { x: -9999, y: -9999, s: 0, visible: false, depth: rz };
            const scale = CONF.FOV / rz; let screenX = (cx * scale) + w/2; let screenY = (ry * scale) + h/2;
            if (!Number.isFinite(screenX) || !Number.isFinite(screenY) || Math.abs(screenX) > 15000 || Math.abs(screenY) > 15000) return { x: -9999, y: -9999, s: 0, visible: false, depth: rz };
            return { x: screenX, y: screenY, s: scale, visible: true, depth: rz };
        },
        lerp: (a, b, t) => { if (!Number.isFinite(a)) a = 0; if (!Number.isFinite(b)) b = 0; return a + (b - a) * t; },
        clamp: (v, min, max) => { if (!Number.isFinite(v)) return min; return Math.max(min, Math.min(max, v)); },
        dist3d: (x1, y1, z1, x2, y2, z2) => { let d = Math.sqrt((x1-x2)**2 + (y1-y2)**2 + (z1-z2)**2); return Number.isFinite(d) ? d : 9999; },
        predictX: (b, targetZ) => { if (Math.abs(b.vz) < 0.1) return b.x; let time = Math.abs((targetZ - b.z) / b.vz); let finalX = b.x + (b.vx * time); return Number.isFinite(finalX) ? finalX : 0; },
        predictY: (b, targetZ) => { if (Math.abs(b.vz) < 0.1) return b.y; let time = Math.abs((targetZ - b.z) / b.vz); let finalY = b.y + (b.vy * time) + (0.5 * CONF.GRAVITY * time * time); return Number.isFinite(finalY) ? finalY : -200; }
    };

    // -----------------------------------------------------------------
    // 3. ENGINE DO JOGO
    // -----------------------------------------------------------------
    const Game = {
        state: 'MODE_SELECT', timer: 0, idleTimer: 0, endTimer: 0, serveTimeout: 0, pose: null, handedness: null, polyfillDone: false, hitstop: 0, 
        calibTimer: 0, calibHandCandidate: null, calib: { tlX: 0, tlY: 0, brX: 640, brY: 480 },
        lastFrameTime: 0, activeAIProfile: {...AI_PROFILES.normal}, aiFrame: 0, aiRecalcCounter: 0, useMouse: false, mouseX: 320, mouseY: 240,
        get playerId(){return this.peerId||window.System?.playerId||'local';},
        networkNow(){return Date.now()+(this.serverClockOffset||0);},
        livePlayers(){return Object.keys(this.remotePlayersData||{}).filter(id=>!this.clockReady||id===this.playerId||this.networkNow()-Number(this.remotePlayersData[id].lastSeen||0)<15000).sort();},
        networkWrite(task){try{return Promise.resolve(task()).catch(error=>{window.System?.msg('SALA INDISPONÍVEL • CONFIRA A CONTA E A CONEXÃO');console.warn('Ping pong network:',error?.code||'connection');});}catch{window.System?.msg('NÃO FOI POSSÍVEL CONECTAR À SALA');return Promise.resolve();}},
        isOnline: false, isHost: false, roomId: 'thiaguinho_pingpong_oficial', dbRef: null, roomRef: null, remotePlayersData: {}, lastSync: 0, maintenanceInterval: null,
        p1: { x: 0, y: -200, z: -CONF.TABLE_L/2 - 300, vx: 0, vy: 0, prevX: 0, prevY: 0, elbowX: 0, elbowY: 0, rawX: 0, rawY: 0 },
        p2: { x: 0, y: -200, z: CONF.TABLE_L/2 + 300, targetX: 0, targetY: -200, vx: 0, vz: 0 },
        ball: { x: 0, y: -300, z: -CONF.TABLE_L/2, vx: 0, vy: 0, vz: 0, spinX: 0, spinY: 0, active: false, lastHitBy: null, bounceCount: 0, trail: [] },
        score: { p1: 0, p2: 0 }, server: 'p1', lastHitter: null, rallyCount: 0, shake: 0, shakeX: 0, shakeY: 0, flash: 0, particles: [], msgs: [],

        init: function(faseData) {
            this.currentFase=faseData||{id:'arcade'};
            this.cleanup();this.peerId='';this.matchId='';this.lastSnapshot=null;this.serverClockOffset=0;this.clockReady=false;this.matchPlayers=[];this.state = 'MODE_SELECT'; this.handedness = null; this.useMouse = false; this.activeAIProfile = this.isOnline?{...AI_PROFILES.normal}:aiProfile(this.currentFase?.difficulty);
            this.lastFrameTime = performance.now(); this.racketSample=null;this.trackingLost=false;this.msgs = []; this.particles = []; this.loadCalib();
            if(window.System && window.System.msg) window.System.msg("THIAGUINHO WII - V15"); this.setupInput();
        },

        cleanup: function() {
            const ref=this.roomRef,id=this.peerId;this.roomRef=this.dbRef=null;this.isOnline=this.isHost=false;
            if(ref)try{for(const path of ['players','host','snapshot'])ref.child(path).off();if(id){const own=ref.child('players/'+id);Promise.resolve(own.remove()).catch(()=>{});Promise.resolve(own.onDisconnect().cancel()).catch(()=>{});}}catch{}
            try{this.clockRef?.off();}catch{}this.clockRef=null;
            if(this.maintenanceInterval)clearInterval(this.maintenanceInterval);this.maintenanceInterval=null;
            if(this.roundTimeout)clearTimeout(this.roundTimeout);this.roundTimeout=null;
            if(window.System && window.System.canvas) { window.System.canvas.onpointerdown=window.System.canvas.onpointermove=window.System.canvas.onpointerup=window.System.canvas.onpointercancel=window.System.canvas.onlostpointercapture=null;window.System.canvas.onclick = null; window.System.canvas.onmousemove = null; window.System.canvas.ontouchstart = null; window.System.canvas.ontouchmove = null; }
        },

        // One message at a time: a new one replaces the old instead of
        // stacking identical banners over the table. Point/result messages
        // (priority 2) always win; rally flavour (priority 0) never replaces
        // a fresh point message.
        addMsg: function(t, c, priority = 0) {
            if (!this.msgs) this.msgs = [];
            const current = this.msgs[0];
            if (current && current.t === t) { current.age = 0; return; }
            if (current && current.priority > priority && current.age < 45) return;
            this.msgs = [{ t, c, age: 0, life: priority >= 2 ? 95 : 55, priority }];
        },
        spawnParticles: function(x, y, z, count, color) {
            if (!this.particles) this.particles = [];
            for (let i = 0; i < count; i++) { this.particles.push({ x, y, z, vx: (Math.random()-0.5)*25, vy: (Math.random()-0.5)*25, vz: (Math.random()-0.5)*25, life: 1.0, c: color }); }
            if (this.particles.length > 150) this.particles = this.particles.slice(this.particles.length - 150);
        },

        playHitSound: function(speed, rally) {
            try {
                if (!window.AudioContext && !window.webkitAudioContext) return;
                if (!this.audioCtx) this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                if (this.audioCtx.state === 'suspended') this.audioCtx.resume();
                const osc = this.audioCtx.createOscillator(); const gain = this.audioCtx.createGain();
                osc.connect(gain); gain.connect(this.audioCtx.destination);
                let baseFreq = 360 + Math.min(speed * .9, 260); let rallyBoost = Math.min(55, (rally || 0) * 4);
                osc.frequency.value = baseFreq + rallyBoost; osc.type = 'sine';
                const vol = Math.min(.25,Math.max(.04,speed / 350))*(window.ArcadePlaySettings?.get().effectsVolume??1); gain.gain.setValueAtTime(vol, this.audioCtx.currentTime); gain.gain.exponentialRampToValueAtTime(0.01, this.audioCtx.currentTime + 0.042);
                osc.start(); osc.stop(this.audioCtx.currentTime + 0.042);
            } catch(e) {}
        },
        sfx: function(action) { try { if (window.Sfx) { if (action === 'coin') window.Sfx.play(1200, 'sine', 0.1); else if (action === 'click') window.Sfx.play(1000, 'sine', 0.1, 0.08); } } catch (e) {} },

        loadCalib: function() { try { const s = localStorage.getItem('tennis_calib_v15'); if(s) { const data = JSON.parse(s); if(data.calib && Number.isFinite(data.calib.tlX)) this.calib = data.calib; if(data.hand) this.handedness = data.hand; } } catch(e) {} },

        // Fullscreen toggle drawn on the mode select and as a corner button
        // during play, so the option is visible instead of hidden in a menu.
        toggleFullscreen: function() {
            try {
                if (document.fullscreenElement) document.exitFullscreen();
                else document.documentElement.requestFullscreen?.();
            } catch (e) { if (window.System?.msg) window.System.msg('TELA CHEIA INDISPONÍVEL NESTE APARELHO'); }
        },
        fullscreenZone: function(x, y, w, h) { return x >= w - 62 && y >= h - 62; },

        setupInput: function() {
            if(!window.System.canvas) return;
            const handlePointer = (e) => {
                const rect = window.System.canvas.getBoundingClientRect(); let cx = e.clientX; let cy = e.clientY;
                if (e.touches && e.touches.length > 0) { cx = e.touches[0].clientX; cy = e.touches[0].clientY; }
                if (Number.isFinite(cx) && Number.isFinite(cy) && rect.width>0 && rect.height>0) {
                    // Pointer coordinates must be converted from CSS pixels to the
                    // internal canvas resolution, especially on portrait phones.
                    const canvas=window.System.canvas;
                    this.mouseX=MathCore.clamp((cx-rect.left)*(canvas.width/rect.width),0,canvas.width);
                    this.mouseY=MathCore.clamp((cy-rect.top)*(canvas.height/rect.height),0,canvas.height);
                    if (e.pointerType) this.pointerType = e.pointerType;
                }
            };
            const canvas=window.System.canvas;let racketPointer=null;
            canvas.ontouchstart=canvas.ontouchmove=null;canvas.onmousemove=null;
            canvas.onpointerdown=e=>{handlePointer(e);if(this.state!=='MODE_SELECT'&&this.fullscreenZone(this.mouseX,this.mouseY,canvas.width,canvas.height)){if(e.cancelable)e.preventDefault();return;}if(racketPointer===null){racketPointer=e.pointerId;try{if(e.isTrusted)canvas.setPointerCapture(e.pointerId)}catch{}}else if(e.pointerId!==racketPointer&&this.useMouse&&this.state==='SERVE'&&this.server==='p1'){this.p1.vx=0;this.p1.vy=-60;this.executeAimAssistHit('p1',0,0,95);}if(e.cancelable)e.preventDefault();};
            canvas.onpointermove=e=>{if(e.pointerId===racketPointer||(e.pointerType==='mouse'&&racketPointer===null))handlePointer(e);};
            const release=e=>{if(e.pointerId===racketPointer)racketPointer=null;};canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=release;
            window.System.canvas.onclick = (e) => {
                const w = window.System.canvas.width, h = window.System.canvas.height; const rect = window.System.canvas.getBoundingClientRect();
                let cx = e.clientX, cy = e.clientY; if (e.touches && e.touches.length > 0) { cx = e.touches[0].clientX; cy = e.touches[0].clientY; }
                const mx = (cx - rect.left) * (w / Math.max(1,rect.width));
                const my = (cy - rect.top) * (h / Math.max(1,rect.height));

                if (this.state === 'MODE_SELECT') {
                    const rows = [0.22, 0.36, 0.50, 0.64, 0.78];
                    if (my >= h * rows[0] && my <= h * rows[0] + 50) { this.requestCameraMode(false); }
                    else if (my >= h * rows[1] && my <= h * rows[1] + 50) { this.isOnline = false; this.useMouse = true; this.handedness = 'right'; this.startGame(); }
                    else if (my >= h * rows[2] && my <= h * rows[2] + 50) { if (!window.DB) { window.System.msg('ENTRE NA CONTA PARA JOGAR ONLINE'); return; } this.requestCameraMode(true); }
                    else if (my >= h * rows[3] && my <= h * rows[3] + 50) { this.isOnline = !!window.DB; this.useMouse = true; this.handedness = 'right'; if (!this.isOnline) { if(window.System.msg) window.System.msg("ENTRE NA CONTA PARA JOGAR ONLINE"); return; } this.connectMultiplayer(); }
                    else if (my >= h * rows[4] && my <= h * rows[4] + 50) { this.toggleFullscreen(); }
                    this.calibTimer = 0; this.sfx('click');
                }
                else if (this.fullscreenZone(mx, my, w, h)) { this.toggleFullscreen(); this.sfx('click'); }
                else if (this.state.startsWith('CALIB')) {
                    // Do not silently switch away from camera just because a user
                    // touches the screen while calibrating. Camera mode requires
                    // actual wrist tracking until the two corners are confirmed.
                }
                else if (this.state === 'SERVE' && this.useMouse && this.server === 'p1') { this.p1.vx = 0; this.p1.vy = -60; this.executeAimAssistHit('p1', 0, 0, 95); }
                else if(this.state==='LOBBY'){if(this.startOnlineMatch())this.sfx('coin');}
                else if(this.state==='END'){if(this.isOnline){this.state='LOBBY';this.isHost&&this.networkWrite(()=>this.roomRef.child('snapshot').remove());}else this.init(this.currentFase);}
            };
        },

        requestCameraMode: async function(online) {
            if(online&&!window.DB){window.System.msg('ENTRE NA CONTA PARA JOGAR ONLINE');return;}
            this.isOnline=online;
            const started=await window.System.switchCamera('user');
            if(started && window.System.ensureDetector)await window.System.ensureDetector();
            if(started && window.System.detector){
                this.useMouse=false;
                this.state='CALIB_HAND_SELECT';
            } else {
                // Camera denied/missing: fall back to a fully playable touch/mouse match.
                this.useMouse=true;
                this.handedness='right';
                window.System.msg('CÂMERA INDISPONÍVEL - USE O DEDO');
                if(online)this.connectMultiplayer();else this.startGame();
            }
        },

        startOnlineMatch(){
            const ids=this.livePlayers();if(!this.isHost||ids.length<2||!this.roomRef)return false;
            this.matchPlayers=[this.playerId,ids.find(id=>id!==this.playerId)];this.matchId=this.playerId+'_'+(globalThis.crypto?.randomUUID?.()||this.networkNow()+'_'+Math.random());this.servedIntent={};
            this.startGame();this.publishSnapshot();return true;
        },
        reconcileRoom(){
            if(!this.roomRef||!this.rosterKnown||!this.hostKnown)return;
            const ids=this.livePlayers(),ref=this.roomRef,wasHost=this.isHost;
            this.isHost=ids.includes(this.roomHostId)&&this.roomHostId===this.playerId;
            if(!ids.includes(this.roomHostId)&&ids[0]===this.playerId&&!this.claimingHost){this.claimingHost=true;this.networkWrite(()=>ref.child('host').transaction(old=>ids.includes(old)?old:this.playerId)).finally(()=>{this.claimingHost=false;});}
            const opponent=this.matchPlayers?.length?this.matchPlayers.find(id=>id!==this.playerId):ids.find(id=>id!==this.playerId);
            const op=this.remotePlayersData[opponent];this.opponentId=opponent;
            if(op){this.p2.x=-Number(op.x||0);this.p2.y=Number(op.y??-200);this.p2.vx=-Number(op.vx||0);this.p2.vy=Number(op.vy||0);this.remoteUsesMouse=!!op.useMouse;}
            if(this.matchId&&this.matchPlayers.some(id=>!ids.includes(id))){
                this.matchId='';this.matchPlayers=[];this.state='LOBBY';this.ball.active=false;this.addMsg('OPONENTE DESCONECTOU','#f1c40f',2);
                if(this.isHost)this.networkWrite(()=>ref.child('snapshot').remove());
            }else if(this.isHost&&!wasHost&&this.lastSnapshot){this.matchId='';this.matchPlayers=[];this.state='LOBBY';this.networkWrite(()=>ref.child('snapshot').remove());}
            if(this.isHost&&this.state==='SERVE'&&this.server==='p2'&&op?.serve?.matchId===this.matchId&&op.serve.round===this.roundId&&this.servedIntent?.[opponent]!==op.serve.id){
                this.servedIntent=this.servedIntent||{};this.servedIntent[opponent]=op.serve.id;this.executeAimAssistHit('p2',0,0,MathCore.clamp(Number(op.serve.speed)||80,0,400));this.publishSnapshot();
            }
            if(!this.isHost&&this.lastSnapshot)this.applySnapshot(this.lastSnapshot);
        },
        applySnapshot(data){
            if(!data||this.isHost||!this.isOnline||!data.players?.includes(this.playerId))return;
            if(!data.players.every(id=>this.livePlayers().includes(id)))return;
            const newMatch=this.matchId!==data.id;if(newMatch){this.startGame();this.matchId=data.id;this.resultRecorded=false;}
            this.matchPlayers=data.players;this.roundId=data.round;this.state=data.state;this.server=data.server==='p1'?'p2':'p1';this.rallyCount=Number(data.rally)||0;
            this.score={p1:Number(data.score?.p2)||0,p2:Number(data.score?.p1)||0};
            const b=data.ball;if(b){Object.assign(this.ball,b,{x:-b.x,z:-b.z,vx:-b.vx,vz:-b.vz,spinX:-b.spinX,spinY:-b.spinY,lastHitBy:b.lastHitBy==='p1'?'p2':b.lastHitBy==='p2'?'p1':null,trail:[]});}
        },
        publishSnapshot(){
            if(!this.isOnline||!this.isHost||!this.matchId||!this.roomRef)return;
            const b=this.ball;this.networkWrite(()=>this.roomRef.child('snapshot').set({id:this.matchId,players:this.matchPlayers,round:this.roundId||0,state:this.state,server:this.server,score:{...this.score},rally:this.rallyCount||0,
                ball:{x:b.x,y:b.y,z:b.z,vx:b.vx,vy:b.vy,vz:b.vz,spinX:b.spinX||0,spinY:b.spinY||0,active:!!b.active,lastHitBy:b.lastHitBy||null,bounceCount:b.bounceCount||0},at:firebase.database.ServerValue.TIMESTAMP}));
        },
        connectMultiplayer: function(){
            if(!window.DB){this.isOnline=false;this.state='MODE_SELECT';window.System.msg('ENTRE NA CONTA PARA JOGAR ONLINE');return;}
            if(this.roomRef)return;this.isOnline=true;this.state='LOBBY';this.matchId='';this.matchPlayers=[];this.lastSnapshot=null;this.servedIntent={};this.lastSync=0;
            this.peerId=String(window.System?.playerId||'player')+'_'+(globalThis.crypto?.randomUUID?.()||Math.random().toString(36).slice(2));
            const ref=this.roomRef=window.DB.ref('rooms/'+this.roomId);this.dbRef=ref;this.hostKnown=this.rosterKnown=false;
            const fail=error=>{if(this.roomRef===ref){window.System.msg('SALA INDISPONÍVEL • CONFIRA A CONTA E A CONEXÃO');console.warn('Ping pong room:',error?.code||'connection');}};
            const watch=(path,callback)=>ref.child(path).on('value',snap=>{if(this.roomRef===ref)callback(snap);},fail);
            this.clockRef=window.DB.ref('.info/serverTimeOffset');this.clockRef.on('value',snap=>{this.serverClockOffset=Number(snap.val())||0;this.clockReady=Number.isFinite(snap.val());this.reconcileRoom();},()=>{});
            watch('host',snap=>{this.roomHostId=snap.val()||'';this.hostKnown=true;this.reconcileRoom();});
            watch('players',snap=>{this.remotePlayersData=snap.val()||{};this.rosterKnown=true;this.reconcileRoom();});
            watch('snapshot',snap=>{this.lastSnapshot=snap.val();if(this.lastSnapshot)this.applySnapshot(this.lastSnapshot);else if(this.state==='END'||this.state==='END_WAIT'){this.state='LOBBY';this.matchId='';this.matchPlayers=[];}});
            const own=ref.child('players/'+this.playerId);this.networkWrite(async()=>{await own.onDisconnect().remove();if(this.roomRef!==ref)return;await own.set({name:window.Profile?.username||'Jogador',x:this.p1.x,y:this.p1.y,vx:0,vy:0,useMouse:this.useMouse,lastSeen:firebase.database.ServerValue.TIMESTAMP});});
            this.maintenanceInterval=setInterval(()=>{
                if(this.roomRef!==ref)return;this.networkWrite(()=>own.update({lastSeen:firebase.database.ServerValue.TIMESTAMP}));
                if(this.isHost&&this.clockReady)for(const[id,p]of Object.entries(this.remotePlayersData))if(id!==this.playerId&&this.networkNow()-Number(p.lastSeen||0)>15000)this.networkWrite(()=>ref.child('players/'+id).remove());
            },2000);
        },
        syncMultiplayer: function(){
            if(!this.dbRef||!this.isOnline)return;
            if(Date.now()-this.lastSync>50){this.lastSync=Date.now();this.networkWrite(()=>this.dbRef.child('players/'+this.playerId).update({x:this.p1.x,y:this.p1.y,vx:this.p1.vx,vy:this.p1.vy,useMouse:this.useMouse,lastSeen:firebase.database.ServerValue.TIMESTAMP}));this.publishSnapshot();}
        },

        startGame: function() {
            if (this.roundTimeout) { clearTimeout(this.roundTimeout); this.roundTimeout = null; }
            this.roundId=0;this.state='STARTING';if(window.System?.canvas){this.mouseX=window.System.canvas.width/2;this.mouseY=window.System.canvas.height*0.72;this.p1.prevX=null;this.p1.prevY=null;this.p1.vx=0;this.p1.vy=0;}this.score={p1:0,p2:0};this.server='p1';this.physicsAccumulator=0;this.matchBestRally=0;this.resultRecorded=false;this.matchReward=null;
            this.activeAIProfile = this.isOnline?{...AI_PROFILES.normal}:aiProfile(this.currentFase?.difficulty); this.resetRound();
        },

        updateCameraAdapter: function(w, h) {
            let tensionZoom = Math.min(800, this.rallyCount * 40); 
            if (h > w) { CONF.CAM_Z = -5000 + tensionZoom; CONF.CAM_Y = -2400 + (tensionZoom * 0.3); CONF.CAM_PITCH = 0.35; CONF.FOV = w * 1.8; } 
            else { CONF.CAM_Z = -3800 + tensionZoom; CONF.CAM_Y = -1500; CONF.CAM_PITCH = 0.25; CONF.FOV = 900; }
        },

        update: function(ctx, w, h, pose) {
            try { 
                const now = performance.now(); let dt = this.lastFrameTime ? (now - this.lastFrameTime) : 16; this.lastFrameTime = now;
                if (dt > 100) dt = 16; 
                this.updateCameraAdapter(w, h); 

                if (this.hitstop > 0) { this.hitstop -= dt; dt = 0; }
                if (!this.polyfillDone) { if (!ctx.roundRect) ctx.roundRect = function(x, y, w, h, r) { if(w<2*r)r=w/2; if(h<2*r)r=h/2; ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath(); }; this.polyfillDone = true; }

                if (this.state === 'MODE_SELECT') { this.p1.x = Math.sin(now * 0.002) * 300; this.p2.x = Math.cos(now * 0.002) * 300; } 
                else if (this.state !== 'LOBBY' && this.state !== 'END') {
                    if (this.state === 'IDLE'&&(!this.isOnline||this.isHost)) { this.idleTimer += (dt === 0 ? 16 : dt); if (this.idleTimer > 1000) { this.state = 'SERVE'; this.idleTimer = 0; this.serveTimeout = 0; } }
                    else if (this.state === 'END_WAIT'&&(!this.isOnline||this.isHost)) { this.endTimer += (dt === 0 ? 16 : dt); if (this.endTimer > 2000) { this.state = 'END'; this.publishSnapshot(); this.endTimer = 0; } }
                    if (dt > 0) {
                        this.processPose(pose, w, h);
                        if (this.state.startsWith('CALIB')) this.updateAutoCalibration(dt);
                        if ((this.state==='RALLY'||this.state==='SERVE')&&!(this.trackingLost&&!this.useMouse&&!this.isOnline))this.stepSimulation(dt);
                        else this.physicsAccumulator=0;
                    }
                }

                ctx.save();
                try {
                    if(this.shake > 0 && Number.isFinite(this.shake)) { ctx.translate((Math.random()-0.5)*this.shake, (Math.random()-0.5)*this.shake); this.shake *= 0.9; if(this.shake < 0.5) this.shake = 0; }
                    this.renderScene(ctx, w, h);
                    if(this.trackingLost&&!this.useMouse&&!this.state.startsWith('CALIB')&&this.state!=='MODE_SELECT'){
                      ctx.save();ctx.fillStyle='rgba(7,22,39,.9)';ctx.fillRect(w*.08,h*.28,w*.84,48);ctx.fillStyle='#ffe0a0';ctx.font='bold '+Math.max(11,Math.min(16,w*.033))+'px Arial';ctx.textAlign='center';ctx.fillText('MOSTRE A MÃO E O ANTEBRAÇO À CÂMERA',w/2,h*.28+20,w*.8);ctx.fillStyle='#d6e8ef';ctx.font='12px Arial';ctx.fillText(this.isOnline?'Raquete estável até recuperar a mão':'A bola aguarda recuperar a mão',w/2,h*.28+38,w*.8);ctx.restore();
                    }
                    if (this.flash > 0 && Number.isFinite(this.flash)) { ctx.fillStyle = `rgba(255,255,255,${this.flash})`; ctx.fillRect(0,0,w,h); this.flash -= 0.05; if(this.flash < 0.01) this.flash = 0; }
                    if (this.state === 'MODE_SELECT') this.renderModeSelect(ctx, w, h); else if (this.state === 'LOBBY') this.renderLobby(ctx, w, h); else if (this.state.startsWith('CALIB')) this.renderCalibration(ctx, w, h); else if (this.state === 'END') this.renderEnd(ctx, w, h); else this.renderHUD(ctx, w, h);
                } finally { ctx.restore(); }

                if (this.isOnline) this.syncMultiplayer();

            } catch (e) { console.error("SHIELD V15.0: Crash Prevented ", e); }
            return this.score.p1 || 0;
        },

        stepSimulation: function(elapsed){
            const step=1000/60;this.physicsAccumulator=Math.min(100,(this.physicsAccumulator||0)+elapsed);
            while(this.physicsAccumulator>=step-.001){
                this.physicsAccumulator-=step;
                if(this.state!=='RALLY'&&this.state!=='SERVE'){this.physicsAccumulator=0;break;}
                if(!this.isOnline||this.isHost){this.updatePhysics(step);if(!this.isOnline)this.updateAI();this.updateRules(step);}
                else this.updatePhysicsClient();
            }
        },

        updateAutoCalibration: function(dt) {
            if(this.trackingLost&&this.state!=='CALIB_HAND_SELECT'){this.calibTimer=0;return;}
            const d = dt / 16; this.calibTimer = Math.max(0, this.calibTimer - (10 * d));
            if (this.state === 'CALIB_HAND_SELECT') { if (this.calibHandCandidate) { this.calibTimer += 25 * d; if (this.calibTimer > CONF.HAND_SELECT_TIME) { this.handedness = this.calibHandCandidate; this.state = 'CALIB_TL'; this.calibTimer = 0; this.sfx('coin'); } } } 
            else if (this.state === 'CALIB_TL') { if (Number.isFinite(this.p1.rawX)) { this.calibTimer += 25 * d; if (this.calibTimer > CONF.CALIB_TIME) { this.calib.tlX = this.p1.rawX; this.calib.tlY = this.p1.rawY; this.state = 'CALIB_BR'; this.calibTimer = 0; this.sfx('coin'); } } } 
            else if (this.state === 'CALIB_BR') {
                if (Number.isFinite(this.p1.rawX)) {
                    this.calibTimer += 25 * d;
                    if (this.calibTimer > CONF.CALIB_TIME) {
                        this.calib.brX = this.p1.rawX; this.calib.brY = this.p1.rawY;
                        if (Math.abs(this.calib.tlX - this.calib.brX) < 150) this.calib.brX = this.calib.tlX + 250;
                        if (Math.abs(this.calib.tlY - this.calib.brY) < 150) this.calib.brY = this.calib.tlY + 250;
                        try { localStorage.setItem('tennis_calib_v15', JSON.stringify({ calib: this.calib, hand: this.handedness })); } catch(e) {}
                        this.calibTimer = 0; if (this.isOnline) this.connectMultiplayer(); else this.startGame(); this.sfx('coin');
                    }
                }
            }
        },

        // Inverse of MathCore.project for the player's fixed paddle plane:
        // given a desired screen position, return the world x/y that puts the
        // paddle centre exactly there. This is what makes the paddle follow
        // the finger/mouse 1:1 instead of living in a narrow band of the
        // screen while the finger travels the whole display.
        screenToPaddle: function(sx, sy, w, h, z = -CONF.TABLE_L/2 - 250) {
            const cz = z - CONF.CAM_Z;
            const cosP = Math.cos(CONF.CAM_PITCH), sinP = Math.sin(CONF.CAM_PITCH);
            const v = sy - h/2;
            const denom = CONF.FOV * cosP - v * sinP;
            if (Math.abs(denom) < 1) return null;
            const cy = cz * (v * cosP + CONF.FOV * sinP) / denom;
            const rz = cy * sinP + cz * cosP;
            if (!(rz > 10)) return null;
            const s = CONF.FOV / rz;
            return { x: (sx - w/2) / s, y: cy + CONF.CAM_Y, s };
        },
        // Keep the whole paddle (face + handle) inside the screen and inside
        // the playable band, whatever the input source. Two passes because
        // the drawn size depends on the projected depth.
        clampPaddleToScreen: function(w, h) {
            // Playable world band folded into the screen clamp: never below
            // the floor or lost in the sky (a serve tapped from the bottom
            // of the screen still plays), and the whole paddle stays visible.
            this.p1.x = MathCore.clamp(this.p1.x, -1150, 1150);
            this.p1.y = MathCore.clamp(this.p1.y, -950, 380);
            for (let pass = 0; pass < 3; pass++) {
                const pos = MathCore.project(this.p1.x, this.p1.y, this.p1.z, w, h);
                if (!pos.visible) return;
                const scale = pos.s * CONF.PADDLE_SCALE;
                const rx = 52 * scale, top = 57 * scale, bottom = 80 * scale, margin = 6;
                const cx = MathCore.clamp(pos.x, rx + margin, Math.max(rx + margin, w - rx - margin));
                const yTop = MathCore.project(this.p1.x, -950, this.p1.z, w, h).y;
                const yBottom = MathCore.project(this.p1.x, 380, this.p1.z, w, h).y;
                const cyMin = Math.max(top + margin, h * 0.38, yTop);
                const cyMax = Math.max(cyMin, Math.min(h - bottom - margin, yBottom));
                const cy = MathCore.clamp(pos.y, cyMin, cyMax);
                if (Math.abs(cx - pos.x) < 0.5 && Math.abs(cy - pos.y) < 0.5) break;
                const target = this.screenToPaddle(cx, cy, w, h, this.p1.z);
                if (!target) return;
                this.p1.x = MathCore.clamp(target.x, -1150, 1150);
                this.p1.y = MathCore.clamp(target.y, -950, 380);
            }
        },

        processPose: function(pose, w, h) {
            // Camera adapters may return an array of detections, an array
            // of landmarks or the established {keypoints} object.
            if (Array.isArray(pose)) pose=Array.isArray(pose[0]?.keypoints)?pose[0]:{keypoints:pose};
            this.pose = pose;
            const settings=window.ArcadePlaySettings?.get()||{sensitivity:1,smoothing:.62};
            const poseDt=Math.max(8,Math.min(650,performance.now()-(this.poseAt??performance.now()-16.67))),velocityScale=16.67/poseDt;
            const smooth=1-Math.pow(1-settings.smoothing,poseDt/16.67);
            this.poseAt=performance.now();
            // MoveNet provides pixel coordinates at the actual camera resolution.
            // Normalize to the legacy 640x480 calibration space to preserve all
            // previously saved hand calibrations across phones and webcams.
            const video=window.System?.video;
            const videoW=Math.max(1,Number(video?.videoWidth)||640);
            const videoH=Math.max(1,Number(video?.videoHeight)||480);
            const allPoints=Array.isArray(pose?.keypoints)?pose.keypoints.filter(k=>Number.isFinite(k?.x)&&Number.isFinite(k?.y)):[];
            const unitCoords=allPoints.length>=2&&allPoints.every(k=>k.x>=0&&k.x<=1&&k.y>=0&&k.y<=1);
            const mappedX=(point)=>640*(1-(unitCoords?Number(point.x):Number(point.x)/videoW));
            const mappedY=(point)=>480*(unitCoords?Number(point.y):Number(point.y)/videoH);
            const racketScale=MathCore.project(0,-200,-CONF.TABLE_L/2-300,w,h).s||1,visibleRange=Math.min(CONF.TABLE_W*1.2,Math.max(CONF.TABLE_W*.55,(w/2-32)/racketScale));
            if (this.useMouse) {
                // 1:1 tracking: the paddle centre goes where the pointer is
                // (touch gets a small lift so the finger does not hide the
                // paddle), with sensitivity applied around the screen centre
                // and the whole paddle clamped inside the playable area.
                // No smoothing lag on position; only the swing velocity is
                // lightly filtered so touch jitter cannot fake a smash.
                const lift = this.pointerType === 'touch' ? Math.min(72, h * 0.09) : 0;
                const sx = w/2 + (this.mouseX - w/2) * settings.sensitivity;
                const sy = h/2 + (this.mouseY - lift - h/2) * settings.sensitivity;
                this.p1.z = -CONF.TABLE_L/2 - 250;
                const target = this.screenToPaddle(sx, sy, w, h, this.p1.z);
                if (target) { this.p1.x = target.x; this.p1.y = target.y; }
                this.clampPaddleToScreen(w, h);
                this.p1.elbowX = this.p1.x + 100; this.p1.elbowY = this.p1.y + 300;
                let calcVX = this.p1.x - (Number.isFinite(this.p1.prevX) ? this.p1.prevX : this.p1.x); let calcVY = this.p1.y - (Number.isFinite(this.p1.prevY) ? this.p1.prevY : this.p1.y);
                const rawVX = MathCore.clamp(Number.isFinite(calcVX)?calcVX*velocityScale:0,-280,280);
                const rawVY = MathCore.clamp(Number.isFinite(calcVY)?calcVY*velocityScale:0,-280,280);
                this.p1.vx = MathCore.lerp(Number.isFinite(this.p1.vx)?this.p1.vx:0, rawVX, 0.55);
                this.p1.vy = MathCore.lerp(Number.isFinite(this.p1.vy)?this.p1.vy:0, rawVY, 0.55);
                this.p1.prevX = this.p1.x; this.p1.prevY = this.p1.y;
                return;
            }

            if (this.state === 'CALIB_HAND_SELECT') {
                if (!pose || !pose.keypoints) { this.calibHandCandidate = null; return; }
                const nose = pose.keypoints.find(k => k.name === 'nose'); const leftW = pose.keypoints.find(k => k.name === 'left_wrist'); const rightW = pose.keypoints.find(k => k.name === 'right_wrist');
                this.calibHandCandidate = null;
                if (nose?.score>.35 && leftW?.score>.3 && rightW?.score>.3) {
                    if (leftW.y < nose.y && rightW.y >= nose.y) { this.calibHandCandidate = 'left'; this.p1.rawX = mappedX(leftW); this.p1.rawY = mappedY(leftW); } 
                    else if (rightW.y < nose.y && leftW.y >= nose.y) { this.calibHandCandidate = 'right'; this.p1.rawX = mappedX(rightW); this.p1.rawY = mappedY(rightW); }
                }
                return;
            }

            if(!this.handedness)return;
            const missing=()=>{this.trackingLost=true;this.p1.vx=0;this.p1.vy=0;};
            if (!pose || !pose.keypoints){missing();return;}
            const wrist = pose.keypoints.find(k => k.name === this.handedness + '_wrist' && k.score > 0.35);
            const elbow = pose.keypoints.find(k => k.name === this.handedness + '_elbow' && k.score > 0.3);

            if (!wrist){missing();return;}
            if (wrist) {
                const reacquired=this.trackingLost;
                this.trackingLost=false;
                this.p1.rawX = mappedX(wrist); this.p1.rawY = mappedY(wrist);
                if (!this.state.startsWith('CALIB')) {
                    let minX = Math.min(this.calib.tlX, this.calib.brX); let maxX = Math.max(this.calib.tlX, this.calib.brX);
                    let minY = Math.min(this.calib.tlY, this.calib.brY); let maxY = Math.max(this.calib.tlY, this.calib.brY);
                    let rangeX = Math.max(200, Math.abs(maxX - minX)); let rangeY = Math.max(150, Math.abs(maxY - minY));
                    let nx = MathCore.clamp((this.p1.rawX - minX) / rangeX, -0.5, 1.5); let ny = MathCore.clamp((this.p1.rawY - minY) / rangeY, -0.5, 1.5);

                    nx=MathCore.clamp(.5+(nx-.5)*settings.sensitivity,0,1);ny=MathCore.clamp(.5+(ny-.5)*settings.sensitivity,0,1);
                    let targetX = MathCore.lerp(-visibleRange,visibleRange,nx); let targetY = MathCore.lerp(-800, 300, ny);
                    if (!Number.isFinite(targetX)) targetX = 0; if (!Number.isFinite(targetY)) targetY = -200;

                    // Hold still against sensor noise, then open the filter as
                    // the real wrist accelerates. The score uses raw motion,
                    // so settling interpolation cannot invent another stroke.
                    const previous=this.racketSample,reset=reacquired||!previous;
                    const sensorSpeed=reset?0:Math.hypot(this.p1.rawX-previous.x,this.p1.rawY-previous.y)*1000/poseDt;
                    const cutoff=1.2+settings.smoothing*2+Math.min(32,sensorSpeed*.012);
                    const response=reset?1:1-Math.exp(-2*Math.PI*cutoff*poseDt/1000);
                    this.p1.x = MathCore.lerp(Number.isFinite(this.p1.x)?this.p1.x:0,targetX,response);
                    this.p1.y = MathCore.lerp(Number.isFinite(this.p1.y)?this.p1.y:-200,targetY,response);
                    this.p1.z = -CONF.TABLE_L/2 - 300;
                    this.clampPaddleToScreen(w, h);

                    if (elbow) {
                        let nex = MathCore.clamp((mappedX(elbow) - minX) / rangeX, -0.5, 1.5); let ney = MathCore.clamp((mappedY(elbow) - minY) / rangeY, -0.5, 1.5);
                        let targetEx = MathCore.lerp(-CONF.TABLE_W*1.2, CONF.TABLE_W*1.2, nex); let targetEy = MathCore.lerp(-800, 300, ney);
                        if (!Number.isFinite(targetEx)) targetEx = targetX; if (!Number.isFinite(targetEy)) targetEy = targetY + 300;
                        this.p1.elbowX = MathCore.lerp(this.p1.elbowX || targetEx, Number.isFinite(targetEx) ? targetEx : targetX, 0.85);
                        this.p1.elbowY = MathCore.lerp(Number.isFinite(this.p1.elbowY)?this.p1.elbowY:targetEy, Number.isFinite(targetEy) ? targetEy : targetY, 0.62);
                        // Arm vector rotates the rendered virtual racket. This is
                        // wrist+elbow pose tracking, not object/remote recognition.
                        const dx=this.p1.x-this.p1.elbowX,dy=this.p1.y-this.p1.elbowY;
                        this.p1.racketTilt=MathCore.clamp(Math.atan2(dx,Math.abs(dy)+1)*0.8,-0.65,0.65);
                    } else { this.p1.elbowX = this.p1.x + (this.handedness === 'right' ? 150 : -150); this.p1.elbowY = this.p1.y + 300; }

                    if(reacquired){this.p1.prevX=this.p1.x;this.p1.prevY=this.p1.y;}
                    let calculatedVelX = this.p1.x - (Number.isFinite(this.p1.prevX) ? this.p1.prevX : this.p1.x);
                    let calculatedVelY = this.p1.y - (Number.isFinite(this.p1.prevY) ? this.p1.prevY : this.p1.y);

                    const rawVX=reset?0:(targetX-previous.targetX)*velocityScale,rawVY=reset?0:(targetY-previous.targetY)*velocityScale;
                    this.p1.vx = MathCore.clamp(Number.isFinite(rawVX)?rawVX:0,-350,350);
                    this.p1.vy = MathCore.clamp(Number.isFinite(rawVY)?rawVY:0,-350,350);
                    this.racketSample={x:this.p1.rawX,y:this.p1.rawY,targetX,targetY};
                    this.p1.prevX = this.p1.x; this.p1.prevY = this.p1.y;

                    if (this.state === 'SERVE' && this.server === 'p1') { if (this.p1.vy < -25) this.executeAimAssistHit('p1', 0, 0, Math.abs(this.p1.vy)); }
                }
            }
        },

        executeAimAssistHit: function(who, offX=0, offY=0, handSpeed=0) {
            if(this.isOnline&&!this.isHost){if(who==='p1'&&this.state==='SERVE'&&this.server==='p1'&&this.roomRef)this.networkWrite(()=>this.roomRef.child('players/'+this.playerId+'/serve').set({id:this.playerId+'_'+this.networkNow(),matchId:this.matchId,round:this.roundId,speed:MathCore.clamp(handSpeed,0,400)}));return;}
            const isP1 = who === 'p1'; const paddle = isP1 ? this.p1 : this.p2;
            if (this.state === 'SERVE' && this.server === who) {
                this.ball.x = paddle.x;
                this.ball.y = MathCore.clamp(paddle.y - 50, -700, 300);
                this.ball.z = isP1 ? paddle.z + 50 : CONF.TABLE_L/2 + 100;
            }
            let velX = Number.isFinite(paddle.vx) ? paddle.vx : 0; 
            let velY = this.isOnline?Number(paddle.vy)||0:isP1 ? (Number.isFinite(paddle.vy) ? paddle.vy : 0) : (Number.isFinite(paddle.vz) ? paddle.vz * 0.15 : 0);
            // Swing is the real paddle speed, on one scale for every input.
            // (Before, mouse hits were forced to at least 240, so EVERY touch
            // return was a "SUPER CORTADA" crossing the table in ~12 frames.)
            let swing = MathCore.clamp(Number.isFinite(handSpeed) ? handSpeed : 0, 0, 280);
            if (!isP1 && !this.isOnline) swing = Math.min(swing, this.activeAIProfile.swingCap + Math.min(40, this.rallyCount * 2));

            // Gradual acceleration: a long rally gets faster, but the ball
            // never becomes unreactable (floor of 24 frames to cross).
            const rallyFactor = 1 + Math.min(this.rallyCount, 24) * 0.016;
            let force = 70 + swing * 0.55;

            const isSmash = swing >= 175 && (this.ball.y < -180 || swing >= 225);
            const isBlock = swing < 18 && !this.useMouse;

            if (isSmash) { force *= 1.2; this.shake = 12; this.flash = 0.25; this.hitstop = 24; if(isP1) this.addMsg(swing >= 235 ? "SUPER CORTADA!" : "CORTADA!", "#ff6a2a"); }
            else if (isBlock) { force = 50; if(isP1) this.addMsg("DEFESA", "#c8ddeb"); this.shake = 1; }
            else { this.shake = 3; }

            this.playHitSound(force, this.rallyCount); this.ball.active = true; this.ball.lastHitBy = who;

            let targetZ = isP1 ? (CONF.TABLE_L/2 - 200) : (-CONF.TABLE_L/2 + 200);
            // Rebound follows the contact point: edge of the paddle sends the
            // ball to that side, centre sends it straight; paddle motion adds
            // a measured amount of angle instead of saturating to the corner.
            let impactFactor = MathCore.clamp(offX / (CONF.PADDLE_HITBOX * 0.72), -1.0, 1.0);
            let targetX = (impactFactor * (CONF.TABLE_W * 0.42)) + (MathCore.clamp(velX, -120, 120) * 0.55);
            if (!isP1 && !this.isOnline) {
                // The CPU aims with human error that grows with the pressure of
                // the incoming ball, so it can miss the table like a person.
                const pressure = 0.55 + Math.min(1, Math.abs(this.ball.vz) / 130) * 0.75 + Math.min(this.rallyCount, 15) * 0.02;
                let aimError = (Math.random() * 2 - 1) * this.activeAIProfile.aimError * pressure;
                if (Math.random() < 0.12) aimError *= 1.8;
                targetX = MathCore.clamp(targetX + aimError, -CONF.TABLE_W/2 - 230, CONF.TABLE_W/2 + 230);
            } else {
                targetX = MathCore.clamp(targetX, -CONF.TABLE_W/2 + 70, CONF.TABLE_W/2 - 70);
            }

            // Contact height shapes the shot: hitting above the paddle centre
            // is flatter/faster, below it lifts a slower, safer arc.
            const contactFactor = MathCore.clamp(1 + offY / 1100, 0.9, 1.14);
            let timeToReach;
            if (isBlock) timeToReach = 72;
            else timeToReach = MathCore.lerp(54, 30, swing / 280) * contactFactor / rallyFactor;
            if (isSmash) timeToReach = Math.min(27, timeToReach);
            timeToReach = Math.max(24, timeToReach);

            let dx = targetX - this.ball.x; let dz = targetZ - this.ball.z; let dy = CONF.TABLE_Y - this.ball.y;

            this.ball.vx = dx / timeToReach; this.ball.vz = dz / timeToReach; this.ball.vy = (dy - (0.5 * CONF.GRAVITY * timeToReach * timeToReach)) / timeToReach;

            let timeToNet = Math.abs((0 - this.ball.z) / this.ball.vz);
            if (timeToNet > 0 && timeToNet < timeToReach) { let yAtNet = this.ball.y + (this.ball.vy * timeToNet) + (0.5 * CONF.GRAVITY * timeToNet * timeToNet); if (yAtNet > -(CONF.NET_H + 20)) { this.ball.vy -= 10; } }

            if (velY < -80 && isP1 && !isBlock && !this.useMouse) {
                timeToReach *= 1.6; this.ball.vx = dx / timeToReach; this.ball.vz = dz / timeToReach; this.ball.vy = (dy - (0.5 * CONF.GRAVITY * timeToReach * timeToReach)) / timeToReach; if(isP1) this.addMsg("BALÃO!", "#f1c40f");
            }

            // Spin (Magnus), capped so curve cannot defeat the aim or bend
            // the ball into an impossible trajectory.
            this.ball.spinY = MathCore.clamp(velX * 0.22, -55, 55);
            this.ball.spinX = MathCore.clamp(velY * 0.22, -55, 55);

            this.lastHitter = who; this.ball.bounceCount = 0; this.rallyCount++; this.state = 'RALLY';
            
            // --- INJEÇÃO 20/10: REAÇÃO DA TORCIDA ---
            if (this.rallyCount === 10) { this.addMsg("TORCIDA À LOUCURA!", "#f1c40f", 1); this.playHitSound(800, 20); if(window.Gfx) window.Gfx.shakeScreen(10); }
            // ----------------------------------------

            let pColor = isSmash ? '#ff4500' : (isP1 ? '#e74c3c' : '#3498db');
            this.spawnParticles(this.ball.x, this.ball.y, this.ball.z, isSmash ? 30 : 10, pColor); 
            if(isP1&&!this.isOnline)this.calculateAITarget();
        },

        updatePhysicsClient: function() {
            if (!this.ball.active) return; const b = this.ball; b.prevY = b.y;
            b.x += b.vx; b.y += b.vy; b.z += b.vz;
            if (b.y >= CONF.TABLE_Y && b.prevY < CONF.TABLE_Y && Math.abs(b.x) <= CONF.TABLE_W/2 && Math.abs(b.z) <= CONF.TABLE_L/2) { b.y = CONF.TABLE_Y; b.vy = -Math.abs(b.vy) * CONF.BOUNCE_LOSS; this.spawnParticles(b.x, CONF.TABLE_Y, b.z, 5, '#fff'); this.playHitSound(100, this.rallyCount); }
            if (Math.abs(b.vz) > 20) { this.ball.trail.push({x:b.x, y:b.y, z:b.z, a:1.0}); if (this.ball.trail.length > 20) this.ball.trail.shift(); }
            this.checkPaddleHitClient();
        },

        updatePhysics: function(dt) {
            if (!this.ball.active) return;
            const b = this.ball; if (!Number.isFinite(b.x) || !Number.isFinite(b.y) || !Number.isFinite(b.z)) { this.resetRound(); return; }
            b.prevY = b.y; b.vy += CONF.GRAVITY;

            const currentSpeed = Math.sqrt(b.vx**2 + b.vy**2 + b.vz**2); let steps = currentSpeed > 50 ? 3 : 1; 
            
            for(let s=0; s<steps; s++) {
                const previousY = b.y;
                // --- INJEÇÃO 20/10: APLICAR EFEITO (MAGNUS) ---
                b.vx += (b.spinY || 0) * 0.0012; b.vy += (b.spinX || 0) * 0.0012;
                b.spinY *= 0.99; b.spinX *= 0.99;
                // ----------------------------------------------
                b.x += b.vx / steps; b.y += b.vy / steps; b.z += b.vz / steps;

                if ((b.z > 0 && b.lastHitBy === 'p1') || (b.z < 0 && b.lastHitBy === 'p2')) b.lastHitBy = null;

                if (b.y >= CONF.TABLE_Y && previousY < CONF.TABLE_Y) { 
                    if (Math.abs(b.x) <= CONF.TABLE_W/2 && Math.abs(b.z) <= CONF.TABLE_L/2) {
                        b.y = CONF.TABLE_Y; b.vy = -Math.abs(b.vy) * CONF.BOUNCE_LOSS; 
                        this.spawnParticles(b.x, CONF.TABLE_Y, b.z, 8, '#fff'); this.playHitSound(currentSpeed * 1.5, this.rallyCount);
                        const side = b.z < 0 ? 'p1' : 'p2';
                        if (this.lastHitter === side) { this.scorePoint(side === 'p1' ? 'p2' : 'p1', "DOIS TOQUES"); return; } 
                        else { this.ball.bounceCount++; if(this.ball.bounceCount >= 2) { this.scorePoint(side === 'p1' ? 'p2' : 'p1', "PONTO!"); return; } }
                    }
                }
                this.checkPaddleHit();
            }

            if (b.z < this.p1.z - 300) { if (this.ball.bounceCount === 0 && this.lastHitter === 'p2') this.scorePoint('p1', "FORA!"); else this.scorePoint('p2', "PASSOU!"); return; }
            if (b.z > this.p2.z + 300) { if (this.ball.bounceCount === 0 && this.lastHitter === 'p1') this.scorePoint('p2', "FORA!"); else this.scorePoint('p1', "PONTO!"); return; }
            if (b.y > CONF.FLOOR_Y) { if (this.ball.bounceCount === 0) this.scorePoint(this.lastHitter === 'p1' ? 'p2' : 'p1', "FORA!"); else this.scorePoint(this.lastHitter, "PONTO!"); return; }
            if (Math.abs(b.z) < 20 && b.y > -CONF.NET_H && b.y < CONF.TABLE_Y) { b.vz *= -0.2; b.vx *= 0.5; this.shake = 5; this.playHitSound(100); b.lastHitBy = null; }
            if (Math.abs(b.vz) > 20) { this.ball.trail.push({x:b.x, y:b.y, z:b.z, a:1.0}); if (this.ball.trail.length > 20) this.ball.trail.shift(); }
        },

        checkPaddleHitClient: function() {
            if (this.ball.vz < 0 && this.ball.lastHitBy !== 'p1') {
                if (this.ball.z < this.p1.z + 400 && this.ball.z > this.p1.z - 200) {
                    let dx = this.ball.x - this.p1.x; let dy = this.ball.y - this.p1.y; let speed = Math.sqrt(this.p1.vx**2 + this.p1.vy**2);
                    if (Math.sqrt(dx*dx + dy*dy) < CONF.PADDLE_HITBOX) { this.executeAimAssistHit('p1', dx, dy, speed + 25); }
                }
            }
        },

        checkPaddleHit: function() {
            if (this.ball.vz < 0 && this.ball.lastHitBy !== 'p1') {
                if (this.ball.z < this.p1.z + 400 && this.ball.z > this.p1.z - 200) {
                    let dx = this.ball.x - this.p1.x; let dy = this.ball.y - this.p1.y; let dist = Math.sqrt(dx*dx + dy*dy); let handSpeed = Math.sqrt(this.p1.vx**2 + this.p1.vy**2);
                    if (this.useMouse) { if (dist < CONF.PADDLE_HITBOX) this.executeAimAssistHit('p1', dx, dy, handSpeed + 25); } 
                    else { if (handSpeed > 25 && dist < CONF.PADDLE_HITBOX * 1.5) { this.executeAimAssistHit('p1', dx, dy, handSpeed); } else if (dist < CONF.PADDLE_HITBOX * 0.4) { this.executeAimAssistHit('p1', dx, dy, 5); } }
                }
            }
            if (this.ball.vz > 0 && this.ball.lastHitBy !== 'p2') {
                if (this.ball.z > this.p2.z - 400 && this.ball.z < this.p2.z + 200) {
                    let dx = this.ball.x - this.p2.x; let dy = this.ball.y - this.p2.y;
                    const speed=Math.hypot(this.p2.vx||0,this.p2.vy||0);if(this.isOnline){const dist=Math.hypot(dx,dy);if(this.remoteUsesMouse&&dist<CONF.PADDLE_HITBOX)this.executeAimAssistHit('p2',dx,dy,speed+25);else if(!this.remoteUsesMouse&&((speed>25&&dist<CONF.PADDLE_HITBOX*1.5)||dist<CONF.PADDLE_HITBOX*.4))this.executeAimAssistHit('p2',dx,dy,speed>25?speed:5);}else if(Math.hypot(dx,dy)<CONF.PADDLE_HITBOX*.8)this.executeAimAssistHit('p2',dx,dy,35+Math.random()*55+this.rallyCount*3);
                }
            }
        },

        updateRules: function(dt) {
            if (this.state === 'SERVE') {
                this.serveTimeout += dt || 16;
                if (this.server === 'p1') { this.ball.x = Number.isFinite(this.p1.x) ? this.p1.x : 0; this.ball.y = Number.isFinite(this.p1.y) ? this.p1.y - 50 : -200; this.ball.z = Number.isFinite(this.p1.z) ? this.p1.z + 50 : -CONF.TABLE_L/2 - 150; } 
                else { this.ball.x = Number.isFinite(this.p2.x) ? this.p2.x : 0; this.ball.y = -200; this.ball.z = CONF.TABLE_L/2 + 100; }
                if (this.serveTimeout > 4000) {
                    if (this.server === 'p1') { this.addMsg("SAQUE AUTOMÁTICO", "#fff", 1); this.executeAimAssistHit('p1', 0, 0, 90); } 
                    else { if (!this.isOnline || this.isHost) this.executeAimAssistHit('p2', 0, 0, 70); }
                    this.serveTimeout = 0;
                }
            }
        },

        // The CPU reads the incoming ball once, with a human-sized error that
        // grows with ball speed and rally pressure, then makes a single late
        // correction after its reaction delay. It no longer re-reads the ball
        // every 4 frames, which used to erase its error and make it perfect.
        calculateAITarget: function(correction = false) {
            if (this.isOnline && !this.isHost) return;
            let predX = MathCore.predictX(this.ball, this.p2.z); let predY = MathCore.predictY(this.ball, this.p2.z);
            if (!Number.isFinite(predX)) predX = 0; if (!Number.isFinite(predY)) predY = -200;
            const profile = this.activeAIProfile;
            const pressure = 0.55 + Math.min(1, Math.abs(this.ball.vz) / 120) * 0.8 + Math.min(this.rallyCount, 15) * 0.025;
            let errorScale = (correction ? 0.7 : 1) * pressure;
            if (!correction && Math.random() < 0.15) errorScale *= 1.9; // occasional bad read
            const errX = (Math.random() * 2 - 1) * profile.error * errorScale;
            const errY = (Math.random() * 2 - 1) * profile.error * 0.55 * errorScale;
            this.p2.targetX = MathCore.clamp(predX + errX, -CONF.TABLE_W/2 - 320, CONF.TABLE_W/2 + 320);
            this.p2.targetY = MathCore.clamp(predY + errY, -650, 0);
            if (!correction) { this.aiRecalcCounter = 0; this.aiCorrected = false; this.aiWait = profile.reaction; }
        },

        updateAI: function() {
            if (this.isOnline) return;
            if (this.state === 'RALLY' && this.ball.vz > 0 && !this.aiCorrected) {
                this.aiRecalcCounter++;
                if (this.aiRecalcCounter >= this.activeAIProfile.reaction) { this.calculateAITarget(true); this.aiCorrected = true; }
            }
            const ai = this.p2;
            const profile = this.activeAIProfile;
            // Reaction time: before starting toward the read, the CPU only
            // recovers toward centre. A placed ball can beat it on travel.
            if (this.state === 'RALLY' && this.ball.vz > 0 && this.aiWait > 0) {
                this.aiWait--;
                const recover = Math.sign(0 - ai.x) * Math.min(Math.abs(ai.x), profile.maxSpeed * 0.35);
                ai.vx = recover; ai.vy = Math.sign(-200 - ai.y) * Math.min(Math.abs(-200 - ai.y), profile.maxSpeed * 0.35);
                ai.x += ai.vx; ai.y += ai.vy;
                return;
            }
            // Capped travel speed, scaled by the mild in-match adaptation.
            const maxSpeed = profile.maxSpeed * (profile.speed / profile.baseSpeed);
            let dx = (ai.targetX || 0) - ai.x; let dy = (ai.targetY || -200) - ai.y; let dist = Math.hypot(dx, dy);
            if (dist > 1) {
                // Proportional approach (fast when far, settles when close),
                // never above the cap: a well-placed ball can beat it.
                const moveSpeed = Math.min(dist * profile.speed * 1.6, maxSpeed, dist);
                ai.vx = (dx / dist) * moveSpeed; ai.vy = (dy / dist) * moveSpeed;
            } else { ai.vx = 0; ai.vy = 0; }
            ai.x += ai.vx; ai.y += ai.vy;
            ai.x = MathCore.clamp(ai.x, -CONF.TABLE_W/2 - 380, CONF.TABLE_W/2 + 380);
            ai.y = MathCore.clamp(ai.y, -650, 0);
            if (this.ball.vz < 0) { ai.targetX = 0; ai.targetY = -200; }
        },

        scorePoint: function(winner, txt) {
            if (this.state !== 'RALLY') return; 
            this.score[winner]++; this.addMsg(txt, winner === 'p1' ? "#2ecc71" : "#ff5b4d", 2); this.sfx(winner === 'p1' ? 'coin' : 'error');
            this.matchBestRally=Math.max(this.matchBestRally||0,this.rallyCount);
            this.ball.active = false; this.rallyCount = 0;
            if (winner === 'p2') this.activeAIProfile.speed = Math.min(this.activeAIProfile.speed * 1.02, this.activeAIProfile.baseSpeed * 1.25);
            else this.activeAIProfile.speed = Math.max(this.activeAIProfile.speed * 0.985, this.activeAIProfile.baseSpeed * 0.9);
            if ((this.score.p1>=11||this.score.p2>=11)&&Math.abs(this.score.p1-this.score.p2)>=2){this.state='END_WAIT';this.endTimer=0;this.recordResult();}
            else{const total=this.score.p1+this.score.p2;this.server=(this.score.p1>=10&&this.score.p2>=10?total%2:Math.floor(total/2)%2)?'p2':'p1';this.resetRound();}
        },

        recordResult:function(){if(this.resultRecorded)return;this.resultRecorded=true;if(!this.isOnline)this.matchReward=window.Profile?.addReward?.(this.score.p1*100,this.score.p1>this.score.p2,0)||null;},

        resetRound: function() {
            this.roundId=(this.roundId||0)+1;this.state = 'IDLE'; this.idleTimer = 0; this.endTimer = 0; this.serveTimeout = 0;
            this.ball.active = false; this.ball.vx = 0; this.ball.vy = 0; this.ball.vz = 0; this.ball.x = 0; this.ball.y = -300; this.ball.z = 0;
            this.ball.lastHitBy = null; this.ball.bounceCount = 0; this.ball.trail = []; this.lastHitter = null; this.aiRecalcCounter = 0; this.aiCorrected = false; this.aiWait = 0; this.p2.targetX = 0; this.p2.targetY = -200;
        },

        safeCircle: function(ctx, x, y, r, color) { if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(r) && r > 0.1) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.fill(); } },
        safeEllipse: function(ctx, x, y, rx, ry, color) { if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(rx) && Number.isFinite(ry) && rx > 0.1 && ry > 0.1) { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI*2); ctx.fill(); } },
        safeDrawPoly: function(ctx, points, color, strokeColor) {
            for(let p of points) { if(!p.visible || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return; }
            ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(points[0].x, points[0].y); for(let i=1; i<points.length; i++) ctx.lineTo(points[i].x, points[i].y); ctx.closePath(); ctx.fill();
            if (strokeColor) { ctx.strokeStyle = strokeColor; ctx.lineWidth = Math.max(1, 3 * points[0].s); ctx.stroke(); }
        },

        drawEnvironment: function(ctx, w, h) {
            const ambience=ctx.createLinearGradient(0,0,0,h);
            ambience.addColorStop(0,'#101b37');ambience.addColorStop(.55,'#213e53');ambience.addColorStop(1,'#071d32');
            ctx.fillStyle=ambience;ctx.fillRect(0,0,w,h);
            let wTL = MathCore.project(-8000, -4000, 6000, w, h); let wTR = MathCore.project(8000, -4000, 6000, w, h);
            let wBL = MathCore.project(-8000, CONF.FLOOR_Y, 6000, w, h); let wBR = MathCore.project(8000, CONF.FLOOR_Y, 6000, w, h);
            this.safeDrawPoly(ctx, [wTL, wTR, wBR, wBL], "#1e293b");

            const f1 = MathCore.project(-8000, CONF.FLOOR_Y, 6000, w, h); const f2 = MathCore.project(8000, CONF.FLOOR_Y, 6000, w, h);
            const f3 = MathCore.project(8000, CONF.FLOOR_Y, -4000, w, h); const f4 = MathCore.project(-8000, CONF.FLOOR_Y, -4000, w, h);
            this.safeDrawPoly(ctx, [f1, f2, f3, f4], "#8b5a2b");

            const c1 = MathCore.project(-3000, CONF.FLOOR_Y, 4000, w, h); const c2 = MathCore.project(3000, CONF.FLOOR_Y, 4000, w, h);
            const c3 = MathCore.project(3000, CONF.FLOOR_Y, -3000, w, h); const c4 = MathCore.project(-3000, CONF.FLOOR_Y, -3000, w, h);
            const paint=ctx.createLinearGradient(0,h*.4,0,h);
            paint.addColorStop(0,'#c85059');paint.addColorStop(1,'#7b233b');
            this.safeDrawPoly(ctx,[c1,c2,c3,c4],paint); 
            if (c1.visible && c2.visible && c3.visible && c4.visible) { ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = Math.max(2, 4 * c1.s); ctx.beginPath(); ctx.moveTo(c1.x, c1.y); ctx.lineTo(c2.x, c2.y); ctx.lineTo(c3.x, c3.y); ctx.lineTo(c4.x, c4.y); ctx.closePath(); ctx.stroke(); }
        },

        renderModeSelect: function(ctx, w, h) {
            ctx.fillStyle = "rgba(10, 20, 30, 0.85)"; ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = "white"; ctx.textAlign = "center"; ctx.font = "bold " + Math.min(42,Math.max(22,w*.075)) + "px 'Russo One'"; ctx.fillText("PING PONG • ARENA", w/2, h * 0.13,Math.max(150,w-26));
            const rows = [0.22, 0.36, 0.50, 0.64, 0.78];
            const colors = ["#e67e22", "#d35400", "#2ecc71", "#27ae60", "#2471a3"];
            const labels = ["OFFLINE (CÂMERA)", "OFFLINE (DEDO)", "ONLINE (CÂMERA)", "ONLINE (DEDO)",
                document.fullscreenElement ? "⛶ SAIR DA TELA CHEIA" : "⛶ TELA CHEIA"];
            const bw = Math.min(320, w - 28);
            rows.forEach((row, i) => { ctx.fillStyle = colors[i]; ctx.fillRect(w/2 - bw/2, h * row, bw, 50); });
            ctx.fillStyle = "white"; ctx.font = "bold " + Math.min(18,Math.max(12,w*.034)) + "px 'Russo One'";
            labels.forEach((label, i) => ctx.fillText(label, w/2, h * rows[i] + 32, bw - 12));
            ctx.fillStyle = "#c8ddeb"; ctx.font = "bold " + Math.min(14,Math.max(11,w*.03)) + "px Arial";
            ctx.fillText("Arraste para mover a raquete • toque para sacar", w/2, Math.min(h - 14, h * 0.78 + 76), Math.max(150, w - 26));
        },

        renderLobby: function(ctx, w, h) {
            ctx.fillStyle = "rgba(10,15,20,0.95)"; ctx.fillRect(0,0,w,h); ctx.fillStyle = "#fff"; ctx.textAlign="center"; 
            if (this.isHost) {
                const pids=this.livePlayers();const pCount=pids.length;
                ctx.font = "30px 'Russo One'"; ctx.fillText("SALA MULTIPLAYER", w/2, h*0.2);
                ctx.font = "16px sans-serif"; ctx.fillStyle = "#ccc"; ctx.fillText(`JOGADORES CONECTADOS: ${pCount}/2`, w/2, h*0.3);
                pids.forEach((pid, i) => { ctx.fillStyle = pid === this.playerId ? "#f1c40f" : "#3498db"; ctx.font = "bold 20px sans-serif"; ctx.fillText(pid === this.playerId ? "VOCÊ (HOST)" : "OPONENTE", w/2, h*0.4 + (i*40)); });
                if (pCount >= 2) { ctx.fillStyle = "#2ecc71"; ctx.fillRect(w/2 - 160, h*0.7, 320, 70); ctx.fillStyle = "white"; ctx.font = "bold 24px 'Russo One'"; ctx.fillText("INICIAR PARTIDA", w/2, h*0.7 + 45); } 
                else { ctx.fillStyle = "#e67e22"; ctx.font = "bold 20px 'Russo One'"; ctx.fillText("AGUARDANDO OPONENTE...", w/2, h*0.7 + 40); }
            } else {
                ctx.font = "bold 30px 'Russo One'"; ctx.fillStyle = "#2ecc71"; ctx.fillText("CONECTADO!", w/2, h*0.4);
                ctx.fillStyle = "#fff"; ctx.font = "18px sans-serif"; ctx.fillText("AGUARDANDO HOST INICIAR...", w/2, h*0.5);
            }
        },

        renderScene: function(ctx, w, h) {
            this.drawEnvironment(ctx, w, h);
            if (this.state === 'RALLY' && this.rallyCount > 2) { ctx.fillStyle = "rgba(255, 255, 255, 0.04)"; ctx.font = "bold " + Math.min(130, w*.34) + "px sans-serif"; ctx.textAlign = "center"; ctx.fillText(this.rallyCount, w/2, h/2 + 44); }
            this.drawTable(ctx, w, h); this.drawPaddle(ctx, this.p2, false, w, h); this.drawBall(ctx, w, h);
            if (!this.state.startsWith('CALIB')) { ctx.globalAlpha = 0.6; this.drawPlayerArm(ctx, w, h); ctx.globalAlpha = 1.0; this.drawPaddle(ctx, this.p1, true, w, h); }
            this.drawParticles(ctx, w, h);
        },
        
        drawPlayerArm: function(ctx, w, h) {
            if(!this.handedness || this.useMouse) return; 
            const pWrist = MathCore.project(this.p1.x, this.p1.y, this.p1.z, w, h); const pElbow = MathCore.project(this.p1.elbowX, this.p1.elbowY, this.p1.z + 400, w, h);
            if (pWrist.visible && pElbow.visible && Number.isFinite(pWrist.x) && Number.isFinite(pElbow.x)) { ctx.strokeStyle = "#d2b48c"; ctx.lineWidth = Math.max(1, 20 * pWrist.s); ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(pElbow.x, pElbow.y); ctx.lineTo(pWrist.x, pWrist.y); ctx.stroke(); this.safeCircle(ctx, pWrist.x, pWrist.y, 10 * pWrist.s, "#d2b48c"); }
        },

        drawTable: function(ctx, w, h) {
            const hw = CONF.TABLE_W/2; const hl = CONF.TABLE_L/2; const th = 60; const legH = CONF.FLOOR_Y; 
            const drawLeg = (x, z) => { const legW = 30; const p1 = MathCore.project(x-legW, th, z-legW, w, h); const p2 = MathCore.project(x+legW, th, z-legW, w, h); const p3 = MathCore.project(x+legW, legH, z-legW, w, h); const p4 = MathCore.project(x-legW, legH, z-legW, w, h); this.safeDrawPoly(ctx, [p1, p2, p3, p4], "#111"); };
            drawLeg(-hw+150, -hl+300); drawLeg(hw-150, -hl+300); drawLeg(-hw+150, hl-300); drawLeg(hw-150, hl-300);

            const c1 = MathCore.project(-hw, 0, -hl, w, h); const c2 = MathCore.project(hw, 0, -hl, w, h); const c3 = MathCore.project(hw, 0, hl, w, h); const c4 = MathCore.project(-hw, 0, hl, w, h);
            const c1b = MathCore.project(-hw, th, -hl, w, h); const c2b = MathCore.project(hw, th, -hl, w, h); const c3b = MathCore.project(hw, th, hl, w, h); const c4b = MathCore.project(-hw, th, hl, w, h);

            if (!c1.visible || !Number.isFinite(c1.x)) return;
            this.safeDrawPoly(ctx, [c1, c2, c2b, c1b], "#0c2a4d"); this.safeDrawPoly(ctx, [c2, c3, c3b, c2b], "#0a3d62"); this.safeDrawPoly(ctx, [c4, c1, c1b, c4b], "#0a3d62"); 
            
            const topGrad = ctx.createLinearGradient(0, c1.y, 0, c3.y); topGrad.addColorStop(0, '#1e6091'); topGrad.addColorStop(1, '#184e77');
            this.safeDrawPoly(ctx, [c1, c2, c3, c4], topGrad, "#fff");
            
            const m1 = MathCore.project(0, 0, -hl, w, h); const m2 = MathCore.project(0, 0, hl, w, h);
            if (m1.visible && m2.visible && Number.isFinite(m1.x) && Number.isFinite(m2.x)) { ctx.lineWidth = Math.max(1, 2 * c1.s); ctx.beginPath(); ctx.moveTo(m1.x, m1.y); ctx.lineTo(m2.x, m2.y); ctx.stroke(); }

            const n1 = MathCore.project(-hw-80, 0, 0, w, h); const n2 = MathCore.project(hw+80, 0, 0, w, h);
            const n1t = MathCore.project(-hw-80, -CONF.NET_H, 0, w, h); const n2t = MathCore.project(hw+80, -CONF.NET_H, 0, w, h);
            this.safeDrawPoly(ctx, [n1, n2, n2t, n1t], "rgba(255, 255, 255, 0.4)", "#ecf0f1");
        },

        drawPaddle: function(ctx, paddle, isPlayer, w, h) {
            const pos = MathCore.project(paddle.x, paddle.y, paddle.z, w, h); if (!pos.visible || !Number.isFinite(pos.x)) return;
            const scale = pos.s * CONF.PADDLE_SCALE;
            const sPos = MathCore.project(paddle.x, CONF.FLOOR_Y, paddle.z, w, h);
            if (sPos.visible && Number.isFinite(sPos.x)) this.safeEllipse(ctx, sPos.x, sPos.y, 45*sPos.s, 15*sPos.s, "rgba(0,0,0,0.5)");
            if(Number.isFinite(scale) && scale > 0.1) {
                ctx.save();
                ctx.translate(pos.x,pos.y);
                ctx.rotate(isPlayer&&!this.useMouse?(Number(paddle.racketTilt)||0):0);
                ctx.translate(-pos.x,-pos.y);
                ctx.fillStyle = "#8d6e63"; ctx.fillRect(pos.x - 8*scale, pos.y + 20*scale, 16*scale, 60*scale); 
                this.safeEllipse(ctx, pos.x, pos.y + 3*scale, 52*scale, 57*scale, "#ecf0f1"); 
                this.safeEllipse(ctx, pos.x, pos.y, 50*scale, 55*scale, isPlayer ? "#c0392b" : "#2c3e50"); 
                this.safeEllipse(ctx, pos.x - 12*scale, pos.y - 12*scale, 15*scale, 20*scale, "rgba(255,255,255,0.15)");
                ctx.restore();
            }
        },

        drawBall: function(ctx, w, h) {
            if (!this.ball.active && !['SERVE', 'IDLE', 'END_WAIT'].includes(this.state)) return;

            if (this.ball.y < CONF.FLOOR_Y) {
                const shadowPos = MathCore.project(this.ball.x, 0, this.ball.z, w, h); 
                if (Math.abs(this.ball.x) > CONF.TABLE_W/2 || Math.abs(this.ball.z) > CONF.TABLE_L/2) MathCore.project(this.ball.x, CONF.FLOOR_Y, this.ball.z, w, h); 
                if (shadowPos.visible && Number.isFinite(shadowPos.x)) {
                    const distToShadow = Math.abs(this.ball.y); const bSr = Math.max(0.1, CONF.BALL_R * shadowPos.s * (1 + distToShadow/2000));
                    this.safeEllipse(ctx, shadowPos.x, shadowPos.y, bSr*1.5, bSr*0.5, `rgba(0,0,0,0.4)`);
                }
            }

            const p = MathCore.project(this.ball.x, this.ball.y, this.ball.z, w, h);
            if (p.visible && Number.isFinite(p.x)) {
                this.ball.trail.forEach(t => {
                    const tp = MathCore.project(t.x, t.y, t.z, w, h);
                    if (tp.visible && Number.isFinite(tp.x)) { ctx.globalAlpha = t.a; this.safeCircle(ctx, tp.x, tp.y, CONF.BALL_R * tp.s * 0.8, "#f39c12"); t.a *= 0.8; }
                }); ctx.globalAlpha = 1.0;
                
                let isFire = this.rallyCount > 10;
                let g = ctx.createRadialGradient(p.x - 5*p.s, p.y - 5*p.s, 2*p.s, p.x, p.y, CONF.BALL_R * p.s);
                g.addColorStop(0, '#fff'); g.addColorStop(1, isFire ? '#e74c3c' : '#f1c40f');
                this.safeCircle(ctx, p.x, p.y, CONF.BALL_R * p.s, g);
            }
        },

        drawParticles: function(ctx, w, h) {
            if (!this.particles) return;
            for (let i = this.particles.length - 1; i >= 0; i--) {
                const p = this.particles[i]; p.x += p.vx; p.y += p.vy; p.z += p.vz; p.life -= 0.05; p.vy += CONF.GRAVITY * 0.5;
                if (p.life <= 0) { this.particles.splice(i, 1); continue; }
                const pp = MathCore.project(p.x, p.y, p.z, w, h);
                if (pp.visible && Number.isFinite(pp.x)) { ctx.globalAlpha = p.life; this.safeCircle(ctx, pp.x, pp.y, 4 * pp.s * p.life, p.c); }
            } ctx.globalAlpha = 1.0;
        },

        renderHUD: function(ctx, w, h) {
            // Serve hint only while serving (it used to stay on during the
            // rally), on a readable pill under the top overlays.
            if (['IDLE','SERVE'].includes(this.state)) {
                const label = this.score.p1>=10&&this.score.p2>=10 ? 'EMPATE · SAQUE ALTERNADO'
                    : this.server==='p1' ? (this.useMouse ? 'SEU SAQUE · TOQUE PARA SACAR' : 'SEU SAQUE')
                    : 'SAQUE DO ADVERSÁRIO';
                ctx.save(); ctx.textAlign='center'; ctx.font='bold 13px Arial';
                const tw = Math.min(w*.86, ctx.measureText(label).width + 28);
                const ty = Math.max(124, Math.min(172, h*.19));
                ctx.fillStyle='rgba(9,25,42,.82)';
                ctx.beginPath(); ctx.roundRect(w/2 - tw/2, ty - 17, tw, 26, 13); ctx.fill();
                ctx.fillStyle='#e6f3ff'; ctx.fillText(label, w/2, ty, tw - 12);
                ctx.restore();
            }
            // Scoreboard: reserved top-left corner, clear of settings, home
            // and pause, big enough to read at a glance, with a serve dot.
            const boxW = Math.min(156, Math.max(124, w*.4)), boxH = 68;
            ctx.save();
            ctx.fillStyle='rgba(9,25,42,.88)';
            ctx.beginPath(); ctx.roundRect(8, 8, boxW, boxH, 14); ctx.fill();
            ctx.strokeStyle='rgba(140,200,235,.45)'; ctx.lineWidth=1.5; ctx.stroke();
            ctx.strokeStyle='rgba(255,255,255,.18)'; ctx.lineWidth=1;
            ctx.beginPath(); ctx.moveTo(8 + boxW/2, 16); ctx.lineTo(8 + boxW/2, 8 + boxH - 8); ctx.stroke();
            ctx.textAlign='center';
            ctx.fillStyle='#c8ddeb'; ctx.font='bold 12px Arial';
            ctx.fillText('VOCÊ', 8 + boxW*.25, 30, boxW/2 - 8);
            ctx.fillText(this.isOnline?'RIVAL':'CPU', 8 + boxW*.75, 30, boxW/2 - 8);
            ctx.fillStyle='white'; ctx.font="bold 34px 'Russo One'";
            ctx.fillText(this.score.p1, 8 + boxW*.25, 64, boxW/2 - 8);
            ctx.fillText(this.score.p2, 8 + boxW*.75, 64, boxW/2 - 8);
            ctx.fillStyle='#f1c40f';
            ctx.beginPath(); ctx.arc(8 + boxW*(this.server==='p1'?.25:.75), 15, 3.5, 0, Math.PI*2); ctx.fill();
            ctx.restore();

            // Single message slot: fixed position, readable size, gentle pop
            // in and fade out, on a dark pill. Never stacks.
            if (this.msgs && this.msgs.length > 0) {
                const m = this.msgs[0];
                m.age++;
                if (m.age >= m.life) this.msgs = [];
                else {
                    const fadeIn = Math.min(1, m.age / 6);
                    const fadeOut = Math.min(1, (m.life - m.age) / 14);
                    const pop = 1 + 0.12 * Math.max(0, 1 - m.age / 8);
                    ctx.save();
                    ctx.globalAlpha = Math.min(fadeIn, fadeOut);
                    ctx.translate(w/2, h*0.30); ctx.scale(pop, pop);
                    ctx.textAlign='center';
                    ctx.font = "bold " + Math.min(40, Math.max(20, w*.085)) + "px 'Russo One'";
                    const tw = Math.min(w*.88, ctx.measureText(m.t).width + 36);
                    ctx.fillStyle='rgba(7,18,32,.78)';
                    ctx.beginPath(); ctx.roundRect(-tw/2, -34, tw, 52, 16); ctx.fill();
                    ctx.fillStyle = m.c; ctx.shadowColor = "black"; ctx.shadowBlur = 6;
                    ctx.fillText(m.t, 0, 6, tw - 20);
                    ctx.restore();
                }
            }

            // Visible fullscreen button, bottom-right corner.
            ctx.save();
            ctx.fillStyle='rgba(9,25,42,.85)';
            ctx.beginPath(); ctx.arc(w - 31, h - 31, 24, 0, Math.PI*2); ctx.fill();
            ctx.strokeStyle='rgba(140,200,235,.6)'; ctx.lineWidth=1.5; ctx.stroke();
            ctx.fillStyle='#e6f3ff'; ctx.textAlign='center'; ctx.font='bold 20px Arial';
            ctx.fillText('⛶', w - 31, h - 24);
            ctx.restore();
        },

        renderCalibration: function(ctx, w, h) {
             const cx = w/2; const cy = h/2;
             ctx.fillStyle = "rgba(0,0,0,0.85)"; ctx.fillRect(0,0,w,h);
             ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.font = "bold " + Math.min(40,Math.max(16,w*.052)) + "px 'Russo One'";

             if (this.state === 'CALIB_HAND_SELECT') {
                 ctx.fillText("ESCOLHA A MÃO DA RAQUETE", cx, h * 0.2,Math.max(135,w-30));
                 ctx.font = "20px sans-serif"; ctx.fillText("LEVANTE UMA MÃO ACIMA DA CABEÇA", cx, h * 0.3,Math.max(130,w-26));
                 if (this.calibHandCandidate) {
                     ctx.fillStyle = "#f1c40f"; ctx.font = "bold 60px 'Russo One'";
                     ctx.fillText(this.calibHandCandidate === 'right' ? "DIREITA" : "ESQUERDA", cx, cy);
                     ctx.fillStyle = "#2ecc71"; ctx.fillRect(cx - 100, cy + 40, 200 * (this.calibTimer/CONF.HAND_SELECT_TIME), 20);
                 }
             } 
             else if (this.state === 'CALIB_TL' || this.state === 'CALIB_BR') {
                 ctx.fillText("CALIBRAÇÃO DE ÁREA", cx, 80); ctx.font = "24px sans-serif";
                 ctx.fillText(this.state === 'CALIB_TL' ? "RAQUETE NO CANTO SUPERIOR ESQUERDO" : "RAQUETE NO CANTO INFERIOR DIREITO", cx, 120,Math.max(150,w-24));
                 
                 const pX = (this.state === 'CALIB_TL') ? w*0.2 : w*0.8;
                 const pY = (this.state === 'CALIB_TL') ? h*0.2 : h*0.8;
                 
                 ctx.beginPath(); ctx.arc(pX, pY, 50, 0, Math.PI*2);
                 ctx.strokeStyle = "rgba(255, 255, 255, 0.5)"; ctx.lineWidth = 5; ctx.stroke();
                 
                 if (Number.isFinite(this.p1.rawX)) {
                     const rx = (this.p1.rawX / 640) * w; const ry = (this.p1.rawY / 480) * h;
                     ctx.fillStyle = "#e74c3c"; ctx.beginPath(); ctx.arc(rx, ry, 20, 0, Math.PI*2); ctx.fill();
                     ctx.fillStyle = "#2ecc71"; ctx.fillRect(cx - 100, h - 100, 200 * (this.calibTimer/CONF.CALIB_TIME), 20);
                 }
             }
             
             if(!this.pose || !this.pose.keypoints) return;
             const kps = this.pose.keypoints;
             const find = n => kps.find(k => k.name === n && k.score > 0.3);
             const bones = [ ['left_shoulder', 'right_shoulder'], ['left_shoulder', 'left_elbow'], ['left_elbow', 'left_wrist'], ['right_shoulder', 'right_elbow'], ['right_elbow', 'right_wrist'] ];
             
             ctx.strokeStyle = "rgba(255, 255, 255, 0.3)"; ctx.lineWidth = 4;
             bones.forEach(b => {
                 const p1 = find(b[0]); const p2 = find(b[1]);
                 if(p1 && p2) {
                     const x1 = ((640 - p1.x) / 640) * w; const y1 = (p1.y / 480) * h;
                     const x2 = ((640 - p2.x) / 640) * w; const y2 = (p2.y / 480) * h;
                     if(Number.isFinite(x1) && Number.isFinite(y1) && Number.isFinite(x2) && Number.isFinite(y2)) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
                 }
             });
             kps.forEach(k => {
                 if(k.score > 0.3) {
                     const x = ((640 - k.x) / 640) * w; const y = (k.y / 480) * h;
                     if(Number.isFinite(x) && Number.isFinite(y)) { this.safeCircle(ctx, x, y, 5, "#0f0"); }
                 }
             });
        },

        renderEnd: function(ctx, w, h) {
            ctx.fillStyle = "rgba(0,0,0,0.9)"; ctx.fillRect(0,0,w,h);
            const win = this.score.p1 > this.score.p2;
            ctx.fillStyle = win ? "#f1c40f" : "#e74c3c"; ctx.textAlign = "center"; ctx.font = "bold " + Math.min(80,Math.max(29,w*.12)) + "px 'Russo One'";
            ctx.fillText(win ? "VITÓRIA!" : "DERROTA...", w/2, h/2 - 20,Math.max(120,w-24));
            ctx.fillStyle = "white"; ctx.font = Math.min(30,Math.max(16,w*.05)) + "px sans-serif";
            ctx.fillText(`PLACAR: ${this.score.p1} x ${this.score.p2}`, w/2, h/2 + 50);
            if(this.matchReward){ctx.font='bold 14px Arial';ctx.fillStyle='#aee9cd';ctx.fillText('+'+this.matchReward.xp+' XP · +'+this.matchReward.coins+' moedas',w/2,h/2+84);}
            ctx.font = Math.min(20,Math.max(12,w*.035)) + "px sans-serif"; ctx.fillText("Toque para jogar de novo", w/2, h - 50,Math.max(140,w-28));
        }
    };

    // A MÁGICA QUE FARÁ O JOGO APARECER NOVAMENTE NO MENU:
    if(window.System && window.System.registerGame) {
        window.System.registerGame('tennis', 'Ping Pong Wii', '🏓', Game, {camOpacity:.1,phases:[{id:'rookie',name:'INICIAÇÃO',desc:'Aprenda o tempo da bola. Adversário de treino; partida até 11.',difficulty:'easy',reqLvl:1},{id:'club',name:'LIGA DO CLUBE',desc:'Rallies mais rápidos contra um adversário intermediário.',difficulty:'normal',reqLvl:2},{id:'championship',name:'FINAL DO CAMPEONATO',desc:'Vença o adversário mais rápido. Dois pontos de vantagem para fechar.',difficulty:'hard',reqLvl:3},{id:'arcade',name:'JOGO LIVRE E ONLINE',desc:'Escolha seu nível nos ajustes ou enfrente outro jogador.',reqLvl:1}]});
    }

})();
