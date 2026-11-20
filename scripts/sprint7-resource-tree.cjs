'use strict';
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const evidence=require('./lib/sprint7-load-evidence.cjs');
const resource=require('./lib/sprint7-resource-tree.cjs');
async function main(args=process.argv.slice(2)) {
    if(args.length!==2) throw new Error('CONFIG_AND_NEW_OUTPUT_REQUIRED');
    const input=evidence.readPrivateJsonSource(args[0]);
    resource.validate(input.value);
    const fd=evidence.reservePrivate(args[1]);
    try {
        const report=await resource.collect(input.value);
        let checkout=null;
        try{checkout={head:execFileSync('git',['rev-parse','HEAD'],{cwd:evidence.ROOT,encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:1000}).trim(),
            dirty:execFileSync('git',['status','--porcelain'],{cwd:evidence.ROOT,encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:1000}).trim().length>0};}catch{}
        report.source={configSha256:input.sha256,cliSha256:evidence.sha256(fs.readFileSync(__filename)),
            helperSha256:evidence.sha256(fs.readFileSync(require.resolve('./lib/sprint7-resource-tree.cjs'))),
            privateIoHelperSha256:evidence.sha256(fs.readFileSync(require.resolve('./lib/sprint7-load-evidence.cjs'))),checkout,node:process.version};
        fs.writeFileSync(fd,JSON.stringify(report,null,2)+'\n');
        console.log(JSON.stringify({status:report.status,samples:report.samples.length,omissions:report.omissions,fullLoadResult:false}));
    }catch{
        fs.writeFileSync(fd,JSON.stringify({status:'RESOURCE_COLLECTION_FAILED',fullLoadResult:false})+'\n');
        throw new Error('RESOURCE_COLLECTION_FAILED');
    }finally{fs.closeSync(fd);}
}
if(require.main===module)main().catch(()=>{console.error('RESOURCE_EVIDENCE_FAILED; private config/new output required; no driver details printed.');process.exitCode=1;});
module.exports={main};
