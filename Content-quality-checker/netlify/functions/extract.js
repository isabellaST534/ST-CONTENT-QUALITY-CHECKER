const{json,body,timeout,blocked}=require("../lib/util");
const dec=s=>s.replace(/&nbsp;/g," ").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#0?39;|&rsquo;|&lsquo;/g,"'").replace(/&#(\d+);/g,(m,n)=>String.fromCharCode(n));
exports.handler=async e=>{
 const{url}=body(e);let u;
 try{u=new URL(url);if(!/^https?:$/.test(u.protocol)||blocked(u.hostname))throw 0}catch{return json(400,{error:"Enter a valid public http(s) URL."})}
 try{
  let r,cur=u;
  for(let i=0;i<4;i++){
   r=await fetch(cur,{redirect:"manual",signal:timeout(8000),headers:{"User-Agent":"Mozilla/5.0 (compatible; ContentQualityChecker/1.0)",Accept:"text/html,*/*"}});
   const loc=r.headers.get("location");
   if(r.status>=300&&r.status<400&&loc){cur=new URL(loc,cur);if(blocked(cur.hostname))return json(400,{error:"Redirect to a blocked address."});continue}
   break}
  if(!r.ok)return json(502,{error:"The page returned status "+r.status+". Paste the text instead."});
  let h=(await r.text()).slice(0,2e6);
  const title=dec((h.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||["",""])[1]).trim();
  h=h.replace(/<!--[\s\S]*?-->/g,"").replace(/<(script|style|noscript|svg|nav|header|footer|aside|form|iframe)[\s\S]*?<\/\1>/gi,"");
  const m=h.match(/<article[\s\S]*?<\/article>/i)||h.match(/<main[\s\S]*?<\/main>/i);if(m)h=m[0];
  h=h.replace(/<a\s[^>]*?href\s*=\s*["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi,(m,href,inner)=>{
   const t=inner.replace(/<[^>]+>/g,"").replace(/\s+/g," ").trim();let u;
   try{u=new URL(href.replace(/&amp;/g,"&"),cur).href}catch{return t}
   return t&&/^https?:/.test(u)?"["+t+"]("+u+")":t});
  const text=dec(h.replace(/<\/(p|div|h[1-6]|li|tr|section|blockquote)>|<br\s*\/?>/gi,"\n").replace(/<[^>]+>/g,"")).replace(/[ \t]+/g," ").replace(/\n\s*\n+/g,"\n\n").trim().slice(0,60000);
  return json(200,{title,text})
 }catch(err){return json(502,{error:"Could not fetch the page ("+(err.name==="AbortError"?"timed out":err.message)+"). Paste the text instead."})}};
