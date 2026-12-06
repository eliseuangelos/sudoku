#!/usr/bin/env node
/* Atualiza o número da versão em todos os lugares de uma vez (package.json, sw.js, app.js, sudoku-worker.js e os
   ?v= do index.html) — o Service Worker usa esse número para trocar o cache com segurança a cada publicação.
   Uso:  node tools/bump-version.js 2.1.0        define a nova versão
         node tools/bump-version.js --check      só confere (sai com erro se algo divergir) */
const fs=require('fs'),path=require('path'),root=path.join(__dirname,'..');
const file=f=>path.join(root,f),read=f=>fs.readFileSync(file(f),'utf8');
const pkg=JSON.parse(read('package.json')),arg=process.argv[2];
const targets=[
  ['sw.js',/(const VERSION=')[^']+(')/],
  ['app.js',/(const APP_VERSION=')[^']+(')/],
  ['sudoku-worker.js',/(\?v=)[0-9][0-9.]*/g],
  ['index.html',/(\?v=)[0-9][0-9.]*/g]
];
if(arg==='--check'||!arg){
  let bad=0;
  for(const[f,re]of targets){
    const found=[...read(f).matchAll(new RegExp(re.source,'g'))].map(m=>m[0].replace(/^.*?([0-9][0-9.]*)'?$/,'$1'));
    const diff=found.filter(v=>v!==pkg.version);
    if(!found.length||diff.length){bad++;console.log(`✘ ${f}: ${found.length?'versões '+[...new Set(found)].join(', '):'nenhum número de versão encontrado'} (esperado ${pkg.version})`)}
  }
  console.log(bad?`\n${bad} arquivo(s) fora de sincronia com package.json (${pkg.version}). Rode: node tools/bump-version.js ${pkg.version}`:`✔ versão ${pkg.version} consistente em todos os arquivos`);
  process.exit(bad?1:0);
}
if(!/^\d+\.\d+\.\d+$/.test(arg)){console.error('Informe a versão no formato 1.2.3 (ou --check).');process.exit(2)}
pkg.version=arg;fs.writeFileSync(file('package.json'),JSON.stringify(pkg,null,2)+'\n');
for(const[f,re]of targets){const t=read(f).replace(re,(m,a,b)=>re.global?a+arg:a+arg+b);fs.writeFileSync(file(f),t)}
console.log(`versão ${arg} aplicada em package.json, sw.js, app.js, sudoku-worker.js e index.html`);
