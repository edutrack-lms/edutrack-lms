"""Compare private env maps without reporting their values or hashes.

The executed recovery operator supplies NODE_ENV=production and PORT=3000;
the canonical release Compose supplies the same two overrides.
"""
from pathlib import Path
import argparse,json,subprocess

def read_env(file):
    p=Path(file)
    if p.is_symlink() or p.resolve()!=p or not p.is_absolute() or p.stat().st_mode&0o077:
        raise ValueError('CANONICAL_PRIVATE_ENV_REQUIRED')
    result={}
    for line in p.read_text().splitlines():
        if not line or line.startswith('#'):continue
        key,value=line.split('=',1)
        if key in result:raise ValueError('DUPLICATE_ENV_KEY_REFUSED')
        result[key]=value
    return result

def main():
    p=argparse.ArgumentParser();p.add_argument('--target-env',required=True);p.add_argument('--kit-env',required=True);p.add_argument('--recovery-backend',required=True)
    args=p.parse_args()
    target,kit=read_env(args.target_env),read_env(args.kit_env)
    overrides={'NODE_ENV':'production','PORT':'3000'}
    assert {**target,**overrides}=={**kit,**overrides},'EFFECTIVE_CONFIGURATION_DIFFERS'
    fmt='{{range .Config.Env}}{{if or (eq (index (split . "=") 0) "NODE_ENV") (eq (index (split . "=") 0) "PORT")}}{{println .}}{{end}}{{end}}'
    actual=subprocess.check_output(['docker','inspect','--format',fmt,args.recovery_backend],text=True,timeout=10)
    observed=dict(line.split('=',1) for line in actual.splitlines() if line)
    assert observed==overrides,'ACTUAL_RECOVERY_OVERRIDES_DIFFER'
    print(json.dumps({'status':'PASS','allEffectiveKeyValuesEqual':True,'actualRecoveryNodeEnv':'production','actualRecoveryPort':3000,
                     'privateValuesOrConfigHashesExported':False,'newRecoveryRun':False}))
if __name__=='__main__':main()
