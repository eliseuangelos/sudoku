/* sudoku-store.js — única porta de acesso ao armazenamento do navegador (localStorage).
   · Cada chave guarda um envelope {v, t, d}: v = versão do formato, t = quando foi gravado, d = os dados.
   · Se o navegador bloquear o armazenamento (modo restrito, cookies desativados), o jogo continua a funcionar
     com uma reserva em memória, e persistent() avisa que nada será mantido ao fechar a página.
   · Dados gravados por uma versão MAIS NOVA do app nunca são apagados em silêncio: ganham uma cópia de segurança.
   · Exportar/importar em JSON serve de backup (o navegador pode limpar o armazenamento por conta própria). */
const SudokuStore=(()=>{
'use strict';
const PREFIX='sudoku:',LEGACY_GAME='sudoku.save.v1';
// Versão ATUAL do formato de cada chave. Ao mudar um formato, suba o número e trate a migração no módulo dono da chave.
const VERSIONS={game:2,daily:1,stats:1,prefs:1,ach:1};
let ls,mem={},volatile=false;

function storage(){                                       // resolvido uma vez; nunca lança exceção
  if(ls!==undefined)return ls;
  try{const s=window.localStorage,k=PREFIX+'probe';s.setItem(k,'1');s.removeItem(k);ls=s}catch(e){ls=null}
  return ls;
}
const has=k=>Object.prototype.hasOwnProperty.call(mem,k);
function rawGet(key){try{const s=storage();if(s)return s.getItem(PREFIX+key)}catch(e){}return has(key)?mem[key]:null}
function rawSet(key,text){
  const s=storage();
  if(s){try{s.setItem(PREFIX+key,text);delete mem[key];return true}catch(e){/* cota cheia ou bloqueio */}}
  mem[key]=text;volatile=true;return false;
}
function rawDel(key){try{const s=storage();if(s)s.removeItem(PREFIX+key)}catch(e){}delete mem[key]}

// lê uma chave: {status:'ok'|'missing'|'corrupt'|'future', data, version, savedAt}
function read(key){
  const raw=rawGet(key);if(raw==null)return{status:'missing',data:null};
  let env;try{env=JSON.parse(raw)}catch(e){return{status:'corrupt',data:null}}
  if(!env||typeof env!=='object'||!Number.isInteger(env.v)||!('d' in env))return{status:'corrupt',data:null};
  if(env.v>VERSIONS[key])return{status:'future',version:env.v,data:null,raw};
  return{status:'ok',version:env.v,data:env.d,savedAt:env.t};
}
// grava; devolve true se foi para o armazenamento persistente (false = só memória)
function write(key,data){
  if(!(key in VERSIONS))throw new Error('Chave desconhecida: '+key);
  const cur=read(key);
  if(cur.status==='future'){                               // dado de uma versão mais nova: guarda cópia antes de sobrescrever
    const bak='bak:'+key+':v'+cur.version;if(rawGet(bak)==null)rawSet(bak,cur.raw);
  }
  return rawSet(key,JSON.stringify({v:VERSIONS[key],t:Date.now(),d:data}));
}
const remove=key=>rawDel(key);

// formato antigo (v1): uma única chave sem prefixo
function legacyGame(){try{const s=storage();const t=s&&s.getItem(LEGACY_GAME);return t?JSON.parse(t):null}catch(e){return null}}
function dropLegacy(){try{const s=storage();if(s)s.removeItem(LEGACY_GAME)}catch(e){}}

// backup
function exportAll(){
  const out={app:'sudoku',format:1,exportedAt:new Date().toISOString(),keys:{}};
  for(const k of Object.keys(VERSIONS)){const raw=rawGet(k);if(raw==null)continue;try{out.keys[k]=JSON.parse(raw)}catch(e){}}
  return JSON.stringify(out,null,1);
}
function importAll(text){
  const res={ok:false,imported:[],skipped:[]};
  if(typeof text!=='string'||text.length>2e6)return res;
  let o;try{o=JSON.parse(text)}catch(e){return res}
  if(!o||o.app!=='sudoku'||!o.keys||typeof o.keys!=='object')return res;
  for(const k of Object.keys(VERSIONS)){
    const env=o.keys[k];
    if(env&&typeof env==='object'&&Number.isInteger(env.v)&&env.v<=VERSIONS[k]&&'d' in env){rawSet(k,JSON.stringify(env));res.imported.push(k)}
    else if(env!==undefined)res.skipped.push(k);
  }
  res.ok=res.imported.length>0;return res;
}
function wipe(){for(const k of Object.keys(VERSIONS))rawDel(k);dropLegacy();mem={};volatile=false}

return{VERSIONS,read,write,remove,legacyGame,dropLegacy,exportAll,importAll,wipe,
  persistent:()=>!!storage(),volatile:()=>volatile};
})();
if(typeof module!=='undefined')module.exports=SudokuStore;
