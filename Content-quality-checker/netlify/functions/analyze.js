const{json,body,timeout}=require("../lib/util");
const K={value:"solves the reader's need, matches search intent, goes beyond the obvious",originality:"fresh angle, own insight and voice, not generic or AI-sounding",readiness:"structure, headings, intro, conclusion, flow, formatting, ready to publish",grammar:"spelling, grammar, punctuation, awkward phrasing",eeat:"experience, expertise, authority, first-hand evidence, author credentials, citations",trust:"accuracy, sources, balanced claims, no exaggeration, transparency",info:"specific facts, data, examples, depth versus filler"};
exports.handler=async e=>{
 const{text="",keyword=""}=body(e);const{AI_API_KEY,AI_BASE_URL,AI_MODEL}=process.env;
 if(!AI_API_KEY||!AI_BASE_URL||!AI_MODEL)return json(500,{error:"AI is not configured. Set AI_API_KEY, AI_BASE_URL and AI_MODEL in Netlify."});
 if(text.trim().split(/\s+/).length<100)return json(400,{error:"Need at least 100 words."});
 const prompt=`You are a strict senior content editor and SEO auditor. Score the CONTENT from 0-100 on each key. Be honest, do not inflate.\n${Object.entries(K).map(([k,v])=>`- ${k}: ${v}`).join("\n")}\nReturn ONLY JSON: {"categories":{"<key>":{"score":int,"summary":"one sentence","issues":[{"problem":"short","excerpt":"short exact quote or empty","fix":"specific actionable solution"}]}},"verdict":"one sentence"}. Max 4 issues per key; empty issues list if none.\n${keyword?"Target keyword: "+keyword+"\n":""}\nCONTENT:\n${text.slice(0,12000)}`;
 try{
  const r=await fetch(AI_BASE_URL.replace(/\/$/,"")+"/chat/completions",{method:"POST",signal:timeout(25000),headers:{"Content-Type":"application/json",Authorization:"Bearer "+AI_API_KEY},body:JSON.stringify({model:AI_MODEL,temperature:0.2,messages:[{role:"user",content:prompt}]})});
  const d=await r.json();if(!r.ok)throw new Error(d.error?.message||"AI error "+r.status);
  const raw=d.choices?.[0]?.message?.content||"";
  const o=JSON.parse(raw.slice(raw.indexOf("{"),raw.lastIndexOf("}")+1));
  for(const k in o.categories||{}){const c=o.categories[k];c.score=Math.max(0,Math.min(100,Math.round(+c.score)));if(isNaN(c.score))c.score=null;c.issues=Array.isArray(c.issues)?c.issues.slice(0,4):[]}
  return json(200,o)
 }catch(err){return json(502,{error:"AI analysis failed: "+(err.name==="AbortError"?"timed out. Use a faster model or raise the function timeout.":err.message)})}};
