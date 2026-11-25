'use strict';
const http=require('node:http');
const net=require('node:net');
const {performance,monitorEventLoopDelay}=require('node:perf_hooks');
function percentile(values,p=.95){if(!values.length)return null;const a=[...values].sort((a,b)=>a-b);return a[Math.ceil(a.length*p)-1];}
function evaluate(samples,waves,concurrency){
 const errors=samples.filter(s=>!s.ok).length, durations=samples.map(s=>s.elapsedMs);
 const valid=waves.length>0&&waves.every(w=>w.requests===concurrency&&w.wirePeak===concurrency&&w.overlapAtTargetMs>0);
 const p95=percentile(durations), fastFraction=samples.length?samples.filter(s=>s.elapsedMs<500).length/samples.length:0;
 return {requests:samples.length,errors,errorRate:samples.length?errors/samples.length:null,p50Ms:percentile(durations,.5),p95Ms:p95,p99Ms:percentile(durations,.99),maxMs:durations.length?Math.max(...durations):null,fastFraction,
  concurrencyValid:valid,latencyGate:p95!==null&&p95<500&&fastFraction>=.95?'PASS':'FAIL',correctnessGate:errors===0?'PASS':'FAIL',
  result:!valid?'INVALID':errors||p95===null||p95>=500||fastFraction<.95?'FAIL':'METRICS_PASS_PENDING_ENVIRONMENT_REVIEW'};
}
async function runWaves({baseUrl,requestsByWave,concurrency,timeoutMs=30000,validate=()=>true,onSample=()=>{},onWave=()=>{}}){
 const url=new URL(baseUrl);
 if(url.protocol!=='http:'||url.hostname!=='127.0.0.1'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw new Error('NFR01_LOOPBACK_HTTP_ONLY');
 const agent=new http.Agent({keepAlive:true,maxSockets:concurrency,maxTotalSockets:concurrency,maxFreeSockets:concurrency});
 const delay=monitorEventLoopDelay({resolution:10});delay.enable();
 const all=[], waves=[],captureStart=performance.now(),captureStartedAt=new Date().toISOString(),cpuStart=process.cpuUsage();
 const preconnected=[],opening=new Set();let connectionSetupMs=0;
 try{
  // Establish the keep-alive transport before measurement, in bounded batches.
  // This avoids confusing an OS SYN/backlog burst with 500 HTTP requests in flight.
  const connectStart=performance.now();
  while(preconnected.length<concurrency){
   const batch=await Promise.all(Array.from({length:Math.min(16,concurrency-preconnected.length)},()=>new Promise((resolve,reject)=>{
    const s=net.createConnection({host:url.hostname,port:Number(url.port)||80});
    opening.add(s);
    s.setTimeout(timeoutMs,()=>s.destroy(new Error('NFR01_CONNECT_TIMEOUT')));
    s.once('error',reject);s.once('connect',()=>{s.setTimeout(0);resolve(s);});
   })));preconnected.push(...batch);
  }
  connectionSetupMs=performance.now()-connectStart;
  const spare=[...preconnected];agent.createConnection=opts=>spare.pop()||net.createConnection(opts);
  for(let wave=0;wave<requestsByWave.length;wave++){
   const requests=requestsByWave[wave];if(requests.length!==concurrency)throw new Error('NFR01_WAVE_SIZE');
   if(requests.some(r=>!/^\/api\/v1\//.test(r.path)||!['GET','POST'].includes(r.method)))throw new Error('NFR01_ROUTE_INVALID');
   let wire=0,peak=0,targetStart=null,overlap=0;const started=performance.now();
   const results=await Promise.all(requests.map((r,index)=>new Promise((resolve,reject)=>{
    let entered=false,settled=false;const t=performance.now();
    const leave=()=>{if(!entered)return;if(wire===concurrency&&targetStart!==null){overlap+=performance.now()-targetStart;targetStart=null;}wire--;entered=false;};
    const finish=(status,body,code)=>{if(settled)return;settled=true;clearTimeout(timer);leave();const elapsedMs=performance.now()-t;
     let ok=false;try{ok=!code&&status===r.status&&validate(body,r);}catch{}
     const sample={wave,index,startedOffsetMs:t-captureStart,elapsedMs,status,error:code||(!ok?'STATUS_OR_BODY_MISMATCH':null),ok};all.push(sample);try{onSample(sample);resolve(sample);}catch(e){reject(e);}};
    const body=r.body===undefined?null:JSON.stringify(r.body);
    const req=http.request(new URL(r.path,url),{method:r.method,agent,headers:{...(r.token?{authorization:'Bearer '+r.token}:{}),...(body?{'content-type':'application/json','content-length':Buffer.byteLength(body)}:{})}},res=>{
     const chunks=[];let size=0;
     res.on('data',b=>{size+=b.length;if(size>4*1024*1024){req.destroy();finish(res.statusCode,null,'RESPONSE_TOO_LARGE');}else chunks.push(b);});
     res.on('end',()=>{let b;try{b=JSON.parse(Buffer.concat(chunks).toString());}catch{}finish(res.statusCode,b,null);});
     res.on('error',()=>finish(res.statusCode,null,'RESPONSE_ERROR'));
     res.on('aborted',()=>finish(res.statusCode,null,'RESPONSE_ABORTED'));
    });
    const timer=setTimeout(()=>{req.destroy();finish(null,null,'DEADLINE_EXCEEDED');},timeoutMs);
    req.on('finish',()=>{if(settled)return;entered=true;wire++;peak=Math.max(peak,wire);if(wire===concurrency)targetStart=performance.now();});
    req.on('error',e=>finish(null,null,/^[A-Z0-9_]{1,30}$/.test(e.code||'')?e.code:'TRANSPORT_ERROR'));req.end(body);
   })));
   const record={wave,requests:results.length,wirePeak:peak,overlapAtTargetMs:overlap,elapsedMs:performance.now()-started};waves.push(record);onWave(record);
  }
  return {samples:all,waves,captureStartedAt,connectionSetupMs,preconnectedSockets:concurrency,generator:{node:process.version,eventLoopP99Ms:delay.percentile(99)/1e6,rssBytes:process.memoryUsage().rss,cpuDelta:process.cpuUsage(cpuStart)}};
 }finally{delay.disable();agent.destroy();for(const s of opening)s.destroy();}
}
module.exports={runWaves,evaluate,percentile};
