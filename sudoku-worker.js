/* sudoku-worker.js — gera desafios fora da thread principal.
   Mensagem aceita: um nível (1 a 4) ou {level, seed, ms}. Resposta: o desafio, ou {error}. */
importScripts('sudoku-solver.js?v=2.0.0','sudoku-engine.js?v=2.0.0','sudoku-bank.js?v=2.0.0');
onmessage=e=>{
  try{
    const d=e.data,o=d&&typeof d==='object'?d:{level:d};
    postMessage(SudokuEngine.generate(o.level,{seed:o.seed,ms:o.ms}));
  }catch(err){postMessage({error:String(err&&err.message||err)})}
};
