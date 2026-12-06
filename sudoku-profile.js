/* sudoku-profile.js — o que o app lembra do jogador (sem DOM): preferências, estatísticas, pontuação,
   conquistas e o registro do desafio diário. Tudo fica no navegador, via SudokuStore. */
const SudokuProfile=(()=>{
'use strict';
const St=SudokuStore;
const LEVELS={0:'Personalizado',1:'Fácil',2:'Médio',3:'Difícil',4:'Especialista'};
const isKey=k=>typeof k==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(k)&&(()=>{const[y,m,d]=k.split('-').map(Number),t=new Date(Date.UTC(y,m-1,d));return t.getUTCMonth()===m-1&&t.getUTCDate()===d})();

// ---------- preferências ----------
const PREF_DEFAULTS={sound:true,autoNotes:true,sameDigits:true,showMistakes:false,themeFx:'full'};
const PREF_TYPES={sound:'boolean',autoNotes:'boolean',sameDigits:'boolean',showMistakes:'boolean',themeFx:['full','simple']};
const prefOk=(k,v)=>{const t=PREF_TYPES[k];return t&&(Array.isArray(t)?t.includes(v):typeof v===t)};
let prefs=null,stats=null,ach=null;
function getPrefs(){
  if(!prefs){
    const r=St.read('prefs'),o={};
    if(r.status==='ok'&&r.data&&typeof r.data==='object')for(const k of Object.keys(PREF_DEFAULTS))if(prefOk(k,r.data[k]))o[k]=r.data[k];
    prefs=Object.assign({},PREF_DEFAULTS,o);
  }
  return prefs;
}
function setPref(k,v){if(!prefOk(k,v))return false;getPrefs()[k]=v;St.write('prefs',prefs);return true}

// ---------- estatísticas ----------
const newLevel=()=>({done:0,best:null,bestNoHints:null,total:0});
const newStats=()=>({started:0,completed:0,abandoned:0,revealed:0,streak:{cur:0,best:0},
  levels:{0:newLevel(),1:newLevel(),2:newLevel(),3:newLevel(),4:newLevel()},daily:{done:0,cur:0,best:0,last:null},history:[]});
const num=(x,max=1e9)=>Number.isFinite(x)&&x>=0&&x<=max?Math.floor(x):0;
const numOrNull=x=>Number.isFinite(x)&&x>=0&&x<=1e7?Math.floor(x):null;      // tempo inválido vira null (nunca 0: um "melhor tempo" de 0 impediria todo recorde)
function sanitizeStats(d){                                       // aceita só o que faz sentido; o resto volta ao padrão
  const s=newStats();if(!d||typeof d!=='object')return s;
  for(const k of['started','completed','abandoned','revealed'])s[k]=num(d[k]);
  if(d.streak&&typeof d.streak==='object'){s.streak.cur=num(d.streak.cur);s.streak.best=Math.max(num(d.streak.best),s.streak.cur)}
  if(d.levels&&typeof d.levels==='object')for(const l of Object.keys(s.levels)){const x=d.levels[l];if(x&&typeof x==='object')s.levels[l]={done:num(x.done),best:numOrNull(x.best),bestNoHints:numOrNull(x.bestNoHints),total:num(x.total,1e12)}}
  if(d.daily&&typeof d.daily==='object')s.daily={done:num(d.daily.done),cur:num(d.daily.cur),best:num(d.daily.best),last:isKey(d.daily.last)?d.daily.last:null};
  if(Array.isArray(d.history))s.history=d.history.slice(-100).filter(h=>h&&typeof h==='object').map(h=>({t:num(h.t,1e14),lv:num(h.lv,4),s:num(h.s,1e7),h:num(h.h,9999),m:num(h.m,9999),p:num(h.p,1e7),src:['free','daily','shared'].includes(h.src)?h.src:'free'}));
  return s;
}
function getStats(){if(!stats){const r=St.read('stats');stats=sanitizeStats(r.status==='ok'?r.data:null)}return stats}
const saveStats=()=>St.write('stats',stats);
function recordStart(){getStats().started++;saveStats()}
function recordAbandon(){const s=getStats();s.abandoned++;s.streak.cur=0;saveStats()}   // partida iniciada e trocada antes de terminar
function recordReveal(){const s=getStats();s.revealed++;s.streak.cur=0;saveStats()}     // solução revelada: não conta como vitória

// ---------- pontuação ----------
// Pontos = Base × FatorTempo × FatorErros × FatorDicas. O bônus de tempo tem teto (não premia a pressa) e os
// fatores têm piso (quem pediu ajuda ainda pontua). Solução revelada não pontua (nem chega aqui).
const BASE={0:150,1:100,2:250,3:500,4:900},PAR={0:15,1:10,2:18,3:30,4:45};              // PAR em minutos
function timeFactor(sec,level){const r=sec/(PAR[level]*60);return r<=.5?1.5:r<=1?1.5-(r-.5):r<=1.5?1-(r-1)*.5:.75}
function computeScore({level,seconds,hints,mistakes}){
  return Math.max(1,Math.round(BASE[level]*timeFactor(seconds,level)*Math.max(.5,1-.1*mistakes)*Math.max(.4,1-.15*hints)));
}

// ---------- conquistas ----------
const ACH=[
  {id:'first_win',title:'Primeira vitória',desc:'Conclua a sua primeira partida.',test:c=>c.stats.completed>=1},
  {id:'flawless',title:'Sem erros',desc:'Conclua uma partida sem digitar nenhum número errado.',test:c=>c.win.mistakes===0},
  {id:'no_hints',title:'Sem ajuda',desc:'Conclua uma partida sem usar dicas.',test:c=>c.win.hints===0},
  {id:'hard_win',title:'Difícil vencido',desc:'Conclua uma partida no nível Difícil.',test:c=>c.win.level===3},
  {id:'expert_win',title:'Especialista',desc:'Conclua uma partida no nível Especialista.',test:c=>c.win.level===4},
  {id:'perfect',title:'Impecável',desc:'Conclua o nível Difícil ou superior sem erros e sem dicas.',test:c=>c.win.level>=3&&c.win.mistakes===0&&c.win.hints===0},
  {id:'record',title:'Novo recorde',desc:'Supere o seu melhor tempo em um nível.',test:c=>c.isRecord},
  {id:'wins_10',title:'Dez vitórias',desc:'Conclua 10 partidas.',test:c=>c.stats.completed>=10},
  {id:'wins_50',title:'Cinquenta vitórias',desc:'Conclua 50 partidas.',test:c=>c.stats.completed>=50},
  {id:'daily_1',title:'Desafio do dia',desc:'Conclua um desafio diário.',test:c=>c.win.src==='daily'},
  {id:'daily_3',title:'Três dias seguidos',desc:'Conclua o desafio diário 3 dias seguidos.',test:c=>c.stats.daily.cur>=3},
  {id:'daily_7',title:'Semana completa',desc:'Conclua o desafio diário 7 dias seguidos.',test:c=>c.stats.daily.cur>=7},
  {id:'daily_30',title:'Mês completo',desc:'Conclua o desafio diário 30 dias seguidos.',test:c=>c.stats.daily.cur>=30}
];
function getAch(){
  if(!ach){
    const r=St.read('ach');ach={};
    if(r.status==='ok'&&r.data&&typeof r.data==='object')for(const a of ACH)if(Number.isFinite(r.data[a.id]))ach[a.id]=r.data[a.id];
  }
  return ach;
}

// ---------- desafio diário ----------
// Mesmo desafio para todos, sem servidor: a semente vem da data (fuso de Brasília) e o motor é determinístico.
const TZ='America/Sao_Paulo',DAY_LEVEL=[4,1,2,2,3,2,3];                              // domingo … sábado
function todayKey(now){
  const d=now||new Date();
  try{
    const p=new Intl.DateTimeFormat('en-US',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d),g=t=>p.find(x=>x.type===t).value;
    return`${g('year')}-${g('month')}-${g('day')}`;
  }catch(e){return d.toISOString().slice(0,10)}
}
const dayShift=(key,n)=>{const d=new Date(key+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const dailyLevel=key=>DAY_LEVEL[new Date(key+'T12:00:00Z').getUTCDay()];
const dailySeed=key=>'sudoku-diario-v1-'+key;       // "v1" congela o algoritmo: mudar o gerador exige uma nova versão
const daily={
  today:todayKey,level:dailyLevel,seed:dailySeed,
  // registro de hoje: {date, game, done, result}; de outro dia → null
  get(){const r=St.read('daily');if(r.status!=='ok'||!r.data||typeof r.data!=='object')return null;return r.data.date===todayKey()?r.data:null},
  saveGame(date,packed){St.write('daily',{date,game:packed,done:false,result:null})},
  finish(date,result){St.write('daily',{date,game:null,done:true,result})}
};

// ---------- vitória: atualiza estatísticas, sequência, recordes e conquistas ----------
function recordWin(w){
  const s=getStats(),L=s.levels[w.level]||(s.levels[w.level]=newLevel()),prevBest=L.best;
  s.completed++;s.streak.cur++;s.streak.best=Math.max(s.streak.best,s.streak.cur);
  L.done++;L.total+=w.seconds;
  const isRecord=prevBest!=null&&w.seconds<prevBest;
  if(prevBest==null||w.seconds<prevBest)L.best=w.seconds;
  if(w.hints===0&&(L.bestNoHints==null||w.seconds<L.bestNoHints))L.bestNoHints=w.seconds;
  if(w.src==='daily'&&w.date===todayKey()&&s.daily.last!==w.date){
    s.daily.cur=s.daily.last===dayShift(w.date,-1)?s.daily.cur+1:1;
    s.daily.best=Math.max(s.daily.best,s.daily.cur);s.daily.last=w.date;s.daily.done++;
  }
  const score=computeScore(w);
  s.history.push({t:Date.now(),lv:w.level,s:w.seconds,h:w.hints,m:w.mistakes,p:score,src:w.src});
  if(s.history.length>100)s.history.shift();
  saveStats();
  const a=getAch(),unlocked=[],ctx={stats:s,win:w,isRecord};
  for(const d of ACH)if(!a[d.id]&&d.test(ctx)){a[d.id]=Date.now();unlocked.push(d.id)}
  if(unlocked.length)St.write('ach',a);
  return{score,isRecord,prevBest,best:L.best,unlocked};
}

// ---------- apresentação ----------
const fmtTime=sec=>{sec=Math.max(0,Math.floor(sec));const h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),s=sec%60,p=n=>String(n).padStart(2,'0');return h?`${h}:${p(m)}:${p(s)}`:`${p(m)}:${p(s)}`};
const fmtDate=key=>key.split('-').reverse().join('/');
function shareDailyText(r,url){
  return`Sudoku diário ${fmtDate(r.date)} (${LEVELS[r.level]}): ${fmtTime(r.seconds)}, ${r.hints} ${r.hints===1?'dica':'dicas'}, ${r.mistakes} ${r.mistakes===1?'erro':'erros'}, ${r.score} pontos. Jogue também: ${url}`;
}
const reload=()=>{prefs=stats=ach=null};                  // depois de importar um backup

return{LEVELS,PREF_DEFAULTS,getPrefs,setPref,getStats,recordStart,recordAbandon,recordReveal,recordWin,computeScore,timeFactor,ACH,getAch,
  daily,isKey,dayShift,todayKey,today:todayKey,dailyLevel,dailySeed,fmtTime,fmtDate,shareDailyText,reload};
})();
if(typeof module!=='undefined')module.exports=SudokuProfile;
