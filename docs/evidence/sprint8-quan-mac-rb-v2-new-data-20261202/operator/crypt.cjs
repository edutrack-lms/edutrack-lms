const fs=require('fs'),c=require('crypto'),assert=require('assert/strict');
const [action,keyPath,input,output,metaPath]=process.argv.slice(2);
const sha=x=>c.createHash('sha256').update(x).digest('hex');
if(action==='encrypt'){
 const key=c.randomBytes(32),iv=c.randomBytes(12),raw=fs.readFileSync(input),cipher=c.createCipheriv('aes-256-gcm',key,iv);
 const bytes=Buffer.concat([cipher.update(raw),cipher.final()]);
 fs.writeFileSync(keyPath,key,{mode:0o600,flag:'wx'});fs.writeFileSync(output,bytes,{mode:0o600,flag:'wx'});
 fs.writeFileSync(metaPath,JSON.stringify({algorithm:'aes-256-gcm',iv:iv.toString('hex'),authTag:cipher.getAuthTag().toString('hex'),plaintextSha256:sha(raw),ciphertextSha256:sha(bytes),plaintextBytes:raw.length,ciphertextBytes:bytes.length},null,2)+'\n',{mode:0o600,flag:'wx'});
}else{
 assert.equal(action,'decrypt');const meta=JSON.parse(fs.readFileSync(metaPath)),key=fs.readFileSync(keyPath),bytes=fs.readFileSync(input);assert.equal(sha(bytes),meta.ciphertextSha256);
 const decipher=c.createDecipheriv('aes-256-gcm',key,Buffer.from(meta.iv,'hex'));decipher.setAuthTag(Buffer.from(meta.authTag,'hex'));
 const raw=Buffer.concat([decipher.update(bytes),decipher.final()]);assert.equal(sha(raw),meta.plaintextSha256);
 fs.writeFileSync(output,raw,{mode:0o600,flag:'wx'});
}
console.log(action==='encrypt'?'BACKUP_ENCRYPTED':'BACKUP_AUTHENTICATED_AND_DECRYPTED');
