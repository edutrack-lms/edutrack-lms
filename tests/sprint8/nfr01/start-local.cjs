'use strict';
const fs=require('node:fs'),path=require('node:path');
const os=require('node:os');
const {randomBytes}=require('node:crypto');
const {monitorEventLoopDelay}=require('node:perf_hooks');
const {source,root,privatePath}=require('./source.cjs');
const {localTestUrl}=require('../../../scripts/lib/local-test-url.cjs');
async function main(){
 const [fixturePath,infoPath,samplesPath,...extra]=process.argv.slice(2);if(extra.length)throw new Error('NFR01_START_USAGE');
 const file=privatePath(fixturePath,{existing:true}),fixture=JSON.parse(fs.readFileSync(file));
 if(fixture.nfr01?.kind!=='NFR01_DATASET_V1')throw new Error('NFR01_FIXTURE');
 const src=source();if(src.runtimeDirty||src.runtimeSha256!==fixture.nfr01.source.runtimeSha256||src.checkoutSha!==fixture.nfr01.source.checkoutSha)throw new Error('NFR01_SOURCE_DRIFT');
 const owner=localTestUrl(fixture.databaseUrl),url=localTestUrl(fixture.connections.runtime);
 if(owner.host!==url.host||owner.pathname!==url.pathname||url.username!==fixture.schema+'_runtime')throw new Error('NFR01_DB_IDENTITY');
 const info=fs.openSync(privatePath(infoPath),'wx',0o600),samples=fs.openSync(privatePath(samplesPath),'wx',0o600);
 process.env.DATABASE_URL=url.toString();process.env.DATABASE_TRANSPORT='tcp';
 const {Pool}=require(path.join(root,'backend/node_modules/pg'));
 // Matches product defaults in backend/config/create-pool.js. No #46 5s/30s overrides.
 const db=new Pool({connectionString:url.toString(),max:5,connectionTimeoutMillis:20000,idleTimeoutMillis:10000,options:fixture.pgOptions});
 let server,timer;const delay=monitorEventLoopDelay({resolution:10});delay.enable();
 try{
  const identity=(await db.query('SELECT current_database() AS database,current_schema() AS schema,current_user AS role,version() AS postgres')).rows[0];
  if(identity.schema!==fixture.schema||identity.role!==fixture.schema+'_runtime')throw new Error('NFR01_DB_IDENTITY');
  const {createApp}=require(path.join(root,'backend/index.js'));
  const {createTokenService}=require(path.join(root,'backend/services/token.service.js'));
  const tokenService=createTokenService({accessSecret:randomBytes(32).toString('hex'),refreshSecret:randomBytes(32).toString('hex')});
  server=createApp({db,tokenService,advancedAnalytics:{enabled:true,clock:()=>new Date(fixture.asOf)}}).listen(0,'127.0.0.1');
  await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
  const pgSettings=(await db.query("SELECT current_setting('statement_timeout') AS statement_timeout,current_setting('max_connections') AS max_connections,current_setting('shared_buffers') AS shared_buffers,current_setting('work_mem') AS work_mem,current_setting('TimeZone') AS timezone")).rows[0];
  const indexes=(await db.query('SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname=$1 ORDER BY tablename,indexname',[fixture.schema])).rows;
  const {hash}=require('./plan.cjs');
  const metadata={kind:'NFR01_SUT_V1',pid:process.pid,baseUrl:`http://127.0.0.1:${server.address().port}`,startedAt:new Date().toISOString(),...identity,source:src,pgSettings,indexCatalogSha256:hash(indexes),indexLogicalSha256:hash(JSON.stringify(indexes).replaceAll(fixture.schema,'__schema__')),
   host:{platform:process.platform,release:os.release(),arch:os.arch(),logicalCpus:os.cpus().length,totalMemoryBytes:os.totalmem(),identitySha256:hash(os.hostname())},
   fixtureFingerprint:fixture.fingerprint,profile:fixture.nfr01.profile,replica:fixture.nfr01.replica,node:process.version,pool:{max:5,connectionTimeoutMillis:20000,idleTimeoutMillis:10000},statementTimeoutOverride:false,logging:'product default console',fixedAsOf:fixture.asOf};
  fs.writeFileSync(info,JSON.stringify(metadata,null,2)+'\n');
  const sample=()=>fs.writeSync(samples,JSON.stringify({at:new Date().toISOString(),rssBytes:process.memoryUsage().rss,cpu:process.cpuUsage(),eventLoopP99Ms:delay.percentile(99)/1e6,pool:{total:db.totalCount,idle:db.idleCount,waiting:db.waitingCount}})+'\n');
  sample();timer=setInterval(sample,1000);console.log('NFR01_SUT_READY; metadata and process/pool samples private');
  await new Promise(resolve=>{process.once('SIGTERM',resolve);process.once('SIGINT',resolve);});
 }finally{clearInterval(timer);delay.disable();if(server)await new Promise(resolve=>server.close(resolve));await db.end();fs.closeSync(samples);fs.closeSync(info);}
}
main().catch(()=>{console.error('NFR01_SUT_FAILED (private values omitted)');process.exitCode=1;});
