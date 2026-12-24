import {load,save,publicView} from '../lib/questionnaire.js';

// Stateless MCP server (Streamable HTTP, JSON responses). The token in the URL selects the questionnaire.
const VERSIONS=['2025-06-18','2025-03-26','2024-11-05'];
const INSTRUCTIONS='This server holds one questionnaire that the user was asked to complete before a meeting. Call get_questionnaire first, then ask the user for their full name and role, because every answer records who gave it. Go through it section by section in the language of the questions: ask the user, or draft from material they point you to, and let them confirm drafts before saving. Never invent facts or numbers; an estimate or "we do not know" is a valid answer and should be marked as such. Never store passwords or access credentials. Save as you go with save_answers, and call submit_questionnaire only when the user says they are done.';
export const TOOLS=[
 {name:'get_questionnaire',title:'Get the questionnaire',description:'Returns all questions by section, with their ids and the answers saved so far.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,openWorldHint:false}},
 {name:'save_answers',title:'Save answers',description:'Saves one or more answers the user confirmed. Replaces the saved answer of each question given and leaves the others unchanged. Colleagues may share this questionnaire, so check the existing answer before replacing it.',inputSchema:{type:'object',properties:{answered_by:{type:'string',minLength:2,maxLength:200,description:'Full name and role of the person giving these answers, for example "Dana Levi, Marketing Manager". Ask the user once; never guess.'},answers:{type:'array',minItems:1,maxItems:60,items:{type:'object',properties:{id:{type:'string',description:'Question id from get_questionnaire, for example q1'},answer:{type:'string',minLength:1,maxLength:6000}},required:['id','answer'],additionalProperties:false}}},required:['answered_by','answers'],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:true,idempotentHint:true,openWorldHint:false}},
 {name:'submit_questionnaire',title:'Submit the questionnaire',description:'Marks the questionnaire as finished. Call only after the user explicitly says it is ready. Answers can still be edited afterwards.',inputSchema:{type:'object',properties:{name:{type:'string',maxLength:120,description:'Full name and role of the person submitting'}},required:['name'],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:true,openWorldHint:false}},
];
const missing=form=>form.questions.filter(q=>!q.answer).map(q=>q.id);
async function call(token,name,args,deps){
 if(name==='get_questionnaire'){const form=await load(token,deps);return {...publicView(form),unanswered:missing(form)};}
 if(name==='save_answers'){
  if(typeof args.answered_by!=='string'||args.answered_by.trim().length<2)throw Error('missing_person');
  if(!Array.isArray(args.answers)||!args.answers.length||args.answers.some(a=>typeof a?.id!=='string'||typeof a?.answer!=='string'||!a.answer.trim()))throw Error('invalid_answers');
  const r=await save(token,{answers:Object.fromEntries(args.answers.map(a=>[a.id,a.answer])),via:'AI (MCP)',by:args.answered_by},deps);
  return {saved:r.saved,unknown_ids:r.unknown,unanswered:missing(r.form)};
 }
 const r=await save(token,{submit:true,name:args.name,via:'AI (MCP)'},deps);
 return {status:r.form.status,unanswered:missing(r.form)};
}
const MESSAGES={missing_person:'Ask the user for their full name and role, then save again with answered_by.',not_found:'This questionnaire link is not valid. Ask the sender for a new link.',invalid_answers:'Provide a non-empty list of {id, answer} with text answers.',answer_too_long:'An answer is longer than 6000 characters. Shorten it and save again.'};
export async function handleMessage(message,token,deps){
 const ok=result=>({jsonrpc:'2.0',id:message.id,result}),fail=(code,text)=>({jsonrpc:'2.0',id:message?.id??null,error:{code,message:text}});
 if(!message||message.jsonrpc!=='2.0'||typeof message.method!=='string')return fail(-32600,'Invalid request');
 if(message.id===undefined)return null;
 const params=message.params||{};
 if(message.method==='initialize')return ok({protocolVersion:VERSIONS.includes(params.protocolVersion)?params.protocolVersion:VERSIONS[0],capabilities:{tools:{}},serverInfo:{name:'futureproof-questionnaire',title:'FutureProof Agents Questionnaire',version:'1.0.0'},instructions:INSTRUCTIONS});
 if(message.method==='ping')return ok({});
 if(message.method==='tools/list')return ok({tools:TOOLS});
 if(message.method!=='tools/call')return fail(-32601,'Method not found');
 if(!TOOLS.some(t=>t.name===params.name))return fail(-32602,'Unknown tool');
 try{return ok({content:[{type:'text',text:JSON.stringify(await call(token,params.name,params.arguments||{},deps))}]});}
 catch(error){
  if(!MESSAGES[error.message])console.error('[questionnaire-mcp]',error.message);
  return ok({isError:true,content:[{type:'text',text:MESSAGES[error.message]||'The questionnaire is temporarily unavailable. Nothing was confirmed as saved; try again shortly.'}]});
 }
}
export default async function handler(request,response){
 response.setHeader('Access-Control-Allow-Origin','*');
 response.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
 response.setHeader('Access-Control-Allow-Headers','Content-Type, Accept, Authorization, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID');
 response.setHeader('Cache-Control','no-store');
 if(request.method==='OPTIONS')return response.status(204).end();
 if(request.method!=='POST'){response.setHeader('Allow','POST, OPTIONS');return response.status(405).end();}
 let body;
 try{body=typeof request.body==='string'?JSON.parse(request.body):request.body;}
 catch{return response.status(400).json({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}});}
 const token=String(request.query?.t||'');
 if(Array.isArray(body)){
  if(!body.length||body.length>20)return response.status(400).json({jsonrpc:'2.0',id:null,error:{code:-32600,message:'Invalid request'}});
  const replies=[];for(const m of body){const r=await handleMessage(m,token);if(r)replies.push(r);}
  return replies.length?response.status(200).json(replies):response.status(202).end();
 }
 const reply=await handleMessage(body,token);
 return reply?response.status(200).json(reply):response.status(202).end();
}
