/* sudoku-engine.js — motor independente da interface (sem DOM):
   gera, resolve, valida e classifica Sudokus. As técnicas lógicas ficam em sudoku-solver.js.
   Novidades da v2: geração determinística por semente (desafio diário e links), validação
   segura de puzzles importados, resolvedor exportado e nível Especialista. */
const SudokuEngine=(()=>{
'use strict';
const SV=SudokuSolver,{ROW,COL,BOX,pop,PEERS}=SV;
const ALL=[...Array(81).keys()];
// 27 unidades no formato histórico: para cada k, linha k, coluna k e bloco k (índices 3k, 3k+1, 3k+2)
const UNITS=[];for(let k=0;k<9;k++)UNITS.push(SV.UNITS[k],SV.UNITS[9+k],SV.UNITS[18+k]);
const CFG={1:[38,45],2:[32,37],3:[26,31],4:[22,26]};   // faixa de pistas por nível (referência; o nível vem da lógica)

// ---------- aleatoriedade: Math.random por padrão; com semente, 100% reprodutível em qualquer navegador ----------
function hash32(str){                                   // texto → inteiro de 32 bits (estilo xmur3)
  let h=1779033703^str.length;
  for(let i=0;i<str.length;i++){h=Math.imul(h^str.charCodeAt(i),3432918353);h=(h<<13)|(h>>>19)}
  h=Math.imul(h^(h>>>16),2246822507);h=Math.imul(h^(h>>>13),3266489909);return(h^(h>>>16))>>>0;
}
const mulberry32=a=>()=>{let t=(a=(a+0x6D2B79F5)|0);t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296};
function makeRng(seed){
  const f=seed==null?Math.random:mulberry32(hash32(String(seed))),r={
    next:f,
    int:(a,b)=>a+Math.floor(f()*(b-a+1)),
    shuffle:arr=>{for(let i=arr.length-1;i>0;i--){const j=r.int(0,i);[arr[i],arr[j]]=[arr[j],arr[i]]}return arr}
  };
  return r;
}

// ---------- grade ----------
// bitmask de candidatos (bits 1..9) de uma célula, considerando só os valores da grade
const cands=(g,i)=>{let m=0x3FE;for(const j of PEERS[i])if(g[j])m&=~(1<<g[j]);return m};
// sem repetições em nenhuma linha, coluna ou bloco
const valid=g=>UNITS.every(u=>{let m=0;for(const i of u)if(g[i]){const b=1<<g[i];if(m&b)return false;m|=b}return true});

// Backtracking com MRV (célula com menos candidatos). Para ao atingir `lim` soluções (lim=2 prova unicidade).
// `rng` embaralha a ordem (grades variadas). `maxNodes` limita o trabalho: estourou → aborted=true.
// ATENÇÃO: não valida as pistas; use valid()/validate() antes com dados que não sejam do próprio motor.
function search(g,lim,rng,maxNodes){
  const R=Array(9).fill(0),C=Array(9).fill(0),B=Array(9).fill(0);let n=0,first=null,nodes=0,aborted=false;
  ALL.forEach(i=>{if(g[i]){const b=1<<g[i];R[ROW(i)]|=b;C[COL(i)]|=b;B[BOX(i)]|=b}});
  const rec=()=>{
    if(maxNodes&&++nodes>maxNodes){aborted=true;return true}
    let best=-1,bm=0,bc=10;
    for(let i=0;i<81;i++)if(!g[i]){
      const m=~(R[ROW(i)]|C[COL(i)]|B[BOX(i)])&0x3FE,c=pop(m);
      if(c<bc){bc=c;best=i;bm=m;if(c<2)break}
    }
    if(best<0){if(!first)first=g.slice();return ++n>=lim}
    if(!bc)return false;
    const ds=[];for(let d=1;d<10;d++)if(bm&(1<<d))ds.push(d);
    if(rng)rng.shuffle(ds);
    const r=ROW(best),c=COL(best),b=BOX(best);
    for(const d of ds){
      const bit=1<<d;g[best]=d;R[r]|=bit;C[c]|=bit;B[b]|=bit;
      const stop=rec();
      g[best]=0;R[r]&=~bit;C[c]&=~bit;B[b]&=~bit;
      if(stop)return true;
    }
    return false;
  };
  rec();return{n,first,aborted};
}
// número de soluções (0, 1 ou 2=“mais de uma”). Pistas conflitantes → 0; trabalho excessivo → -1.
const count=g=>{if(!valid(g))return 0;const r=search(Array.from(g),2,null,5e6);return r.aborted?-1:r.n};
// resolve: {count, solution, aborted}; com pistas conflitantes devolve count 0 de imediato
function solve(p,maxNodes=5e6){
  if(!valid(p))return{count:0,solution:null,aborted:false};
  const r=search(Array.from(p),2,null,maxNodes);
  return{count:r.aborted?-1:r.n,solution:r.aborted||r.n!==1?null:r.first,aborted:r.aborted};
}
// valida um Sudoku vindo de fora (link, digitação): formato, pistas, repetições e solução ÚNICA.
function validate(p){
  const bad=reason=>({ok:false,reason});
  if(!p||p.length!==81)return bad('O Sudoku precisa ter 81 células.');
  for(let i=0;i<81;i++){const v=p[i];if(!Number.isInteger(v)||v<0||v>9)return bad('Há uma célula com valor fora de 0 a 9.')}
  let clues=0;for(let i=0;i<81;i++)if(p[i])clues++;
  if(clues<17)return bad('Poucas pistas: um Sudoku de solução única precisa de pelo menos 17.');
  if(!valid(p))return bad('Há números repetidos na mesma linha, coluna ou bloco.');
  const r=search(Array.from(p),2,null,300000);
  if(r.aborted)return bad('Este Sudoku é complexo demais para ser validado aqui.');
  if(r.n===0)return bad('Este Sudoku não tem solução.');
  if(r.n>1)return bad('Este Sudoku tem mais de uma solução.');
  return{ok:true,solution:r.first,clues};
}
// "530070000…" (0 ou . = vazio) → vetor de 81 números; texto inválido → null
const parse=s=>typeof s==='string'&&/^[0-9.]{81}$/.test(s)?[...s].map(x=>x==='.'?0:+x):null;

// ---------- contingência e banco do nível Especialista ----------
// Um desafio pré-validado por nível (solução única, pistas na faixa e nível confirmado por rate()).
// Os dígitos são permutados para variar sem perder a validade.
const FB={"1":["040960200630251847080040106054610370060790001900800402006480700008573620000006930","741968253639251847582347196854612379263794581917835462326489715198573624475126938"],"2":["890761020000300000000002009407908001060210000000030000006075902070009350005603704","893761425652394178714582639437958261569217843128436597346175982271849356985623714"],"3":["590000024007008090003000000700003008000210603000050210005470000600030005070005030","598761324467328591123549867712693458859214673346857219935476182681932745274185936"],"4":["730000200060005040200400080950010000070000130000006000609040007000001050000078002","734189265168725943295463781953817426876254139412936578689542317327691854541378692"]};
function fallback(level,rng){
  rng=rng||makeRng();
  const[P,S]=FB[level],perm=rng.shuffle([1,2,3,4,5,6,7,8,9]),M=s=>[...s].map(x=>+x&&perm[x-1]);
  return{puzzle:M(P),solution:M(S),level,clues:[...P].filter(x=>x>'0').length,rating:level,exact:true,fallback:true};
}
// Simetrias que preservam validade, unicidade e a dificuldade lógica: permutar dígitos, faixas, linhas dentro
// da faixa, pilhas, colunas dentro da pilha e transpor. Um único desafio-base rende milhões de variações.
function transform(p,s,rng){
  const dig=rng.shuffle([1,2,3,4,5,6,7,8,9]);
  const perm=()=>{const o=[];for(const b of rng.shuffle([0,1,2]))for(const k of rng.shuffle([0,1,2]))o.push(b*3+k);return o};
  const rows=perm(),cols=perm(),tr=rng.next()<.5;
  const map=a=>{const o=Array(81);for(let r=0;r<9;r++)for(let c=0;c<9;c++){const v=a[rows[r]*9+cols[c]];o[tr?c*9+r:r*9+c]=v?dig[v-1]:0}return o};
  return{puzzle:map(p),solution:map(s)};
}
// Especialista: sorteia um desafio do banco (sudoku-bank.js, gerado e conferido por tools/build-bank.js) e o transforma.
function expert(rng,opt){
  const bank=typeof SudokuBank!=='undefined'&&SudokuBank.expert&&SudokuBank.expert.length?SudokuBank.expert:null;
  const src=bank?bank[rng.int(0,bank.length-1)]:FB[4][0],p=[...src].map(Number),s=solve(p).solution;
  const t=transform(p,s,rng);
  return Object.assign({puzzle:t.puzzle,solution:t.solution,level:4,clues:t.puzzle.filter(Boolean).length,rating:4,exact:true,bank:true},opt.seed!=null?{seed:opt.seed}:{});
}

// ---------- geração ----------
// 1) grade completa aleatória; 2) remove números mantendo solução única; 3) classifica pela lógica.
// Só aceita classificação CONCLUSIVA e igual ao nível pedido; senão descarta e tenta de novo.
// generate(nível)            → aleatório, com orçamento de tempo (2,5 s); esgotado, usa a contingência;
// generate(nível, {seed})    → determinístico: mesma semente, mesmo desafio (orçamento por tentativas, não por relógio);
// generate(nível, ms)        → compatível com a v1.
function generate(level,opt){
  if(typeof opt==='number')opt={ms:opt};
  opt=opt||{};
  if(!CFG[level])throw new RangeError('Nível inválido: '+level);
  const rng=makeRng(opt.seed);
  if(level===4)return expert(rng,opt);
  const[lo,hi]=CFG[level],seeded=opt.seed!=null,ms=opt.ms||2500,maxAttempts=opt.maxAttempts||40000,t0=Date.now();
  let attempts=0;
  while(seeded?attempts<maxAttempts:Date.now()-t0<ms){
    attempts++;
    const sol=search(Array(81).fill(0),1,rng).first,p=sol.slice(),goal=rng.int(lo,hi);let clues=81;
    for(const i of rng.shuffle(ALL.slice())){
      if(clues<=goal)break;
      const v=p[i];p[i]=0;
      if(search(p,2).n===1)clues--;else p[i]=v;
    }
    if(clues>hi)continue;
    const r=SV.rate(p,level);
    // trava de segurança: a dedução lógica precisa reproduzir exatamente a solução
    if(r.solved&&r.level===level&&r.grid.every((x,i)=>x===sol[i]))
      return Object.assign({puzzle:p,solution:sol,level,clues,rating:r.level,exact:true,attempts},seeded?{seed:opt.seed}:{});
  }
  return fallback(level,rng);
}
return{generate,fallback,rate:SV.rate,count,solve,validate,parse,valid,cands,pop,transform,makeRng,search,PEERS,UNITS,CFG,FB};
})();
if(typeof module!=='undefined')module.exports=SudokuEngine;
