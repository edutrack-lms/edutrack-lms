const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {privateFile}=require('./mac-target.cjs');
test('private inputs reject relative paths, repository paths, and symlink escapes into the repository',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mac-target-guard-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const repo=path.join(dir,'repo');fs.mkdirSync(repo);const inRepo=path.join(repo,'secret');fs.writeFileSync(inRepo,'fake',{mode:0o600});
 assert.throws(()=>privateFile('relative',repo),/PRIVATE_ABSOLUTE/);assert.throws(()=>privateFile(inRepo,repo),/PRIVATE_OUTSIDE/);
 const link=path.join(dir,'outside-link');fs.symlinkSync(inRepo,link);assert.throws(()=>privateFile(link,repo),/PRIVATE_OUTSIDE/);
 const out=path.join(dir,'private');fs.writeFileSync(out,'fake',{mode:0o600});assert.equal(privateFile(out,repo),fs.realpathSync(out));
 fs.chmodSync(out,0o644);assert.throws(()=>privateFile(out,repo),/PRIVATE_MODE/);
});
