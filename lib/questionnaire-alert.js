// Emails Yuval when a client submits a questionnaire. Never blocks or fails the submission itself.
import {RECIPIENTS} from './lead-alerts.js';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const AIRTABLE='https://airtable.com/appSZz4NuPjcVEvQ1/tblUhWfxSyotG4oKa/';
const SHEET='https://docs.google.com/spreadsheets/d/1qEa_f6_YHyFRAcPySZrSQCslW1s-iPwjRsEPgfcuYYE/edit';
export function submitEmail(form,{again=false}={}){
 const people=[...new Set(form.questions.filter(q=>q.answer&&q.by).map(q=>q.by))];
 const answered=form.questions.filter(q=>q.answer).length,who=form.submittedBy||'לא צוין שם',client=String(form.client||form.title).replace(/[\r\n]+/g,' ');
 return {from:'FutureProof Agents <alerts@futureproofagents.com>',to:RECIPIENTS,
  subject:`${client}: השאלון ${again?'נשלח שוב':'הוגש'} (${answered}/${form.questions.length} תשובות)`,
  html:`<div dir="rtl" style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6"><h2>${escape(form.title)}</h2><p>נשלח על ידי: <b>${escape(who)}</b><br>${people.length?`מי ענה: ${escape(people.join(' · '))}<br>`:''}נענו ${answered} מתוך ${form.questions.length} שאלות</p><p><a href="${AIRTABLE}${form.recordId}">פתיחה ב-Airtable</a><br><a href="${SHEET}">פתיחה ב-Google Sheets</a>${form.tab?` (לשונית ${escape(form.tab)})`:''}</p></div>`};
}
export async function sendSubmitAlert(form,{again=false,at='',fetcher=fetch,env=process.env}={}){
 if(!env.RESEND_API_KEY)throw Error('alert email is not configured');
 const options={method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':`questionnaire-${form.recordId}-${at}`},body:JSON.stringify(submitEmail(form,{again}))};
 // The idempotency key makes the retry safe: Resend delivers one email per submission.
 let failure;
 for(let attempt=0;attempt<2;attempt++){
  try{const r=await fetcher('https://api.resend.com/emails',{...options,signal:AbortSignal.timeout(8000)});if(r.ok)return true;failure=Error(`alert email failed (${r.status})`);}
  catch(error){failure=error;}
 }
 throw failure;
}
