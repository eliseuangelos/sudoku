#!/usr/bin/env node
/* Gera tests/fixtures/daily-golden.json: o desafio diário de datas fixas, produzido pelo motor atual.
   O teste unitário e o teste de navegador comparam com este arquivo para garantir que o desafio do dia
   continue o MESMO em qualquer versão do código e em qualquer navegador.
   Só rode de novo se você MUDAR de propósito o algoritmo (e, nesse caso, troque "v1" por "v2" em sudoku-profile.js). */
const fs=require('fs'),path=require('path'),{load}=require('../tests/helpers');
const m=load(['sudoku-solver.js','sudoku-engine.js','sudoku-bank.js','sudoku-store.js','sudoku-game.js','sudoku-profile.js']);
const dates=['2026-11-22','2026-11-23','2026-11-24','2026-11-25','2026-11-26','2026-11-27','2026-11-28'];   // domingo a sábado
const items=dates.map(date=>{
  const level=m.run(`SudokuProfile.dailyLevel('${date}')`),seed=m.run(`SudokuProfile.dailySeed('${date}')`);
  const g=m.run(`SudokuEngine.generate(${level},{seed:'${seed}'})`);
  return{date,level,seed,puzzle:g.puzzle.join(''),solution:g.solution.join('')};
});
const out=path.join(__dirname,'..','tests','fixtures','daily-golden.json');
fs.writeFileSync(out,JSON.stringify({algorithm:'v1',items},null,1)+'\n');
console.log('gravado',out,items.map(i=>`${i.date}:nível ${i.level}`).join(' '));
