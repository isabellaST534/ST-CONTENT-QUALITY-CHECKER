const{json,body,timeout}=require("../lib/util");
const norm=s=>s.toLowerCase().replace(/[^a-z0-9\s]/g," ").split(/\s+/).filter(Boolean);
const dec=s=>s.replace(/<[^>]+>/g,"").replace(/&amp;/g,"&").replace(/&#x27;|&#39;/g,"'").replace(/&quot;/g,'"');
async function search(q){
 const k=process.env.BRAVE_API_KEY;
 if(k){const r=await fetch("https://api.search.brave.com/res/v1/web/search?count=8&q="+encodeURIComponent(q),{signal:timeout(7000),headers:{"X-Subscription-Token":k,Accept:"application/json"}});
  if(!r.ok)throw new Error("Brave "+r.status);
  return((await r.json()).web?.results||[]).map(x=>({url:x.url,title:dec(x.title||""),snip:dec((x.title||"")+" "+(x.description||""))}))}
 // Fallback: DuckDuckGo HTML results (best effort, may be rate limited)
 const r=await fetch("https://html.duckduckgo.com/html/?q="+encodeURIComponent(q),{signal:timeout(7000),headers:{"User-Agent":"Mozilla/5.0"}});
 if(!r.ok)throw new Error("DuckDuckGo "+r.status);
 const h=await r.text(),out=[],re=/class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g;let m;
 while((m=re.exec(h))&&out.length<8){let u=dec(m[1]);const g=u.match(/uddg=([^&]+)/);if(g)u=decodeURIComponent(g[1]);if(u.startsWith("//"))u="https:"+u;out.push({url:u,title:dec(m[2]),snip:dec(m[2]+" "+m[3])})}
 return out}
const shingles=w=>{const a=[];for(let i=0;i<w.length-3;i++)a.push(w.slice(i,i+4).join(" "));return a};
exports.handler=async e=>{
 const{text="",selfUrl=""}=body(e);
 const sents=text.split(/(?<=[.!?])\s+/).filter(s=>{const n=s.trim().split(/\s+/).length;return n>=12&&n<=45});
 if(!sents.length)return json(200,{score:null,summary:"Not enough full sentences to compare."});
 const n=Math.min(5,sents.length),pick=[];for(let i=0;i<n;i++)pick.push(sents[Math.floor(i*sents.length/n)]);
 const strip=u=>u.replace(/^https?:\/\/(www\.)?/,"").replace(/\/$/,""),self=strip(selfUrl);
 let fails=0;
 const res=await Promise.all(pick.map(async s=>{
  const mine=shingles(norm(s));
  try{
   const hits=await search('"'+s.split(/\s+/).slice(0,12).join(" ")+'"');
   for(const h of hits){
    if(self&&strip(h.url)===self)continue;
    const theirs=new Set(shingles(norm(h.snip)));
    if(mine.filter(x=>theirs.has(x)).length>=3)return{s,url:h.url,title:h.title}}
   return null
  }catch{fails++;return null}}));
 if(fails===pick.length)return json(200,{score:null,summary:"Web search was unavailable. Set BRAVE_API_KEY for reliable results."});
 const hit=res.filter(Boolean);
 return json(200,{score:Math.max(10,Math.round(100-85*hit.length/pick.length)),
  summary:hit.length?`${hit.length} of ${pick.length} sampled passages appear on other pages online.`:`None of ${pick.length} sampled passages were found elsewhere online.`,
  issues:hit.map(x=>({problem:"Passage found on another page",excerpt:x.s.slice(0,160),fix:"Rewrite it in your own words, add your own example or data, or quote and cite it properly. Matching page: "+x.url})),
  sources:hit.map(x=>({url:x.url,title:x.title}))})};
