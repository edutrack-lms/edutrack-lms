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

workscope='UV8_UNINSTRUMENTED_CONFIRMATION_NOT_PAIRED_NFR_CAMPAIGN'
save(work/'operator.json',{'operatorSha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),'scope':workscope,'productSha':'94b3f4127e9e34a51236275013eb861c8b98e12f','toolingSha':run(['git','-C',str(repo),'rev-parse','HEAD']),'bcryptCost':12,'sutCpus':8,'uvThreadpoolSize':8,'instrumentation':'Canonical pool sampling only; no bcrypt/SQL/JWT preload, extra DB monitor or docker-stats sampler'})
(root/'login-confirmation-location.json').write_text(json.dumps({'run':runid,'work':str(work)})+'\n')
try:
 was_stopped=inspect(db)['State']['Status']!='running'
 if was_stopped:run(['docker','start',db])
 for _ in range(100):
  probe=subprocess.run(['docker','exec',db,'pg_isready','-U','postgres','-d','edutrack_s8_quan_test'],capture_output=True)
  if probe.returncode==0:break
  time.sleep(.2)
 else:raise RuntimeError('TEST_DATABASE_NOT_READY')
 save(work/'before.json',snap());save(work/'topology-before.json',inventory())
 sut='edutrack-login-confirm-'+runid;cmd=common.copy();cmd[cmd.index('--cpus')+1]='8'
 run(cmd[:2]+['--detach','--name',sut]+cmd[2:]+['--env','UV_THREADPOOL_SIZE=8',image,'tests/sprint8/nfr01/start-local.cjs','/fixtures/login-cpu4/fixture.json','/diagnostic-output/sut.json','/diagnostic-output/pool.jsonl']);created.append(sut)
 for _ in range(200):
  if (work/'sut.json').exists() and (work/'sut.json').stat().st_size:break
  time.sleep(.1)
 else:raise RuntimeError('SUT_START_FAILED')
 stage('measure_500_login_without_preload',workers=8)
 p=subprocess.run(common+['--rm','--name',sut+'-generator',image,'/diagnostics/login-wave.cjs','/measure','/fixtures/login-cpu4/fixture.json','/diagnostic-output/sut.json','/diagnostic-output/result','--execute'],capture_output=True,text=True,timeout=180)
 fd=os.open(work/'generator.private.log',os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
 with os.fdopen(fd,'w') as f:f.write(p.stdout);f.write(p.stderr)
 if p.returncode not in [0,2]:raise RuntimeError('GENERATOR_SETUP_FAILED')
 last=None;quiet=0
 for _ in range(120):
  ticks=int(run(['docker','exec',sut,'node','-e','const s=require("fs").readFileSync("/proc/1/stat","utf8");const x=s.slice(s.lastIndexOf(")")+2).trim().split(/\\s+/);console.log(Number(x[11])+Number(x[12]));']))
  quiet=quiet+1 if last is not None and ticks-last<=3 else 0;last=ticks
  if quiet>=3:break
  time.sleep(1)
 else:raise RuntimeError('DRAIN_NOT_OBSERVED')
 save(work/'after.json',snap());save(work/'topology-after.json',inventory())
 before=json.loads((work/'before.json').read_text());after=json.loads((work/'after.json').read_text());report=json.loads((work/'result/report.json').read_text())
 assert before['tables']==after['tables'] and before['grants']==after['grants'] and before['roles']==after['roles']
 save(work/'verified.json',{'scope':workscope,'all16TableHashesUnchanged':True,'grantsAndRolesUnchanged':True,'metrics':report['metrics'],'officialAcceptance':False,'generatorExit':p.returncode,'sameFrozenFixtureSha256':hashlib.sha256((old/'login-cpu4/fixture.json').read_bytes()).hexdigest()})
 stage('completed_uninstrumented_confirmation',metrics=report['metrics'],work=str(work))
finally:
 for name in reversed(created):
  try:run(['docker','stop','--time','15',name]);run(['docker','rm',name])
  except Exception:pass
 if was_stopped:
  try:run(['docker','stop','--time','15',db])
  except Exception:pass
