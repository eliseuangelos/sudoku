/* sudoku-solver.js — raciocínio lógico do Sudoku (sem DOM).
   Cada técnica humana é um "buscador" que varre o tabuleiro e emite passos:
     · colocação  {kind:'place', cell, digit}
     · eliminação {kind:'elim',  elim:[[célula, dígito], …]}
   O mesmo código serve a três usos:
     1) rate()     — aplica todos os passos e classifica o desafio pela técnica mais difícil necessária;
     2) nextStep() — devolve só o próximo passo, sem alterar nada (base das dicas);
     3) plan()     — encadeia passos até a próxima colocação (explica jogadas que dependem de eliminações).
   Níveis: 1 Singles · 2 Locked Candidates · 3 Pares e X-Wing · 4 Trios, Swordfish, XY/XYZ-Wing. */
const SudokuSolver=(()=>{
'use strict';

// ---------- geometria ----------
const ROW=i=>(i/9)|0,COL=i=>i%9,BOX=i=>((i/27)|0)*3+(((i%9)/3)|0);
const pop=m=>{let c=0;for(;m;m&=m-1)c++;return c};
const digitOf=m=>31-Math.clz32(m);                       // máscara de um único bit → dígito
const digitsOf=m=>{const r=[];for(let d=1;d<10;d++)if(m&(1<<d))r.push(d);return r};
const ALL=[...Array(81).keys()];
// 27 unidades: 0–8 linhas, 9–17 colunas, 18–26 blocos
const UNITS=[];
for(let k=0;k<9;k++)UNITS.push(ALL.filter(i=>ROW(i)===k));
for(let k=0;k<9;k++)UNITS.push(ALL.filter(i=>COL(i)===k));
for(let k=0;k<9;k++)UNITS.push(ALL.filter(i=>BOX(i)===k));
const IN=UNITS.map(u=>{const a=new Uint8Array(81);u.forEach(i=>{a[i]=1});return a});
const PEERS=ALL.map(i=>ALL.filter(j=>j!==i&&(ROW(j)===ROW(i)||COL(j)===COL(i)||BOX(j)===BOX(i))));
const SEES=new Uint8Array(81*81);ALL.forEach(i=>PEERS[i].forEach(j=>{SEES[i*81+j]=1}));
// pares (bloco, linha/coluna) que se cruzam, nos dois sentidos: base dos Locked Candidates
const LOCK=[];
for(let b=18;b<27;b++)for(let l=0;l<18;l++)if(UNITS[b].some(i=>IN[l][i])){LOCK.push([b,l,'pointing']);LOCK.push([l,b,'claiming'])}

// ---------- estado: valores + candidatos (máscaras com os bits 1..9) ----------
function create(grid){
  const g=Uint8Array.from(grid),c=new Uint16Array(81);let empty=0;
  for(let i=0;i<81;i++)if(!g[i]){empty++;let m=0x3FE;for(const j of PEERS[i])if(g[j])m&=~(1<<g[j]);c[i]=m}
  return{g,c,empty};
}
const clone=S=>({g:S.g.slice(),c:S.c.slice(),empty:S.empty});
function place(S,i,d){S.g[i]=d;S.c[i]=0;S.empty--;const b=~(1<<d);for(const j of PEERS[i])S.c[j]&=b}
function apply(S,st){if(st.kind==='place')place(S,st.cell,st.digit);else for(const[i,d]of st.elim)S.c[i]&=~(1<<d)}

// ---------- buscadores: varrem o estado "vivo" e emitem passos; emit() devolve true para parar ----------
function nakedSingle(S,emit){
  const{g,c}=S;
  for(let i=0;i<81;i++){const m=c[i];
    if(!g[i]&&m&&!(m&(m-1))&&emit({id:'naked_single',level:1,kind:'place',cell:i,digit:digitOf(m)}))return true}
  return false;
}
function hiddenSingle(S,emit){
  const{g,c}=S;
  for(let u=0;u<27;u++){const cells=UNITS[u];
    for(let d=1;d<10;d++){
      const b=1<<d;let n=0,at=-1,done=false;
      for(const i of cells){if(g[i]===d){done=true;break}if(!g[i]&&(c[i]&b)){n++;at=i}}
      if(!done&&n===1&&emit({id:'hidden_single',level:1,kind:'place',cell:at,digit:d,unit:u}))return true;
    }
  }
  return false;
}
// Locked Candidates: pointing (bloco → linha/coluna) e claiming (linha/coluna → bloco)
function lockedCandidates(S,emit){
  const{c}=S;
  for(const[a,b,sub]of LOCK)for(let d=1;d<10;d++){
    const bit=1<<d,ca=UNITS[a].filter(i=>c[i]&bit);
    if(ca.length>1&&ca.every(i=>IN[b][i])){
      const elim=[];for(const i of UNITS[b])if(!IN[a][i]&&(c[i]&bit))elim.push([i,d]);
      if(elim.length&&emit({id:'locked_candidates',level:2,kind:'elim',sub,digit:d,cells:ca,unitA:a,unitB:b,elim}))return true;
    }
  }
  return false;
}
// Naked Pair (size 2) e Naked Triple (size 3): N células de uma unidade cujos candidatos somam N dígitos
function nakedSubset(S,emit,size){
  const{g,c}=S,id=size===2?'naked_pair':'naked_triple',level=size===2?3:4;
  for(let u=0;u<27;u++){
    const cells=UNITS[u],cs=cells.filter(i=>!g[i]&&c[i]&&pop(c[i])>=2&&pop(c[i])<=size);
    const test=sel=>{
      let m=0;for(const i of sel)m|=c[i];
      if(pop(m)!==size)return false;
      const elim=[];
      for(const k of cells){if(g[k]||sel.includes(k))continue;const x=c[k]&m;if(x)for(const d of digitsOf(x))elim.push([k,d])}
      return elim.length>0&&emit({id,level,kind:'elim',unit:u,cells:sel.slice(),digits:digitsOf(m),elim});
    };
    for(let a=0;a<cs.length;a++)for(let b=a+1;b<cs.length;b++){
      if(size===2){if(test([cs[a],cs[b]]))return true}
      else for(let e=b+1;e<cs.length;e++)if(test([cs[a],cs[b],cs[e]]))return true;
    }
  }
  return false;
}
// Hidden Pair/Triple: N dígitos que, numa unidade, só cabem em N células
function hiddenSubset(S,emit,size){
  const{g,c}=S,id=size===2?'hidden_pair':'hidden_triple',level=size===2?3:4;
  for(let u=0;u<27;u++){
    const cells=UNITS[u],pm=Array(10).fill(0);
    for(let p=0;p<9;p++){const i=cells[p];if(!g[i]&&c[i])for(let d=1;d<10;d++)if(c[i]&(1<<d))pm[d]|=1<<p}
    const ds=[];for(let d=1;d<10;d++){const n=pop(pm[d]);if(n>=2&&n<=size)ds.push(d)}
    const test=sel=>{
      let um=0,keep=0;for(const d of sel){um|=pm[d];keep|=1<<d}
      if(pop(um)!==size)return false;
      const elim=[],pc=[];
      for(let p=0;p<9;p++)if(um&(1<<p)){const i=cells[p];pc.push(i);for(const d of digitsOf(c[i]&~keep))elim.push([i,d])}
      return elim.length>0&&emit({id,level,kind:'elim',unit:u,cells:pc,digits:sel.slice(),elim});
    };
    for(let a=0;a<ds.length;a++)for(let b=a+1;b<ds.length;b++){
      if(size===2){if(test([ds[a],ds[b]]))return true}
      else for(let e=b+1;e<ds.length;e++)if(test([ds[a],ds[b],ds[e]]))return true;
    }
  }
  return false;
}
// X-Wing (size 2) e Swordfish (size 3): N linhas (ou colunas) cujo dígito só cabe em N colunas (ou linhas)
function fish(S,emit,size){
  const{c}=S,id=size===2?'x_wing':'swordfish',level=size===2?3:4;
  for(let d=1;d<10;d++){
    const bit=1<<d;
    for(let o=0;o<2;o++){                      // o=0: bases são linhas; o=1: bases são colunas
      const lines=[];
      for(let k=0;k<9;k++){
        let pm=0;for(const i of UNITS[o*9+k])if(c[i]&bit)pm|=1<<(o?ROW(i):COL(i));
        const n=pop(pm);if(n>=2&&n<=size)lines.push({k,pm});
      }
      const test=sel=>{
        let u=0;for(const s of sel)u|=s.pm;
        if(pop(u)!==size)return false;
        const base=sel.map(s=>s.k),cover=[];for(let x=0;x<9;x++)if(u&(1<<x))cover.push(x);
        const elim=[];
        for(const x of cover)for(const i of UNITS[(1-o)*9+x])if(!base.includes(o?COL(i):ROW(i))&&(c[i]&bit))elim.push([i,d]);
        if(!elim.length)return false;
        const cells=[];for(const k of base)for(const i of UNITS[o*9+k])if(c[i]&bit)cells.push(i);
        return emit({id,level,kind:'elim',digit:d,orient:o?'col':'row',base,cover,cells,elim});
      };
      for(let a=0;a<lines.length;a++)for(let b=a+1;b<lines.length;b++){
        if(size===2){if(test([lines[a],lines[b]]))return true}
        else for(let e=b+1;e<lines.length;e++)if(test([lines[a],lines[b],lines[e]]))return true;
      }
    }
  }
  return false;
}
// XY-Wing: pivô {x,y}; asas {x,z} e {y,z} que enxergam o pivô → z sai de quem enxerga as duas asas
function xyWing(S,emit){
  const{g,c}=S;
  for(let p=0;p<81;p++){
    if(g[p]||pop(c[p])!==2)continue;
    const[x,y]=digitsOf(c[p]),ws=PEERS[p].filter(i=>!g[i]&&pop(c[i])===2);
    for(const a of ws){
      const ma=c[a];if(!(ma&(1<<x))||(ma&(1<<y)))continue;
      const z=digitOf(ma&~(1<<x));
      for(const b of ws){
        if(b===a||c[b]!==((1<<y)|(1<<z)))continue;
        const elim=[];
        for(let k=0;k<81;k++)if(k!==p&&k!==a&&k!==b&&!g[k]&&(c[k]&(1<<z))&&SEES[a*81+k]&&SEES[b*81+k])elim.push([k,z]);
        if(elim.length&&emit({id:'xy_wing',level:4,kind:'elim',pivot:p,wings:[a,b],digits:[x,y,z],cells:[p,a,b],elim}))return true;
      }
    }
  }
  return false;
}
// XYZ-Wing: pivô {x,y,z}; asas {x,z} e {y,z} → z sai de quem enxerga pivô e as duas asas
function xyzWing(S,emit){
  const{g,c}=S;
  for(let p=0;p<81;p++){
    if(g[p]||pop(c[p])!==3)continue;
    const ds=digitsOf(c[p]),ws=PEERS[p].filter(i=>!g[i]&&pop(c[i])===2);
    for(const z of ds){
      const[x,y]=ds.filter(d=>d!==z);
      for(const a of ws){
        if(c[a]!==((1<<x)|(1<<z)))continue;
        for(const b of ws){
          if(b===a||c[b]!==((1<<y)|(1<<z)))continue;
          const elim=[];
          for(let k=0;k<81;k++)if(k!==p&&k!==a&&k!==b&&!g[k]&&(c[k]&(1<<z))&&SEES[p*81+k]&&SEES[a*81+k]&&SEES[b*81+k])elim.push([k,z]);
          if(elim.length&&emit({id:'xyz_wing',level:4,kind:'elim',pivot:p,wings:[a,b],digits:[x,y,z],cells:[p,a,b],elim}))return true;
        }
      }
    }
  }
  return false;
}

// técnicas em ordem de prioridade (da mais simples à mais elaborada)
const TECHS=[
  {id:'naked_single',level:1,find:nakedSingle},
  {id:'hidden_single',level:1,find:hiddenSingle},
  {id:'locked_candidates',level:2,find:lockedCandidates},
  {id:'naked_pair',level:3,find:(S,e)=>nakedSubset(S,e,2)},
  {id:'hidden_pair',level:3,find:(S,e)=>hiddenSubset(S,e,2)},
  {id:'x_wing',level:3,find:(S,e)=>fish(S,e,2)},
  {id:'naked_triple',level:4,find:(S,e)=>nakedSubset(S,e,3)},
  {id:'hidden_triple',level:4,find:(S,e)=>hiddenSubset(S,e,3)},
  {id:'swordfish',level:4,find:(S,e)=>fish(S,e,3)},
  {id:'xy_wing',level:4,find:xyWing},
  {id:'xyz_wing',level:4,find:xyzWing}
];
const BY_LEVEL=[0,1,2,3,4].map(l=>TECHS.filter(t=>t.level===l));

// primeiro passo disponível (sem alterar o estado)
function nextStep(S,max=4){
  let found=null;
  for(const T of TECHS){if(T.level>max)continue;T.find(S,st=>{found=st;return true});if(found)return found}
  return null;
}
// encadeia passos (numa cópia) até a próxima colocação; é o que a dica explica
function plan(S0,max=4,limit=40){
  const S=clone(S0),steps=[];
  for(let n=0;n<limit;n++){
    const st=nextStep(S,max);if(!st)return{steps,placement:null};
    steps.push(st);apply(S,st);
    if(st.kind==='place')return{steps,placement:st};
  }
  return{steps,placement:null};
}

// Avaliador: resolve só com as técnicas até `max` e devolve {level, solved, approx, grid?, counts}.
// level = técnica mais difícil que foi preciso usar. Travou: solved=false e approx=true (classificação
// inconclusiva), o que NUNCA é tratado como um nível. `counts` diz quantas vezes cada técnica foi usada.
function sweep(S,T,counts){
  let ch=false;
  T.find(S,st=>{apply(S,st);counts[T.id]=(counts[T.id]||0)+1;ch=true;return false});
  return ch;
}
function rate(p,max=4){
  const S=create(p),counts={};let top=1;
  while(S.empty>0){
    let ch=false;
    for(const T of BY_LEVEL[1]){const r=sweep(S,T,counts);ch=ch||r}
    if(ch)continue;
    let progressed=false;
    for(let lv=2;lv<=max&&!progressed;lv++){
      for(const T of BY_LEVEL[lv]){const r=sweep(S,T,counts);progressed=progressed||r}
      if(progressed)top=Math.max(top,lv);
    }
    if(progressed)continue;
    return{level:top,solved:false,approx:true,counts};
  }
  return{level:top,solved:true,approx:false,grid:Array.from(S.g),counts};
}

// ---------- explicações em português (para as dicas) ----------
const NAMES={
  naked_single:['Único possível','Naked Single'],hidden_single:['Posição única','Hidden Single'],
  locked_candidates:['Candidatos bloqueados','Locked Candidates'],naked_pair:['Par nu','Naked Pair'],
  hidden_pair:['Par oculto','Hidden Pair'],x_wing:['X-Wing','X-Wing'],naked_triple:['Trio nu','Naked Triple'],
  hidden_triple:['Trio oculto','Hidden Triple'],swordfish:['Swordfish','Swordfish'],xy_wing:['XY-Wing','XY-Wing'],xyz_wing:['XYZ-Wing','XYZ-Wing']
};
const GENERAL={
  naked_single:'Uma célula em que só cabe um número, porque todos os outros já aparecem na mesma linha, coluna ou bloco.',
  hidden_single:'Um número que só tem um lugar possível dentro de uma linha, coluna ou bloco.',
  locked_candidates:'Quando, num bloco, um número só pode estar em uma linha (ou coluna), ele não pode estar no resto dessa linha. O mesmo vale no sentido contrário.',
  naked_pair:'Duas células da mesma unidade com os mesmos dois candidatos: esses números pertencem a elas e saem das demais.',
  hidden_pair:'Dois números que, numa unidade, só cabem nas mesmas duas células: elas ficam só com esses dois.',
  x_wing:'Um número que, em duas linhas, só cabe nas mesmas duas colunas (ou o contrário): ele sai do resto dessas colunas.',
  naked_triple:'Três células da mesma unidade que, juntas, só aceitam três números: esses números saem das outras células.',
  hidden_triple:'Três números que, numa unidade, só cabem nas mesmas três células: elas ficam só com esses três.',
  swordfish:'Um número que, em três linhas, só cabe nas mesmas três colunas (ou o contrário): ele sai do resto dessas colunas.',
  xy_wing:'Uma célula com dois candidatos e duas “asas” que a enxergam: o número que as asas compartilham sai de quem enxerga as duas asas.',
  xyz_wing:'Como o XY-Wing, mas com o pivô de três candidatos: o número comum aos três sai de quem enxerga pivô e asas.'
};
const rc=i=>`L${ROW(i)+1}C${COL(i)+1}`;
const cellName=i=>`linha ${ROW(i)+1}, coluna ${COL(i)+1}`;
const unitName=u=>u<9?`linha ${u+1}`:u<18?`coluna ${u-8}`:`bloco ${u-17}`;
const unitIn=u=>u<9?`Na linha ${u+1}`:u<18?`Na coluna ${u-8}`:`No bloco ${u-17}`;
const unitOf=u=>u<9?'dessa linha':u<18?'dessa coluna':'desse bloco';
const list=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' e '+a[a.length-1];
// região (unidade) onde o jogador deve procurar: usada na primeira dica
function regionOf(st){
  switch(st.id){
    case'naked_single':return BOX(st.cell)+18;
    case'hidden_single':case'naked_pair':case'hidden_pair':case'naked_triple':case'hidden_triple':return st.unit;
    case'locked_candidates':return st.unitA;
    case'x_wing':case'swordfish':return(st.orient==='row'?0:9)+st.base[0];
    default:return BOX(st.pivot)+18;
  }
}
function explain(st){
  const[name,nameEn]=NAMES[st.id];
  const o={id:st.id,level:st.level,name,nameEn,general:GENERAL[st.id],kind:st.kind,region:regionOf(st),
    target:[],focus:[],elim:st.elim||[],units:[],digit:st.digit||0,text:''};
  const dg=st.digits?list(st.digits):'';
  switch(st.id){
    case'naked_single':
      o.target=[st.cell];o.units=[ROW(st.cell),9+COL(st.cell),18+BOX(st.cell)];
      o.text=`Na ${cellName(st.cell)}, só cabe o ${st.digit}: os outros números já aparecem na mesma linha, coluna ou bloco.`;break;
    case'hidden_single':
      o.target=[st.cell];o.units=[st.unit];
      o.text=`${unitIn(st.unit)}, o ${st.digit} só pode ficar na ${cellName(st.cell)}. Nas outras células ${unitOf(st.unit)} ele não cabe.`;break;
    case'locked_candidates':
      o.focus=st.cells;o.units=[st.unitA,st.unitB];o.digit=st.digit;
      o.text=st.sub==='pointing'
        ?`${unitIn(st.unitA)}, o ${st.digit} só cabe na ${unitName(st.unitB)} (${list(st.cells.map(rc))}). Então ele não cabe no resto dessa ${st.unitB<9?'linha':'coluna'}: ${st.elim.length} candidato(s) saem.`
        :`${unitIn(st.unitA)}, o ${st.digit} só cabe dentro do ${unitName(st.unitB)} (${list(st.cells.map(rc))}). Então ele não cabe nas outras células desse bloco: ${st.elim.length} candidato(s) saem.`;break;
    case'naked_pair':
      o.focus=st.cells;o.units=[st.unit];
      o.text=`${unitIn(st.unit)}, as células ${list(st.cells.map(rc))} só aceitam ${dg}. Esses números ficarão nelas, então saem das outras células ${unitOf(st.unit)}.`;break;
    case'hidden_pair':
      o.focus=st.cells;o.units=[st.unit];
      o.text=`${unitIn(st.unit)}, os números ${dg} só cabem nas células ${list(st.cells.map(rc))}. Essas células ficam só com eles: os outros candidatos delas saem.`;break;
    case'naked_triple':
      o.focus=st.cells;o.units=[st.unit];
      o.text=`${unitIn(st.unit)}, as células ${list(st.cells.map(rc))} só aceitam combinações de ${dg}. Esses números ficam nelas, então saem das outras células ${unitOf(st.unit)}.`;break;
    case'hidden_triple':
      o.focus=st.cells;o.units=[st.unit];
      o.text=`${unitIn(st.unit)}, os números ${dg} só cabem nas células ${list(st.cells.map(rc))}. Os outros candidatos dessas células saem.`;break;
    case'x_wing':case'swordfish':{
      const r=st.orient==='row',bs=list(st.base.map(k=>k+1)),cv=list(st.cover.map(k=>k+1)),n=st.id==='x_wing'?'duas':'três';
      o.focus=st.cells;o.digit=st.digit;o.units=st.base.map(k=>(r?0:9)+k);
      o.text=`O ${st.digit} aparece em ${n} ${r?'linhas':'colunas'} (${bs}) e só cabe nas mesmas ${n} ${r?'colunas':'linhas'} (${cv}). `
        +`Em cada ${r?'linha':'coluna'} ele ocupa uma delas, então sai das outras células ${r?'dessas colunas':'dessas linhas'}.`;break}
    case'xy_wing':case'xyz_wing':{
      const[p]=st.cells,[a,b]=st.wings,[x,y,z]=st.digits;o.focus=st.cells;o.digit=z;
      o.text=st.id==='xy_wing'
        ?`${rc(p)} tem ${x} ou ${y}. As células ${rc(a)} (${x} ou ${z}) e ${rc(b)} (${y} ou ${z}) enxergam essa célula. Se ${rc(p)} for ${x}, ${rc(a)} vira ${z}; se for ${y}, ${rc(b)} vira ${z}. Nos dois casos o ${z} fica em ${rc(a)} ou ${rc(b)}, então sai das células que enxergam as duas.`
        :`${rc(p)} tem ${x}, ${y} ou ${z}. As células ${rc(a)} (${x} ou ${z}) e ${rc(b)} (${y} ou ${z}) enxergam essa célula. O ${z} acaba em ${rc(p)}, ${rc(a)} ou ${rc(b)}, então sai das células que enxergam as três.`;break}
  }
  return o;
}

return{ROW,COL,BOX,pop,digitOf,digitsOf,UNITS,PEERS,SEES,TECHS,create,clone,place,apply,nextStep,plan,rate,explain,NAMES,rc,cellName,unitName};
})();
if(typeof module!=='undefined')module.exports=SudokuSolver;
