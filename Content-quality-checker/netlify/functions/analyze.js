const{json,body,timeout}=require("../lib/util");
const K={value:"solves the reader's need, matches search intent, goes beyond the obvious",originality:"fresh angle, own insight and voice, not generic or AI-sounding",readiness:"structure, headings, intro, conclusion, flow, formatting, ready to publish",grammar:"spelling, grammar, punctuation, awkward phrasing",eeat:"experience, expertise, authority, first-hand evidence, author credentials, citations",trust:"accuracy, sources, balanced claims, no exaggeration, transparency",info:"specific facts, data, examples, depth versus filler"};
const ALIAS=[["info",/valuable|information|info/],["eeat",/eeat|eat|experience|expertise|authorit/],["originality",/origin/],["readiness",/read/],["grammar",/grammar|spelling/],["trust",/trust/],["value",/value/]];
const keyOf=n=>{const s=String(n||"").toLowerCase().replace(/[^a-z]/g,"");const a=ALIAS.find(([,re])=>re.test(s));return a&&a[0]};
function prompt(keys,text,keyword){
 const tpl=`{"categories":{${keys.map(k=>`"${k}":{"score":0,"summary":"","issues":[{"problem":"","excerpt":"","fix":""}]}`).join(",")}},"verdict":""}`;
 return `You are a strict senior content editor and SEO auditor. Score the CONTENT from 0 to 100 on EVERY key below. Be honest, do not inflate scores.\n${keys.map(k=>`- ${k}: ${K[k]}`).join("\n")}\nReturn ONLY valid JSON in exactly this shape, using exactly these key names and including ALL of them: ${tpl}\nRules: hyperlinks appear in the content as [anchor text](url), so treat them as existing links, never report a source as unlinked when a link is present, and ignore URLs when checking grammar; score is an integer; summary is one sentence; max 3 issues per key; each issue has a short problem, a short exact quote from the content (or empty), and a specific actionable fix; use an empty issues list if there are no problems; verdict is one sentence.\n${keyword?"Target keyword: "+keyword+"\n":""}\nCONTENT:\n${text}`}
async function ask(p,ms){
 const{AI_API_KEY,AI_BASE_URL,AI_MODEL,AI_JSON_MODE}=process.env;
 const go=async j=>{const b={model:AI_MODEL,temperature:0.2,max_tokens:3000,messages:[{role:"user",content:p}]};if(j)b.response_format={type:"json_object"};
  if(/gpt-oss/i.test(AI_MODEL))b.reasoning_effort="low"; // keeps reasoning models fast and leaves room for the answer
  
  return fetch(AI_BASE_URL.replace(/\/$/,"")+"/chat/completions",{method:"POST",signal:timeout(ms),headers:{"Content-Type":"application/json",Authorization:"Bearer "+AI_API_KEY},body:JSON.stringify(b)})};
 let useJson=AI_JSON_MODE!=="false",r=await go(useJson);
 if(r.status===400&&useJson)r=await go(false); // provider/model without JSON mode
 const d=await r.json();if(!r.ok)throw new Error(d.error?.message||"AI error "+r.status);
 const raw=d.choices?.[0]?.message?.content||"";
 return JSON.parse(raw.slice(raw.indexOf("{"),raw.lastIndexOf("}")+1))}
function normalise(o,into){
 const src=(o&&o.categories)||o||{};
 const entries=Array.isArray(src)?src.map(c=>[c&&(c.key||c.name||c.category),c]):Object.entries(src);
 for(const[n,c]of entries){const k=keyOf(n);if(!k||!c||typeof c!=="object")continue;
  const sc=Math.round(parseFloat(c.score));
  into[k]={score:isNaN(sc)?null:Math.max(0,Math.min(100,sc)),summary:String(c.summary||""),
   issues:(Array.isArray(c.issues)?c.issues:[]).slice(0,3).map(i=>({problem:String(i.problem||i.issue||""),excerpt:String(i.excerpt||""),fix:String(i.fix||i.solution||"")})).filter(i=>i.problem||i.fix)}}}
exports.handler=async e=>{
 const{text="",keyword=""}=body(e);const{AI_API_KEY,AI_BASE_URL,AI_MODEL}=process.env;
 if(!AI_API_KEY||!AI_BASE_URL||!AI_MODEL)return json(500,{error:"AI is not configured. Set AI_API_KEY, AI_BASE_URL and AI_MODEL in Netlify."});
 if(text.trim().split(/\s+/).length<100)return json(400,{error:"Need at least 100 words."});
 const t=text.slice(0,9000),all=Object.keys(K),cats={};let verdict="";
 try{
  const o=await ask(prompt(all,t,keyword),22000);verdict=String((o&&o.verdict)||"");normalise(o,cats);
  const missing=all.filter(k=>!cats[k]||cats[k].score===null);
  if(missing.length){try{normalise(await ask(prompt(missing,t,keyword),15000),cats)}catch{}}
  if(!Object.keys(cats).length)throw new Error("The model returned no usable scores. Try a larger model.");
  return json(200,{categories:cats,verdict})
 }catch(err){return json(502,{error:"AI analysis failed: "+(err.name==="AbortError"?"timed out. Use a faster model or raise the function timeout.":err.message)})}};
