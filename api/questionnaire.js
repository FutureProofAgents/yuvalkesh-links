import {load,save,publicView} from '../lib/questionnaire.js';

// The unguessable link token is the credential; there are no cookies, so any origin may call.
export default async function handler(request,response){
 response.setHeader('Access-Control-Allow-Origin','*');
 response.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS');
 response.setHeader('Access-Control-Allow-Headers','Content-Type, X-Questionnaire-Token');
 response.setHeader('Access-Control-Max-Age','86400');
 response.setHeader('Cache-Control','no-store');
 if(request.method==='OPTIONS')return response.status(204).end();
 if(!['GET','POST'].includes(request.method))return response.status(405).json({ok:false,error:'method'});
 const token=request.headers['x-questionnaire-token'];
 try{
  if(request.method==='GET')return response.status(200).json({ok:true,...publicView(await load(token))});
  let body=request.body;if(typeof body==='string')body=JSON.parse(body||'{}');
  const result=await save(token,{answers:body?.answers??{},by:body?.by,submit:body?.submit===true,name:body?.name,via:body?.via==='paste'?'AI (הדבקה)':'טופס'});
  return response.status(200).json({ok:true,saved:result.saved,unknown:result.unknown,status:result.form.status});
 }catch(error){
  const status={not_found:404,invalid_answers:400,answer_too_long:413}[error.message]||(error instanceof SyntaxError?400:502);
  if(status===502)console.error('[questionnaire]',error.message);
  return response.status(status).json({ok:false,error:status===502?'unavailable':status===400?'invalid':error.message});
 }
}
