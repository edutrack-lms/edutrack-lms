'use strict';
// Read-only view server for independent UI comparison; never the product deployment entrypoint.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const {readPrivate,reservePrivate}=require('./lib/sprint7-load-evidence.cjs');
const {validateDatabase,sha256,runtimeSources}=require('./lib/sprint7-official-input.cjs');
async function main(){
  const [input,output,portArg,...extra]=process.argv.slice(2),cfg=readPrivate(input);
  assert.ok(output&&!extra.length&&(!portArg||/^--port=\d+$/.test(portArg)));
  const port=portArg?Number(portArg.slice(7)):0;assert.ok(port===0||port>=1024&&port<=65535);
  const url=validateDatabase(cfg.databaseUrl);
  assert.equal(cfg.version,1);assert.equal(cfg.kind,'SPRINT7_READ_ONLY_VIEW');
  assert.match(cfg.schema||'',/^s7_quan_official_[a-f0-9]{16}$/);
  assert.equal(decodeURIComponent(url.username),cfg.schema+'_reader');
  assert.ok(Array.isArray(cfg.inventory)&&cfg.inventory.length===16&&Array.isArray(cfg.actors));
  assert.ok(cfg.actors.every(a=>/^[a-f0-9-]{36}$/i.test(a.id||'')&&['student','instructor','admin'].includes(a.role)));
  assert.ok(Number.isFinite(Date.parse(cfg.asOf))&&new Date(cfg.asOf).toISOString().replace('.000Z','Z')===cfg.asOf.replace('.000Z','Z'));
  assert.match(cfg.rawInputSha256||'',/^[a-f0-9]{64}$/);assert.match(cfg.productSha||'',/^[a-f0-9]{40}$/);
  const root=path.resolve(__dirname,'..');
  assert.equal(runtimeSources(root).sha256,cfg.runtimeManifestSha256);
  const fd=reservePrivate(output);
  process.env.DATABASE_URL=url.toString();process.env.DATABASE_TRANSPORT='tcp';
  process.env.JWT_ACCESS_SECRET=randomBytes(32).toString('hex');process.env.JWT_REFRESH_SECRET=randomBytes(32).toString('hex');
  const {Pool}=require(path.join(root,'backend/node_modules/pg'));
  const db=new Pool({connectionString:url.toString(),max:5,connectionTimeoutMillis:5000,
    options:`-c search_path=${cfg.schema} -c timezone=UTC -c default_transaction_read_only=on -c statement_timeout=10000`});
  let server,productPool;
  try{
    const identity=(await db.query('SELECT current_schema() AS schema,current_database() AS database')).rows[0];
    assert.deepEqual(identity,{schema:cfg.schema,database:decodeURIComponent(url.pathname.slice(1))});
    for(const item of cfg.inventory){
      assert.match(item.table,/^[a-z][a-z0-9_]*$/);
      const row=(await db.query(`SELECT count(*)::int AS count,COALESCE(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]'::jsonb)::text AS data FROM "${cfg.schema}"."${item.table}" t`)).rows[0];
      assert.equal(row.count,item.count);assert.equal(sha256(row.data),item.sha256);
    }
    const {createApp,pool}=require('../backend/index');productPool=pool;
    const {createTokenService}=require('../backend/services/token.service');
    const tokens=createTokenService({accessSecret:process.env.JWT_ACCESS_SECRET,refreshSecret:process.env.JWT_REFRESH_SECRET});
    const app=require(path.join(root,'backend/node_modules/express'))();
    app.use((req,res,next)=>['GET','OPTIONS'].includes(req.method)?next():res.status(405).json({code:'HARNESS_READ_ONLY',message:'Read-only comparison harness'}));
    app.use(createApp({db,tokenService:tokens,advancedAnalytics:{enabled:true,clock:()=>new Date(cfg.asOf)}}));
    server=app.listen(port,'127.0.0.1');
    await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
    fs.writeFileSync(fd,JSON.stringify({version:1,scope:'READ_ONLY_UI_COMPARISON_ONLY',origin:`http://127.0.0.1:${server.address().port}`,
      asOf:cfg.asOf,rawInputSha256:cfg.rawInputSha256,productSha:cfg.productSha,technical:cfg.technical,
      actors:cfg.actors.map(actor=>({...actor,accessToken:tokens.issueTokenPair(actor).accessToken}))},null,2)+'\n');
    console.log('OFFICIAL_VIEW_READY; tokens are in the private output only');
    await new Promise(resolve=>{process.once('SIGTERM',resolve);process.once('SIGINT',resolve);});
  }finally{
    if(server?.listening)await new Promise(resolve=>server.close(resolve));
    await db.end();if(productPool)await productPool.end();fs.closeSync(fd);
  }
}
main().catch(()=>{console.error('OFFICIAL_VIEW_FAILED (private input omitted)');process.exitCode=1;});
