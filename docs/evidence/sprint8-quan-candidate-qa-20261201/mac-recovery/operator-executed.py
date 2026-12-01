import json,subprocess,os,time,hashlib,shutil,secrets,sys
from pathlib import Path
task=Path('/private/tmp/quan-execution-20261201');work=task/'recovery-work';source=task/'candidate-source'
source_config=Path('/private/tmp/edutrack-s8-quan-demo-20261201-94b3f41')
state=json.loads((source_config/'state.json').read_text());source_project=state['project']
assert source_project=='edutrack-s7-ac11-19649783' and state['port']==5173
suffix=secrets.token_hex(4);target_project='edutrack-s7-ac11-'+suffix
app_root=Path('/Users/mac/.local/share/edutrack-lms')
if app_root.exists():assert not app_root.is_symlink() and app_root.stat().st_uid==os.getuid()
app_root.mkdir(parents=True,exist_ok=True,mode=0o700)
backup=app_root/'backups'/('20261201-94b3f41-'+suffix);backup.mkdir(parents=True,mode=0o700)
os.chmod(backup.parent,0o700)
checkpoint=backup/'config';checkpoint.mkdir(mode=0o700)
operation=work/('drill-'+suffix);operation.mkdir(mode=0o700)
private_config=operation/'config';private_config.mkdir(mode=0o700)
timeline=[];phase='preflight';source_front_stopped=False;target_created=False;observer_started=False;success=False
def stage(s):
 global phase
 phase=s;timeline.append({'stage':s,'atEpochMs':round(time.time()*1000)});print(json.dumps({'stage':s}),flush=True)
def save(p,x):
 fd=os.open(p,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
 with os.fdopen(fd,'w') as f:json.dump(x,f,indent=2);f.write('\n')
def run(args,env=None,stdin=None,stdout=None):
 p=subprocess.run(args,env=env,stdin=stdin,stdout=stdout or subprocess.PIPE,stderr=subprocess.PIPE,text=False)
 if p.returncode:
  with open(operation/'last-error-private.log','wb') as f:f.write(p.stdout or b'');f.write(p.stderr or b'')
  os.chmod(operation/'last-error-private.log',0o600)
  raise RuntimeError('Operation failed; details kept private')
 return (p.stdout or b'').decode()
def digest(p):
 h=hashlib.sha256()
 with open(p,'rb') as f:
  for block in iter(lambda:f.read(4*1024*1024),b''):h.update(block)
 return h.hexdigest()
def touch(n):save(operation/n,{'atEpochMs':round(time.time()*1000)})
def await_file(name,timeout=120):
 until=time.monotonic()+timeout
 while time.monotonic()<until:
  if (operation/'failure-public.json').exists():raise RuntimeError('Inspector rejected verification; private evidence retained')
  p=operation/name
  if p.exists() and p.stat().st_size:return json.loads(p.read_text())
  time.sleep(.15)
 raise RuntimeError('Verification timed out')
def compose(*args):return run(compose_args+list(args),env=compose_env)
source_db=source_project+'-database-1';source_front=source_project+'-frontend-1'
target_db=target_project+'-database-1';observer='edutrack-quan-recovery-observer-'+suffix
images={};recovery_start=None;report=None
try:
 stage('freeze_checkpoint')
 assert shutil.disk_usage(backup).free>5*1024**3
 for name in ['database_password','runtime_password','snapshot_password','jwt_access','jwt_refresh','demo_password','compose.env','state.json']:
  p=source_config/name;assert p.is_file() and not p.is_symlink() and not p.stat().st_mode&0o077
  for directory in [checkpoint,private_config]:shutil.copyfile(p,directory/name);os.chmod(directory/name,0o600)
 new_state=dict(state,project=target_project);(private_config/'state.json').write_text(json.dumps(new_state,indent=2)+'\n');os.chmod(private_config/'state.json',0o600)
 for service in ['database','backend','frontend']:
  meta=json.loads(run(['docker','inspect',source_project+'-'+service+'-1']))[0]
  assert meta['State']['Running'] and meta['Config']['Labels']['com.docker.compose.project']==source_project
  images[service]={'containerImageId':meta['Image'],'tag':source_project+'-'+service,'containerId':meta['Id']}
 shutil.copyfile(task/'candidate-source.tar',backup/'source-94b3f41.tar');os.chmod(backup/'source-94b3f41.tar',0o600)
 shutil.copyfile(work/'inventory.cjs',operation/'inventory.cjs');shutil.copyfile(work/'inspector.cjs',operation/'inspector.cjs')
 save(operation/'operation.json',{'sourceContainer':source_db,'targetContainer':target_db})
 run(['docker','run','--detach','--name',observer,'--user',str(os.getuid())+':'+str(os.getgid()),'--network',source_project+'_default','--mount','type=bind,src='+str(operation)+',dst=/run/task','--mount','type=bind,src='+str(backup)+',dst=/run/checkpoint,readonly','--mount','type=bind,src='+str(source/'migrations')+',dst=/app/migrations,readonly','--entrypoint','node',images['backend']['containerImageId'],'/run/task/inspector.cjs']);observer_started=True
 snap=await_file('snapshot-ready.json');snapshot=snap['snapshot'];assert all(c in '0123456789ABCDEFabcdef-' for c in snapshot)
 dump=operation/'database.dump'
 fd=os.open(dump,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
 with os.fdopen(fd,'wb') as f:run(['docker','exec','--user','postgres',source_db,'pg_dump','-U','postgres','--dbname=edutrack_s7_local_test','--format=custom','--create','--snapshot='+snapshot],stdout=f)
 assert dump.read_bytes()[:5]==b'PGDMP'
 roles=run(['docker','exec','--user','postgres',source_db,'pg_dumpall','-U','postgres','--roles-only','--no-role-passwords'])
 assert " PASSWORD '" not in roles.upper()
 (backup/'roles-without-passwords.sql').write_text(roles);os.chmod(backup/'roles-without-passwords.sql',0o600)
 touch('dump.finished')
 run(['node',str(work/'crypt.cjs'),'encrypt',str(backup/'dump.key'),str(dump),str(backup/'database.dump.aesgcm'),str(backup/'encryption.json')])
 # Only image/code data; runtime secrets remain separate private files.
 stage('save_offline_images')
 run(['docker','save','--output',str(backup/'images.tar')]+[v['tag'] for v in images.values()]);os.chmod(backup/'images.tar',0o600)
 manifest={'kind':'MAC_ONLY_CANDIDATE_CHECKPOINT','sourceSha':'94b3f4127e9e34a51236275013eb861c8b98e12f','sourceProject':source_project,'frozenAt':snap['at'],'systemIdentifier':snap['sourceIdentity']['system_identifier'],'images':images,'files':{n:{'sha256':digest(backup/n),'bytes':(backup/n).stat().st_size} for n in ['database.dump.aesgcm','encryption.json','roles-without-passwords.sql','source-94b3f41.tar','images.tar']},'privateConfigCount':8,'retention':'RETAIN_NO_AUTOMATIC_PRUNING','location':'THIS_MAC_ONLY_NO_OFF_DEVICE_COPY','encryptedDump':True,'keyStoredPrivatelyOnSameMac':True,'finalReleaseFrozen':False}
 save(backup/'manifest.json',manifest);save(operation/'backup-public.json',manifest)
 # Exact image IDs are reused, so the drill never downloads or rebuilds images.
 for svc,v in images.items():run(['docker','tag',v['containerImageId'],target_project+'-'+svc])
 compose_env=dict(os.environ,S7_PRIVATE_DIR=str(private_config),S7_HTTP_PORT='5173',S7_LOCAL_UID=str(os.getuid()),S7_LOCAL_GID=str(os.getgid()),S7_ADVANCED_ANALYTICS_ENABLED='true')
 override=operation/'recovery-override.yml';override.write_text('services:\n  database:\n    environment:\n      POSTGRES_DB: postgres\n    healthcheck:\n      test: [CMD-SHELL, "pg_isready -h 127.0.0.1 -U postgres -d postgres"]\n');os.chmod(override,0o600)
 compose_args=['docker','compose','--project-name',target_project,'--env-file',str(private_config/'compose.env'),'--file',str(source/'docker-compose.yml'),'--file',str(override)]
 stage('declare_recovery_start');recovery_start=time.perf_counter();recovery_started_at=round(time.time()*1000)
 # Taking over the same origin keeps restored absolute media URLs correct.
 run(['docker','stop',source_front]);source_front_stopped=True
 stage('authenticate_backup_and_load_images')
 for n,data in manifest['files'].items():assert digest(backup/n)==data['sha256']
 restored_dump=operation/'authenticated-restore.dump';run(['node',str(work/'crypt.cjs'),'decrypt',str(backup/'dump.key'),str(backup/'database.dump.aesgcm'),str(restored_dump),str(backup/'encryption.json')])
 run(['docker','load','--input',str(backup/'images.tar')])
 stage('create_new_target_cluster')
 compose('up','--no-build','--pull','never','--detach','--wait','--wait-timeout','120','database');target_created=True
 run(['docker','network','connect',source_project+'_default',target_db]);touch('target.ready');await_file('roles-ready.json')
 stage('restore_full_database_owner_acl')
 with open(restored_dump,'rb') as f:run(['docker','exec','-i','--user','postgres',target_db,'pg_restore','-U','postgres','--dbname=postgres','--create','--exit-on-error'],stdin=f)
 touch('restore.finished');await_file('restored-verified.json')
 stage('start_recovered_gateway_app')
 # No initializer: validate the restored data/ACL without reseeding or regranting.
 compose('up','--no-deps','--no-build','--pull','never','--detach','--wait','--wait-timeout','120','backend','frontend')
 smoke=(task/'candidate-api-smoke.cjs').read_text().replace("const out='/private/tmp/quan-execution-20261201',source=path.join(out,'candidate-source');", "const out="+json.dumps(str(operation))+",source="+json.dumps(str(source))+";").replace("const privateDir='/private/tmp/edutrack-s8-quan-demo-20261201-94b3f41';","const privateDir="+json.dumps(str(private_config))+";")
 smoke=smoke.replace('CANDIDATE_NODE22_GATEWAY_SMOKE_NOT_BROWSER_NOT_NFR','RESTORED_CANDIDATE_GATEWAY_SMOKE_NOT_BROWSER_NOT_NFR')
 (operation/'gateway-smoke.cjs').write_text(smoke)
 run(['node',str(operation/'gateway-smoke.cjs')]);touch('smoke.finished');final=await_file('final-verified.json')
 elapsed=time.perf_counter()-recovery_start
 report={'status':'MAC_CANDIDATE_RECOVERY_DRILL_PASS','sourceSha':manifest['sourceSha'],'checkpointAlias':backup.name,'sourceProject':source_project,'targetProject':target_project,'distinctClusterSystemIds':json.loads((operation/'roles-ready.json').read_text()),'databaseScope':'Full edutrack_s7_local_test database; owner and ACL preserved; expected two application roles mapped privately, pg-role password hashes omitted.','frozenDatasetVerified':True,'rpoScope':'Exact candidate dataset at exported snapshot; not PITR or zero loss of transactions after freeze.','rtoTargetSeconds':900,'rtoObservedSeconds':elapsed,'rtoWithinTargetThisDrill':elapsed<=900,'recoveryStartedAtEpochMs':recovery_started_at,'recoveryVerifiedAtEpochMs':round(time.time()*1000),'rtoScope':'Same Mac, existing Docker Engine, images loaded from local backup with warm image cache; includes decrypt/checksum, new cluster/roles/restore/catalog/preflight and gateway smoke. Not cold Mac rebuild or loss-of-device recovery.','sourceFrontendRestoredAfterDrill':False,'httpSmoke':json.loads((operation/'candidate-api-smoke.json').read_text()),'verification':final,'backup':manifest,'limitations':['Candidate94b3f412 is not final release freeze.','Backup/key/config are all on this Mac; no USB/off-device copy.','Tú peer and full #50/#51 gates remain open; no fullSprintPASS.','Read smoke does not replace full watch/audit/snapshot mutation acceptance from the DB owner.'],'timeline':timeline,'issue50Complete':False,'issue51Complete':False}
 success=True
except Exception as error:
 report={'status':'MAC_CANDIDATE_RECOVERY_DRILL_FAILED','stage':phase,'error':type(error).__name__,'checkpointAlias':backup.name,'targetProject':target_project,'timeline':timeline,'rtoObservedSeconds':time.perf_counter()-recovery_start if recovery_start else None,'issue50Complete':False,'issue51Complete':False}
finally:
 if target_created:
  try:compose('down')
  except Exception:report['targetStopFailed']=True
 if source_front_stopped:
  try:run(['docker','start',source_front]);report['sourceFrontendRestoredAfterDrill']=True
  except Exception:report['sourceFrontendRestoreFailed']=True
 if observer_started:
  try:
   logs=run(['docker','logs',observer]);(operation/'inspector-private.log').write_text(logs);os.chmod(operation/'inspector-private.log',0o600)
   run(['docker','stop','--time','10',observer]);run(['docker','rm',observer])
  except Exception:report['observerCleanupPending']=True
 if report:
  save(operation/'report.json',report);save(backup/'drill-report.json',report)
  save(task/'recovery-operation-location.json',{'operationDirectory':str(operation),'backupDirectory':str(backup),'status':report['status']})
  print(json.dumps({'status':report['status'],'checkpointAlias':backup.name,'stage':report.get('stage'),'rtoObservedSeconds':report.get('rtoObservedSeconds'),'sourceFrontendRestoredAfterDrill':report.get('sourceFrontendRestoredAfterDrill',False),'issue50Complete':False}),flush=True)
 if not success:sys.exit(1)
