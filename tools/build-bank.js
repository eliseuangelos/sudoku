#!/usr/bin/env node
/* Gera o banco de desafios do nível Especialista (sudoku-bank.js).
   Cada desafio é produzido pelo próprio motor com sementes fixas ("banco-v1-N"), tem solução única, é resolvido
   só com as técnicas implementadas e EXIGE ao menos uma técnica de nível 4 (trios, Swordfish, XY/XYZ-Wing).
   Uso:  node tools/build-bank.js [quantidade=300] [--data=arquivo.json] [--limite=segundos]
   O progresso fica em --data (padrão tools/bank-progress.json) e a execução pode ser retomada. */
const fs=require('fs'),vm=require('vm'),path=require('path');
const root=path.join(__dirname,'..');
const arg=n=>(process.argv.find(a=>a.startsWith('--'+n+'='))||'').split('=')[1];
const want=+process.argv.slice(2).find(a=>/^\d+$/.test(a))||300,dataFile=arg('data')||path.join(__dirname,'bank-progress.json'),limit=(+arg('limite')||0)*1000;
const ctx=vm.createContext({console,Math,Date});
for(const f of['sudoku-solver.js','sudoku-engine.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),ctx,{filename:f});
const E=vm.runInContext('SudokuEngine',ctx),SV=vm.runInContext('SudokuSolver',ctx);
const state=fs.existsSync(dataFile)?JSON.parse(fs.readFileSync(dataFile,'utf8')):{next:0,items:[]};
const seen=new Set(state.items.map(x=>x.p)),t0=Date.now(),[lo,hi]=[21,26],ALL=[...Array(81).keys()];
const emptyUnit=p=>SV.UNITS.some(u=>u.every(i=>!p[i]));
while(state.items.length<want&&(!limit||Date.now()-t0<limit)){
  const n=state.next++,rng=E.makeRng('banco-v1-'+n);
  const sol=E.search(Array(81).fill(0),1,rng).first,p=sol.slice(),goal=rng.int(lo,hi);let clues=81;
  for(const i of rng.shuffle(ALL.slice())){if(clues<=goal)break;const v=p[i];p[i]=0;if(E.search(p,2).n===1)clues--;else p[i]=v}
  if(clues>hi||emptyUnit(p))continue;                       // sem linha, coluna ou bloco totalmente vazios
  const r=SV.rate(p,4);
  if(!r.solved||r.level!==4||r.grid.some((x,i)=>x!==sol[i]))continue;
  const s=p.join('');if(seen.has(s))continue;seen.add(s);
  state.items.push({p:s,seed:'banco-v1-'+n,clues,use:Object.fromEntries(Object.entries(r.counts).filter(([k])=>SV.TECHS.find(t=>t.id===k).level===4))});
  if(state.items.length%10===0)fs.writeFileSync(dataFile,JSON.stringify(state));
}
fs.writeFileSync(dataFile,JSON.stringify(state));
console.log(`${state.items.length}/${want} desafios (próxima semente: ${state.next}) em ${((Date.now()-t0)/1000).toFixed(0)} s`);
if(state.items.length>=want){
  const out=path.join(root,'sudoku-bank.js');
  fs.writeFileSync(out,`/* sudoku-bank.js — banco de desafios do nível Especialista (${state.items.length} desafios-base).
   Gerado por tools/build-bank.js; cada um tem solução única e exige técnica de nível 4. O motor aplica
   simetrias aleatórias (dígitos, linhas, colunas, transposição) a cada sorteio: não edite à mão. */
const SudokuBank={v:1,expert:[\n${state.items.map(x=>'"'+x.p+'"').join(',\n')}\n]};
if(typeof module!=='undefined')module.exports=SudokuBank;
`);
  console.log('gravado',out);
}
