// Client questionnaires. Airtable is the source of truth (one row per question);
// a Google Sheet tab is rewritten from the same state on every save.
// Client names, questions and access tokens live only in Airtable, never in this public repo.
import {createSign} from 'node:crypto';
import {sendSubmitAlert} from './questionnaire-alert.js';
const BASE='appSZz4NuPjcVEvQ1';
const FORMS='Client Questionnaires';
const ANSWERS='Client Questionnaire Answers';
const SHEET='1qEa_f6_YHyFRAcPySZrSQCslW1s-iPwjRsEPgfcuYYE';
export const MAX_ANSWER=6000;
export const SHEET_HEADERS=['סעיף','מספר','שאלה','תשובה','נענה דרך','עודכן (UTC)','מי ענה'];
export const validToken=t=>typeof t==='string'&&/^[A-Za-z0-9_-]{32,64}$/.test(t);
const clean=(v,max)=>String(v??'').replace(/\r\n?/g,'\n').replace(/[\u0000-\u0008\u000b-\u001f]/g,'').trim().slice(0,max);

// Direct APIs: the same server-side credentials as the client intake forms (Airtable) and api/eli-waitlist.js (Google).
async function request(label,url,options,fetcher){
 const response=await fetcher(url,{...options,signal:AbortSignal.timeout(15000)});
 const body=await response.json().catch(()=>null);
 if(!response.ok)throw Error(`${label} failed (${response.status})`);
 return body||{};
}
async function googleToken(env,fetcher){
 const enc=value=>Buffer.from(JSON.stringify(value)).toString('base64url'),now=Math.floor(Date.now()/1000);
 if(!env.GOOGLE_SERVICE_ACCOUNT_EMAIL||!env.GOOGLE_PRIVATE_KEY)throw Error('Google service account is not configured');
 const unsigned=enc({alg:'RS256',typ:'JWT'})+'.'+enc({iss:env.GOOGLE_SERVICE_ACCOUNT_EMAIL,scope:'https://www.googleapis.com/auth/spreadsheets',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600});
 const assertion=unsigned+'.'+createSign('RSA-SHA256').update(unsigned).sign(env.GOOGLE_PRIVATE_KEY.replace(/\\n/g,'\n')).toString('base64url');
 return (await request('Google sign-in','https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion})},fetcher)).access_token;
}
export async function direct(action,args,{fetcher=fetch,env=process.env}={}){
 if(action==='sheet'){
  const auth=await googleToken(env,fetcher);
  return request(action,`https://sheets.googleapis.com/v4/spreadsheets/${SHEET}/values/${encodeURIComponent(args.range)}?valueInputOption=RAW`,{method:'PUT',headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json'},body:JSON.stringify({values:args.values})},fetcher);
 }
 if(!env.AIRTABLE_PAT)throw Error('Airtable is not configured');
 const url=`https://api.airtable.com/v0/${BASE}/${encodeURIComponent(args.table)}`,headers={Authorization:'Bearer '+env.AIRTABLE_PAT,'Content-Type':'application/json'};
 if(action==='list')return request(action,`${url}?${new URLSearchParams({filterByFormula:args.formula,pageSize:'100'})}`,{headers},fetcher);
 return request(action,url,{method:'PATCH',headers,body:JSON.stringify({records:args.records})},fetcher);
}
const list=async(tool,table,token)=>(await tool('list',{table,formula:`{Token}='${token}'`})).records||[];

export async function load(token,{tool=direct}={}){
 if(!validToken(token))throw Error('not_found');
 const [forms,rows]=await Promise.all([list(tool,FORMS,token),list(tool,ANSWERS,token)]);
 // Exact comparison: Airtable's = operator is not a credential check.
 const form=forms.find(r=>r.fields.Token===token);
 const questions=rows.filter(r=>r.fields.Token===token).sort((a,b)=>a.fields.Order-b.fields.Order).map(({id,fields:f})=>({recordId:id,id:f['Question ID'],order:f.Order,section:f.Section||'',question:f.Question||'',hint:f.Hint||'',answer:f.Answer||'',by:f['Answered By']||'',via:f['Answered Via']||'',at:f['Answered At']||''}));
 if(!form||!questions.length)throw Error('not_found');
 const f=form.fields;
 return {recordId:form.id,client:f.Client||'',title:f.Title||f.Name,intro:f.Intro||'',status:f.Status||'open',submittedBy:f['Submitted By']||'',tab:f['Sheet Tab']||'',questions};
}
export function publicView(form){
 return {title:form.title,intro:form.intro,status:form.status,submittedBy:form.submittedBy,
  questions:form.questions.map(({id,order,section,question,hint,answer,by})=>({id,number:order,section,question,hint,answer,answeredBy:by}))};
}
export const sheetRows=form=>[SHEET_HEADERS,...form.questions.map(q=>[q.section,q.order,q.question,q.answer,q.via,q.at,q.by])];

export async function save(token,{answers={},via='web',by='',submit=false,name=''},{tool=direct,alert=sendSubmitAlert,now=()=>new Date().toISOString()}={}){
 if(!answers||typeof answers!=='object'||Array.isArray(answers))throw Error('invalid_answers');
 const form=await load(token,{tool}),at=now(),person=clean(by,200),again=form.status==='submitted',updates=[],saved=[],unknown=[];
 for(const [id,value] of Object.entries(answers)){
  const q=form.questions.find(x=>x.id===id);
  if(!q||typeof value!=='string'){unknown.push(id);continue;}
  if(value.length>MAX_ANSWER)throw Error('answer_too_long');
  const answer=clean(value,MAX_ANSWER);saved.push(id);
  if(answer===q.answer)continue;
  Object.assign(q,{answer,via,at,by:person});
  updates.push({id:q.recordId,fields:{Answer:answer,'Answered Via':via,'Answered At':at,'Answered By':person}});
 }
 for(let i=0;i<updates.length;i+=10)await tool('update',{table:ANSWERS,records:updates.slice(i,i+10)});
 if(submit){
  form.status='submitted';form.submittedBy=clean(name,200)||form.submittedBy;
  await tool('update',{table:FORMS,records:[{id:form.recordId,fields:{Status:'submitted','Submitted By':form.submittedBy,'Submitted At':at}}]});
 }
 // Airtable already holds the answers. The full tab is rewritten, so the next save repairs a miss.
 let sheet=true;
 if(form.tab&&(updates.length||submit)){
  try{await tool('sheet',{range:`'${form.tab.replace(/'/g,"''")}'!A1:G${form.questions.length+1}`,values:sheetRows(form)});}
  catch(error){sheet=false;console.error('[questionnaire] sheet mirror:',error.message);}
 }
 // The submission is already stored, so a failed alert is logged and never shown to the client.
 if(submit){try{await alert(form,{again,at});}catch(error){console.error('[questionnaire] alert:',error.message);}}
 return {form,saved,unknown,sheet};
}
