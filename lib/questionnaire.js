// Client questionnaires. Airtable is the source of truth (one row per question);
// a Google Sheet tab is rewritten from the same state on every save.
// Client names, questions and access tokens live only in Airtable, never in this public repo.
const BASE='appSZz4NuPjcVEvQ1';
const FORMS='Client Questionnaires';
const ANSWERS='Client Questionnaire Answers';
const SHEET='1qEa_f6_YHyFRAcPySZrSQCslW1s-iPwjRsEPgfcuYYE';
const VERSIONS={AIRTABLE_LIST_RECORDS:'20260828_00',AIRTABLE_UPDATE_RECORD:'20260828_00',AIRTABLE_UPDATE_MULTIPLE_RECORDS:'20260828_00',GOOGLESHEETS_VALUES_UPDATE:'20261001_00'};
export const MAX_ANSWER=6000;
export const SHEET_HEADERS=['סעיף','מספר','שאלה','תשובה','נענה דרך','עודכן (UTC)'];
export const validToken=t=>typeof t==='string'&&/^[A-Za-z0-9_-]{32,64}$/.test(t);
const clean=(v,max)=>String(v??'').replace(/\r\n?/g,'\n').replace(/[\u0000-\u0008\u000b-\u001f]/g,'').trim().slice(0,max);

export async function composio(slug,args,{fetcher=fetch,env=process.env}={}){
 const response=await fetcher(`${env.COMPOSIO_BASE_URL||'https://backend.composio.dev'}/api/v3.1/tools/execute/${slug}`,{method:'POST',
  headers:{'x-user-api-key':env.CAMPAIGN_COMPOSIO_KEY||env.COMPOSIO_USER_API_KEY,'x-org-id':env.COMPOSIO_ORG_ID,'x-project-id':env.COMPOSIO_PROJECT_ID,'x-framework':'futureproof-questionnaire','Content-Type':'application/json'},
  body:JSON.stringify({user_id:env.COMPOSIO_USER_ID,version:VERSIONS[slug],arguments:args}),signal:AbortSignal.timeout(15000)});
 const result=await response.json().catch(()=>null);
 if(!response.ok||!result?.successful)throw Error(`${slug} failed (${response.status}, ${result?.log_id||result?.logId||result?.error?.request_id||'no id'})`);
 return result?.data?.data||result?.data||{};
}
const list=async(tool,table,token)=>(await tool('AIRTABLE_LIST_RECORDS',{baseId:BASE,tableIdOrName:table,filterByFormula:`{Token}='${token}'`,pageSize:100})).records||[];

export async function load(token,{tool=composio}={}){
 if(!validToken(token))throw Error('not_found');
 const [forms,rows]=await Promise.all([list(tool,FORMS,token),list(tool,ANSWERS,token)]);
 // Exact comparison: Airtable's = operator is not a credential check.
 const form=forms.find(r=>r.fields.Token===token);
 const questions=rows.filter(r=>r.fields.Token===token).sort((a,b)=>a.fields.Order-b.fields.Order).map(({id,fields:f})=>({recordId:id,id:f['Question ID'],order:f.Order,section:f.Section||'',question:f.Question||'',hint:f.Hint||'',answer:f.Answer||'',via:f['Answered Via']||'',at:f['Answered At']||''}));
 if(!form||!questions.length)throw Error('not_found');
 const f=form.fields;
 return {recordId:form.id,title:f.Title||f.Name,intro:f.Intro||'',status:f.Status||'open',submittedBy:f['Submitted By']||'',tab:f['Sheet Tab']||'',questions};
}
export function publicView(form){
 return {title:form.title,intro:form.intro,status:form.status,submittedBy:form.submittedBy,
  questions:form.questions.map(({id,order,section,question,hint,answer})=>({id,number:order,section,question,hint,answer}))};
}
export const sheetRows=form=>[SHEET_HEADERS,...form.questions.map(q=>[q.section,q.order,q.question,q.answer,q.via,q.at])];

export async function save(token,{answers={},via='web',submit=false,name=''},{tool=composio,now=()=>new Date().toISOString()}={}){
 if(!answers||typeof answers!=='object'||Array.isArray(answers))throw Error('invalid_answers');
 const form=await load(token,{tool}),at=now(),updates=[],saved=[],unknown=[];
 for(const [id,value] of Object.entries(answers)){
  const q=form.questions.find(x=>x.id===id);
  if(!q||typeof value!=='string'){unknown.push(id);continue;}
  if(value.length>MAX_ANSWER)throw Error('answer_too_long');
  const answer=clean(value,MAX_ANSWER);saved.push(id);
  if(answer===q.answer)continue;
  Object.assign(q,{answer,via,at});
  updates.push({id:q.recordId,fields:{Answer:answer,'Answered Via':via,'Answered At':at}});
 }
 for(let i=0;i<updates.length;i+=10)await tool('AIRTABLE_UPDATE_MULTIPLE_RECORDS',{baseId:BASE,tableIdOrName:ANSWERS,records:updates.slice(i,i+10)});
 if(submit){
  form.status='submitted';form.submittedBy=clean(name,120)||form.submittedBy;
  await tool('AIRTABLE_UPDATE_RECORD',{baseId:BASE,tableIdOrName:FORMS,recordId:form.recordId,fields:{Status:'submitted','Submitted By':form.submittedBy,'Submitted At':at}});
 }
 // Airtable already holds the answers. The full tab is rewritten, so the next save repairs a miss.
 let sheet=true;
 if(form.tab&&(updates.length||submit)){
  try{await tool('GOOGLESHEETS_VALUES_UPDATE',{spreadsheet_id:SHEET,range:`'${form.tab.replace(/'/g,"''")}'!A1:F${form.questions.length+1}`,value_input_option:'RAW',values:sheetRows(form)});}
  catch(error){sheet=false;console.error('[questionnaire] sheet mirror:',error.message);}
 }
 return {form,saved,unknown,sheet};
}
