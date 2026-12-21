const{json,body,timeout}=require("../lib/util");
async function ask(p,ms){
 const{AI_API_KEY,AI_BASE_URL,AI_MODEL,AI_JSON_MODE}=process.env;
 const go=j=>{const b={model:AI_MODEL,temperature:0.7,max_tokens:2000,messages:[{role:"user",content:p}]};if(j)b.response_format={type:"json_object"};if(/gpt-oss/i.test(AI_MODEL))b.reasoning_effort="low";
  return fetch(AI_BASE_URL.replace(/\/$/,"")+"/chat/completions",{method:"POST",signal:timeout(ms),headers:{"Content-Type":"application/json",Authorization:"Bearer "+AI_API_KEY},body:JSON.stringify(b)})};
 let r=await go(AI_JSON_MODE!=="false");if(r.status===400)r=await go(false);
 const d=await r.json();if(!r.ok)throw new Error(d.error?.message||"AI error "+r.status);
 const raw=d.choices?.[0]?.message?.content||"";return JSON.parse(raw.slice(raw.indexOf("{"),raw.lastIndexOf("}")+1))}
exports.handler=async e=>{
 const b=body(e),{AI_API_KEY,AI_BASE_URL,AI_MODEL}=process.env;
 if(!AI_API_KEY||!AI_BASE_URL||!AI_MODEL)return json(500,{error:"AI is not configured. Set AI_API_KEY, AI_BASE_URL and AI_MODEL in Netlify."});
 const problem=String(b.problem||"").slice(0,300),excerpt=String(b.excerpt||"").slice(0,1500),fix=String(b.fix||"").slice(0,600),cat=String(b.category||"").slice(0,60),kw=String(b.keyword||"").slice(0,120),ctx=String(b.text||"").slice(0,5000);
 if(!problem&&!fix)return json(400,{error:"Nothing to fix."});
 const prompt=`You are a senior editor. Solve the issue below for the writer.\nCHECK: ${cat}\nISSUE: ${problem}\nEXCERPT FROM THE CONTENT: ${excerpt||"(none, the issue concerns the content as a whole)"}\nSUGGESTED FIX: ${fix}\n${kw?"TARGET KEYWORD: "+kw+"\n":""}\nCONTENT FOR CONTEXT (keep its voice, tone and spelling style, for example British or American English):\n${ctx}\n\nReturn ONLY JSON: {"revised":"...","explanation":"one short sentence on what you changed"}.\nRules:\n- If an excerpt is given, "revised" must be a drop-in replacement for exactly that excerpt: same meaning and facts, fixed as the issue describes, and clearly different wording from the original.\n- If there is no excerpt, "revised" must be ready-to-paste text (one or two short paragraphs, or a short list) that resolves the issue and fits the content.\n- Never invent statistics, names, quotes, dates or sources. Where a real fact or source is needed, write a placeholder such as [add your data or source here].\n- Output plain text only, no markdown symbols.`;
 try{
  const o=await ask(prompt,20000),r=String(o.revised||"").trim();
  if(!r)throw new Error("The model returned no text. Try again.");
  return json(200,{revised:r,explanation:String(o.explanation||"")})
 }catch(err){return json(502,{error:"Could not write the fix: "+(err.name==="AbortError"?"timed out. Try again.":err.message)})}};
