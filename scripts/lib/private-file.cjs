'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const REPO=path.resolve(__dirname,'../..');
// Resolve links before enforcing the boundary; never read a credential in Git.
function privateFile(file, root=REPO){
 assert.ok(typeof file==='string' && path.isAbsolute(file),'PRIVATE_ABSOLUTE_PATH_REQUIRED');
 const real=fs.realpathSync(file),relative=path.relative(fs.realpathSync(root),real);
 assert.ok(relative.startsWith('..'+path.sep) || path.isAbsolute(relative),'PRIVATE_OUTSIDE_REPOSITORY_REQUIRED');
 const stat=fs.statSync(real);assert.ok(stat.isFile(),'PRIVATE_REGULAR_FILE_REQUIRED');
 assert.equal(stat.mode & 0o077,0,'PRIVATE_MODE_0600_REQUIRED');return real;
}
module.exports={privateFile};
