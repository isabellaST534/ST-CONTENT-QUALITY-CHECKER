const{json,body,timeout}=require("../lib/util");
const URLRE=/(?:https?:\/\/|www\.)[^\s)\]"'<>]+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\/[^\s)\]"'<>]*/gi;
const norm=u=>u.toLowerCase().replace(/^https?:\/\//,"").replace(/^www\./,"").replace(/[.,;:!?)\]]+$/,"").replace(/\/$/,"");
async function ask(p,ms){
 const{AI_API_KEY,AI_BASE_URL,AI_MODEL,AI_JSON_MODE}=process.env;
 const go=j=>{const b={model:AI_MODEL,temperature:0.7,max_tokens:2000,messages:[{role:"user",content:p}]};if(j)b.response_format={type:"json_object"};if(/gpt-oss/i.test(AI_MODEL))b.reasoning_effort="low";
  return fetch(AI_BASE_URL.replace(/\/$/,"")+"/chat/completions",{method:"POST",signal:timeout(ms),headers:{"Content-Type":"application/json",Authorization:"Bearer "+AI_API_KEY},body:JSON.stringify(b)})};
 let r=await go(AI_JSON_MODE!=="false");if(r.status===400)r=await go(false);
 const d=await r.json();if(!r.ok)throw new Error(d.error?.message||"AI error "+r.status);
 const raw=d.choices?.[0]?.message?.content||"";return JSON.parse(raw.slice(raw.indexOf("{"),raw.lastIndexOf("}")+1))}
// Real search results only: the AI may use a link only if it appears here or already in the writer's content
async function findLinks(q){
 const tk=process.env.TAVILY_API_KEY,sk=process.env.SERPER_API_KEY;
 try{
  if(tk){const r=await fetch("https://api.tavily.com/search",{method:"POST",signal:timeout(7000),headers:{"Content-Type":"application/json",Authorization:"Bearer "+tk},body:JSON.stringify({query:q.slice(0,380),max_results:5,search_depth:"basic"})});
   if(r.ok)return((await r.json()).results||[]).map(x=>({url:x.url,title:x.title||""}))}
  else if(sk){const r=await fetch("https://google.serper.dev/search",{method:"POST",signal:timeout(7000),headers:{"Content-Type":"application/json","X-API-KEY":sk},body:JSON.stringify({q:q.slice(0,380),num:5})});
   if(r.ok)return((await r.json()).organic||[]).map(x=>({url:x.link,title:x.title||""}))}
 }catch{}
 return[]}
exports.handler=async e=>{
 const b=body(e),{AI_API_KEY,AI_BASE_URL,AI_MODEL}=process.env;
 if(!AI_API_KEY||!AI_BASE_URL||!AI_MODEL)return json(500,{error:"AI is not configured. Set AI_API_KEY, AI_BASE_URL and AI_MODEL in Netlify."});
 const problem=String(b.problem||"").slice(0,300),excerpt=String(b.excerpt||"").slice(0,1500),fix=String(b.fix||"").slice(0,600),cat=String(b.category||"").slice(0,60),kw=String(b.keyword||"").slice(0,120),ctx=String(b.text||"").slice(0,5000);
 if(!problem&&!fix)return json(400,{error:"Nothing to fix."});
 const allowed=new Set(((ctx+" "+excerpt).match(URLRE)||[]).map(norm));
 let found=[];
 if(/link|url|source|cit|reference/i.test(problem+" "+fix)){
  const i=excerpt?ctx.indexOf(excerpt.slice(0,30)):-1,around=(i>=0?ctx.slice(Math.max(0,i-150),i+250):excerpt||ctx.slice(0,250)).replace(/\[([^\]]*)\]\([^)]*\)/g,"$1").replace(/\s+/g," ").trim();
  found=await findLinks(around);found.forEach(f=>allowed.add(norm(f.url)))}
 const prompt=`You are a senior editor. Solve the issue below for the writer.\nCHECK: ${cat}\nISSUE: ${problem}\nEXCERPT FROM THE CONTENT: ${excerpt||"(none, the issue concerns the content as a whole)"}\nSUGGESTED FIX: ${fix}\n${kw?"TARGET KEYWORD: "+kw+"\n":""}${found.length?"VERIFIED LINKS FROM A WEB SEARCH (the only new URLs you may use, and only if a page is clearly the exact source the writer refers to; otherwise use the placeholder):\n"+found.map(f=>"- "+f.title+": "+f.url).join("\n")+"\n":""}\nCONTENT FOR CONTEXT (keep its voice, tone and spelling style, for example British or American English):\n${ctx}\n\nReturn ONLY JSON: {"revised":"...","explanation":"one short sentence on what you changed"}.\nRules:\n- If an excerpt is given, "revised" must be a drop-in replacement for exactly that excerpt: same meaning and facts, fixed as the issue describes, and clearly different wording from the original.\n- If there is no excerpt, "revised" must be ready-to-paste text (one or two short paragraphs, or a short list) that resolves the issue and fits the content.\n- Never invent statistics, names, quotes, dates or sources. Where a real fact or source is needed, write a placeholder such as [add your data or source here].\n- You cannot browse the internet. Never write a web address (URL) unless it already appears in the CONTENT or in the verified links above. For a missing link, write the sentence with the source named and the placeholder [paste the real URL here], and say in the explanation how to find it, for example by searching the outlet's website for the headline.\n- Keep any [text](url) links exactly as written.\n- Output plain text only, no other markdown symbols.`;
 try{
  const o=await ask(prompt,20000);let r=String(o.revised||"").trim(),ex=String(o.explanation||"");
  if(!r)throw new Error("The model returned no text. Try again.");
  // Safety net: remove any link that is not in the writer's content or the verified search results
  const clean=t=>t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g,(m,x,u)=>allowed.has(norm(u))?m:x+" [paste the real URL here]").replace(URLRE,u=>allowed.has(norm(u))?u:"[paste the real URL here]"+((u.match(/[.,;:!?]+$/)||[""])[0]));
  r=clean(r);ex=clean(ex);
  if(found.some(f=>r.includes(f.url)))ex=(ex+" Check that this link is the article you mean before publishing.").trim();
  return json(200,{revised:r,explanation:ex})
 }catch(err){return json(502,{error:"Could not write the fix: "+(err.name==="AbortError"?"timed out. Try again.":err.message)})}};
