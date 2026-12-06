/* sudoku-game.js — estado da partida (sem DOM): jogadas, histórico, contadores, progresso, cronômetro,
   dica e salvamento validado. A persistência passa por SudokuStore (envelope versionado). */
const SudokuGame=(()=>{
'use strict';
const E=SudokuEngine,St=SudokuStore,MAXH=200,SRC=['free','daily','shared'];

// Estado de uma partida. src: 'free' (livre), 'daily' (desafio do dia) ou 'shared' (aberto por link).
const fresh=(g,extra)=>{
  extra=extra||{};
  return{g,lv:g.level,v:g.puzzle.slice(),n:Array(81).fill(0),r:Array(81).fill(false),f:g.puzzle.map(Boolean),h:[],hp:0,el:0,t0:0,over:false,bad:new Set(),
    src:extra.src||g.source||'free',date:extra.date||g.date||null,seed:g.seed==null?null:String(g.seed),
    hints:0,hintKeys:new Set(),mistakes:0,wrong:new Set(),moves:0,counted:false};
};
const reset=S=>Object.assign(S,fresh(S.g,{src:S.src,date:S.date}));   // mesmo desafio, mesma solução, mesmo nível

// Jogada: executa fn e grava no histórico apenas o que mudou:
// [célula, valor, anotações, revelada] antes e depois (inclui anotações de vizinhas limpas).
function act(S,fn){
  const a=[S.v.slice(),S.n.slice(),S.r.slice()];fn();const ch=[];
  for(let i=0;i<81;i++)if(a[0][i]!==S.v[i]||a[1][i]!==S.n[i]||a[2][i]!==S.r[i])ch.push([i,a[0][i],a[1][i],+a[2][i],S.v[i],S.n[i],+S.r[i]]);
  if(!ch.length)return false;
  S.h.length=S.hp;S.h.push(ch);if(S.h.length>MAXH)S.h.shift();S.hp=S.h.length;S.moves++;return true;
}
const apply=(S,m,k)=>{for(const x of m){S.v[x[0]]=x[1+3*k];S.n[x[0]]=x[2+3*k];S.r[x[0]]=!!x[3+3*k]}};
const undo=S=>{if(S.over||!S.hp)return false;apply(S,S.h[--S.hp],0);return true};
const redo=S=>{if(S.over||S.hp>=S.h.length)return false;apply(S,S.h[S.hp++],1);return true};

// quantas vezes cada dígito (1..9) ainda precisa aparecer (não é a contagem de células vazias)
const counts=S=>{const c=Array(10).fill(9);S.v.forEach(v=>{if(v)c[v]--});return c.map(x=>Math.max(0,x))};
const progress=S=>[S.v.filter((v,i)=>v&&!S.f[i]).length,S.f.filter(x=>!x).length];
const solved=S=>S.v.every((v,i)=>v===S.g.solution[i]);
const started=S=>S.moves>0;
// células com número repetido na linha, coluna ou bloco (conflito visível)
function conflicts(S){
  const bad=new Set();
  for(const u of E.UNITS){const seen={};for(const i of u){const v=S.v[i];if(v)(seen[v]=seen[v]||[]).push(i)}for(const k in seen)if(seen[k].length>1)seen[k].forEach(i=>bad.add(i))}
  return bad;
}
// células preenchidas pelo jogador com valor diferente da solução
const wrongCells=S=>S.v.map((v,i)=>v&&v!==S.g.solution[i]?i:-1).filter(i=>i>=0);

// erros: conta (em silêncio) cada par célula+dígito errado digitado pela primeira vez
function noteMistake(S,i,d){
  if(!d||d===S.g.solution[i])return false;
  const k=i*10+d;if(S.wrong.has(k))return false;
  S.wrong.add(k);S.mistakes++;return true;
}
// dicas: cada dica distinta conta uma vez (reabrir a mesma não cobra de novo)
function useHint(S,key){if(S.hintKeys.has(key))return false;S.hintKeys.add(key);S.hints++;return true}

// cronômetro: `el` (ms) acumula o tempo parado; `t0` marca o início do trecho em andamento
const elapsed=S=>S.el+(S.t0?Date.now()-S.t0:0);
const start=S=>{if(!S.t0&&!S.over)S.t0=Date.now()};
const stop=S=>{S.el=elapsed(S);S.t0=0};

// célula da dica direta: a selecionada (se vazia/errada); senão a vazia mais restrita (menos candidatos)
function hintCell(S,sel){
  if(sel>=0&&!S.f[sel]&&S.v[sel]!==S.g.solution[sel])return sel;
  let m=10,i=-1;
  for(let k=0;k<81;k++)if(!S.v[k]){const c=E.pop(E.cands(S.v,k));if(c<m){m=c;i=k}}
  return i>=0?i:S.v.findIndex((v,k)=>v!==S.g.solution[k]);
}

// ---------- salvamento: grava o mínimo e valida tudo ao recuperar ----------
const pack=S=>({ver:2,lv:S.lv,p:S.g.puzzle.join(''),s:S.g.solution.join(''),v:S.v.join(''),n:S.n,r:S.r.map(Number).join(''),el:elapsed(S),h:S.h,hp:S.hp,
  src:S.src,dt:S.date,sd:S.seed,hn:S.hints,hk:[...S.hintKeys],ms:S.mistakes,wr:[...S.wrong],mv:S.moves,ct:S.counted});
function unpack(o){
  try{
    const d=s=>typeof s==='string'&&/^[0-9]{81}$/.test(s)?[...s].map(Number):null;
    const p=d(o.p),s=d(o.s),v=d(o.v),r=d(o.r);
    if((o.ver!==1&&o.ver!==2)||!p||!s||!v||!r)return null;
    const src=o.ver===2&&o.src!==undefined?o.src:'free';
    if(!SRC.includes(src)||!(src==='shared'?[0,1,2,3,4]:[1,2,3,4]).includes(o.lv))return null;
    if(!E.valid(s)||s.includes(0)||p.some((x,i)=>x&&x!==s[i])||v.some((x,i)=>p[i]&&x!==p[i])||E.count(p)!==1)return null;
    if(!Array.isArray(o.n)||o.n.length!==81||o.n.some(x=>!Number.isInteger(x)||x<0||x>1022)||r.some(x=>x>1))return null;
    if(!(o.el>=0&&o.el<1e9)||!Array.isArray(o.h)||o.h.length>MAXH||!Number.isInteger(o.hp)||o.hp<0||o.hp>o.h.length)return null;
    const mv=x=>Array.isArray(x)&&x.length===7&&x.every(Number.isInteger)&&x[0]>=0&&x[0]<81&&!p[x[0]]&&[1,4].every(k=>x[k]>=0&&x[k]<=9)&&[2,5].every(k=>x[k]>=0&&x[k]<=1022)&&[3,6].every(k=>x[k]===0||x[k]===1);
    if(!o.h.every(m=>Array.isArray(m)&&m.every(mv)))return null;
    // campos da v2 (opcionais; salvamentos antigos usam valores padrão)
    const int=(x,max)=>Number.isInteger(x)&&x>=0&&x<=max,or=(x,def)=>x===undefined?def:x;
    const hn=or(o.hn,0),ms=or(o.ms,0),mvs=or(o.mv,o.hp),hk=or(o.hk,[]),wr=or(o.wr,[]),dt=or(o.dt,null),sd=or(o.sd,null);
    if(!int(hn,9999)||!int(ms,9999)||!int(mvs,99999))return null;
    if(!Array.isArray(hk)||hk.length>500||hk.some(x=>typeof x!=='string'||x.length>40))return null;
    if(!Array.isArray(wr)||wr.length>810||wr.some(x=>!int(x,809)))return null;
    if(dt!==null&&!(typeof dt==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(dt)))return null;
    if(sd!==null&&!(typeof sd==='string'&&sd.length<=64))return null;
    return{g:{puzzle:p,solution:s,level:o.lv,exact:true,seed:sd,source:src,date:dt},lv:o.lv,v,n:o.n.slice(),r:r.map(Boolean),f:p.map(Boolean),h:o.h,hp:o.hp,el:o.el,t0:0,over:false,bad:new Set(),
      src,date:dt,seed:sd,hints:hn,hintKeys:new Set(hk),mistakes:ms,wrong:new Set(wr),moves:mvs,counted:o.ct===true};
  }catch(e){return null}
}
// partida livre/compartilhada: chave 'game'. O desafio diário tem registro próprio (SudokuProfile.daily).
const lastLoad={status:'missing'};
const save=S=>S.src==='daily'?false:St.write('game',pack(S));
function load(){
  const r=St.read('game');lastLoad.status=r.status;
  if(r.status==='ok')return r.data?unpack(r.data):null;
  if(r.status==='missing'){                                // formato antigo (v1): migra e remove a chave antiga
    const g=unpack(St.legacyGame()||{});
    if(g){St.write('game',pack(g));St.dropLegacy();lastLoad.status='legacy';return g}
  }
  return null;                                             // 'future' ou 'corrupt': começa outra partida (o dado futuro ganha backup ao gravar)
}
const drop=()=>{St.remove('game');St.dropLegacy()};
return{fresh,reset,act,undo,redo,counts,progress,solved,started,conflicts,wrongCells,noteMistake,useHint,elapsed,start,stop,hintCell,pack,unpack,save,load,drop,lastLoad,MAXH};
})();
if(typeof module!=='undefined')module.exports=SudokuGame;
