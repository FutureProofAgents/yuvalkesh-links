import test from 'node:test';
import {generateKeyPairSync} from 'node:crypto';
import assert from 'node:assert/strict';
import {load,save,publicView,direct} from '../lib/questionnaire.js';
import {handleMessage,TOOLS} from '../api/questionnaire-mcp.js';
const token='t'.repeat(40);
function fake({sheetFails=false,count=12}={}){
 const calls=[],rows=Array.from({length:count},(_,i)=>({id:'rec'+(i+1),fields:{Token:token,Order:i+1,Section:'A','Question ID':'q'+(i+1),Question:'Q'+(i+1),Answer:i===1?'old':''}})).reverse();
 const tool=async(slug,args)=>{calls.push([slug,args]);
  if(slug==='list')return {records:args.table==='Client Questionnaires'?[{id:'recF',fields:{Token:token,Title:'T',Client:'Secret client','Sheet Tab':"o'tab"}}]:rows};
  if(slug==='sheet'&&sheetFails)throw Error('offline');return {};};
 return {tool,calls,of:s=>calls.filter(c=>c[0]===s).map(c=>c[1])};
}
const quiet=async fn=>{const e=console.error;console.error=()=>{};try{return await fn();}finally{console.error=e;}};
test('malformed tokens never reach Airtable',async()=>{
 for(const t of [undefined,'',"' OR 1=1",'x'.repeat(31),'a'.repeat(39)+"'"])await assert.rejects(load(t,{tool:()=>assert.fail('called')}),/not_found/);
});
test('a token differing only by case is rejected',async()=>{await assert.rejects(load('T'.repeat(40),fake()),/not_found/);});
test('public view is ordered and hides record ids and the client field',async()=>{
 const v=publicView(await load(token,fake()));
 assert.equal(v.questions[0].id,'q1');assert.doesNotMatch(JSON.stringify(v),/rec|Secret|tab/);
});
test('saves only changed answers in batches of ten and mirrors the merged state',async()=>{
 const f=fake(),answers=Object.fromEntries(Array.from({length:12},(_,i)=>['q'+(i+1),i===1?'old':'=1+1']));
 const r=await save(token,{answers:{...answers,nope:'x'}},f);
 assert.deepEqual(f.of('update').map(c=>c.records.length),[10,1]);
 assert.deepEqual(r.unknown,['nope']);
 const s=f.of('sheet')[0];
 assert.equal(s.range,"'o''tab'!A1:F13");assert.equal(s.values[2][3],'old');assert.equal(s.values[1][3],'=1+1');
});
test('a sheet outage does not lose or fail the Airtable save',async()=>{
 const r=await quiet(()=>save(token,{answers:{q1:'a'}},fake({sheetFails:true})));assert.equal(r.sheet,false);assert.deepEqual(r.saved,['q1']);
});
test('an Airtable outage is an error, not a false success',async()=>{
 const f=fake();await assert.rejects(save(token,{answers:{q1:'a'}},{tool:async(s,a)=>{if(s==='update')throw Error('offline');return f.tool(s,a);}}),/offline/);
});
test('oversized answers are refused, not truncated',async()=>{await assert.rejects(save(token,{answers:{q1:'x'.repeat(6001)}},fake()),/too_long/);});
const rpc=(method,params,deps,id=1)=>handleMessage({jsonrpc:'2.0',id,method,params},token,deps);
test('MCP handshake, tool list and notifications',async()=>{
 assert.equal((await rpc('initialize',{protocolVersion:'2025-03-26'})).result.protocolVersion,'2025-03-26');
 assert.equal((await rpc('initialize',{protocolVersion:'1900-01-01'})).result.protocolVersion,'2025-06-18');
 assert.equal((await rpc('tools/list')).result.tools.length,TOOLS.length);
 assert.equal(await handleMessage({jsonrpc:'2.0',method:'notifications/initialized'},token),null);
 assert.equal((await rpc('nope')).error.code,-32601);
});
test('MCP saves, reports what is missing and submits',async()=>{
 const f=fake({count:3}),call=(name,args)=>rpc('tools/call',{name,arguments:args},f);
 const saved=JSON.parse((await call('save_answers',{answers:[{id:'q1',answer:'yes'}]})).result.content[0].text);
 assert.deepEqual(saved,{saved:['q1'],unknown_ids:[],unanswered:['q3']});
 await call('submit_questionnaire',{name:'N'});assert.equal(f.of('update')[1].records[0].fields.Status,'submitted');
 assert.equal((await call('save_answers',{answers:[{id:'q1',answer:' '}]})).result.isError,true);
});
test('MCP hides internal errors',async()=>{
 const r=await quiet(()=>rpc('tools/call',{name:'get_questionnaire'},{tool:async()=>{throw Error('key abc123');}}));
 assert.equal(r.result.isError,true);assert.doesNotMatch(r.result.content[0].text,/abc123/);
});
test('the sheet is written RAW, so answers never run as formulas',async()=>{
 const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
 const urls=[],fetcher=async u=>{urls.push(String(u));return {ok:true,json:async()=>({access_token:'t'})};};
 await direct('sheet',{range:"'a'!A1:F2",values:[]},{fetcher,env:{GOOGLE_SERVICE_ACCOUNT_EMAIL:'a@b',GOOGLE_PRIVATE_KEY:privateKey.replace(/\n/g,'\\n')}});
 assert.match(urls[1],/valueInputOption=RAW$/);
});
