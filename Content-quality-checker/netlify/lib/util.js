const net=require("net");
exports.json=(c,o)=>({statusCode:c,headers:{"Content-Type":"application/json"},body:JSON.stringify(o)});
exports.body=e=>{try{return JSON.parse(e.body||"{}")}catch{return{}}};
exports.timeout=ms=>{const c=new AbortController();setTimeout(()=>c.abort(),ms);return c.signal};
// Blocks localhost and private network addresses (basic SSRF protection)
exports.blocked=h=>{h=h.toLowerCase().replace(/^\[|\]$/g,"");
 if(h==="localhost"||h.endsWith(".local")||h.endsWith(".internal"))return true;
 if(net.isIPv4(h)){const[a,b]=h.split(".").map(Number);return a===0||a===10||a===127||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||(a===192&&b===168)}
 return net.isIPv6(h)};
