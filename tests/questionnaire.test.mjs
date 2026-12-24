import test from 'node:test';
import {generateKeyPairSync} from 'node:crypto';
import assert from 'node:assert/strict';
import {load,save,publicView,direct} from '../lib/questionnaire.js';
import {submitEmail,sendSubmitAlert} from '../lib/questionnaire-alert.js';
import {handleMessage,TOOLS} from '../api/questionnaire-mcp.js';
const token='t'.repeat(40);
function fake({sheetFails=false,count=12}={}){
 const calls=[],rows=Array.from({length:count},(_,i)=>({id:'rec'+(i+1),fields:{Token:token,Order:i+1,Section:'A','Question ID':'q'+(i+1),Question:'Q'+(i+1),Answer:i===1?'old':''}})).reverse();
 const tool=async(slug,args)=>{calls.push([slug,args]);
  if(slug==='list')return {records:args.table==='Client Questionnaires'?[{id:'recF',fields:{Token:token,Title:'T',Client:'Secret client','Sheet Tab':"o'tab"}}]:rows};
  if(slug==='sheet'&&sheetFails)throw Error('offline');return {};};
 const alerts=[],alert=async(form,o)=>{alerts.push({form,...o});};
 return {tool,calls,alert,alerts,of:s=>calls.filter(c=>c[0]===s).map(c=>c[1])};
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
 assert.equal(s.range,"'o''tab'!A1:G13");assert.equal(s.values[2][3],'old');assert.equal(s.values[1][3],'=1+1');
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
 const saved=JSON.parse((await call('save_answers',{answered_by:'Dana, CMO',answers:[{id:'q1',answer:'yes'}]})).result.content[0].text);
 assert.deepEqual(saved,{saved:['q1'],unknown_ids:[],unanswered:['q3']});
 await call('submit_questionnaire',{name:'N'});assert.equal(f.of('update')[1].records[0].fields.Status,'submitted');
 assert.equal((await call('save_answers',{answered_by:'Dana, CMO',answers:[{id:'q1',answer:' '}]})).result.isError,true);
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
test('only a submission alerts, with the final answers, and a repeat is marked',async()=>{
 const f=fake({count:3});await save(token,{answers:{q1:'a'}},f);assert.equal(f.alerts.length,0);
 await save(token,{submit:true,name:'Dana',answers:{q3:'c'}},f);
 assert.equal(f.alerts.length,1);assert.equal(f.alerts[0].again,false);
 const mail=submitEmail(f.alerts[0].form);assert.match(mail.subject,/Secret client/);assert.match(mail.subject,/2\/3/);assert.match(mail.html,/Dana/);
 assert.match(submitEmail(f.alerts[0].form,{again:true}).subject,/נשלח שוב/);
});
test('a failed alert never fails the submission',async()=>{
 const r=await quiet(()=>save(token,{submit:true,name:'N'},{...fake(),alert:async()=>{throw Error('offline');}}));assert.equal(r.form.status,'submitted');
});
test('alert email escapes client text, holds no token, and retries with one idempotency key',async()=>{
 const form={recordId:'recF',client:'C',title:'T',submittedBy:'<img src=x>',tab:'t',questions:[{answer:'a'}]},seen=[];
 const ok=await sendSubmitAlert(form,{at:'1',env:{RESEND_API_KEY:'k'},fetcher:async(u,o)=>{seen.push(o);return {ok:seen.length>1,status:500};}});
 assert.equal(ok,true);assert.equal(seen.length,2);assert.equal(seen[0].headers['Idempotency-Key'],seen[1].headers['Idempotency-Key']);
 assert.doesNotMatch(seen[0].body,/<img/);assert.doesNotMatch(JSON.stringify(submitEmail(form)),/questionnaire\/#/);
});
test('each changed answer records who gave it, and unchanged answers keep their author',async()=>{
 const f=fake({count:3});await save(token,{by:'Dana, CMO',answers:{q1:'a',q2:'old'}},f);
 const rows=f.of('update')[0].records;assert.equal(rows.length,1);assert.equal(rows[0].fields['Answered By'],'Dana, CMO');
 assert.equal(f.of('sheet')[0].values[1][6],'Dana, CMO');assert.equal(f.of('sheet')[0].values[0][6],'מי ענה');
});
test('MCP refuses to save without knowing who is answering',async()=>{
 const f=fake(),r=await rpc('tools/call',{name:'save_answers',arguments:{answers:[{id:'q1',answer:'a'}]}},f);
 assert.equal(r.result.isError,true);assert.match(r.result.content[0].text,/name and role/);assert.equal(f.of('update').length,0);
});
