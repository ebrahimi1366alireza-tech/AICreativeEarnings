import fs from "node:fs/promises";
const [targetsPath, outputPath] = process.argv.slice(2);
if (!targetsPath || !outputPath) throw new Error("Usage: node scripts/android-webview-inspect.mjs <targets.json> <output.json>");
const targets=JSON.parse(await fs.readFile(targetsPath,"utf8"));
const target=targets.find(x=>x.type==="page"&&x.webSocketDebuggerUrl);
if(!target) throw new Error("No debuggable WebView page target.");
const ws=new WebSocket(target.webSocketDebuggerUrl);
const data={target:{title:target.title,url:target.url},console:[],exceptions:[],networkFailures:[]};
let seq=0; const pending=new Map();
const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;const timer=setTimeout(()=>{pending.delete(id);reject(new Error("CDP timeout: "+method));},10000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));});
ws.addEventListener("message",e=>{let m;try{m=JSON.parse(e.data);}catch{return;}if(m.id&&pending.has(m.id)){const p=pending.get(m.id);clearTimeout(p.timer);pending.delete(m.id);m.error?p.reject(new Error(m.error.message)):p.resolve(m.result);return;}if(m.method==="Runtime.consoleAPICalled")data.console.push({type:m.params.type,args:(m.params.args||[]).map(a=>a.value??a.description??a.type).slice(0,8)});if(m.method==="Runtime.exceptionThrown")data.exceptions.push(m.params.exceptionDetails?.text||"JavaScript exception");if(m.method==="Network.loadingFailed")data.networkFailures.push({requestId:m.params.requestId,errorText:m.params.errorText,canceled:m.params.canceled});});
await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",()=>reject(new Error("WebView DevTools connection failed")),{once:true});});
try{
 await send("Runtime.enable"); await send("Network.enable"); await send("Page.enable");
 const result=await send("Runtime.evaluate",{returnByValue:true,awaitPromise:true,expression:`(()=>({readyState:document.readyState,title:document.title,href:location.href,bodyText:(document.body?.innerText||"").slice(0,4000),bodyHtmlLength:document.body?.innerHTML?.length||0,rootText:(document.documentElement?.innerText||"").slice(0,4000),viewport:{width:innerWidth,height:innerHeight},bodySize:{width:document.body?.scrollWidth||0,height:document.body?.scrollHeight||0},visual:{bodyBackground:getComputedStyle(document.body).backgroundColor,bodyColor:getComputedStyle(document.body).color,bodyVisibility:getComputedStyle(document.body).visibility,bodyDisplay:getComputedStyle(document.body).display,rootBackground:getComputedStyle(document.documentElement).backgroundColor,rootColor:getComputedStyle(document.documentElement).color,firstTextRect:(()=>{const e=[...document.querySelectorAll("h1,h2,p,button")].find(x=>(x.innerText||"").trim());if(!e)return null;const r=e.getBoundingClientRect(),s=getComputedStyle(e);return {tag:e.tagName,text:(e.innerText||"").slice(0,120),rect:{x:r.x,y:r.y,width:r.width,height:r.height},color:s.color,background:s.backgroundColor,opacity:s.opacity,visibility:s.visibility,display:s.display}})()},scripts:[...document.scripts].map(s=>s.src||"inline").slice(0,30),resources:performance.getEntriesByType("resource").slice(-30).map(e=>({name:e.name,duration:Math.round(e.duration),transferSize:e.transferSize||0}))}))()`});
 data.document=result.result?.value??null; await new Promise(r=>setTimeout(r,1000)); await fs.writeFile(outputPath,JSON.stringify(data,null,2));
 if(!data.document)throw new Error("WebView document inspection returned no value.");
}finally{ws.close();}
