// Utilitários dos testes unitários: carregam os scripts do app num contexto isolado (como o navegador faria),
// com um localStorage de mentira, sem DOM.
const fs=require('fs'),vm=require('vm'),path=require('path');
const ROOT=path.join(__dirname,'..');
function fakeStorage(){
  const m=new Map();
  return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>{m.set(k,String(v))},removeItem:k=>{m.delete(k)},clear:()=>m.clear(),
    get length(){return m.size},key:i=>[...m.keys()][i],keys:()=>[...m.keys()]};
}
// files: scripts na ordem de carga; opts.blocked → acessar localStorage lança SecurityError; opts.storage → armazenamento próprio
function load(files,opts={}){
  const ls=opts.storage||fakeStorage(),win={};
  if(opts.blocked)Object.defineProperty(win,'localStorage',{get(){throw new Error('SecurityError: acesso negado')}});else win.localStorage=ls;
  const ctx=vm.createContext({console,window:win,setTimeout,clearTimeout});
  for(const f of files)vm.runInContext(fs.readFileSync(path.join(ROOT,f),'utf8'),ctx,{filename:f});
  return{ctx,ls,get:n=>vm.runInContext(n,ctx),run:c=>vm.runInContext(c,ctx)};
}
const read=f=>fs.readFileSync(path.join(ROOT,f),'utf8');
module.exports={load,read,ROOT,fakeStorage};
