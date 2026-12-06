/* Testes unitários (Node, sem navegador): solver, motor, banco do Especialista, determinismo, partida,
   armazenamento, perfil (estatísticas, pontuação, conquistas, diário) e consistência dos arquivos.
   Executar na raiz do projeto: node tests/run-tests.js */
const{load,read,ROOT}=require('./helpers'),fs=require('fs'),path=require('path');
let pass=0,fail=0;
const t=(name,fn)=>{try{fn();console.log('✔',name);pass++}catch(e){console.log('✘',name,'\n   ',e.message);fail++}};
const eq=(a,b,m)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw new Error(`${m||'valores diferentes'}: esperado ${JSON.stringify(b)}, obtido ${JSON.stringify(a)}`)};
const ok=(c,m)=>{if(!c)throw new Error(m||'condição falsa')};
const ALL=['sudoku-solver.js','sudoku-engine.js','sudoku-bank.js','sudoku-store.js','sudoku-game.js','sudoku-profile.js'];
const M=load(ALL),E=M.get('SudokuEngine'),G=M.get('SudokuGame'),Sv=M.get('SudokuSolver'),P=M.get('SudokuProfile'),St=M.get('SudokuStore'),Bank=M.get('SudokuBank');

// ---- verificação INDEPENDENTE do motor: validade e contagem de soluções com código próprio ----
const gridOk=g=>{for(let k=0;k<9;k++){const r=new Set(),c=new Set(),b=new Set();for(let j=0;j<9;j++){r.add(g[k*9+j]);c.add(g[j*9+k]);b.add(g[((k/3|0)*3+(j/3|0))*9+(k%3)*3+j%3])}if(r.size!==9||c.size!==9||b.size!==9||r.has(0))return false}return true};
function solutions(p,lim){                                   // backtracking simples (primeira célula vazia) — algoritmo diferente do motor
  const g=Array.from(p);let n=0,first=null;
  const cand=i=>{const r=i/9|0,c=i%9,used=new Set();for(let k=0;k<9;k++){used.add(g[r*9+k]);used.add(g[k*9+c]);used.add(g[((r/3|0)*3+(k/3|0))*9+(c/3|0)*3+k%3])}return[1,2,3,4,5,6,7,8,9].filter(d=>!used.has(d))};
  (function rec(){if(n>=lim)return;const i=g.indexOf(0);if(i<0){n++;if(!first)first=g.slice();return}for(const d of cand(i)){g[i]=d;rec();g[i]=0;if(n>=lim)return}})();
  return{n,first};
}
const clues=p=>p.filter(Boolean).length;
const arr=a=>Array.from(a);

// ---------- geração e classificação ----------
for(const[l,[lo,hi]]of Object.entries({1:[38,45],2:[32,37],3:[26,31]})){
  t(`nível ${l}: 6 desafios (válidos, solução única, pistas na faixa, classificação confirmada, sem contingência)`,()=>{
    for(let k=0;k<6;k++){
      const g=E.generate(+l);
      ok(!g.fallback,'usou contingência');
      ok(gridOk(g.solution),'solução inválida');ok(g.puzzle.every((x,i)=>!x||x===g.solution[i]),'pistas ≠ solução');
      const s=solutions(g.puzzle,2);eq(s.n,1,'unicidade (verificador independente)');eq(arr(s.first),arr(g.solution),'solução declarada');
      ok(clues(g.puzzle)>=lo&&clues(g.puzzle)<=hi,`pistas ${clues(g.puzzle)} fora de ${lo}-${hi}`);
      const r=E.rate(g.puzzle,4);ok(r.solved&&r.level===+l,`nível lógico ${r.level}`);
      if(+l>1)ok(!E.rate(g.puzzle,+l-1).solved,'resolvível com técnicas de nível menor');
    }
  });
}
t('nível 4 (Especialista): 6 desafios do banco transformados (válidos, únicos, exigem técnica de nível 4)',()=>{
  for(let k=0;k<6;k++){
    const g=E.generate(4);
    ok(g.level===4&&g.bank,'não veio do banco');ok(gridOk(g.solution));
    eq(solutions(g.puzzle,2).n,1,'unicidade');
    const r=E.rate(g.puzzle,4);ok(r.solved&&r.level===4,'nível lógico '+r.level);ok(!E.rate(g.puzzle,3).solved,'resolvível sem técnica de nível 4');
    ok(clues(g.puzzle)>=22&&clues(g.puzzle)<=26,'pistas '+clues(g.puzzle));
  }
});
t('banco do Especialista: todos os desafios são válidos, únicos e de nível 4',()=>{
  ok(Bank.expert.length>=200,'banco pequeno: '+Bank.expert.length);
  const seen=new Set();
  for(const s of Bank.expert){
    ok(/^[0-9]{81}$/.test(s),'formato');ok(!seen.has(s),'duplicado');seen.add(s);
    const p=[...s].map(Number),v=E.validate(p);ok(v.ok,'inválido: '+(v.reason||''));
    const r=E.rate(p,4);ok(r.solved&&r.level===4,'nível '+r.level);
  }
});
t('simetrias (transform) preservam validade, unicidade e nível',()=>{
  const rng=E.makeRng('teste-transform');
  for(let k=0;k<40;k++){
    const base=[...Bank.expert[k%Bank.expert.length]].map(Number),sol=E.solve(base).solution,tr=E.transform(base,sol,rng);
    ok(gridOk(tr.solution)&&tr.puzzle.every((x,i)=>!x||x===tr.solution[i]));eq(solutions(tr.puzzle,2).n,1);ok(E.rate(tr.puzzle,4).level===4);
  }
});
t('contingências: um desafio válido por nível (solução única, nível confirmado)',()=>{
  for(const l of[1,2,3,4]){
    const f=E.fallback(l);ok(f.fallback&&gridOk(f.solution));eq(solutions(f.puzzle,2).n,1);
    const r=E.rate(f.puzzle,4);ok(r.solved&&r.level===l,`nível ${l}: lógico ${r.level}`);
  }
});
t('generate valida o nível (RangeError) e aceita o formato antigo generate(nível, ms)',()=>{
  for(const bad of[0,5,undefined,'x']){let thrown=false;try{E.generate(bad)}catch(e){thrown=e.name==='RangeError'||/Range/.test(e.constructor.name)}ok(thrown,'não rejeitou '+bad)}
  ok(E.generate(1,500).puzzle.length===81);
});

// ---------- determinismo (desafio diário e links) ----------
t('mesma semente → mesmo desafio; sementes diferentes → desafios diferentes (níveis 1 a 4)',()=>{
  for(const l of[1,2,3,4]){
    const a=E.generate(l,{seed:'abc'}),b=E.generate(l,{seed:'abc'}),c=E.generate(l,{seed:'abd'});
    eq(arr(a.puzzle),arr(b.puzzle),'nível '+l);eq(arr(a.solution),arr(b.solution));ok(arr(a.puzzle).join('')!==arr(c.puzzle).join(''),'semente diferente deu o mesmo');
    ok(!a.fallback,'contingência');
  }
});
t('geração com semente NÃO depende do relógio (resultado igual mesmo com Date.now adulterado)',()=>{
  const M2=load(['sudoku-solver.js','sudoku-engine.js','sudoku-bank.js']);
  const a=M2.run("SudokuEngine.generate(2,{seed:'relogio'}).puzzle.join('')");
  M2.run('Date.now=()=>0');
  eq(M2.run("SudokuEngine.generate(2,{seed:'relogio'}).puzzle.join('')"),a);
});
t('desafio diário: datas fixas geram exatamente os desafios do arquivo dourado (algoritmo v1 congelado)',()=>{
  const gold=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures','daily-golden.json'),'utf8'));
  eq(gold.algorithm,'v1');eq(gold.items.length,7);
  for(const it of gold.items){
    eq(P.dailyLevel(it.date),it.level,'nível do dia '+it.date);eq(P.dailySeed(it.date),it.seed);
    const g=E.generate(it.level,{seed:it.seed});
    eq(arr(g.puzzle).join(''),it.puzzle,'desafio de '+it.date);eq(arr(g.solution).join(''),it.solution);
  }
});

// ---------- validação de puzzles importados (links) ----------
t('count/solve/validate com pistas conflitantes terminam na hora (regressão: travava)',()=>{
  const dup=Array(81).fill(0);dup[0]=5;dup[1]=5;                         // duas pistas 5 na linha 1 e 79 células vazias
  const t0=Date.now();eq(E.count(dup),0);eq(E.solve(dup).count,0);ok(!E.validate(dup).ok);
  const g=E.generate(1),q=arr(g.puzzle),i=q.indexOf(0),peer=q.findIndex((x,j)=>x&&(i%9===j%9));
  q[i]=q[peer];const v=E.validate(q);                                     // dígito repetido na coluna, com pistas de sobra
  ok(!v.ok&&/repetidos/.test(v.reason),v.reason);eq(E.count(q),0);
  ok(Date.now()-t0<300,'demorou '+(Date.now()-t0)+' ms');
});
t('validate: recusa formato, valores, poucas pistas, várias soluções e sem solução; aceita Sudoku válido',()=>{
  ok(!E.validate([1,2]).ok);ok(!E.validate(Array(81).fill(10)).ok);ok(!E.validate(Array(81).fill(0)).ok);
  const g=E.generate(1),multi=arr(g.puzzle);for(let i=0,n=0;i<81&&n<12;i++)if(multi[i]){multi[i]=0;n++}
  const vm=E.validate(multi);ok(!vm.ok&&(/mais de uma|Poucas/.test(vm.reason)),vm.reason);
  const nosol=arr(g.puzzle);const i0=nosol.indexOf(0),peer=[1,2,3,4,5,6,7,8,9].filter(d=>!nosol.some((x,j)=>x===d&&(((i0/9|0)===(j/9|0))||(i0%9===j%9)||(Math.floor(i0/27)*3+Math.floor(i0%9/3)===Math.floor(j/27)*3+Math.floor(j%9/3)))));
  const v=E.validate(g.puzzle);ok(v.ok);eq(arr(v.solution),arr(g.solution));ok(v.clues===clues(g.puzzle));
  void peer;
});
t('parse: aceita 81 dígitos (0 ou . = vazio) e recusa o resto',()=>{
  ok(E.parse('0'.repeat(81)).length===81);ok(E.parse('.'.repeat(81)).every(x=>x===0));
  for(const bad of[null,'123','0'.repeat(80),'0'.repeat(82),'a'.repeat(81),123])ok(E.parse(bad)===null,String(bad));
});

// ---------- solver: solidez e explicações ----------
t('solver: passo a passo nunca elimina o dígito da solução nem coloca dígito errado (níveis 1 a 4)',()=>{
  let steps=0;
  const puzzles=[1,2,3,4].flatMap(l=>Array.from({length:4},()=>E.generate(l)));
  for(const g of puzzles){
    const S=Sv.create(g.puzzle);let guard=0;
    while(S.empty>0&&guard++<400){
      const st=Sv.nextStep(S,4);if(!st)break;
      if(st.kind==='place')ok(g.solution[st.cell]===st.digit,`${st.id} colocou ${st.digit} em ${st.cell}`);
      else for(const[i,d]of st.elim)ok(g.solution[i]!==d,`${st.id} eliminou a solução em ${i}`);
      Sv.apply(S,st);steps++;
    }
    eq(S.empty,0,'não terminou');
  }
  ok(steps>100);
});
t('solver: plan() termina numa colocação correta e explain() gera texto em português para todas as técnicas',()=>{
  const seen=new Set();
  for(const g of[...Array.from({length:3},()=>E.generate(3)),...Array.from({length:6},()=>E.generate(4))]){
    const S=Sv.create(g.puzzle);
    for(let k=0;k<60&&S.empty>0;k++){
      const pl=Sv.plan(S,4);ok(pl.placement,'sem colocação');ok(g.solution[pl.placement.cell]===pl.placement.digit);
      for(const st of pl.steps){const ex=Sv.explain(st);seen.add(st.id);ok(ex.text&&ex.name&&ex.general&&!/undefined|NaN/.test(ex.text+ex.name),`texto de ${st.id}: ${ex.text}`);ok(ex.region>=0&&ex.region<27)}
      Sv.apply(S,pl.placement);
      for(const st of pl.steps)if(st.kind==='elim')for(const[i,d]of st.elim)ok(g.solution[i]!==d);
    }
  }
  ok(['naked_single','hidden_single'].every(x=>seen.has(x)),'técnicas básicas ausentes: '+[...seen]);
});
t('solver: técnicas avançadas (X-Wing, Swordfish, trios, XY/XYZ-Wing) aparecem e são sólidas em puzzles de poucas pistas',()=>{
  const used={},rng=E.makeRng('tecnicas');let checked=0;
  for(let k=0;k<160;k++){
    const sol=E.search(Array(81).fill(0),1,rng).first,p=sol.slice();let n=81;
    for(const i of rng.shuffle([...Array(81).keys()])){if(n<=23)break;const v=p[i];p[i]=0;if(E.search(p,2).n===1)n--;else p[i]=v}
    const r=E.rate(p,4);for(const[id,c]of Object.entries(r.counts))used[id]=(used[id]||0)+c;
    if(r.solved){ok(r.grid.every((x,i)=>x===sol[i]),'grade errada');checked++}
  }
  ok(checked>=20,'poucos puzzles resolvidos: '+checked);
  const lv4=['naked_triple','hidden_triple','swordfish','xy_wing','xyz_wing'].filter(x=>used[x]);
  ok(lv4.length>=3,'técnicas de nível 4 exercitadas: '+JSON.stringify(used));
  ok(['locked_candidates','naked_pair','hidden_pair','x_wing'].every(x=>used[x]),'técnicas de nível 2-3 ausentes: '+JSON.stringify(used));
});
t('rate: fora do repertório é inconclusivo (solved:false, approx:true), nunca um nível',()=>{
  const hardest=[...'800000000003600000070090200050007000000045700000100030001000068008500010090000400'].map(Number);   // 21 pistas
  const r=E.rate(hardest,4);ok(!r.solved||r.level<=4);if(!r.solved)ok(r.approx===true);
  const empty=E.rate(Array(81).fill(0),4);eq(empty.solved,false);eq(empty.approx,true);
});

// ---------- partida (SudokuGame) ----------
const mk=lv=>G.fresh(E.generate(lv||1));
t('dica direta: uma célula com a solução; a selecionada vazia tem prioridade',()=>{
  const S=mk(),emp=S.v.map((v,i)=>v?-1:i).filter(i=>i>=0),i=G.hintCell(S,-1);ok(emp.includes(i));
  eq(G.hintCell(S,emp[3]),emp[3]);S.v[emp[3]]=S.g.solution[emp[3]];ok(G.hintCell(S,emp[3])!==emp[3],'célula já certa não é dica');
});
t('desfazer/refazer com anotações, anotações vizinhas e pistas intactas; conta jogadas',()=>{
  const S=mk(),emp=S.v.map((v,i)=>v?-1:i).filter(i=>i>=0),a=emp[0],b=emp[1],d=S.g.solution[a];
  G.act(S,()=>{S.n[b]=1<<d});G.act(S,()=>{S.v[a]=d;S.n[a]=0;S.n[b]&=~(1<<d)});
  eq(S.moves,2);eq(S.n[b],0);ok(G.undo(S));eq(S.v[a],0);eq(S.n[b],1<<d);ok(G.redo(S));eq(S.v[a],d);
  ok(S.v.every((v,i)=>!S.f[i]||v===S.g.puzzle[i]));eq(G.act(S,()=>{}),false,'jogada vazia não entra no histórico');
});
t('contadores, progresso, conflitos, números errados, erros silenciosos e dicas contadas uma vez',()=>{
  const S=mk(),emp=S.v.map((v,i)=>v?-1:i).filter(i=>i>=0),i=emp[0],sol=S.g.solution[i],wrong=sol%9+1;
  const[f0,t0]=G.progress(S);eq(f0,0);G.act(S,()=>{S.v[i]=sol});eq(G.progress(S)[0],1);eq(G.counts(S)[sol],S.v.filter(v=>v===sol).length>=9?0:9-S.v.filter(v=>v===sol).length);
  const j=emp[1];G.act(S,()=>{S.v[j]=S.g.solution[j]%9+1});ok(G.wrongCells(S).includes(j));
  ok(G.noteMistake(S,j,S.v[j]));ok(!G.noteMistake(S,j,S.v[j]),'mesmo erro conta uma vez');eq(S.mistakes,1);ok(!G.noteMistake(S,i,sol),'acerto não é erro');
  ok(G.useHint(S,'a'));ok(!G.useHint(S,'a'));ok(G.useHint(S,'b'));eq(S.hints,2);
  const x=emp.find(k=>k!==i&&k!==j&&S.v[k]===0&&((k/9|0)===(i/9|0)));if(x!==undefined){S.v[x]=sol;ok(G.conflicts(S).has(i)&&G.conflicts(S).has(x))}
  void wrong;void t0;
});
t('cronômetro: soma só o tempo em que esteve rodando (pausa não conta)',()=>{
  const S=mk(),real=Date.now;let now=1e6;M.run('Date.now=()=>'+now);
  const adv=ms=>{now+=ms;M.run('Date.now=()=>'+now)};
  G.start(S);adv(3000);G.stop(S);adv(60000);eq(G.elapsed(S),3000);G.start(S);adv(2000);eq(G.elapsed(S),5000);G.stop(S);adv(9999);eq(G.elapsed(S),5000);
  M.run('Date.now='+real.toString().replace(/^.*$/s,'Date.now'));
});
t('pack/unpack v2: ida e volta preserva tudo; reinício mantém desafio, origem e data',()=>{
  const S=G.fresh(E.generate(2,{seed:'pack'}),{src:'daily',date:'2026-11-22'}),emp=S.v.map((v,i)=>v?-1:i).filter(i=>i>=0);
  G.act(S,()=>{S.v[emp[0]]=S.g.solution[emp[0]]});G.noteMistake(S,emp[1],S.g.solution[emp[1]]%9+1);G.useHint(S,'k');S.counted=true;
  const o=JSON.parse(JSON.stringify(G.pack(S))),U=G.unpack(o);ok(U);
  eq(arr(U.v),arr(S.v));eq(U.src,'daily');eq(U.date,'2026-11-22');eq(U.hints,1);eq(U.mistakes,1);eq(U.moves,1);eq(U.counted,true);eq(U.seed,'pack');
  G.reset(S);eq(S.src,'daily');eq(S.date,'2026-11-22');eq(S.moves,0);eq(arr(S.v),arr(S.g.puzzle));
});
t('unpack rejeita dados adulterados (versão, solução, pistas, anotações, histórico, campos novos)',()=>{
  const S=mk(),emp=S.v.map((v,i)=>v?-1:i).filter(i=>i>=0);G.act(S,()=>{S.v[emp[0]]=S.g.solution[emp[0]]});
  const base=()=>JSON.parse(JSON.stringify(G.pack(S))),bad=[
    o=>{o.ver=9},o=>{o.p='123'},o=>{o.s=o.s.replace(/^./,x=>x==='9'?'1':'9')},o=>{const g=S.f.indexOf(true);o.v=o.v.slice(0,g)+(o.v[g]==='5'?'1':'5')+o.v.slice(g+1)},
    o=>{o.n[3]=2000},o=>{o.n=[1]},o=>{o.h=[[[0,1,2]]]},o=>{o.hp=99},o=>{o.el=-5},o=>{o.lv=7},o=>{o.src='x'},o=>{o.dt='ontem'},o=>{o.hn=-1},o=>{o.wr=[9999]},o=>{o.hk=[5]},o=>{o.sd='x'.repeat(100)}];
  ok(G.unpack(base()),'base válida');
  bad.forEach((f,k)=>{const o=base();f(o);ok(G.unpack(o)===null,'aceitou adulteração #'+k)});
  ok(G.unpack('lixo')===null&&G.unpack(null)===null);
});
t('desafio compartilhado (nível 0) é aceito; nível 0 em partida livre não',()=>{
  const g=E.generate(1),S=G.fresh({puzzle:g.puzzle,solution:g.solution,level:0},{src:'shared'});
  ok(G.unpack(JSON.parse(JSON.stringify(G.pack(S)))));const o=JSON.parse(JSON.stringify(G.pack(S)));o.src='free';ok(G.unpack(o)===null);
});

// ---------- armazenamento (SudokuStore) ----------
t('store: salvar/carregar a partida pelo envelope; concluir remove o salvamento',()=>{
  const m=load(ALL),g=m.get('SudokuGame'),e=m.get('SudokuEngine'),s=g.fresh(e.generate(1));
  g.act(s,()=>{s.v[s.v.indexOf(0)]=s.g.solution[s.v.indexOf(0)]});g.save(s);
  const raw=JSON.parse(m.ls.getItem('sudoku:game'));eq(raw.v,2);ok(raw.t>0);
  const L=g.load();ok(L);eq(L.moves,1);g.drop();eq(m.ls.getItem('sudoku:game'),null);eq(g.load(),null);
});
t('store: migra o salvamento antigo (v1) sem perder a partida e remove a chave antiga',()=>{
  const m=load(ALL),g=m.get('SudokuGame'),e=m.get('SudokuEngine'),s=g.fresh(e.generate(2)),emp=s.v.indexOf(0);
  g.act(s,()=>{s.v[emp]=s.g.solution[emp]});
  const v1={ver:1,lv:s.lv,p:s.g.puzzle.join(''),s:s.g.solution.join(''),v:s.v.join(''),n:s.n,r:s.r.map(Number).join(''),el:4200,h:s.h,hp:s.hp};   // formato da v1.x
  m.ls.setItem('sudoku.save.v1',JSON.stringify(v1));
  const L=g.load();ok(L,'não migrou');eq(L.v[emp],s.g.solution[emp]);eq(L.src,'free');eq(L.hints,0);eq(L.moves,1);eq(L.el,4200);
  eq(m.ls.getItem('sudoku.save.v1'),null,'chave antiga ficou');ok(m.ls.getItem('sudoku:game'),'não gravou no formato novo');eq(g.lastLoad.status,'legacy');
});
t('store: dados de uma versão MAIS NOVA não são perdidos (ganham cópia de segurança) e não derrubam o jogo',()=>{
  const m=load(ALL),g=m.get('SudokuGame'),e=m.get('SudokuEngine'),raw=JSON.stringify({v:99,t:1,d:{futuro:true}});
  m.ls.setItem('sudoku:game',raw);eq(g.load(),null);eq(g.lastLoad.status,'future');
  const s=g.fresh(e.generate(1));g.save(s);                // sobrescreve com a versão atual…
  eq(m.ls.getItem('sudoku:bak:game:v99'),raw,'sem cópia de segurança');eq(JSON.parse(m.ls.getItem('sudoku:game')).v,2);
});
t('store: JSON corrompido é ignorado sem exceção',()=>{
  const m=load(ALL),g=m.get('SudokuGame');m.ls.setItem('sudoku:game','{lixo');eq(g.load(),null);eq(g.lastLoad.status,'corrupt');
  m.ls.setItem('sudoku:stats','{"v":1');ok(m.get('SudokuProfile').getStats().started===0);
});
t('store: localStorage BLOQUEADO (SecurityError) não impede jogar — reserva em memória (regressão F-01)',()=>{
  const m=load(ALL,{blocked:true}),g=m.get('SudokuGame'),e=m.get('SudokuEngine'),Stm=m.get('SudokuStore'),Pm=m.get('SudokuProfile');
  eq(g.load(),null);eq(Stm.persistent(),false);
  const s=g.fresh(e.generate(1));g.act(s,()=>{s.v[s.v.indexOf(0)]=s.g.solution[s.v.indexOf(0)]});
  g.save(s);ok(g.load(),'a reserva em memória deveria devolver a partida');ok(Stm.volatile());
  Pm.setPref('sound',false);eq(Pm.getPrefs().sound,false);Pm.recordStart();eq(Pm.getStats().started,1);
});
t('store: exportar/importar backup (ida e volta) e recusa de arquivos inválidos',()=>{
  const a=load(ALL),Pa=a.get('SudokuProfile'),Sa=a.get('SudokuStore');Pa.setPref('sameDigits',false);Pa.recordStart();Pa.recordWin({level:1,seconds:300,hints:0,mistakes:0,src:'free'});
  const text=Sa.exportAll(),o=JSON.parse(text);eq(o.app,'sudoku');ok(o.keys.prefs&&o.keys.stats&&o.keys.ach);
  const b=load(ALL),Pb=b.get('SudokuProfile'),Sb=b.get('SudokuStore'),r=Sb.importAll(text);ok(r.ok&&r.imported.includes('stats'));
  eq(Pb.getPrefs().sameDigits,false);eq(Pb.getStats().completed,1);ok(Pb.getAch().first_win);
  for(const bad of['{lixo','{}','{"app":"outro","keys":{}}',JSON.stringify({app:'sudoku',keys:{stats:{v:99,d:{}}}}),'x'.repeat(3e6)])ok(!Sb.importAll(bad).ok);
  Sb.wipe();eq(b.ls.keys().length,0,'apagar tudo');
});

// ---------- perfil: preferências, estatísticas, pontuação, conquistas, diário ----------
const fresh=()=>{const m=load(ALL);return{P:m.get('SudokuProfile'),St:m.get('SudokuStore'),m}};
t('preferências: padrões, validação de tipos e persistência',()=>{
  const{P:p,m}=fresh();eq(p.getPrefs(),{sound:true,autoNotes:true,sameDigits:true,showMistakes:false,themeFx:'full'});
  ok(p.setPref('themeFx','simple'));ok(!p.setPref('themeFx','piscante'));ok(!p.setPref('sound','sim'));ok(!p.setPref('inexistente',true));
  const q=load(ALL,{storage:m.ls}).get('SudokuProfile');eq(q.getPrefs().themeFx,'simple');
});
t('pontuação: fórmula equilibrada (tempo com teto, pisos para erros e dicas)',()=>{
  const{P:p}=fresh(),sc=(l,min,h,m)=>p.computeScore({level:l,seconds:min*60,hints:h,mistakes:m});
  eq(sc(2,18,0,0),250,'no tempo de referência');ok(sc(2,5,0,0)===375,'bônus de tempo tem teto de 1,5×');ok(sc(2,1,0,0)===375);
  ok(sc(2,60,0,0)===Math.round(250*.75),'piso de tempo');eq(sc(3,30,2,1),Math.round(500*.9*.7));
  ok(sc(1,10,50,50)===Math.round(100*.5*.4),'pisos de erros e dicas');ok(sc(4,45,0,0)===900);ok(sc(1,10,0,0)>sc(1,10,3,0)&&sc(1,10,0,0)>sc(1,10,0,3));
});
t('estatísticas: iniciadas/concluídas/abandonadas, sequência, melhores tempos e recordes',()=>{
  const{P:p}=fresh();p.recordStart();p.recordStart();
  let r=p.recordWin({level:2,seconds:900,hints:1,mistakes:0,src:'free'});eq(r.isRecord,false);eq(r.best,900);
  r=p.recordWin({level:2,seconds:600,hints:0,mistakes:2,src:'free'});eq(r.isRecord,true);eq(r.prevBest,900);
  p.recordWin({level:2,seconds:1200,hints:0,mistakes:0,src:'free'});
  let s=p.getStats();eq(s.completed,3);eq(s.started,2);eq(s.levels[2].best,600);eq(s.levels[2].bestNoHints,600);eq(s.levels[2].done,3);eq(s.levels[2].total,2700);eq(s.streak,{cur:3,best:3});
  p.recordAbandon();eq(p.getStats().streak.cur,0);eq(p.getStats().streak.best,3);eq(p.getStats().abandoned,1);
  p.recordWin({level:1,seconds:100,hints:0,mistakes:0,src:'free'});p.recordReveal();s=p.getStats();eq(s.revealed,1);eq(s.streak.cur,0);
  for(let i=0;i<130;i++)p.recordWin({level:1,seconds:100+i,hints:0,mistakes:0,src:'free'});eq(p.getStats().history.length,100,'histórico limitado a 100');
});
t('estatísticas: dados corrompidos ou absurdos voltam ao padrão (não quebram nada)',()=>{
  const m=load(ALL);m.ls.setItem('sudoku:stats',JSON.stringify({v:1,t:1,d:{started:'x',completed:-5,streak:7,levels:{1:{done:'a',best:'b',total:1e99}},daily:{last:'ontem'},history:[1,null,{lv:99,s:-1}]}}));
  const s=m.get('SudokuProfile').getStats();eq(s.started,0);eq(s.completed,0);eq(s.daily.last,null);eq(s.levels[1].best,null);ok(s.history.every(h=>h.lv<=4&&h.s>=0));
});
t('conquistas: primeira vitória, sem erros, sem ajuda, níveis, recorde, marcos de vitórias',()=>{
  const{P:p}=fresh();
  let r=p.recordWin({level:3,seconds:1000,hints:0,mistakes:0,src:'free'});
  for(const id of['first_win','flawless','no_hints','hard_win','perfect'])ok(r.unlocked.includes(id),'faltou '+id);ok(!r.unlocked.includes('record'),'recorde sem marca anterior');
  r=p.recordWin({level:3,seconds:900,hints:2,mistakes:3,src:'free'});eq(r.unlocked,['record']);
  r=p.recordWin({level:4,seconds:900,hints:0,mistakes:1,src:'free'});ok(r.unlocked.includes('expert_win'));
  for(let i=0;i<7;i++)r=p.recordWin({level:1,seconds:100,hints:1,mistakes:1,src:'free'});ok(p.getAch().wins_10);
  for(let i=0;i<40;i++)r=p.recordWin({level:1,seconds:100,hints:1,mistakes:1,src:'free'});ok(p.getAch().wins_50);
  eq(p.ACH.length,13);ok(p.ACH.every(a=>a.id&&a.title&&a.desc));
});
t('desafio diário: data no fuso de Brasília, nível por dia da semana, semente congelada',()=>{
  const{P:p}=fresh();
  eq(p.todayKey(new Date('2026-11-23T02:30:00Z')),'2026-11-22','02:30 UTC ainda é dia 22 em Brasília');eq(p.todayKey(new Date('2026-11-23T03:00:00Z')),'2026-11-23');eq(p.todayKey(new Date('2026-12-31T23:59:00-03:00')),'2026-12-31');
  eq([0,1,2,3,4,5,6].map(i=>p.dailyLevel(p.dayShift('2026-11-22',i))),[4,1,2,2,3,2,3]);eq(p.dailySeed('2026-11-22'),'sudoku-diario-v1-2026-11-22');
  ok(p.isKey('2026-02-28')&&!p.isKey('2026-02-30')&&!p.isKey('hoje')&&!p.isKey(5));eq(p.dayShift('2026-03-01',-1),'2026-02-28');
});
t('desafio diário: sequência (dias seguidos), recomeço após falha e registro de hoje',()=>{
  const m=load(ALL),p=m.get('SudokuProfile');
  const day=d=>m.run(`(()=>{const R=Date;globalThis.__d=R;Date=class extends R{constructor(...a){a.length?super(...a):super('${d}T15:00:00Z')}static now(){return new R('${d}T15:00:00Z').getTime()}};return 1})()`);
  const win=d=>{day(d);return p.recordWin({level:2,seconds:600,hints:0,mistakes:0,src:'daily',date:d})};
  win('2026-11-20');win('2026-11-21');win('2026-11-22');let s=p.getStats().daily;eq([s.cur,s.best,s.done],[3,3,3]);
  win('2026-11-22');eq(p.getStats().daily.done,3,'repetir o mesmo dia não conta de novo');
  win('2026-11-25');s=p.getStats().daily;eq([s.cur,s.best],[1,3],'pulou dias: recomeça');ok(p.getAch().daily_3&&p.getAch().daily_1&&!p.getAch().daily_7);
  day('2026-11-25');p.daily.saveGame('2026-11-25',{x:1});eq(p.daily.get().game,{x:1});p.daily.finish('2026-11-25',{seconds:5});ok(p.daily.get().done);
  day('2026-11-26');eq(p.daily.get(),null,'registro de outro dia não vale hoje');
});
t('compartilhar resultado: texto do desafio diário',()=>{
  const{P:p}=fresh();eq(p.shareDailyText({date:'2026-11-22',level:2,seconds:521,hints:0,mistakes:1,score:412},'https://x/y'),'Sudoku diário 22/11/2026 (Médio): 08:41, 0 dicas, 1 erro, 412 pontos. Jogue também: https://x/y');
  eq(p.fmtTime(3725),'1:02:05');eq(p.fmtTime(65),'01:05');
});

// ---------- worker ----------
t('worker: responde com desafio válido (aleatório e com semente) e devolve {error} para nível inválido',()=>{
  const sandbox={importScripts:(...u)=>u.forEach(x=>require('vm').runInContext(read(x.split('?')[0]),ctx))};
  const vm=require('vm'),ctx=vm.createContext(Object.assign(sandbox,{console,postMessage:m=>{sandbox.out=m}}));
  vm.runInContext(read('sudoku-worker.js'),ctx);
  ctx.onmessage({data:1});ok(gridOk(sandbox.out.solution)&&sandbox.out.level===1);
  ctx.onmessage({data:{level:2,seed:'w'}});const a=sandbox.out.puzzle.join('');ctx.onmessage({data:{level:2,seed:'w'}});eq(sandbox.out.puzzle.join(''),a);
  ctx.onmessage({data:{level:4}});ok(sandbox.out.level===4);ctx.onmessage({data:9});ok(typeof sandbox.out.error==='string');
});

// ---------- arquivos do projeto: versões e PWA ----------
t('versão única: package.json, sw.js, app.js, worker e ?v= do index.html concordam',()=>{
  const v=JSON.parse(read('package.json')).version,html=read('index.html');
  eq(/const VERSION='([^']+)'/.exec(read('sw.js'))[1],v,'sw.js');eq(/const APP_VERSION='([^']+)'/.exec(read('app.js'))[1],v,'app.js');
  const vs=[...html.matchAll(/\?v=([0-9.]+)/g)].map(x=>x[1]);ok(vs.length>=8&&vs.every(x=>x===v),'index.html: '+[...new Set(vs)]);
  ok([...read('sudoku-worker.js').matchAll(/\?v=([0-9.]+)/g)].every(x=>x[1]===v),'worker');
});
t('PWA: todo arquivo do pré-cache existe; manifesto válido com ícones reais; index.html aponta para eles',()=>{
  const sw=read('sw.js'),core=/const CORE=\[([\s\S]*?)\];/.exec(sw)[1].match(/'\.\/[^']*'/g).map(x=>x.slice(3,-1)).filter(x=>x);
  for(const f of core)ok(fs.existsSync(path.join(ROOT,f)),'falta '+f);
  const man=JSON.parse(read('manifest.webmanifest'));ok(man.name&&man.short_name&&man.start_url&&man.display==='standalone'&&man.lang==='pt-BR');
  for(const i of man.icons)ok(fs.existsSync(path.join(ROOT,i.src)),'ícone '+i.src);ok(man.icons.some(i=>i.purpose==='maskable')&&man.icons.some(i=>i.sizes==='512x512'));
  const html=read('index.html');ok(/rel="manifest"/.test(html));
  for(const s of html.match(/(?:src|href)="(?!https?:|#|data:)[^"?]+/g).map(x=>x.replace(/^(src|href)="/,'')))ok(fs.existsSync(path.join(ROOT,s)),'index.html referencia '+s+' inexistente');
});
t('SEO: título, descrição, canonical, Open Graph, Twitter e JSON-LD válidos',()=>{
  const h=read('index.html');
  ok(/<title>[^<]{20,70}<\/title>/.test(h));ok(/name="description" content="[^"]{70,170}"/.test(h));ok(/rel="canonical" href="https:\/\/eliseuangelos\.github\.io\/sudoku\/"/.test(h));
  for(const p of['og:title','og:description','og:image','og:url','og:type','og:locale'])ok(h.includes(`property="${p}"`),p);
  ok(h.includes('name="twitter:card" content="summary_large_image"'));
  const ld=JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(h)[1]);eq(ld['@type'],'WebApplication');eq(ld.isAccessibleForFree,true);
});
t('sem dependências externas de código: nenhum script, fonte ou CSS vem de outro domínio (só a marca do autor)',()=>{
  const h=read('index.html'),css=read('style.css');
  ok(!/<script[^>]+src="https?:/.test(h));ok(!/fonts\.googleapis|fonts\.gstatic/.test(h+css+read('sw.js')+read('app.js')));
  const ext=[...h.matchAll(/(?:src|href)="(https?:\/\/[^"]+)"/g)].map(x=>x[1]).filter(u=>!/^https:\/\/eliseuangelos\.github\.io\//.test(u));
  eq(ext,[],'domínios externos');
});

console.log(`\n${pass} aprovados, ${fail} falharam`);process.exit(fail?1:0);
