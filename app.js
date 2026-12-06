/* app.js — interface: seleção, preenchimento, dicas, menu, diálogos, geração em segundo plano (Web Worker),
   estatísticas, desafio diário, compartilhamento e impressão.
   A lógica fica fora daqui: sudoku-solver.js (técnicas), sudoku-engine.js (gerar/validar), sudoku-game.js (partida),
   sudoku-profile.js (preferências, estatísticas, conquistas, diário) e sudoku-store.js (armazenamento). */
(()=>{
'use strict';
const APP_VERSION='2.0.0';
const E=SudokuEngine,G=SudokuGame,P=SudokuProfile,Sv=SudokuSolver,St=SudokuStore,$=s=>document.querySelector(s);
const LABEL={0:'PERSONALIZADO',1:'FÁCIL',2:'MÉDIO',3:'DIFÍCIL',4:'ESPECIALISTA'},NAME=P.LEVELS;
const ICON={
  erase:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 5H9l-6 7 6 7h11a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z"/><path d="m12 9 5 5m0-5-5 5"/></svg>',
  undo:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
  redo:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/></svg>',
  pencil:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  bulb:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.7.6 1 1.3 1 2.3h6c0-1 .3-1.7 1-2.3A7 7 0 0 0 12 2Z"/></svg>'
};

// ---------- estado ----------
// S = estado de interface; game = estado da partida (SudokuGame); mode = 'free' (livre/compartilhada) ou 'daily'.
const S={sel:-1,notes:false,busy:false,req:0,tid:0,hint:null,blocked:false,pauses:new Set()};
let game=null,mode='free',isOpen=false,toastTimer,sound=null,job=null;
const boardEl=$('#board'),dlg=$('#dlg'),winDlg=$('#win'),dr=$('#drawer'),sc=$('#scrim'),pad=$('#pad'),cells=[];
const prefs=()=>P.getPrefs();
const can=()=>game&&!game.over&&!S.busy;
const rcName=i=>`linha ${(i/9|0)+1}, coluna ${i%9+1}`;

// ---------- tabuleiro e teclado numérico (com contador de números restantes) ----------
for(let i=0;i<81;i++){
  const c=document.createElement('div');
  c._b='c'+(i%9%3===2&&i%9<8?' br':'')+((i/9|0)%3===2&&i<72?' bb':'');
  c.className=c._b;c.style.setProperty('--d',(i/9|0)+i%9);c.setAttribute('role','button');c.onclick=()=>select(i);
  boardEl.append(c);cells.push(c);
}
pad.innerHTML=[1,2,3,4,5,6,7,8,9].map(d=>`<button data-d="${d}"><span>${d}</span><small></small></button>`).join('')
  +`<button data-d="0" aria-label="Apagar">${ICON.erase}</button><button id="pu" data-d="u" aria-label="Desfazer">${ICON.undo}</button><button id="pr" data-d="r" aria-label="Refazer">${ICON.redo}</button>`
  +`<button id="pn" class="tool" data-d="n" aria-pressed="false">${ICON.pencil}<span>Anotações</span></button><button id="ph" class="tool" data-d="h">${ICON.bulb}<span>Dica</span></button>`;
pad.onclick=e=>{
  const b=e.target.closest('button');if(!b||b.disabled)return;
  const d=b.dataset.d;
  d==='u'?undo():d==='r'?redo():d==='n'?toggleNotes():d==='h'?hintRequest():put(+d);
};

// ---------- desenho ----------
const sr=m=>{const e=$('#sr');if(e){e.textContent='';setTimeout(()=>{e.textContent=m},30)}};   // anúncio para leitores de tela
const toast=(m,ms=2200)=>{const t=$('#toast');t.textContent=m;clearTimeout(toastTimer);if(m&&ms)toastTimer=setTimeout(()=>{t.textContent=''},ms)};
function paint(){
  const cf=G.conflicts(game),s=S.sel,sv=s>=0?game.v[s]:0,hl=S.hint&&S.hint.hl,same=prefs().sameDigits;
  cells.forEach((c,i)=>{
    const v=game.v[i],cl=[c._b];
    if(game.f[i])cl.push('giv');else if(v)cl.push(game.r[i]?'rev':'usr');
    if(s>=0){if(i===s)cl.push('sel');else if(E.PEERS[s].includes(i))cl.push('hl');if(same&&sv&&v===sv&&i!==s)cl.push('same')}
    if(cf.has(i)||game.bad.has(i))cl.push('err');
    if(!v)cl.push('nts');
    if(hl){
      if(hl.target.has(i))cl.push('h-target');else if(hl.focus.has(i))cl.push('h-focus');else if(hl.unit.has(i))cl.push('h-unit');
      if(hl.elim.has(i)){cl.push('h-elim');c.dataset.x=hl.elim.get(i)}else if(c.dataset.x)delete c.dataset.x;
    }else if(c.dataset.x)delete c.dataset.x;
    c.className=cl.join(' ');
    const notes=[];
    c.innerHTML=v||Array.from({length:9},(_,k)=>{const on=game.n[i]&(1<<(k+1));if(on)notes.push(k+1);return`<b>${on?k+1:''}</b>`}).join('');
    c.tabIndex=(s<0?i===0:i===s)?0:-1;
    if(i===s)c.setAttribute('aria-current','true');else c.removeAttribute('aria-current');
    c.setAttribute('aria-label',`Linha ${(i/9|0)+1}, coluna ${i%9+1}, ${v?(game.f[i]?'fixo ':'')+v:'vazia'}${notes.length?', anotações '+notes.join(' '):''}`);
  });
}
const fmt=t=>[t/3600|0,(t/60|0)%60,t%60].map(x=>String(x).padStart(2,'0')).join(':');
const tick=()=>{if(game)$('#timer').textContent=fmt(Math.floor(G.elapsed(game)/1000))};
function run(){clearInterval(S.tid);tick();S.tid=setInterval(tick,1000)}
// contadores, progresso, barra de modo e estados desabilitados (desfazer/refazer)
function ui(){
  const c=G.counts(game),[f,t]=G.progress(game),sv=S.sel>=0?game.v[S.sel]:0,pct=t?Math.round(f/t*100):0;
  pad.querySelectorAll('button').forEach(b=>{
    const d=+b.dataset.d;if(!(d>0))return;
    b.classList.toggle('done',!c[d]);b.classList.toggle('cur',d===sv);
    b.querySelector('small').textContent=c[d]||'✓';
    b.setAttribute('aria-label',`Número ${d}, ${c[d]?c[d]+' restantes':'completo'}`);
  });
  $('#progTxt').textContent=`PROGRESSO: ${f} / ${t}`;$('#progBar').style.width=(t?f/t*100:0)+'%';$('#progI').setAttribute('aria-valuenow',pct);
  $('#pu').disabled=game.over||!game.hp;$('#pr').disabled=game.over||game.hp>=game.h.length;
  const m=game.src==='daily'?`DESAFIO DIÁRIO · ${P.fmtDate(game.date)}`:game.src==='shared'?'DESAFIO COMPARTILHADO':'',e=prefs().showMistakes?`ERROS: ${game.mistakes}`:'';
  $('#modeTxt').textContent=m;$('#errTxt').textContent=e;$('#modeBar').hidden=!(m||e);
}
// um elemento ausente na interface não pode impedir salvar/concluir a partida: erros de ui() só vão para o console
const render=()=>{if(!game)return;paint();try{ui()}catch(e){console.error('ui():',e)}};
function select(i){if(!game||S.busy)return;S.sel=i;render();cells[i].focus({preventScroll:true})}
function lab(){
  const l=game?game.lv:1;
  $('#levelLabel').textContent=LABEL[l];$('#levelLabel').setAttribute('aria-label',`Nível ${NAME[l]}${game&&game.src==='daily'?', desafio diário':''}`);
  document.querySelectorAll('[data-lv]').forEach(b=>b.setAttribute('aria-pressed',!!game&&game.src!=='daily'&&+b.dataset.lv===game.lv));
}

// ---------- cronômetro: pausa com a aba oculta, diálogos abertos ou geração em andamento ----------
function syncTimer(){if(!game||game.over)return;if(S.pauses.size||S.busy)G.stop(game);else G.start(game);tick()}
function setPause(reason,on){on?S.pauses.add(reason):S.pauses.delete(reason);syncTimer()}

// ---------- salvamento: grava a cada jogada e ao sair; o desafio diário tem registro próprio ----------
function save(){
  if(!game||game.over||S.busy||S.blocked)return;
  if(game.src==='daily')P.daily.saveGame(game.date,G.pack(game));else G.save(game);
}
// primeira jogada de uma partida = "partida iniciada" nas estatísticas
function afterMove(){if(game.moves>0&&!game.counted){game.counted=true;P.recordStart()}}

// ---------- preenchimento, histórico e conclusão ----------
function put(d){
  const i=S.sel;if(!can()||i<0||game.f[i])return;
  const auto=prefs().autoNotes;
  const changed=G.act(game,()=>{
    if(!d){game.v[i]=0;game.n[i]=0;game.r[i]=false}
    else if(S.notes){if(game.v[i])return;game.n[i]^=1<<d}
    else{
      game.v[i]=game.v[i]===d?0:d;game.n[i]=0;game.r[i]=false;
      if(game.v[i]&&auto)for(const j of E.PEERS[i])game.n[j]&=~(1<<d); // limpa anotações vizinhas
    }
  });
  if(changed&&d&&!S.notes&&game.v[i]===d)G.noteMistake(game,i,d);       // erros contados em silêncio (pontuação e conquistas)
  game.bad.delete(i);
  if(changed)afterMove();
  invalidateHint();render();save();
  if(changed&&game.v[i]&&G.conflicts(game).has(i))sr(`Conflito: o ${game.v[i]} já aparece na mesma linha, coluna ou bloco.`);
  win();
}
function undo(){if(can()&&G.undo(game)){game.bad=new Set();invalidateHint();render();save()}}
function redo(){if(can()&&G.redo(game)){game.bad=new Set();invalidateHint();render();save()}}
function win(){if(can()&&G.solved(game))finish(true)}
function finish(ok){
  game.over=true;G.stop(game);clearInterval(S.tid);tick();hideHint();
  const seconds=Math.floor(G.elapsed(game)/1000);
  if(!game.counted){game.counted=true;P.recordStart()}
  let res=null;
  if(ok){
    res=P.recordWin({level:game.lv,seconds,hints:game.hints,mistakes:game.mistakes,src:game.src,date:game.date});
    if(game.src==='daily')P.daily.finish(game.date,{seconds,hints:game.hints,mistakes:game.mistakes,score:res.score,level:game.lv});
  }else{
    P.recordReveal();                                                   // solução revelada: não é vitória e zera a sequência
    if(game.src==='daily')P.daily.finish(game.date,{revealed:true,level:game.lv});
  }
  if(game.src!=='daily')G.drop();
  toast(ok?'PARABÉNS! SUDOKU CONCLUÍDO!':'Solução revelada.',0);
  render();
  if(ok){boardEl.classList.add('won');victory(res,seconds)}
}

// ---------- vitória: som sintético (Web Audio, sem arquivos de áudio) e pop-up com o resultado ----------
let AC;
function note(f,t,d,v){                        // timbre de sino: triângulo + harmônico senoidal, ataque rápido, decaimento suave
  [[f,'triangle',v],[f*2,'sine',v*.35]].forEach(([fr,ty,vol])=>{
    const o=AC.createOscillator(),g=AC.createGain();o.type=ty;o.frequency.value=fr;
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+d);
    o.connect(g).connect(AC.destination);o.start(t);o.stop(t+d+.05);
  });
}
function fanfare(){                            // arpejo ascendente de Dó maior + acorde final; falha de áudio nunca interrompe a conclusão
  if(!prefs().sound)return;
  try{
    AC=AC||new(window.AudioContext||window.webkitAudioContext)();AC.resume();
    const t=AC.currentTime+.05;
    [523.25,659.25,783.99,1046.5].forEach((f,k)=>note(f,t+k*.13,.45,.16));
    [523.25,659.25,783.99,1046.5,1318.5].forEach(f=>note(f,t+.62,1.4,.09));
  }catch(e){}
}
let lastResult=null;
function victory(res,seconds){
  lastResult={level:game.lv,seconds,hints:game.hints,mistakes:game.mistakes,score:res.score,src:game.src,date:game.date,puzzle:game.g.puzzle.join('')};
  $('#winTime').textContent=$('#timer').textContent;
  $('#winLevel').textContent=NAME[game.lv]+(game.src==='daily'?' · diário':'');
  $('#winScore').textContent=res.score;
  const n=[];
  if(res.isRecord)n.push('Novo recorde neste nível!');
  else if(res.best!=null)n.push(`Seu melhor tempo em ${NAME[game.lv]}: ${P.fmtTime(res.best)}.`);
  if(game.hints||game.mistakes)n.push(`Dicas: ${game.hints} · Erros: ${game.mistakes}.`);
  if(game.src==='daily'){const d=P.getStats().daily;n.push(`Sequência no desafio diário: ${d.cur} ${d.cur===1?'dia':'dias'}.`)}
  $('#winNote').textContent=n.join(' ');
  const ul=$('#winAch');
  ul.innerHTML=res.unlocked.map(id=>{const a=P.ACH.find(x=>x.id===id);return`<li><strong>${a.title}</strong><span>${a.desc}</span></li>`}).join('');ul.hidden=!res.unlocked.length;
  fanfare();if(!winDlg.open)winDlg.showModal();
}
winDlg.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.id==='winShare')return shareResult();
  winDlg.close();if(b.dataset.wlv)newGame(+b.dataset.wlv);
};
function toggleNotes(){
  S.notes=!S.notes;const on=S.notes,b=$('#notesBtn');
  b.setAttribute('aria-pressed',on);b.textContent='Modo anotações: '+(on?'ligado':'desligado');
  $('#pn').setAttribute('aria-pressed',on);boardEl.classList.toggle('pencil',on);toast('Anotações '+(on?'ligadas':'desligadas'));
}

// ---------- dicas passo a passo: região → técnica → explicação e jogada ----------
// A dica olha só os números do tabuleiro (não as anotações) e encadeia as técnicas até a próxima jogada certa.
const unitLoc=u=>u<9?`na linha ${u+1}`:u<18?`na coluna ${u-8}`:`no bloco ${u-17}`;
const hintEls={panel:$('#hint'),step:$('#hintStep'),name:$('#hintName'),text:$('#hintText'),more:$('#hintMore'),apply:$('#hintApply')};
const emptyHl=()=>({target:new Set(),focus:new Set(),unit:new Set(),elim:new Map()});
function hideHint(){S.hint=null;hintEls.panel.hidden=true}
function invalidateHint(){if(S.hint&&S.hint.sig!==game.v.join('')){hideHint()}}
function hlFor(ex,withLast){
  const h=emptyHl();
  ex.target.forEach(i=>h.target.add(i));ex.focus.forEach(i=>h.focus.add(i));
  ex.units.forEach(u=>Sv.UNITS[u].forEach(i=>h.unit.add(i)));
  for(const[i,d]of ex.elim)h.elim.set(i,(h.elim.get(i)?h.elim.get(i)+' ':'')+'−'+d);
  if(withLast>=0)h.target.add(withLast);
  return h;
}
function showHint(stage,name,text,opt={}){
  const h=S.hint;h.stage=stage;
  hintEls.panel.hidden=false;hintEls.step.textContent=h.kind==='plan'?`${stage} de 3`:'';
  hintEls.name.textContent=name;hintEls.text.textContent=text;
  hintEls.more.hidden=!opt.more;hintEls.apply.hidden=!opt.apply;hintEls.apply.textContent=opt.applyLabel||'Preencher a célula';
  sr(`${name?name+'. ':''}${text}`);render();
  (opt.apply?hintEls.apply:opt.more?hintEls.more:$('#hintClose')).focus({preventScroll:true});
}
function hintRequest(){
  if(!can())return;
  const sig=game.v.join('');
  if(S.hint&&S.hint.sig===sig)return S.hint.stage<3?hintAdvance():(hintEls.apply.hidden?$('#hintClose'):hintEls.apply).focus({preventScroll:true});
  if(game.v.every(Boolean)){toast('O tabuleiro já está completo.');return}
  const wrong=G.wrongCells(game);
  if(wrong.length){                                                 // número errado: nenhuma técnica vale até corrigir
    S.hint={sig,kind:'wrong',hl:null};game.bad=new Set(wrong);
    return showHint(3,'Há números incorretos',`${wrong.length} ${wrong.length===1?'número está incorreto':'números estão incorretos'} e foram marcados em vermelho. Corrija ${wrong.length===1?'esse':'esses'} antes de pedir uma dica.`);
  }
  const plan=Sv.plan(Sv.create(game.v),4);
  if(!plan.steps.length){
    S.hint={sig,kind:'none',hl:null,plan,key:'none'};
    return showHint(3,'Sem técnica à vista','Não encontrei uma técnica lógica para o próximo passo a partir daqui. Isso acontece em desafios personalizados. Se quiser, posso revelar uma resposta.',{apply:true,applyLabel:'Revelar uma resposta'});
  }
  const first=Sv.explain(plan.steps[0]),last=plan.placement?Sv.explain(plan.placement):null;
  S.hint={sig,kind:'plan',plan,first,last,hl:null,key:`${first.id}:${plan.placement?plan.placement.cell:'x'}`};
  hintStage(1);
}
function hintAdvance(){if(S.hint&&S.hint.kind==='plan'&&S.hint.stage<3)hintStage(S.hint.stage+1)}
function hintStage(n){
  const h=S.hint,{plan,first,last}=h,chain=plan.steps.length>1;
  if(n===1){
    const u=(last||first).region,ex={target:[],focus:[],units:[u],elim:[]};
    h.hl=hlFor(ex);
    return showHint(1,'Onde olhar',`Há uma jogada possível ${unitLoc(u)}. Procure com calma antes de pedir mais ajuda.`,{more:true});
  }
  if(n===2){
    h.hl=hlFor({target:[],focus:[],units:first.units,elim:[]});
    return showHint(2,`${first.name} (${first.nameEn})`,`${first.general}${chain?` Neste caso, são ${plan.steps.length} passos lógicos até a próxima jogada.`:''}`,{more:true});
  }
  // estágio 3: explicação completa + jogada (conta como dica usada)
  if(G.useHint(game,h.key))save();                                  // a dica cobrada fica gravada na hora
  h.hl=hlFor(first,last&&chain?last.target[0]:-1);
  if(last)S.sel=last.target[0];
  const tail=chain&&last?` Depois disso, na ${Sv.cellName(last.target[0])} só cabe o ${last.digit}.`:'';
  showHint(3,`${first.name} (${first.nameEn})`,`${chain?`Passo 1 de ${plan.steps.length}. `:''}${first.text}${tail}`,{apply:true,applyLabel:last?'Preencher a célula':'Revelar uma resposta'});
}
function hintApplyNow(){
  const h=S.hint;if(!h||!can())return;
  const pl=h.plan&&h.plan.placement;
  if(!pl)return revealOne();
  const i=pl.cell,d=pl.digit,auto=prefs().autoNotes;
  G.useHint(game,h.key);
  G.act(game,()=>{game.v[i]=d;game.n[i]=0;game.r[i]=true;if(auto)for(const j of E.PEERS[i])game.n[j]&=~(1<<d)});
  afterMove();hideHint();S.sel=i;game.bad.delete(i);render();cells[i].classList.add('flash');save();
  toast(`Preenchido: ${rcName(i)}`,2500);win();
}
hintEls.more.onclick=hintAdvance;hintEls.apply.onclick=hintApplyNow;
$('#hintClose').onclick=()=>{hideHint();render();cells[Math.max(S.sel,0)].focus({preventScroll:true})};

// ---------- revelação e verificação (sempre a partir da matriz da solução) ----------
function revealOne(){
  if(!can())return;const i=G.hintCell(game,S.sel);if(i<0)return;
  G.useHint(game,'reveal:'+i);
  G.act(game,()=>{game.v[i]=game.g.solution[i];game.n[i]=0;game.r[i]=true});
  afterMove();hideHint();S.sel=i;game.bad.delete(i);render();cells[i].classList.add('flash');save();toast(`Dica: ${rcName(i)}`,2500);win();
}
function solve(){
  if(!can())return;
  dialog('<h2>REVELAR SOLUÇÃO</h2><p>Deseja realmente revelar a solução completa deste Sudoku? Ele não contará como vitória.</p>',[['Cancelar'],['Revelar solução',()=>{
    game.v.forEach((v,i)=>{if(v!==game.g.solution[i]){game.v[i]=game.g.solution[i];game.r[i]=true}game.n[i]=0});
    game.bad=new Set();finish(false);
  },'danger']]);
}
function check(){
  if(!can())return;
  game.bad=new Set(G.wrongCells(game));render();
  const n=game.bad.size;toast(n?`${n} ${n===1?'número incorreto':'números incorretos'}.`:'Nenhum erro encontrado.',3000);
}
function clearUser(){
  if(!can())return;
  G.act(game,()=>{game.v=game.v.map((v,i)=>game.f[i]?v:0);game.n.fill(0);game.r.fill(false)});
  game.bad=new Set();hideHint();render();save();
}
function restart(){
  if(!game||S.busy)return;
  dialog('<h2>REINICIAR SUDOKU</h2><p>Apagar números, anotações e histórico deste desafio e zerar o cronômetro? O mesmo Sudoku será mantido.</p>',
    [['Cancelar'],['Reiniciar',()=>{
      const counted=game.counted;G.reset(game);game.counted=counted;S.sel=game.g.puzzle.indexOf(0);boardEl.classList.remove('won');
      hideHint();syncTimer();run();render();save();toast('Sudoku reiniciado.');
    },'danger']]);
}

// ---------- impressão: HTML/CSS próprio (#printArea) + window.print() ----------
function sheet(g,ans){
  const cs=g.map((v,i)=>`<i class="${game.f[i]?'':'f'}${i%9%3===2&&i%9<8?' br':''}${(i/9|0)%3===2&&i<72?' bb':''}">${(ans||game.f[i])&&v?v:''}</i>`).join('');
  return `<section class="sheet"><h1>SUDOKU · ${LABEL[game.lv]}${game.src==='daily'?' · '+P.fmtDate(game.date):''}${ans?' · GABARITO':''}</h1><div class="pgrid">${cs}</div></section>`;
}
let printAns=false;
function buildPrint(){$('#printArea').innerHTML=game?sheet(game.g.puzzle,false)+(printAns?sheet(game.g.solution,true):''):''}
function doPrint(ans){printAns=ans;buildPrint();setTimeout(()=>window.print(),60)}
// Ctrl+P / menu do navegador: a folha é refeita na hora com o Sudoku que está na tela
addEventListener('beforeprint',buildPrint);addEventListener('afterprint',()=>{printAns=false});
function printDlg(){
  if(!game)return;
  dialog('<h2>IMPRIMIR SUDOKU</h2><p>Escolha o que imprimir (A4, vertical):</p>',
    [['Somente Sudoku',()=>doPrint(false)],['Sudoku + Gabarito',()=>doPrint(true)],['Cancelar']]);
}

// ---------- diálogos ----------
function dialog(h,acts=[['Fechar']]){
  dlg.innerHTML=h+'<div class="acts"></div>';
  const t=dlg.querySelector('h2');                                   // o diálogo ganha nome acessível a partir do título
  if(t){t.id='dlgTitle';dlg.setAttribute('aria-labelledby','dlgTitle');dlg.removeAttribute('aria-label')}
  else{dlg.removeAttribute('aria-labelledby');dlg.setAttribute('aria-label','Aviso')}
  acts.forEach(([t,fn,k])=>{const b=document.createElement('button');b.textContent=t;if(k)b.className=k;b.onclick=()=>{dlg.close();fn&&fn()};dlg.lastChild.append(b)});
  dlg.showModal();setPause('dialog',true);
}
dlg.addEventListener('close',()=>{if(!dlg.open)setPause('dialog',false)});   // retoma o cronômetro ao fechar (se outro diálogo não abriu no lugar)

const howDlg=()=>dialog('<h2>COMO JOGAR</h2><p>Preencha a grade para que cada linha, coluna e bloco 3×3 tenha os números de 1 a 9, sem repetir.</p><p>Toque numa célula e digite o número (ou use o teclado numérico). Setas navegam, Backspace apaga, N liga as anotações, H pede uma dica, Ctrl+Z desfaz e Ctrl+Y refaz.</p><p>A dica mostra primeiro onde olhar, depois o nome da técnica e, por fim, a explicação completa e a jogada. O desafio diário é igual para todos os jogadores e muda à meia-noite (horário de Brasília).</p>');
const creditsDlg=()=>dialog(`<h2>CRÉDITOS</h2><p>SUDOKU, versão ${APP_VERSION}: os desafios são gerados no seu navegador e o seu progresso fica só neste aparelho. O jogo não usa bibliotecas de terceiros, cookies nem rastreadores.</p><p>Fontes Inter e IBM Plex Mono (licença SIL OFL 1.1), incluídas no projeto. O símbolo da marca vem do site do autor.</p><p>Desenvolvido por <a href="https://eliseuangelos.github.io/" target="_blank" rel="noopener">Eliseu Fernandes Laurindo</a>.</p>`);

// estatísticas e conquistas
function statsDlg(){
  const s=P.getStats(),a=P.getAch(),done=P.ACH.filter(x=>a[x.id]).length,pct=s.started?Math.round(s.completed/s.started*100):0;
  const lv=l=>{const L=s.levels[l];if(l===0&&!L.done)return'';return`<tr><th scope="row">${NAME[l]}</th><td>${L.done}</td><td>${L.best==null?'—':P.fmtTime(L.best)}</td><td>${L.bestNoHints==null?'—':P.fmtTime(L.bestNoHints)}</td><td>${L.done?P.fmtTime(L.total/L.done):'—'}</td></tr>`};
  dialog(`<h2>ESTATÍSTICAS</h2>
    <dl class="st-grid"><div><dt>Iniciadas</dt><dd>${s.started}</dd></div><div><dt>Concluídas</dt><dd>${s.completed}</dd></div><div><dt>Conclusão</dt><dd>${pct}%</dd></div>
    <div><dt>Sequência</dt><dd>${s.streak.cur}</dd></div><div><dt>Melhor sequência</dt><dd>${s.streak.best}</dd></div><div><dt>Abandonadas</dt><dd>${s.abandoned}</dd></div></dl>
    <div class="st-scroll"><table class="st-table"><caption>Tempos por nível</caption><thead><tr><th scope="col">Nível</th><th scope="col">Vitórias</th><th scope="col">Melhor</th><th scope="col">Sem dicas</th><th scope="col">Média</th></tr></thead><tbody>${[1,2,3,4,0].map(lv).join('')}</tbody></table></div>
    <h3>Desafio diário</h3>
    <dl class="st-grid"><div><dt>Concluídos</dt><dd>${s.daily.done}</dd></div><div><dt>Sequência</dt><dd>${s.daily.cur}</dd></div><div><dt>Melhor sequência</dt><dd>${s.daily.best}</dd></div></dl>
    <h3>Conquistas (${done} de ${P.ACH.length})</h3>
    <ul class="ach-list">${P.ACH.map(x=>`<li class="${a[x.id]?'on':'off'}"><strong>${x.title}</strong><span>${x.desc}${a[x.id]?' · '+new Date(a[x.id]).toLocaleDateString('pt-BR'):''}</span></li>`).join('')}</ul>`);
}

// configurações e backup
function applyPref(k,v){
  if(k==='themeFx'&&window.SudokuTheme)SudokuTheme.setAnimation(v==='full');
  if(game)render();
}
function settingsDlg(){
  const p=prefs(),sw=(k,t,d)=>`<label class="set-row"><span><strong>${t}</strong><small>${d}</small></span><input type="checkbox" data-pref="${k}"${p[k]?' checked':''}></label>`;
  dialog(`<h2>CONFIGURAÇÕES</h2>
    ${sw('sound','Som de vitória','Toca uma melodia curta ao concluir um Sudoku.')}
    ${sw('autoNotes','Limpar anotações automaticamente','Ao preencher um número, remove esse candidato das anotações da linha, coluna e bloco.')}
    ${sw('sameDigits','Destacar números iguais','Realça os números iguais ao da célula selecionada.')}
    ${sw('showMistakes','Mostrar contador de erros','Exibe quantos números errados você digitou. Fica oculto por padrão para não entregar respostas.')}
    <label class="set-row"><span><strong>Animação do tema</strong><small>Efeito ao alternar entre claro e escuro.</small></span><select data-pref="themeFx"><option value="full"${p.themeFx==='full'?' selected':''}>Completa</option><option value="simple"${p.themeFx==='simple'?' selected':''}>Simples</option></select></label>
    <h3>Seus dados</h3>
    <p class="set-note">Tudo fica neste navegador, que pode limpar o armazenamento sem avisar. Exporte um backup para guardar ou levar para outro aparelho.</p>
    <div class="set-actions"><button type="button" data-set="export">Exportar backup</button><button type="button" data-set="import">Importar backup</button><button type="button" data-set="wipe" class="danger">Apagar meus dados</button></div>
    <input type="file" id="importFile" accept="application/json,.json" hidden>`);
  dlg.querySelectorAll('[data-pref]').forEach(el=>el.onchange=()=>{const k=el.dataset.pref,v=el.type==='checkbox'?el.checked:el.value;P.setPref(k,v);applyPref(k,v)});
  const file=dlg.querySelector('#importFile');
  dlg.querySelector('[data-set=export]').onclick=()=>{
    save();
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([St.exportAll()],{type:'application/json'}));
    a.download=`sudoku-backup-${P.todayKey()}.json`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
  };
  dlg.querySelector('[data-set=import]').onclick=()=>file.click();
  file.onchange=()=>{
    const f=file.files[0];if(!f)return;
    if(f.size>2e6){toast('Arquivo grande demais para ser um backup.',4000);return}
    f.text().then(t=>{
      const r=St.importAll(t);
      if(!r.ok){toast('Esse arquivo não é um backup válido do Sudoku.',4000);return}
      P.reload();S.blocked=true;dlg.close();toast('Backup importado. Recarregando…',0);setTimeout(()=>location.reload(),500);
    }).catch(()=>toast('Não foi possível ler o arquivo.',4000));
  };
  dlg.querySelector('[data-set=wipe]').onclick=()=>{
    dlg.close();
    dialog('<h2>APAGAR TODOS OS DADOS?</h2><p>Partidas salvas, estatísticas, conquistas e preferências deste navegador serão apagadas. Isso não pode ser desfeito (exporte um backup antes, se quiser).</p>',
      [['Cancelar'],['Apagar tudo',()=>{St.wipe();S.blocked=true;location.reload()},'danger']]);
  };
}

// ---------- compartilhar ----------
const baseUrl=()=>location.href.split(/[?#]/)[0];
const gameLink=()=>game.src==='daily'?`${baseUrl()}?d=${game.date}`:`${baseUrl()}?p=${game.g.puzzle.join('')}`;
function copyText(t,msg){
  const ok=()=>toast(msg||'Link copiado.',2500),old=()=>{const i=document.createElement('input');i.value=t;document.body.append(i);i.select();try{document.execCommand('copy');ok()}catch(e){toast('Não foi possível copiar.',3000)}i.remove()};
  navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(t).then(ok,old):old();
}
function sendText(title,text,url){
  if(navigator.share)navigator.share({title,text,url}).catch(()=>{});else copyText(`${text} ${url}`.trim(),'Texto copiado.');
}
function shareDlg(){
  if(!game)return;
  const link=gameLink();
  dialog(`<h2>COMPARTILHAR DESAFIO</h2><p>Quem abrir este link resolve exatamente o mesmo Sudoku.</p><input class="share-link" id="shareLink" readonly aria-label="Link do desafio">`,
    [['Fechar'],['Copiar link',()=>copyText(link),'pri']].concat(navigator.share?[['Compartilhar…',()=>sendText('Sudoku',game.src==='daily'?`Sudoku diário ${P.fmtDate(game.date)} (${NAME[game.lv]}).`:`Resolva o mesmo Sudoku ${NAME[game.lv]} que eu:`,link)]]:[]));
  const i=dlg.querySelector('#shareLink');i.value=link;i.onfocus=()=>i.select();
}
function shareResult(){
  const r=lastResult;if(!r)return;
  if(r.src==='daily'){const url=`${baseUrl()}?d=${r.date}`;sendText('Sudoku diário',P.shareDailyText({date:r.date,level:r.level,seconds:r.seconds,hints:r.hints,mistakes:r.mistakes,score:r.score},url),'')}
  else sendText('Sudoku',`Resolvi um Sudoku ${NAME[r.level]} em ${P.fmtTime(r.seconds)}! Tente o mesmo desafio:`,`${baseUrl()}?p=${r.puzzle}`);
}

// ---------- geração em segundo plano (Web Worker) ----------
function cancelJob(){if(job){clearTimeout(job.to);if(job.w)job.w.terminate();job=null}}
// Gera num Web Worker; sem Worker (ex.: file://) usa a thread principal. Travou: contingência (só para sorteios sem semente:
// um desafio com semente precisa ser o mesmo para todos, então ele é refeito na thread principal).
function make(level,seed){
  cancelJob();
  return new Promise(res=>{
    const me=job={w:null,to:0},gen=()=>{try{return E.generate(level,seed!=null?{seed}:undefined)}catch(e){return E.fallback(level)}};
    const done=g=>{if(job!==me)return;clearTimeout(me.to);if(me.w)me.w.terminate();job=null;res(g)};
    const sync=()=>setTimeout(()=>{if(job===me)done(gen())},30);
    me.to=setTimeout(()=>{if(job!==me)return;if(me.w)me.w.terminate();me.w=null;seed!=null?sync():done(E.fallback(level))},9000);
    try{
      me.w=new Worker('sudoku-worker.js?v='+APP_VERSION);
      me.w.onmessage=e=>{e.data&&e.data.error?sync():done(e.data)};
      me.w.onerror=()=>{if(job===me){clearTimeout(me.to);me.w=null;sync()}};
      me.w.postMessage({level,seed});
    }catch(err){clearTimeout(me.to);sync()}
  });
}
function setBusy(on){S.busy=on;$('#toast').classList.toggle('pulse',on);boardEl.classList.toggle('busy',on);toast(on?'GERANDO NOVO SUDOKU…':'',0)}
// começa uma partida a partir de uma fábrica de desafios; um pedido mais novo cancela o anterior
async function begin(makeG,extra){
  const id=++S.req;
  if(game){G.stop(game);clearInterval(S.tid)}
  setBusy(true);
  const g=await makeG();
  if(id!==S.req)return;                       // um pedido mais novo assumiu: descarta esta geração
  game=G.fresh(g,extra);mode=game.src==='daily'?'daily':'free';
  S.sel=g.puzzle.indexOf(0);hideHint();setBusy(false);lab();syncTimer();run();
  boardEl.classList.remove('won','gen');void boardEl.offsetWidth;boardEl.classList.add('gen');
  render();save();toast(g.fallback?'Desafio pré-validado carregado.':'',2500);
}
const newGame=lv=>begin(()=>make(lv||(game&&game.lv)||1),{src:'free'});
function resumeGame(g,m){                     // volta a uma partida já salva (livre ou diária)
  if(game)save();
  game=g;mode=m;S.sel=g.v.indexOf(0);hideHint();lab();boardEl.classList.remove('won');syncTimer();run();render();
}
// pede confirmação antes de descartar uma partida livre em andamento
function requestNew(lv){
  const go=()=>newGame(lv);
  const ask=(t,b)=>dialog(`<h2>${t}</h2><p>${b}</p>`,[['Continuar jogando'],['Abandonar e começar outro',()=>{P.recordAbandon();go()},'danger']]);
  if(mode==='free'&&game&&!game.over&&game.moves>0)return ask('ABANDONAR ESTA PARTIDA?','Você já jogou neste Sudoku. Se começar outro agora, o progresso será perdido.');
  if(mode==='daily'){const f=G.load();if(f&&!f.over&&f.moves>0)return ask('SUBSTITUIR A PARTIDA LIVRE?','Você tem uma partida livre em andamento. Começar outra agora a descarta.')}
  go();
}

// ---------- desafio diário e desafios compartilhados ----------
function dailyDoneDlg(rec){
  const n=x=>Number.isFinite(+x)?Math.max(0,Math.floor(+x)):0,r=rec.result||{},st=P.getStats().daily;   // o registro vem do armazenamento (ou de um backup): números só
  const lvl=NAME[n(r.level)]?n(r.level):P.daily.level(rec.date),res={date:rec.date,level:lvl,seconds:n(r.seconds),hints:n(r.hints),mistakes:n(r.mistakes),score:n(r.score)};
  const body=r.revealed?'<p>Você revelou a solução de hoje, então este desafio não conta para a sequência. O próximo sai à meia-noite (horário de Brasília).</p>'
    :`<dl class="st-grid"><div><dt>Tempo</dt><dd>${P.fmtTime(res.seconds)}</dd></div><div><dt>Pontos</dt><dd>${res.score}</dd></div><div><dt>Sequência</dt><dd>${st.cur}</dd></div></dl><p>Dicas: ${res.hints} · Erros: ${res.mistakes}. O próximo desafio sai à meia-noite (horário de Brasília).</p>`;
  dialog(`<h2>DESAFIO DE HOJE CONCLUÍDO</h2><p>${P.fmtDate(P.todayKey())} · ${NAME[lvl]}</p>${body}`,
    [['Fechar']].concat(r.revealed?[]:[['Compartilhar resultado',()=>sendText('Sudoku diário',P.shareDailyText(res,`${baseUrl()}?d=${res.date}`),''),'pri']]));
}
function openDaily(){
  const key=P.today(),rec=P.daily.get();
  if(rec&&rec.done)return dailyDoneDlg(rec);
  save();
  if(rec&&rec.game){const g=G.unpack(rec.game);if(g&&g.src==='daily'&&g.date===key)return resumeGame(g,'daily')}
  begin(()=>make(P.daily.level(key),P.daily.seed(key)),{src:'daily',date:key});
}
function backToFree(){save();const f=G.load();f?resumeGame(f,'free'):newGame(1)}
// abre um desafio de link: ?p=<81 dígitos> (qualquer Sudoku válido) ou ?d=<data> (desafio diário daquela data)
function openShared(str){
  const arr=E.parse(str),v=arr&&E.validate(arr);
  if(!v||!v.ok)return dialog(`<h2>LINK INVÁLIDO</h2><p>${v&&v.reason?v.reason:'O link não contém um Sudoku válido.'}</p>`);
  const r=E.rate(arr,4),lv=r.solved?r.level:0;
  begin(()=>Promise.resolve({puzzle:arr,solution:v.solution,level:lv,clues:v.clues,rating:lv,exact:true}),{src:'shared'});
}
function openDateChallenge(key){
  begin(()=>make(P.daily.level(key),P.daily.seed(key)),{src:'shared',date:key});
}

// ---------- menu ----------
const hasFree=()=>!!G.load();
function refreshMenu(){
  const rec=P.daily.get(),b=$('#dailyBtn');
  b.textContent=rec&&rec.done?'Desafio diário (concluído hoje)':rec&&rec.game?'Desafio diário (em andamento)':`Desafio diário: ${NAME[P.daily.level(P.today())]}`;
  $('#freeBtn').hidden=!(mode==='daily'&&hasFree());
  $('#installBtn').hidden=!(window.SudokuPWA&&SudokuPWA.canInstall());
}
function menu(o){
  isOpen=o;dr.classList.toggle('open',o);sc.classList.toggle('on',o);dr.inert=!o;
  ['.top','.prog','#modeBar','#main','.about','.site-footer','#menuBtn'].forEach(s=>{const e=$(s);if(e)e.inert=o});   // foco preso no menu aberto
  $('#menuBtn').setAttribute('aria-expanded',o);
  if(o)refreshMenu();
  (o?dr.querySelector('[data-a=new]'):$('#menuBtn')).focus();
}
$('#menuBtn').onclick=()=>menu(true);
sc.onclick=()=>menu(false);
const ACTIONS={new:()=>requestNew(game?game.lv||1:1),restart,daily:openDaily,free:backToFree,hint:hintRequest,reveal:revealOne,solve,check,clear:clearUser,
  share:shareDlg,print:printDlg,stats:statsDlg,settings:settingsDlg,how:howDlg,credits:creditsDlg,
  install:()=>{SudokuPWA.install().then(r=>{if(r==='accepted')toast('Aplicativo instalado.',3000)})}};
dr.onclick=e=>{
  const b=e.target.closest('button');if(!b||b.disabled)return;
  if(b.id==='closeBtn')return menu(false);   // ✕ dentro do .drawer-head
  const{a,lv}=b.dataset;
  if(a==='notes')return toggleNotes();
  menu(false);
  if(lv)return requestNew(+lv);
  const fn=ACTIONS[a];if(fn)fn();
};
addEventListener('keydown',e=>{
  if(dlg.open||winDlg.open||e.altKey)return;
  const k=e.key;
  if(e.ctrlKey||e.metaKey){                    // Ctrl+Z desfaz; Ctrl+Y (ou Ctrl+Shift+Z) refaz
    if(isOpen||!game||!/^[zy]$/i.test(k))return;
    e.preventDefault();(/y/i.test(k)||e.shiftKey)?redo():undo();return;
  }
  if(k==='Escape'){if(isOpen)menu(false);else if(!hintEls.panel.hidden){hideHint();if(game)render()}return}
  if(isOpen||!game)return;
  const d={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]}[k],cl=x=>Math.min(8,Math.max(0,x));
  if(/^[1-9]$/.test(k))put(+k);
  else if(k==='Backspace'||k==='Delete'||k==='0')put(0);
  else if(k==='n'||k==='N')toggleNotes();
  else if(k==='h'||k==='H')hintRequest();
  else if(d){e.preventDefault();const s=S.sel<0?0:S.sel;select(cl((s/9|0)+d[0])*9+cl(s%9+d[1]))}
});

// ---------- ciclo de vida, PWA e várias abas ----------
addEventListener('pagehide',save);
document.addEventListener('visibilitychange',()=>{if(document.hidden){save();setPause('hidden',true)}else setPause('hidden',false)});
addEventListener('storage',e=>{                // outra aba mexeu na MESMA partida: evita sobrescrever o progresso dela em silêncio
  if(e.key!=='sudoku:game'&&e.key!=='sudoku:daily')return;
  if(!game||game.over||S.blocked||(game.src==='daily')!==(e.key==='sudoku:daily'))return;
  // só é conflito se o TABULEIRO mudou: gravações que só atualizam o relógio (aba que ficou oculta, página que acabou de
  // recarregar e gravou ao sair) trazem o mesmo desafio, os mesmos números e as mesmas anotações
  let d=null;try{const o=JSON.parse(e.newValue);d=o&&o.d;if(d&&e.key==='sudoku:daily')d=d.game}catch(err){}
  if(d&&d.p===game.g.puzzle.join('')&&d.v===game.v.join('')&&JSON.stringify(d.n)===JSON.stringify(game.n))return;
  S.blocked=true;
  dialog('<h2>PARTIDA ALTERADA EM OUTRA ABA</h2><p>Esta partida foi atualizada em outra aba ou janela. Para não perder progresso, recarregue esta página e continue de onde ela parou.</p>',
    [['Recarregar',()=>location.reload(),'pri'],['Continuar aqui mesmo',()=>{S.blocked=false;save()}]]);
});
// aviso que fica na tela até o jogador dispensar (o "toast" some sozinho e é substituído por outras mensagens)
function notice(text,actions=[['Entendi']]){
  let box=$('#banners');if(!box){box=document.createElement('div');box.id='banners';box.className='banners';document.body.append(box)}
  const b=document.createElement('div'),m=document.createElement('span');b.className='banner';b.setAttribute('role','status');m.textContent=text;b.append(m);
  actions.forEach(([label,fn,cls])=>{
    const x=document.createElement('button');x.type='button';x.textContent=label;if(cls)x.className=cls;
    x.onclick=()=>{if(fn)fn();b.remove();if(!box.children.length)box.remove()};b.append(x);
  });
  box.append(b);return b;
}
addEventListener('sudoku:update',()=>{
  if($('#updateBar'))return;
  notice('Nova versão disponível.',[['Atualizar',()=>{save();SudokuPWA.applyUpdate()},'pri'],['Depois']]).id='updateBar';
});
addEventListener('sudoku:offline-ready',()=>toast('Pronto: o jogo agora funciona offline.',4000));

// ---------- início: link de desafio, partida salva ou jogo novo ----------
(function init(){
  const q=new URLSearchParams(location.search),p=q.get('p'),d=q.get('d');
  if(p||d){try{history.replaceState(null,'',baseUrl())}catch(e){}}        // o link não deve reabrir o desafio a cada recarga
  const saved=G.load();
  if(!St.persistent())notice('Este navegador bloqueou o armazenamento: você pode jogar normalmente, mas o progresso não será mantido ao fechar a página.');
  else if(G.lastLoad.status==='future')notice('Há dados de uma versão mais nova do app neste navegador. Eles foram preservados em uma cópia de segurança e não serão apagados.');
  const today=P.today(),isDaily=d&&(d==='hoje'||d==='today'||d===today);
  if(isDaily){                                                              // o diário tem registro próprio: não mexe na partida livre
    if(saved){game=saved;mode='free'}
    return openDaily();
  }
  const go=p?()=>openShared(p):(d&&P.isKey(d)&&d<today)?()=>openDateChallenge(d):null;
  if(go){
    if(saved&&!saved.over&&saved.moves>0){
      game=saved;mode='free';S.sel=game.v.indexOf(0);lab();tick();render();run();
      return dialog('<h2>ABRIR DESAFIO DO LINK</h2><p>Você abriu um link de desafio, mas há uma partida em andamento. O que deseja fazer?</p>',
        [['Continuar minha partida'],['Abrir o desafio',()=>{P.recordAbandon();go()},'pri']]);
    }
    return go();
  }
  if(!saved)return newGame(1);
  game=saved;mode='free';S.sel=game.v.indexOf(0);lab();tick();render();run();
  dialog('<h2>PARTIDA SALVA</h2><p>Deseja continuar a partida anterior ou iniciar outra?</p>',[['Continuar',null,'pri'],['Novo Sudoku',()=>{if(game.moves>0)P.recordAbandon();newGame(game.lv||1)}]]);
})();
})();
