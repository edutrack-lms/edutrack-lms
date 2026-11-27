'use strict';
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {hash}=require('./plan.cjs');
const root=path.resolve(__dirname,'../../..');
function source(){
 const git=(...a)=>execFileSync('git',['-c','core.fsmonitor=false',...a],{cwd:root,encoding:'utf8'}).trim();
 const paths=git('ls-files','backend','migrations').split('\n').filter(p=>p.endsWith('.js')&&!p.includes('/tests/')||/^backend\/package(-lock)?\.json$/.test(p)||p.endsWith('.sql'));
 const runtime=paths.map(p=>({path:p,sha256:hash(fs.readFileSync(path.join(root,p)))}));
 const tooling=fs.readdirSync(__dirname).filter(n=>n.endsWith('.cjs')).sort().map(n=>({path:'tests/sprint8/nfr01/'+n,sha256:hash(fs.readFileSync(path.join(__dirname,n)))}));
 return {checkoutSha:git('rev-parse','HEAD'),runtimeSha256:hash(runtime),runtimeFiles:runtime,toolingSha256:hash(tooling),toolingFiles:tooling,
  runtimeDirty:!!git('status','--porcelain','--untracked-files=all','--','backend','migrations'),trackedDocsDirty:!!git('diff','--name-only','--','docs'),toolingUncommitted:!!git('status','--porcelain','--','tests/sprint8/nfr01')};
}
function privatePath(p,{existing=false}={}){
 if(!p||!path.isAbsolute(p))throw new Error('NFR01_ABSOLUTE_PRIVATE_PATH');
 const abs=path.resolve(p),parent=fs.realpathSync(path.dirname(abs));
 if(parent===root||parent.startsWith(root+path.sep))throw new Error('NFR01_PRIVATE_OUTSIDE_REPO');
 if(fs.existsSync(abs)&&(fs.lstatSync(abs).isSymbolicLink()||fs.statSync(abs).mode&0o077))throw new Error('NFR01_PRIVATE_MODE');
 if(existing&&!fs.existsSync(abs))throw new Error('NFR01_PRIVATE_MISSING');
 return abs;
}
module.exports={source,root,privatePath};
