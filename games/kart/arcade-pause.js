/* thIAguinho ARCADE — pausa segura do motor, offline.
   Sem interferir no multiplayer, Firebase ou salvamento original. */
(()=>{"use strict";
function init(){
  const sys=window.System,stage=document.getElementById("game-ui");
  if(!sys||!stage||document.getElementById("arcade-pause"))return;
  const pause=document.createElement("button");
  pause.id="arcade-pause";pause.type="button";pause.textContent="Ⅱ PAUSA";
  pause.setAttribute("aria-label","Pausar a partida");
  const modal=document.createElement("section");
  modal.id="arcade-pause-modal";modal.hidden=true;modal.setAttribute("role","dialog");
  modal.setAttribute("aria-modal","true");modal.setAttribute("aria-labelledby","arcade-pause-title");
  modal.innerHTML='<div class="arcade-pause-panel"><span class="arcade-pause-kicker">thIAguinho ARCADE</span><h2 id="arcade-pause-title">PARTIDA PAUSADA</h2><p>Descanse e volte para a aventura quando quiser.</p><div class="arcade-pause-actions"><button type="button" data-action="continue">▶ CONTINUAR</button><button type="button" data-action="phases">◈ ESCOLHER FASE</button><button type="button" data-action="fullscreen">⛶ TELA CHEIA</button><button type="button" data-action="career">CARREIRA E DESAFIOS</button><div data-career-panel hidden></div><a href="../../arcade/" data-action="exit">⌂ VOLTAR AO CONSOLE</a></div><p class="arcade-pause-note">Seu progresso original permanece com o jogo.</p></div>';
  stage.appendChild(pause);document.body.appendChild(modal);
  let lastFocus=null;
  function recoverClock(){
    const g=sys.activeGame?.logic;
    if(g){if("lastTime" in g)g.lastTime=performance.now();if("lastFrameTime" in g)g.lastFrameTime=performance.now();}
  }
  function close(){
    modal.hidden=true;sys.paused=false;recoverClock();
    (lastFocus&&lastFocus.isConnected?lastFocus:pause).focus({preventScroll:true});
  }
  function open(opts){
    if(!sys.activeGame||sys.activeGame.logic?.isOnline)return false;
    if(opts?.onlyRacing&&sys.activeGame.logic?.state!=='RACE')return false;
    if(!modal.hidden)return true;
    window.dispatchEvent(new Event('arcade:release-inputs'));lastFocus=document.activeElement;sys.paused=true;modal.hidden=false;
    syncFullscreenLabel();
    modal.querySelector('[data-action="continue"]').focus({preventScroll:true});
    return true;
  }
  function syncFullscreenLabel(){
    const btn=modal.querySelector('[data-action="fullscreen"]');
    if(btn)btn.textContent=document.fullscreenElement?'⛶ SAIR DA TELA CHEIA':'⛶ TELA CHEIA';
  }
  async function toggleFullscreen(){
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen({navigationUI:'hide'});
    }catch{try{await document.documentElement.requestFullscreen()}catch{}}
    syncFullscreenLabel();
  }
  document.addEventListener('fullscreenchange',syncFullscreenLabel);
  // Home (core.js) and other shells pause through this instead of
  // tearing the race down.
  window.ArcadePause={open,close,isOpen:()=>!modal.hidden};
  pause.addEventListener("click",open);
  // A secondary touch does not reliably synthesize click on Android browsers.
  pause.addEventListener("pointerdown",event=>{if(event.pointerType==='touch'||event.pointerType==='pen'){event.preventDefault();event.stopPropagation();open()}},{passive:false});
  const activate=event=>{
    if(modal.hidden)return;
    const action=event.target.closest("[data-action]")?.dataset.action;
    if(action==='career'){
      const panel=modal.querySelector('[data-career-panel]'),source=document.getElementById('studio-mastery-list');
      if(source)panel.replaceChildren(...[...source.childNodes].map(node=>node.cloneNode(true)));
      else panel.textContent='Os desafios aparecem após iniciar a partida.';
      panel.hidden=!panel.hidden;
    }
    if(action==="fullscreen"){toggleFullscreen();return;}
    if(action==="continue")close();
    else if(action==="phases"){
      close();sys.menu();
      const id=window.CONSOLE_GAME_ID,g=(window.Games||[]).find(x=>x.id===id);
      const allow=g&&(window.Profile?.role==="admin"||window.Profile?.permissions?.[id]===true);
      if(allow)sys.openPhases(g);
    }
  };
  modal.addEventListener("click",activate);
  modal.addEventListener("pointerdown",event=>{const action=event.target.closest('[data-action]')?.dataset.action;if((event.pointerType==='touch'||event.pointerType==='pen')&&(action==='continue'||action==='phases'||action==='career'||action==='fullscreen')){event.preventDefault();event.stopPropagation();activate(event)}},{passive:false});
  document.addEventListener("keydown",event=>{
    if(modal.hidden&&(event.key==="Escape"||event.key==="p"||event.key==="P")&&sys.activeGame&&!sys.activeGame.logic?.isOnline&&sys.activeGame.logic?.state==='RACE'&&!event.target?.closest?.("input,textarea,select,[contenteditable=true]")){event.preventDefault();open();return;}
    if(!modal.hidden&&event.key==="Escape"){event.preventDefault();close()}
    if(!modal.hidden&&event.key==="Tab"){
      const elements=[...modal.querySelectorAll("button,a[href]")];
      const current=elements.indexOf(document.activeElement);
      if(event.shiftKey && current<=0){event.preventDefault();elements.at(-1)?.focus()}
      else if(!event.shiftKey && current===elements.length-1){event.preventDefault();elements[0]?.focus()}
    }
  });
  const sync=()=>{
    const show=Boolean(sys.activeGame && !sys.activeGame.logic?.isOnline && !stage.classList.contains("hidden"));
    pause.hidden=!show;
    if(!show&&!modal.hidden){modal.hidden=true;sys.paused=false;}
  };
  // Leaving the tab/app mid-race pauses for real; coming back shows the
  // pause screen instead of a jumped-ahead race.
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden&&sys.activeGame&&!sys.activeGame.logic?.isOnline&&sys.activeGame.logic?.state==='RACE')open();
  });
  sync();
  const watcher=setInterval(sync,220);
  window.addEventListener("pagehide",()=>clearInterval(watcher),{once:true});
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
