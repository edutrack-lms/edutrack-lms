"""Correct only the newly prepared test target to canonical Compose bridge.

Docker Desktop did not publish the media port on an internal-only network.
Retains the initial stopped media container and every DB volume/evidence file.
"""
from pathlib import Path
import json,os,subprocess
folder=Path(__file__).resolve().parent
loc=json.loads((folder/'release-target-location.private.json').read_text());target=Path(loc['target'])
project=loc['project'];network=loc['network'];db=loc['dbContainer'];media=loc['mediaContainer']
assert project=='edutrack-release-mac-20261202' and network==project+'_default'
def run(*args):
    result=subprocess.run(['docker',*map(str,args)],capture_output=True,text=True,timeout=180)
    if result.returncode:
        path=target/'private-network-adjustment-error.log';path.write_text(result.stdout+result.stderr);os.chmod(path,0o600)
        raise RuntimeError('NEW_TARGET_NETWORK_ADJUSTMENT_FAILED_PRIVATE_LOG')
    return result.stdout
def save(name,value):
    p=target/name
    with p.open('x') as f:os.chmod(p,0o600);json.dump(value,f,indent=2);f.write('\n')
meta=json.loads(run('network','inspect',network))[0]
assert meta['Internal'] is True and meta['Labels']['com.docker.compose.project']==project
assert {x['Name'] for x in meta['Containers'].values()}=={db,media}
before=json.loads(run('inspect','--format','{{json .NetworkSettings.Ports}}',media))
assert before=={'8080/tcp':[]}
save('network-initial-failure.json',{'networkInternal':True,'mediaActualPorts':before,
 'declaredPortBindings':json.loads(run('inspect','--format','{{json .HostConfig.PortBindings}}',media)),
 'insideContainerGetStatus':200,'hostGet':'CONNECTION_REFUSED','sourceApp5173Touched':False})
compose=json.loads((target/'docker-compose.database.json').read_text())
run('stop','--time','10',media);run('rename',media,media+'-attempt1-internal')
run('network','disconnect',network,media+'-attempt1-internal')
run('stop','--time','10',db);run('rm',db)
run('network','rm',network)
compose['networks']['default']['internal']=False
(target/'docker-compose.database.json').write_text(json.dumps(compose,indent=2)+'\n');os.chmod(target/'docker-compose.database.json',0o600)
run('compose','-p',project,'-f',target/'docker-compose.database.json','up','--no-build','--detach','--wait','database')
run('run','--detach','--pull=never','--name',media,'--label','edutrack.purpose=release-media',
    '--network',network,'--read-only','--user','101:101','--cap-drop=ALL','--security-opt=no-new-privileges',
    '--memory','64m','--cpus','0.25','--tmpfs','/tmp:rw,noexec,nosuid,nodev,size=16m,mode=1777',
    '--publish','127.0.0.1:5180:8080','--mount','type=bind,src='+str(target/'media-nginx.conf')+',dst=/etc/nginx/nginx.conf,readonly',
    '--mount','type=bind,src='+str(target/'media/edutrack-hoc-chu-dong-120s.mp4')+',dst=/srv/edutrack-hoc-chu-dong-120s.mp4,readonly',
    '--entrypoint','nginx','sha256:11aa27e728a13ce9af9cd1803d0ef63341db69ece6fd792b2cd911b33e42458f','-g','daemon off;')
after=json.loads(run('inspect','--format','{{json .NetworkSettings.Ports}}',media))
assert after=={'8080/tcp':[{'HostIp':'127.0.0.1','HostPort':'5180'}]}
receipt={'status':'NEW_TARGET_BRIDGE_PORT_PUBLISH_FIXED','scope':'Only new release-preparation resources',
 'networkInternalBefore':True,'networkInternalAfter':False,'mediaPublished':after,
 'databaseVolumeRetained':project+'-data','initialMediaContainerRetainedStopped':media+'-attempt1-internal',
 'databasePortPublished':False,'sourcePrecheck5173Touched':False,'gate50Approved':False}
save('network-adjustment.json',receipt)
Path('/Users/mac/edutrack-lms/outputs/quan-20261202-release-acceptance/network-adjustment.json').write_text(json.dumps(receipt,indent=2)+'\n')
print(json.dumps(receipt))
