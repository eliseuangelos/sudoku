/* boot.js — inicialização que não depende do jogo: tema Dia/Noite, cor da barra do navegador, ano do rodapé
   e PWA (Service Worker, aviso de atualização e botão de instalar). Carregado por último. */
(function(){
  'use strict';
  var root=document.documentElement;

  // ---- tema Dia/Noite (componente do site do autor, usado sem alterações) ----
  // O componente agenda, logo após a carga, um pré-aquecimento pesado das texturas do globo (~130 ms na CPU
  // de um computador, mais de 350 ms numa CPU lenta). Adiamos esse trabalho para quando o jogador
  // se aproxima do botão de tema (ou, no máximo, 8 s depois), em vez de disputar a tela com o início da partida.
  var prefs=(window.SudokuProfile&&SudokuProfile.getPrefs())||{},simple=prefs.themeFx==='simple';
  var pending=null,ric=window.requestIdleCallback;
  window.requestIdleCallback=function(cb){pending=cb;return 0};
  var theme=DayNight.init({target:'#alternador',animation:!simple});
  window.requestIdleCallback=ric;
  function warm(){var f=pending;pending=null;if(f)f()}
  var btn=theme.button&&theme.button();
  if(btn){['pointerenter','focus','touchstart'].forEach(function(ev){btn.addEventListener(ev,warm,{once:true,passive:true})})}
  setTimeout(function(){(ric||setTimeout)(warm)},8000);
  window.SudokuTheme={setAnimation:function(on){theme.setAnimation(!!on)}};

  // cor da barra do navegador acompanha o tema
  var meta=document.querySelector('meta[name=theme-color]');
  function syncMeta(){if(meta)meta.content=getComputedStyle(root).getPropertyValue('--color-theme-meta').trim()||meta.content}
  syncMeta();addEventListener('daynight:change',syncMeta);document.addEventListener('daynight:change',syncMeta);

  document.querySelectorAll('[data-current-year]').forEach(function(e){e.textContent=new Date().getFullYear()});

  // ---- PWA ----
  var pwa={deferred:null,canInstall:function(){return!!pwa.deferred},install:function(){
    if(!pwa.deferred)return Promise.resolve('indisponível');
    var d=pwa.deferred;pwa.deferred=null;d.prompt();
    return d.userChoice.then(function(r){return r&&r.outcome}).catch(function(){return 'erro'});
  }};
  window.SudokuPWA=pwa;
  addEventListener('beforeinstallprompt',function(e){e.preventDefault();pwa.deferred=e;dispatchEvent(new CustomEvent('sudoku:installable'))});
  addEventListener('appinstalled',function(){pwa.deferred=null;dispatchEvent(new CustomEvent('sudoku:installed'))});

  if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)){
    var hadController=!!navigator.serviceWorker.controller,accepted=false;
    pwa.applyUpdate=function(){
      accepted=true;
      navigator.serviceWorker.getRegistration().then(function(r){
        if(r&&r.waiting)r.waiting.postMessage('SKIP_WAITING');else location.reload();
      });
    };
    navigator.serviceWorker.addEventListener('controllerchange',function(){if(accepted)location.reload()});
    addEventListener('load',function(){
      navigator.serviceWorker.register('sw.js',{scope:'./'}).then(function(reg){
        function updateReady(){if(reg.waiting&&navigator.serviceWorker.controller)dispatchEvent(new CustomEvent('sudoku:update'))}
        updateReady();
        reg.addEventListener('updatefound',function(){
          var w=reg.installing;if(!w)return;
          w.addEventListener('statechange',function(){
            if(w.state==='installed')updateReady();
            if(w.state==='activated'&&!hadController)dispatchEvent(new CustomEvent('sudoku:offline-ready'));
          });
        });
        document.addEventListener('visibilitychange',function(){if(!document.hidden)reg.update().catch(function(){})});
      }).catch(function(){/* sem Service Worker (ex.: file://): o jogo segue normalmente, só sem modo offline */});
    });
  }
})();
