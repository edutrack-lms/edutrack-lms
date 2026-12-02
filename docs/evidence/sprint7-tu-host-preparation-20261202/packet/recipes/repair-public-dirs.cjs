'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const APP = '49013ec4c7a17a85c030f6bd6998a26a2b4297cd';
const hash = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
function requireValue(ok, code) { if (!ok) throw new Error(code); }
function verifiedFiles(root, manifest) {
  requireValue(manifest.applicationSha === APP, 'APPLICATION_PIN_REQUIRED');
  requireValue(path.resolve(root) === fs.realpathSync(root) && fs.lstatSync(root).isDirectory(), 'REAL_SOURCE_DIRECTORY_REQUIRED');
  const names = Object.keys(manifest.applicationFiles);
  requireValue(names.length > 0 && names.length <= 1000, 'BOUNDED_PUBLIC_MANIFEST_REQUIRED');
  return names.map(name => {
    requireValue(/^(backend|migrations)\/[a-zA-Z0-9_./-]+$/.test(name) && !name.split('/').includes('..'), 'PUBLIC_FILE_PATH_REQUIRED');
    const file = path.join(root, name);
    requireValue(fs.realpathSync(file) === file && fs.lstatSync(file).isFile(), 'REGULAR_PUBLIC_FILE_REQUIRED');
    requireValue(hash(file) === manifest.applicationFiles[name], 'PUBLIC_SOURCE_HASH_MISMATCH:' + name);
    return file;
  });
}
function repair(root, manifest) {
  const files = verifiedFiles(root, manifest); // Root verifies bytes BEFORE changing a mode.
  const dirs = new Set([root]);
  for (const file of files) {
    let dir = path.dirname(file);
    while (dir !== root) {
      requireValue(dir.startsWith(root + path.sep) && fs.realpathSync(dir) === dir && fs.lstatSync(dir).isDirectory(), 'REAL_PUBLIC_DIRECTORY_REQUIRED');
      dirs.add(dir); dir = path.dirname(dir);
    }
  }
  const changed = [];
  for (const dir of dirs) {
    const before = fs.statSync(dir).mode & 0o777;
    if (before !== 0o755) { fs.chmodSync(dir, 0o755); changed.push({directory: dir, before, after: 0o755}); }
  }
  verifiedFiles(root, manifest); // File bytes remain identical.
  return {publicFileCount:files.length, changed};
}
function verify(root, manifest, helperPath, runtime = true) {
  const files = verifiedFiles(root, manifest);
  requireValue(hash(helperPath) === manifest.helperSha256, 'ACTUAL_HELPER_HASH_MISMATCH');
  fs.accessSync(helperPath, fs.constants.R_OK | fs.constants.X_OK);
  if (runtime) {
    requireValue(process.getuid() === 1000 && process.getgid() === 1000, 'NONROOT_RUNTIME_CONTROL_REQUIRED');
    require(path.join(root,'backend/config/load-env.js'));
    require.resolve(path.join(root,'backend/config/db.js'));
    require(path.join(root,'backend/node_modules/bcrypt'));
    require(path.join(root,'backend/node_modules/pg'));
  }
  return {publicFileCount:files.length,helperHashMatched:true,uid:process.getuid(),gid:process.getgid(),runtimeControl:runtime};
}
if (require.main === module) {
  const [mode, manifestPath, root, helperPath] = process.argv.slice(2);
  requireValue(['repair','verify'].includes(mode) && root && manifestPath, 'EXPLICIT_PUBLIC_REPAIR_OR_VERIFY_REQUIRED');
  const manifest = JSON.parse(fs.readFileSync(manifestPath,'utf8'));
  console.log(JSON.stringify(mode === 'repair' ? repair(root,manifest) : verify(root,manifest,helperPath)));
}
module.exports = {repair, verify};
