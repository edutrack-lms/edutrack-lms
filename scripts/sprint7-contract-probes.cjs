// Read-only PostgreSQL semantics/catalog checks; not S7 API or official expected tests.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
async function main() {
  const input=fs.realpathSync(process.argv[2]);
  assert.ok(input.startsWith('/tmp/edutrack-s7-tu-private/')&&!(fs.statSync(input).mode&0o077));
  const cfg=JSON.parse(fs.readFileSync(input,'utf8')),url=new URL(cfg.databaseUrl);
  assert.equal(url.hostname,'127.0.0.1');assert.ok(/test|qa/.test(url.pathname));assert.ok(/^s7_tu_[a-z0-9_]{1,25}$/.test(cfg.schema));
  const {Pool}=require(path.join(process.env.S7_BACKEND_DIR||path.join(root,'backend'),'node_modules/pg'));
  const pool=new Pool({connectionString:cfg.databaseUrl,options:`-c search_path=${cfg.schema},public -c timezone=UTC`,max:1});
  const client=await pool.connect(),originalTz=process.env.TZ;
  try {
    await client.query('BEGIN READ ONLY');
    const precision=(await client.query(`WITH samples(score) AS (VALUES (49.99::numeric(5,2)),(50.00::numeric(5,2)))
      SELECT avg(score)::text AS aggregate,avg(score)<50 AS low_score,round(avg(score),2)::text AS displayed,
      (49.995::numeric(5,2))::text AS stored_single,(49.995::numeric(5,2))<50 AS single_low_score FROM samples`)).rows[0];
    assert.match(precision.aggregate,/^49\.9950*$/);assert.equal(precision.low_score,true);assert.equal(precision.displayed,'50.00');
    assert.equal(precision.stored_single,'50.00');assert.equal(precision.single_low_score,false);
    const timezone=[];
    for(const nodeTz of ['UTC','Asia/Ho_Chi_Minh']) for(const sessionTz of ['UTC','Asia/Ho_Chi_Minh']) {
      process.env.TZ=nodeTz;await client.query("SELECT set_config('TimeZone',$1,true)",[sessionTz]);
      const r=(await client.query(`WITH clock AS (SELECT timestamptz '2026-11-08 12:00:00+00' AS as_of),
        source AS (SELECT timestamp '2026-11-01 12:00:00' AT TIME ZONE 'UTC' AS exact_cutoff,
          timestamp '2026-11-01 11:59:59' AT TIME ZONE 'UTC' AS one_second_older,
          timestamp '2026-11-09 12:00:00' AT TIME ZONE 'UTC' AS future)
        SELECT exact_cutoff,exact_cutoff>=as_of-interval '7 days' AS exact_seven_grace,
          exact_cutoff<as_of-interval '7 days' AS exact_seven_inactive,
          one_second_older<as_of-interval '7 days' AS older_inactive,
          future<as_of-interval '7 days' AS future_inactive,
          greatest(0,extract(epoch FROM as_of-future)/86400)::text AS future_days FROM clock,source`)).rows[0];
      assert.equal(r.exact_cutoff.toISOString(),'2026-11-01T12:00:00.000Z');assert.equal(r.exact_seven_grace,true);
      assert.equal(r.exact_seven_inactive,false);assert.equal(r.older_inactive,true);assert.equal(r.future_inactive,false);assert.equal(Number(r.future_days),0);
      timezone.push({nodeTz,sessionTz,...r,exact_cutoff:r.exact_cutoff.toISOString()});
    }
    const submitted=(await client.query("SELECT count(*)::int AS total,count(*) FILTER(WHERE score IS NULL)::int AS null_scores FROM submissions WHERE status='submitted'")).rows[0];
    const types=(await client.query("SELECT table_name,column_name,data_type,is_nullable,numeric_precision,numeric_scale FROM information_schema.columns WHERE table_schema=current_schema() AND ((table_name IN ('lesson_progress','enrollments','watch_sessions') AND column_name IN ('updated_at','enrolled_at','tracking_started_at','session_watch_seconds')) OR (table_name='submissions' AND column_name='score') OR (table_name='quizzes' AND column_name='title')) ORDER BY 1,2")).rows;
    await client.query('ROLLBACK');
    console.log(JSON.stringify({scope:'Read-only DB semantics/catalog probes, not S7 API execution or independent business expected.',reviewedHead:execFileSync('git',['rev-parse','origin/pr151-review'],{cwd:root,encoding:'utf8'}).trim(),scriptSha256:createHash('sha256').update(fs.readFileSync(__filename)).digest('hex'),scriptCommittedAtExecution:false,node:process.version,precision,timezone,submittedFixture:submitted,types,sourceModified:false},null,2));
  } finally {if(originalTz===undefined) delete process.env.TZ;else process.env.TZ=originalTz;await client.query('ROLLBACK');client.release();await pool.end();}
}
main().catch(()=>{console.error('CONTRACT_DB_PROBES_FAILED; no credentials printed.');process.exitCode=1;});
