'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../../../..');
const observer = path.join(__dirname, 'login-profile.cjs');

test('Observer preserves password failures, JWT claims/freshness and callback API; emits no credentials', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'edutrack-login-profile-test-'));
  fs.chmodSync(dir, 0o700);
  try {
    const output = path.join(dir, 'profile.jsonl');
    const script = `
      const assert=require('node:assert/strict');
      const {installObserver}=require(process.argv[1]);
      const root=process.argv[2], output=process.argv[3];
      const bcrypt=require(root+'/backend/node_modules/bcrypt');
      const original=bcrypt.compare;
      const {verifyPassword}=require(root+'/backend/services/password.service');
      const observer=installObserver({sourceRoot:root,output});
      (async()=>{
        const password='SyntheticOnly@123', hash=await bcrypt.hash(password,12);
        assert.equal(await verifyPassword(password,hash),true);
        assert.equal(await verifyPassword('wrong-password',hash),false);
        assert.equal(await verifyPassword('a'.repeat(73),hash),false);
        assert.equal(await bcrypt.compare(password,'invalid-hash'),false);
        await assert.rejects(()=>bcrypt.compare(null,hash));
        await new Promise((resolve,reject)=>bcrypt.compare(password,hash,(error,ok)=>{if(error)reject(error);else{assert.equal(ok,true);resolve();}}));
        const {createTokenService}=require(root+'/backend/services/token.service');
        const service=createTokenService({accessSecret:'a'.repeat(64),refreshSecret:'b'.repeat(64)});
        const one=service.issueTokenPair({id:'synthetic-user',role:'student'});
        const two=service.issueTokenPair({id:'synthetic-user',role:'student'});
        assert.notEqual(one.accessToken,two.accessToken);
        assert.equal(service.verifyAccessToken(one.accessToken).sub,'synthetic-user');
        assert.equal(service.verifyAccessToken(two.accessToken).role,'student');
        observer.close();observer.close();assert.equal(bcrypt.compare,original);
      })().catch(()=>{process.exitCode=1;});
    `;
    const child = spawnSync(process.execPath, ['-e', script, observer, root, output], { encoding: 'utf8', timeout: 20000 });
    assert.equal(child.status, 0, child.stderr);
    const text = fs.readFileSync(output, 'utf8'), lines = text.trim().split('\n').map(line => JSON.parse(line));
    const end = lines.at(-1);
    assert.equal(end.kind, 'PROFILE_END'); assert.equal(end.active, 0);
    assert.equal(end.calls.bcrypt.length, 4); assert.equal(end.calls.jwt.length, 2);
    assert.equal(end.calls.bcrypt.filter(x => x.rejected).length, 1);
    assert.ok(!/SyntheticOnly|wrong-password|\$2[aby]\$|eyJ|password_hash|postgres(?:ql)?:\/\//.test(text));
    assert.equal(fs.statSync(output).mode & 0o077, 0);
    const retry = spawnSync(process.execPath, ['-e', 'require(process.argv[1]).installObserver({sourceRoot:process.argv[2],output:process.argv[3]})', observer, root, output], { encoding: 'utf8' });
    assert.notEqual(retry.status, 0); assert.equal(fs.readFileSync(output, 'utf8'), text);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('Observer rejects output inside repository before patching product functions', () => {
  const { installObserver } = require(observer);
  assert.throws(() => installObserver({ sourceRoot: root, output: path.join(root, 'profile-must-not-exist.jsonl') }), /PRIVATE_OUTSIDE_REPO/);
  assert.equal(fs.existsSync(path.join(root, 'profile-must-not-exist.jsonl')), false);
});
