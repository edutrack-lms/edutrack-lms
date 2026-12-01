import json, subprocess, os, time, threading, hashlib, uuid
from pathlib import Path
repo=Path('/Users/mac/edutrack-lms'); root=Path('/private/tmp/quan-execution-20261201')
old=root/'nfr-private'; source=root/'nfr-source'; diagnostic=repo/'tests/sprint8/nfr01/diagnostics'
runid=uuid.uuid4().hex[:8]; work=root/('login-comparison-'+runid); work.mkdir(mode=0o700)
db='edutrack-s8-quan-test-d0ef4c2a27'; image='edutrack-s8-quan-nfr-tools:94b3f41'
created=[]; stop=threading.Event(); sampler=None; was_stopped=False

def save(path,value):
 fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
 with os.fdopen(fd,'w') as f:json.dump(value,f,indent=2);f.write('\n')
def run(args,timeout=180):
 p=subprocess.run(args,text=True,capture_output=True,timeout=timeout)
 if p.returncode:
  fd=os.open(work/('error-'+uuid.uuid4().hex[:8]+'.private.log'),os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
  with os.fdopen(fd,'w') as f:f.write(p.stdout);f.write(p.stderr)
  raise RuntimeError('SUBPROCESS_FAILED_PRIVATE_DIAGNOSTIC_RETAINED')
 return p.stdout.strip()
def inspect(name):return json.loads(run(['docker','inspect',name]))[0]
def inventory():
 xs=json.loads(run(['docker','inspect']+run(['docker','ps','-q']).split()))
 return [{'name':x['Name'],'id':x['Id'],'image':x['Image'],'startedAt':x['State']['StartedAt'],'limits':{k:x['HostConfig'].get(k) for k in ['NanoCpus','CpuPeriod','CpuQuota','CpusetCpus','Memory','MemorySwap','NetworkMode']}} for x in xs]
common=['docker','run','--user','501:20','--cpus','2','--memory','768m','--ulimit','nofile=4096:4096','--network','container:'+db,
 '--mount','type=bind,src='+str(source)+',dst=/measure,readonly','--mount','type=bind,src='+str(old)+',dst=/fixtures,readonly',
 '--mount','type=bind,src='+str(work)+',dst=/diagnostic-output','--mount','type=bind,src='+str(diagnostic)+',dst=/diagnostics,readonly',
 '--workdir','/measure','--entrypoint','node']
def node(args):return run(common+['--rm',image]+args)
def snap():return json.loads(node(['/fixtures/db-observe.cjs','/fixtures/login-cpu4','snapshot']))
def stage(value,**kwargs):print(json.dumps({'run':runid,'stage':value,**kwargs}),flush=True)
fixture_hash=hashlib.sha256((old/'login-cpu4/fixture.json').read_bytes()).hexdigest()
tooling_sha=run(['git','-C',str(repo),'-c','core.fsmonitor=false','rev-parse','HEAD'])
save(work/'operator.json',{'operatorSha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),'diagnosticCommitSha':tooling_sha,'productSha':'94b3f4127e9e34a51236275013eb861c8b98e12f','frozenPrivateFixtureSha256':fixture_hash,'bcryptCost':12,'sutCpus':8,'generatorCpus':2,'comparison':'Same 8CPU SUT and frozen read-only fixture, UV_THREADPOOL_SIZE=4 versus8, both instrumented; not official campaign','databaseWasStopped':inspect(db)['State']['Status']!='running'})
(root/'login-comparison-location.json').write_text(json.dumps({'run':runid,'work':str(work)})+'\n')
try:
 was_stopped=inspect(db)['State']['Status']!='running'
 if was_stopped:run(['docker','start',db])
 for _ in range(100):
  probe=subprocess.run(['docker','exec',db,'pg_isready','-U','postgres','-d','edutrack_s8_quan_test'],capture_output=True)
  if probe.returncode==0:break
  time.sleep(.2)
 else:raise RuntimeError('TEST_DATABASE_NOT_HEALTHY')
 stage('frozen_fixture_and_cost_controls')
 save(work/'before.json',snap());save(work/'topology-before.json',inventory())
 node(['/diagnostics/bcrypt-cost.cjs','/measure','/fixtures/login-cpu4/fixture.json','/diagnostic-output/bcrypt-cost.json'])
 def sample():
  fd=os.open(work/'docker-stats.jsonl',os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
  with os.fdopen(fd,'w') as f:
   while not stop.is_set():
    at=time.time()
    try:
     lines=run(['docker','stats','--no-stream','--format','{{json .}}'],30).splitlines()
     f.write(json.dumps({'startedAtEpochMs':round(at*1000),'completedAtEpochMs':round(time.time()*1000),'stats':[json.loads(x) for x in lines]})+'\n');f.flush()
    except Exception as e:f.write(json.dumps({'observationError':type(e).__name__})+'\n');f.flush()
    stop.wait(.2)
 sampler=threading.Thread(target=sample);sampler.start()
 monitor='edutrack-login-diagnostic-'+runid+'-dbmon'
 run(common[:2]+['--detach','--name',monitor]+common[2:]+[image,'/fixtures/db-observe.cjs','/fixtures/login-cpu4','monitor']);created.append(monitor)
 for workers in [4,8]:
  name='uv'+str(workers);folder=work/name;folder.mkdir(mode=0o700);sut='edutrack-login-diagnostic-'+runid+'-'+name
  stage('start_isolated_sut',workers=workers)
  cmd=common.copy();cmd[cmd.index('--cpus')+1]='8'
  run(cmd[:2]+['--detach','--name',sut]+cmd[2:]+['--env','UV_THREADPOOL_SIZE='+str(workers),'--env','NFR01_PROFILE_SOURCE_ROOT=/measure','--env','NFR01_PROFILE_OUTPUT=/diagnostic-output/'+name+'/profile.jsonl',image,
   '--require','/diagnostics/login-profile.cjs','tests/sprint8/nfr01/start-local.cjs','/fixtures/login-cpu4/fixture.json','/diagnostic-output/'+name+'/sut.json','/diagnostic-output/'+name+'/pool.jsonl']);created.append(sut)
  for _ in range(200):
   if (folder/'sut.json').exists() and (folder/'sut.json').stat().st_size:break
   time.sleep(.1)
  else:raise RuntimeError('SUT_METADATA_TIMEOUT')
  save(folder/'topology.json',inventory());save(folder/'before.json',snap())
  save(folder/'cgroup.json',{'cpuMax':run(['docker','exec',sut,'cat','/sys/fs/cgroup/cpu.max']),'cpuSetEffective':run(['docker','exec',sut,'cat','/sys/fs/cgroup/cpuset.cpus.effective']),'memoryMax':run(['docker','exec',sut,'cat','/sys/fs/cgroup/memory.max'])})
  stage('measure_500_login',workers=workers)
  p=subprocess.run(common+['--rm','--name',sut+'-generator',image,'/diagnostics/login-wave.cjs','/measure','/fixtures/login-cpu4/fixture.json','/diagnostic-output/'+name+'/sut.json','/diagnostic-output/'+name+'/result','--execute'],capture_output=True,text=True,timeout=180)
  fd=os.open(folder/'generator.private.log',os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
  with os.fdopen(fd,'w') as f:f.write(p.stdout);f.write(p.stderr)
  if p.returncode not in [0,2]:raise RuntimeError('GENERATOR_SETUP_FAILED')
  for _ in range(600):
   points=[json.loads(x) for x in (folder/'profile.jsonl').read_text().splitlines() if x.strip()]
   if points[-1].get('bcryptActive')==0:break
   time.sleep(.2)
  else:raise RuntimeError('BCRYPT_DRAIN_NOT_OBSERVED')
  save(folder/'after.json',snap())
  run(['docker','stop','--time','15',sut]);run(['docker','rm',sut]);created.remove(sut)
  report=json.loads((folder/'result/report.json').read_text());before=json.loads((folder/'before.json').read_text());after=json.loads((folder/'after.json').read_text());end=json.loads((folder/'profile.jsonl').read_text().splitlines()[-1])
  assert before['tables']==after['tables'] and before['grants']==after['grants'] and before['roles']==after['roles']
  assert end['kind']=='PROFILE_END' and end['active']==0 and len(end['calls']['bcrypt'])==500 and len(end['calls']['jwt'])==500
  save(folder/'verified.json',{'workers':workers,'generatorExit':p.returncode,'all16TableHashesUnchanged':True,'grantsAndRolesUnchanged':True,'bcryptCalls':len(end['calls']['bcrypt']),'jwtPairs':len(end['calls']['jwt']),'profileDrained':end['active']==0,'metrics':report['metrics'],'officialAcceptance':False})
  stage('diagnostic_result',workers=workers,metrics=report['metrics'])
 save(work/'after.json',snap());save(work/'topology-after.json',inventory())
 assert hashlib.sha256((old/'login-cpu4/fixture.json').read_bytes()).hexdigest()==fixture_hash
 save(work/'completed.json',{'status':'DIAGNOSTIC_COMPLETED_NOT_NFR_ACCEPTED','fixtureFileUnchanged':True,'productCodeUnchanged':True,'baselineAndTunedRuns':2,'scope':'Both instrumented, same frozen fixture and exact application SHA; accepted historical evidence untouched'})
 stage('completed',work=str(work))
finally:
 stop.set()
 if sampler:sampler.join(35)
 for name in reversed(created):
  try:
   run(['docker','stop','--time','15',name])
   fd=os.open(work/(name+'.private.log'),os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
   with os.fdopen(fd,'w') as f:f.write(run(['docker','logs',name]))
   run(['docker','rm',name])
  except Exception:pass
 if was_stopped:
  try:run(['docker','stop','--time','15',db])
  except Exception:pass
