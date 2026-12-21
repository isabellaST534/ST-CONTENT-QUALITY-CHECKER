const{json,body,timeout}=require("../lib/util");
const dec=s=>String(s||"").replace(/<[^>]+>/g,"").replace(/&amp;/g,"&").replace(/&#x27;|&#39;/g,"'").replace(/&quot;/g,'"');
const strip=u=>String(u).replace(/^https?:\/\/(www\.)?/,"").replace(/\/$/,"");
async function search(q){
 const tk=process.env.TAVILY_API_KEY,sk=process.env.SERPER_API_KEY,bk=process.env.BRAVE_API_KEY;
 if(tk){const r=await fetch("https://api.tavily.com/search",{method:"POST",signal:timeout(8000),headers:{"Content-Type":"application/json",Authorization:"Bearer "+tk},body:JSON.stringify({query:q,max_results:6,search_depth:"basic"})});
  if(!r.ok)throw new Error("Tavily "+r.status);
  return((await r.json()).results||[]).map(x=>({url:x.url,title:dec(x.title),snip:dec(x.content)}))}
 if(sk){const r=await fetch("https://google.serper.dev/search",{method:"POST",signal:timeout(8000),headers:{"Content-Type":"application/json","X-API-KEY":sk},body:JSON.stringify({q,num:6})});
  if(!r.ok)throw new Error("Serper "+r.status);
  return((await r.json()).organic||[]).map(x=>({url:x.link,title:dec(x.title),snip:dec(x.snippet)}))}
 if(bk){const r=await fetch("https://api.search.brave.com/res/v1/web/search?count=6&q="+encodeURIComponent(q),{signal:timeout(8000),headers:{"X-Subscription-Token":bk,Accept:"application/json"}});
  if(!r.ok)throw new Error("Brave "+r.status);
  return((await r.json()).web?.results||[]).map(x=>({url:x.url,title:dec(x.title),snip:dec(x.description)}))}
 throw new Error("no search key")}
async function ask(p,ms){
 const{AI_API_KEY,AI_BASE_URL,AI_MODEL,AI_JSON_MODE}=process.env;
 const go=j=>{const b={model:AI_MODEL,temperature:0.2,max_tokens:2000,messages:[{role:"user",content:p}]};if(j)b.response_format={type:"json_object"};if(/gpt-oss/i.test(AI_MODEL))b.reasoning_effort="low";
  return fetch(AI_BASE_URL.replace(/\/$/,"")+"/chat/completions",{method:"POST",signal:timeout(ms),headers:{"Content-Type":"application/json",Authorization:"Bearer "+AI_API_KEY},body:JSON.stringify(b)})};
 let r=await go(AI_JSON_MODE!=="false");if(r.status===400)r=await go(false);
 const d=await r.json();if(!r.ok)throw new Error(d.error?.message||"AI error "+r.status);
 const raw=d.choices?.[0]?.message?.content||"";return JSON.parse(raw.slice(raw.indexOf("{"),raw.lastIndexOf("}")+1))}
exports.handler=async e=>{
 const{text="",keyword="",selfUrl=""}=body(e),{AI_API_KEY,AI_BASE_URL,AI_MODEL}=process.env,self=selfUrl?strip(selfUrl):"";
 if(!AI_API_KEY||!AI_BASE_URL||!AI_MODEL)return json(200,{score:null,summary:"AI is not configured."});
 const first=(text.split(/\n/).map(s=>s.trim()).find(Boolean)||""),w=text.trim().split(/\s+/);
 const q1=keyword||(first.split(/\s+/).length<=20?first:w.slice(0,14).join(" "));
 const sents=text.split(/(?<=[.!?])\s+/).filter(s=>s.split(/\s+/).length>=8);
 const q2=(sents[Math.floor(sents.length/2)]||"").split(/\s+/).slice(0,12).join(" ");
 const rs=await Promise.all([q1,q2].filter(Boolean).map(q=>search(q).catch(err=>({err}))));
 if(rs.every(r=>r.err))return json(200,{score:null,summary:"Web search was unavailable"+(String(rs[0].err.message).includes("no search key")?". Set TAVILY_API_KEY (free, no card) in Netlify.":" ("+rs[0].err.message+").")});
 const seen=new Set(),pages=[];
 for(const r of rs)if(!r.err)for(const h of r){if(!h.url||seen.has(h.url)||(self&&strip(h.url)===self))continue;seen.add(h.url);pages.push(h)}
 if(!pages.length)return json(200,{score:null,summary:"No related pages were found online to compare against."});
 const top=pages.slice(0,8),refs=top.map((p,i)=>`[${i+1}] ${p.title} (${p.url})\n${p.snip.slice(0,700)}`).join("\n\n");
 const prompt=`You are an originality analyst. Judge how UNIQUE the CONTENT is compared with the RELATED PAGES already online. This is about information and angle, not word-for-word copying: does the content add information, data, examples, explanations, structure or a perspective that these pages lack, or does it mostly restate the same points?\nScoring: 90-100 = substantial new information or angle not found in the related pages; 70-89 = mostly familiar ground with several fresh points; 50-69 = largely the same points as existing pages with little added; 25-49 = mostly restates what already exists; under 25 = near copy of an existing page. Be honest, do not inflate.\nReturn ONLY JSON: {"score":int,"summary":"two sentences: what overlaps and what is new","issues":[{"problem":"short","excerpt":"short quote from CONTENT or empty","fix":"specific way to add unique value"}],"closest":[{"n":1}]}. Max 3 issues; empty list if the content is clearly unique. "closest" lists up to 4 related pages that overlap most, by their [number].\n${keyword?"Target keyword: "+keyword+"\n":""}\nCONTENT:\n${text.slice(0,6000)}\n\nRELATED PAGES:\n${refs}`;
 try{
  const o=await ask(prompt,16000),sc=Math.max(0,Math.min(100,Math.round(+o.score)));
  if(isNaN(sc))throw new Error("the model returned no score");
  return json(200,{score:sc,summary:String(o.summary||""),
   issues:(Array.isArray(o.issues)?o.issues:[]).slice(0,3).map(i=>({problem:String(i.problem||""),excerpt:String(i.excerpt||""),fix:String(i.fix||"")})),
   sources:(Array.isArray(o.closest)?o.closest:[]).map(c=>top[(+c.n)-1]).filter(Boolean).slice(0,4).map(x=>({url:x.url,title:x.title}))})
 }catch(err){return json(200,{score:null,summary:"Uniqueness check failed: "+(err.name==="AbortError"?"timed out":err.message)})}};
