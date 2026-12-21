const{json,body,timeout}=require("../lib/util");
const dec=s=>String(s||"").replace(/<[^>]+>/g,"").replace(/&amp;/g,"&").replace(/&#x27;|&#39;/g,"'").replace(/&quot;/g,'"');
const strip=u=>String(u).replace(/^https?:\/\/(www\.)?/,"").replace(/\/$/,"");
const STOP=new Set("the and for that with this from have has had are was were been will would could should their there which about into than then them they also more most such other some any can may not but its our out all use used using one two how what when where who why your you these those over under between through while after before during each both many much very just only even like make made well being does doing said says need needs include includes including within without across upon whether however therefore because title heading headline meta description keyword keywords introduction conclusion section sections body text example examples paragraph subheading".split(" "));
function topTerms(t,n){const f={},first={};(t.toLowerCase().match(/[a-z][a-z'-]{3,}/g)||[]).forEach((w,i)=>{if(STOP.has(w))return;f[w]=(f[w]||0)+1;if(first[w]==null)first[w]=i});
 return Object.keys(f).sort((a,b)=>f[b]-f[a]||first[a]-first[b]).slice(0,n)}
function topicQueries(text,keyword){
 text=text.replace(/\]\(https?:[^)\s]*\)/g,"]").replace(/[\[\]]/g,"");
 const label=/^\s*(?:meta\s+)?(?:title|h1|h2|heading|headline|topic|keyword|focus keyword)s?\s*[:\-–—]\s*/i;
 const line=(text.split(/\n/).map(x=>x.replace(label,"").trim()).find(Boolean)||""),lw=line.split(/\s+/).length;
 const terms=topTerms(text,6).join(" "),qs=[];
 if(keyword)qs.push(keyword,keyword+" "+topTerms(text,3).join(" "));
 else{if(lw>=4&&lw<=20)qs.push(line);qs.push(terms)}
 return[...new Set(qs.map(q=>q.trim()).filter(Boolean))].slice(0,2)}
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
 const rs=await Promise.all(topicQueries(text,keyword).map(q=>search(q).catch(err=>({err}))));
 if(rs.every(r=>r.err))return json(200,{score:null,summary:"Web search was unavailable"+(String(rs[0].err.message).includes("no search key")?". Set TAVILY_API_KEY (free, no card) in Netlify.":" ("+rs[0].err.message+").")});
 const seen=new Set(),pages=[];
 for(const r of rs)if(!r.err)for(const h of r){if(!h.url||seen.has(h.url)||(self&&strip(h.url)===self))continue;seen.add(h.url);pages.push(h)}
 if(!pages.length)return json(200,{score:null,summary:"No related pages were found online to compare against."});
 const top=pages.slice(0,8),refs=top.map((p,i)=>`[${i+1}] ${p.title} (${p.url})\n${p.snip.slice(0,700)}`).join("\n\n");
 const prompt=`You are an originality analyst. Judge how UNIQUE the CONTENT is compared with the RELATED PAGES already online. This is about information and angle, not word-for-word copying: does the content add information, data, examples, explanations, structure or a perspective that these pages lack, or does it mostly restate the same points?\nScoring: 90-100 = substantial new information or angle not found in the related pages; 70-89 = mostly familiar ground with several fresh points; 50-69 = largely the same points as existing pages with little added; 25-49 = mostly restates what already exists; under 25 = near copy of an existing page. Be honest, do not inflate.\nIMPORTANT: first decide which RELATED PAGES are genuinely about the same topic as the CONTENT. Ignore pages on a different topic completely: they must not affect the score and must not appear in "closest". If no page is on the same topic, return score 85, a summary saying no closely related pages were found online so the content looks distinctive but there was little to compare against, no issues, and an empty "closest" list.\nReturn ONLY JSON: {"score":int,"summary":"two sentences: what overlaps and what is new","issues":[{"problem":"short","excerpt":"short quote from CONTENT or empty","fix":"specific way to add unique value"}],"closest":[{"n":1}]}. Max 3 issues; empty list if the content is clearly unique. "closest" lists up to 4 related pages that overlap most, by their [number].\n${keyword?"Target keyword: "+keyword+"\n":""}\nCONTENT:\n${text.slice(0,6000)}\n\nRELATED PAGES:\n${refs}`;
 try{
  const o=await ask(prompt,16000),sc=Math.max(0,Math.min(100,Math.round(+o.score)));
  if(isNaN(sc))throw new Error("the model returned no score");
  return json(200,{score:sc,summary:String(o.summary||""),
   issues:(Array.isArray(o.issues)?o.issues:[]).slice(0,3).map(i=>({problem:String(i.problem||""),excerpt:String(i.excerpt||""),fix:String(i.fix||"")})),
   sources:(Array.isArray(o.closest)?o.closest:[]).map(c=>top[(+c.n)-1]).filter(Boolean).slice(0,4).map(x=>({url:x.url,title:x.title}))})
 }catch(err){return json(200,{score:null,summary:"Uniqueness check failed: "+(err.name==="AbortError"?"timed out":err.message)})}};
