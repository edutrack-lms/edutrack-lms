'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const REPO_ROOT = path.resolve(__dirname, '../../..');
const BUILD_SCRIPT = path.join(REPO_ROOT, 'scripts/release/build-manifest.cjs');
const COMMON_LIB = path.join(REPO_ROOT, 'scripts/release/lib/release-common.cjs');
const { resolvePlatformBaseDigest, buildOneService } = require(BUILD_SCRIPT);
const { makeOciFixture, dockerInspect } = require('./oci-fixture.cjs');

const {
  sha256File,
  inspectOciArchiveIdentity,
  redactSecrets,
  formatCliError,
  evaluateDeployability,
  resolveMainRef,
  collectApplicationBinding,
  createInitialState,
  recordDeploySuccess,
  recordDeployFailure,
  selectRollbackPlan,
  recordRollbackSuccess,
  recordRollbackFailure,
} = require(COMMON_LIB);

function mainHeadSha() {
  const resolved = resolveMainRef(REPO_ROOT);
  assert.ok(resolved && resolved.sha, 'Expected resolveMainRef to find main or origin/main');
  return resolved.sha;
}

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('build-manifest negative guards reject invalid SHA, inside-repo output, non-empty output, unimplemented registry, and unpinned release mode', () => {
  const mainSha = mainHeadSha();
  const baseTemp = makeTempDir('edutrack-s8-guards-');
  try {
    const badSha = spawnSync(process.execPath, [
      BUILD_SCRIPT, '--sha', 'deadbeef', '--output', path.join(baseTemp, 'out1'),
      '--platform', 'linux/arm64', '--distribution', 'oci-archive',
    ], { encoding: 'utf8' });
    assert.notEqual(badSha.status, 0);
    assert.match(badSha.stderr, /MANIFEST_INVALID_SHA/);

    const insideRepo = spawnSync(process.execPath, [
      BUILD_SCRIPT, '--sha', mainSha, '--output', path.join(REPO_ROOT, 'scripts/release/tmp-out'),
      '--platform', 'linux/arm64', '--distribution', 'oci-archive',
    ], { encoding: 'utf8' });
    assert.notEqual(insideRepo.status, 0);
    assert.match(insideRepo.stderr, /MANIFEST_OUTSIDE_REPOSITORY_REQUIRED/);

    const nonEmptyDir = path.join(baseTemp, 'nonempty');
    fs.mkdirSync(nonEmptyDir);
    fs.writeFileSync(path.join(nonEmptyDir, 'existing.txt'), 'keep');
    const nonEmptyRun = spawnSync(process.execPath, [
      BUILD_SCRIPT, '--sha', mainSha, '--output', nonEmptyDir,
      '--platform', 'linux/arm64', '--distribution', 'oci-archive',
    ], { encoding: 'utf8' });
    assert.notEqual(nonEmptyRun.status, 0);
    assert.match(nonEmptyRun.stderr, /MANIFEST_OUTPUT_NONEMPTY_REFUSED/);

    const registryBlocked = spawnSync(process.execPath, [
      BUILD_SCRIPT, '--sha', mainSha, '--output', path.join(baseTemp, 'out-reg'),
      '--platform', 'linux/arm64', '--distribution', 'registry', '--registry', 'ghcr.io/org',
    ], { encoding: 'utf8' });
    assert.notEqual(registryBlocked.status, 0);
    assert.match(registryBlocked.stderr, /MANIFEST_REGISTRY_NOT_IMPLEMENTED/);

    const unpinnedRelease = spawnSync(process.execPath, [
      BUILD_SCRIPT, '--sha', mainSha, '--output', path.join(baseTemp, 'out-rel'),
      '--platform', 'linux/arm64', '--distribution', 'oci-archive', '--mode', 'release',
    ], { encoding: 'utf8' });
    assert.notEqual(unpinnedRelease.status, 0);
    assert.match(unpinnedRelease.stderr, /MANIFEST_BASE_IMAGE_DIGEST_REQUIRED/);

    const badPlatform = spawnSync(process.execPath, [
      BUILD_SCRIPT, '--sha', mainSha, '--output', path.join(baseTemp, 'out-plat'),
      '--platform', 'windows/amd64', '--distribution', 'oci-archive',
    ], { encoding: 'utf8' });
    assert.notEqual(badPlatform.status, 0);
    assert.match(badPlatform.stderr, /MANIFEST_UNSUPPORTED_PLATFORM/);
  } finally {
    fs.rmSync(baseTemp, { recursive: true, force: true });
  }
});

test('evaluateDeployability enforces mode, imagesBuilt, onMain, clean tooling, CI binding, tar checksums, and pinned base images', () => {
  const fullSha = 'a'.repeat(40);
  const fullDigest = `sha256:${'b'.repeat(64)}`;
  const validBase = {
    mode: 'release',
    imagesBuilt: true,
    distribution: 'oci-archive',
    application: { releaseSha: fullSha, onMain: true },
    pipelineTooling: { toolingCommitSha: fullSha, toolingDirty: false },
    ciBinding: { runId: '46115564169', attempt: '1', jobId: '140888496716', mergeRefSha: fullSha },
    services: {
      backend: {
        imageId: fullDigest,
        tarArchive: { file: 'be.tar', bytes: 1024, sha256: 'c'.repeat(64) },
        baseImage: {
          requested: `node@${fullDigest}`,
          pinnedByDigest: true,
          platformVerified: true,
          resolvedDigest: fullDigest,
        },
      },
      frontend: {
        imageId: fullDigest,
        tarArchive: { file: 'fe.tar', bytes: 1024, sha256: 'd'.repeat(64) },
        baseImage: {
          requested: `nginx@${fullDigest}`,
          pinnedByDigest: true,
          platformVerified: true,
          resolvedDigest: fullDigest,
        },
      },
    },
  };

  assert.deepEqual(evaluateDeployability(validBase), { deployable: true, blockingReasons: [] });

  const dirty = evaluateDeployability({ ...validBase, pipelineTooling: { toolingDirty: true } });
  assert.equal(dirty.deployable, false);
  assert.ok(dirty.blockingReasons.includes('TOOLING_DIRTY'));

  const nonMain = evaluateDeployability({ ...validBase, application: { onMain: false } });
  assert.equal(nonMain.deployable, false);
  assert.ok(nonMain.blockingReasons.includes('COMMIT_NOT_ON_MAIN'));

  for (const badCi of [
    { runId: '1', attempt: null, jobId: null, mergeRefSha: null },
    { runId: 'abc', attempt: '1', jobId: '2', mergeRefSha: fullSha },
    { runId: '1', attempt: '0', jobId: '2', mergeRefSha: fullSha },
    { runId: '1', attempt: '-1', jobId: '2', mergeRefSha: fullSha },
    { runId: '1', attempt: '1', jobId: 'job-string', mergeRefSha: fullSha },
  ]) {
    const res = evaluateDeployability({ ...validBase, ciBinding: badCi });
    assert.equal(res.deployable, false);
    assert.ok(res.blockingReasons.includes('CI_BINDING_INCOMPLETE'));
  }

  const unverifiedPlatform = evaluateDeployability({
    ...validBase,
    services: {
      ...validBase.services,
      backend: {
        ...validBase.services.backend,
        baseImage: {
          requested: `node@${fullDigest}`,
          pinnedByDigest: true,
          platformVerified: false,
          resolvedDigest: fullDigest,
        },
      },
    },
  });
  assert.equal(unverifiedPlatform.deployable, false);
  assert.ok(unverifiedPlatform.blockingReasons.includes('BASE_IMAGE_PLATFORM_UNVERIFIED_BACKEND'));

  const verifOnly = evaluateDeployability({ ...validBase, mode: 'verification' });
  assert.equal(verifOnly.deployable, false);
  assert.ok(verifOnly.blockingReasons.includes('NON_RELEASE_MODE'));

  const unpinned = evaluateDeployability({
    ...validBase,
    services: {
      ...validBase.services,
      backend: { ...validBase.services.backend, baseImage: { requested: 'node:22-bookworm-slim', pinnedByDigest: false, platformVerified: false, resolvedDigest: null } },
    },
  });
  assert.equal(unpinned.deployable, false);
  assert.ok(unpinned.blockingReasons.includes('BASE_IMAGE_NOT_PINNED_BACKEND'));
  assert.ok(unpinned.blockingReasons.includes('BASE_IMAGE_PLATFORM_UNVERIFIED_BACKEND'));
  assert.ok(unpinned.blockingReasons.includes('MISSING_BASE_IMAGE_DIGEST_BACKEND'));
});

test('resolvePlatformBaseDigest fails closed on inspect error or missing platform and verifies matching multi-arch index entry', () => {
  const indexDigest = `sha256:${'a'.repeat(64)}`;
  const armDigest = `sha256:${'b'.repeat(64)}`;
  const amdDigest = `sha256:${'c'.repeat(64)}`;
  const pinnedRef = `node:22-bookworm-slim@${indexDigest}`;

  const inspectFailed = resolvePlatformBaseDigest(pinnedRef, 'linux/arm64', () => ({
    status: 1,
    stdout: '',
    stderr: 'network error',
  }));
  assert.equal(inspectFailed.pinnedByDigest, true);
  assert.equal(inspectFailed.platformVerified, false);
  assert.equal(inspectFailed.resolvedDigest, null);
  assert.equal(inspectFailed.inspectReason, 'INSPECT_FAILED');

  const missingArch = resolvePlatformBaseDigest(pinnedRef, 'linux/arm64', () => ({
    status: 0,
    stdout: JSON.stringify({
      manifests: [{ digest: amdDigest, platform: { os: 'linux', architecture: 'amd64' } }],
    }),
  }));
  assert.equal(missingArch.platformVerified, false);
  assert.equal(missingArch.resolvedDigest, null);
  assert.equal(missingArch.inspectReason, 'PLATFORM_NOT_FOUND_IN_INDEX');

  const verifiedArm = resolvePlatformBaseDigest(pinnedRef, 'linux/arm64', () => ({
    status: 0,
    stdout: JSON.stringify({
      manifests: [
        { digest: amdDigest, platform: { os: 'linux', architecture: 'amd64' } },
        { digest: armDigest, platform: { os: 'linux', architecture: 'arm64' } },
      ],
    }),
  }));
  assert.equal(verifiedArm.platformVerified, true);
  assert.equal(verifiedArm.resolvedDigest, armDigest);
  assert.equal(verifiedArm.requestedDigest, indexDigest);
});

test('build-manifest verification metadata output keeps deployable=false and separates app/tooling/artifact/baseImage fields', () => {
  const mainSha = mainHeadSha();
  const tempRoot = makeTempDir('edutrack-s8-manifest-');
  const outDir = path.join(tempRoot, 'bundle');
  try {
    const res = spawnSync(process.execPath, [
      BUILD_SCRIPT,
      '--sha', mainSha,
      '--output', outDir,
      '--platform', 'linux/arm64',
      '--distribution', 'oci-archive',
      '--ci-run-id', '46115564169',
      '--ci-attempt', '1',
    ], { encoding: 'utf8' });
    assert.equal(res.status, 0, res.stderr);

    const manifestPath = path.join(outDir, 'release-manifest.json');
    const checksumPath = path.join(outDir, 'release-manifest.sha256');
    const actualSha = sha256File(manifestPath);
    const recordedSha = fs.readFileSync(checksumPath, 'utf8').trim().split(/\s+/)[0];
    assert.equal(actualSha, recordedSha);

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    assert.equal(manifest.buildMode, 'verification');
    assert.equal(manifest.imagesBuilt, false);
    assert.equal(manifest.deployable, false);
    assert.ok(manifest.deployabilityReasons.includes('NON_RELEASE_MODE'));
    assert.ok(manifest.deployabilityReasons.includes('IMAGES_NOT_BUILT'));
    assert.equal(manifest.targetPlatform, 'linux/arm64');
    assert.equal(manifest.application.releaseSha, mainSha);
    assert.equal(manifest.application.onMain, true);
    assert.ok(manifest.application.trees.backend);
    assert.ok(manifest.application.lockfiles['backend/package-lock.json'].sha256);
    assert.ok(manifest.pipelineTooling.toolingCommitSha);
    assert.ok(manifest.pipelineTooling.files['deploy/release/backend.Dockerfile']);

    for (const svc of ['backend', 'frontend']) {
      assert.ok(Object.hasOwn(manifest.services[svc], 'imageId'));
      assert.ok(Object.hasOwn(manifest.services[svc], 'registryDigest'));
      assert.ok(Object.hasOwn(manifest.services[svc], 'tarArchive'));
      assert.equal(manifest.services[svc].baseImage.pinnedByDigest, false);
      assert.equal(manifest.services[svc].baseImage.resolvedDigest, null);
    }
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('release Dockerfiles and nginx.conf enforce base image ARGs, prebuild test in build stage, and dynamic DNS proxy for /api/ and /health', () => {
  const beDockerfile = fs.readFileSync(path.join(REPO_ROOT, 'deploy/release/backend.Dockerfile'), 'utf8');
  assert.match(beDockerfile, /^ARG NODE_BASE_IMAGE=/m);
  assert.match(beDockerfile, /^ARG RELEASE_ARTIFACT_LABEL=release/m);
  assert.match(beDockerfile, /FROM \$\{NODE_BASE_IMAGE\}/);
  assert.match(beDockerfile, /CMD \["node", "backend\/index\.js"\]/);
  assert.match(beDockerfile, /ENV NODE_ENV=production/);
  assert.doesNotMatch(beDockerfile, /scripts\/local|seed-sprint5-demo/);

  const feDockerfile = fs.readFileSync(path.join(REPO_ROOT, 'deploy/release/frontend.Dockerfile'), 'utf8');
  assert.match(feDockerfile, /^ARG NODE_BASE_IMAGE=/m);
  assert.match(feDockerfile, /^ARG NGINX_BASE_IMAGE=/m);
  assert.match(feDockerfile, /^ARG RELEASE_ARTIFACT_LABEL=release/m);

  const releaseCompose = fs.readFileSync(path.join(REPO_ROOT, 'deploy/release/docker-compose.release.yml'), 'utf8');
  assert.doesNotMatch(releaseCompose, /RELEASE_PG_PASSWORD|POSTGRES_PASSWORD|\bdatabase:/);

  const ciDbCompose = fs.readFileSync(path.join(REPO_ROOT, 'deploy/release/docker-compose.ci-db.yml'), 'utf8');
  assert.match(ciDbCompose, /\bdatabase:/);
  assert.match(ciDbCompose, /RELEASE_PG_PASSWORD/);
  assert.match(feDockerfile, /FROM \$\{NODE_BASE_IMAGE\} AS build/);
  assert.match(feDockerfile, /FROM \$\{NGINX_BASE_IMAGE\}/);
  assert.match(feDockerfile, /COPY frontend\/ \.\//);
  assert.match(feDockerfile, /RUN npm run build/);
  assert.match(feDockerfile, /COPY --from=build \/app\/frontend\/dist\/ \/usr\/share\/nginx\/html\//);
  assert.doesNotMatch(feDockerfile, /lesson-120s\.mp4|\/fixtures\//);

  const nginxConf = fs.readFileSync(path.join(REPO_ROOT, 'deploy/release/nginx.conf'), 'utf8');
  assert.match(nginxConf, /location\s+\^~\s+\/fixtures\/\s*\{\s*return 404;\s*\}/);
  assert.doesNotMatch(nginxConf, /alias|lesson-120s\.mp4/);
  assert.match(nginxConf, /resolver 127\.0\.0\.11 valid=5s ipv6=off;/);
  assert.match(nginxConf, /set \$release_backend http:\/\/backend:3000;/);
  assert.match(nginxConf, /proxy_pass \$release_backend\$request_uri;/);
  assert.match(nginxConf, /proxy_pass \$release_backend\/health;/);
});

test('error-path redaction masks fake secrets in formatCliError and CLI stderr output', () => {
  const fakeSecrets = [
    'postgresql://edutrack:FakePass99@ep-fake-host:5432/prod',
    'Bearer FakeJwtToken123456',
    'JWT_ACCESS_SECRET=FakeSecret789',
    'ghp_FakeGitHubToken123456',
    '--password=FakeCliPassword01',
  ];
  const err = new Error(`MANIFEST_FAILED: ${fakeSecrets.join(' | ')}`);
  err.code = 'MANIFEST_FAILED';
  const formatted = formatCliError(err);
  assert.match(formatted, /\[REDACTED\]/);
  for (const needle of ['FakePass99', 'FakeJwtToken123456', 'FakeSecret789', 'FakeGitHubToken123456', 'FakeCliPassword01']) {
    assert.doesNotMatch(formatted, new RegExp(needle));
  }

  // Also test real CLI stderr error path with a fake secret inside an unknown argument value.
  const cliFail = spawnSync(process.execPath, [
    BUILD_SCRIPT,
    '--unknown-flag-postgresql://u:FakeStderrSecret42@db:5432/app',
  ], { encoding: 'utf8' });
  assert.notEqual(cliFail.status, 0);
  assert.match(cliFail.stderr, /MANIFEST_UNKNOWN_ARG/);
  assert.match(cliFail.stderr, /\[REDACTED\]/);
  assert.doesNotMatch(cliFail.stderr, /FakeStderrSecret42/);
});

test('3-slot rollback state machine handles v1->v2 intentional rollback, v3 failed deploy recovery, and first-deploy stop', () => {
  const rel = (n) => ({
    releaseSha: String(n).repeat(40),
    manifestSha256: String(n + 3).repeat(64),
    targetPlatform: 'linux/arm64',
    distribution: 'oci-archive',
    backendImageId: `sha256:${String(n).repeat(64)}`,
    frontendImageId: `sha256:${String(n + 1).repeat(64)}`,
  });
  const v1 = rel(1);
  const v2 = rel(2);
  const v3 = rel(3);

  let s0 = createInitialState('mac-quan-demo');
  s0 = recordDeployFailure(s0, v1, { gate: 'G4_SMOKE', reason: 'healthcheck 500' });
  assert.equal(s0.activeRelease, null);
  assert.equal(s0.history.length, 1);
  assert.throws(() => selectRollbackPlan(s0, { mode: 'auto' }), /ROLLBACK_NO_COMPATIBLE_RELEASE/);

  let s1 = createInitialState('mac-quan-demo');
  s1 = recordDeploySuccess(s1, v1);
  s1 = recordDeploySuccess(s1, v2);
  assert.equal(s1.activeRelease.releaseSha, v2.releaseSha);
  assert.equal(s1.rollbackTarget.releaseSha, v1.releaseSha);

  const intentionalPlan = selectRollbackPlan(s1, { mode: 'rollback-active' });
  assert.equal(intentionalPlan.targetRelease.releaseSha, v1.releaseSha);
  assert.equal(intentionalPlan.dbAction, 'NONE_NO_RESTORE_OR_DROP');

  assert.throws(() => recordRollbackSuccess(s1, intentionalPlan, { smokePassed: false }), /ROLLBACK_HEALTH_SMOKE_REQUIRED/);
  const sAfterRollback = recordRollbackSuccess(s1, intentionalPlan, { smokePassed: true });
  assert.equal(sAfterRollback.activeRelease.releaseSha, v1.releaseSha);
  assert.equal(sAfterRollback.rollbackTarget, null);

  let s2 = recordDeployFailure(s1, v3, { gate: 'G4_SMOKE', reason: 'smoke 503' });
  assert.equal(s2.activeRelease.releaseSha, v2.releaseSha);
  assert.equal(s2.rollbackTarget.releaseSha, v1.releaseSha);
  assert.equal(s2.lastFailedAttempt.attempted.releaseSha, v3.releaseSha);
  const recoveryPlan = selectRollbackPlan(s2, { mode: 'auto' });
  assert.equal(recoveryPlan.mode, 'recover-failed-deploy');
  assert.equal(recoveryPlan.targetRelease.releaseSha, v2.releaseSha);

  const sRecovered = recordRollbackSuccess(s2, recoveryPlan, { smokePassed: true });
  assert.equal(sRecovered.activeRelease.releaseSha, v2.releaseSha);
  assert.equal(sRecovered.rollbackTarget.releaseSha, v1.releaseSha);
  assert.equal(sRecovered.lastFailedAttempt, null);

  const sFailedRollback = recordRollbackFailure(s2, recoveryPlan, { reason: 'timeout' });
  assert.equal(sFailedRollback.history.at(-1).event, 'ROLLBACK_FAILED');
});

test('collectApplicationBinding resolves refs/remotes/origin/main on detached checkout when local branch main is absent', () => {
  const temp = makeTempDir('edutrack-s8-detached-');
  try {
    const bareDir = path.join(temp, 'origin.git');
    const seedDir = path.join(temp, 'seed');
    const workDir = path.join(temp, 'detached');

    execFileSync('git', ['init', '--bare', bareDir]);
    execFileSync('git', ['init', '-b', 'main', seedDir]);
    execFileSync('git', ['config', 'user.email', 'ci@edutrack.local'], { cwd: seedDir });
    execFileSync('git', ['config', 'user.name', 'CI'], { cwd: seedDir });

    for (const rel of ['backend/package-lock.json', 'frontend/package-lock.json', 'migrations/001_init.sql']) {
      const full = path.join(seedDir, rel);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, `sample-${rel}\n`);
    }
    execFileSync('git', ['add', '.'], { cwd: seedDir });
    execFileSync('git', ['commit', '-m', 'init'], { cwd: seedDir });
    execFileSync('git', ['remote', 'add', 'origin', bareDir], { cwd: seedDir });
    execFileSync('git', ['push', 'origin', 'main'], { cwd: seedDir });

    execFileSync('git', ['clone', '-b', 'main', bareDir, workDir]);
    const headSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: workDir, encoding: 'utf8' }).trim();
    execFileSync('git', ['checkout', '--detach', headSha], { cwd: workDir });
    execFileSync('git', ['branch', '-D', 'main'], { cwd: workDir });

    const binding = collectApplicationBinding(workDir, headSha);
    assert.equal(binding.onMain, true);
    assert.equal(binding.mainRef, 'refs/remotes/origin/main');
    assert.equal(binding.mainRefSha, headSha);

    execFileSync('git', ['update-ref', '-d', 'refs/remotes/origin/main'], { cwd: workDir });
    assert.throws(() => collectApplicationBinding(workDir, headSha), /RELEASE_MAIN_REF_NOT_FOUND/);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('release workflow forbids token/API helpers, avoids input interpolation in run blocks, and runs real orchestration checks', () => {
  const wf = fs.readFileSync(path.join(REPO_ROOT, '.github/workflows/sprint8-release-pipeline.yml'), 'utf8');
  assert.doesNotMatch(wf, /GH_TOKEN|GITHUB_TOKEN|GITHUB_API_URL|actions:\s*read/);
  assert.doesNotMatch(wf, /ON ALL TABLES IN SCHEMA public TO edutrack_runtime/);
  assert.match(wf, /GRANT INSERT ON audit_logs/);
  assert.match(wf, /analytics_snapshots/);
  assert.match(wf, /env -u RELEASE_PG_PASSWORD/);
  assert.match(wf, /test "\$V1_BE_ID" != "\$V2_BE_ID"/);
  assert.match(wf, /promote-manifest\.cjs/);
  assert.match(wf, /DEPLOY_FORBIDDEN_NEON_TARGET/);
  assert.match(wf, /DEPLOY_GATE50_TARGET_MISMATCH/);
  assert.match(wf, /scripts\/release\/deploy\.cjs/);
  assert.match(wf, /scripts\/release\/rollback\.cjs/);
  assert.match(wf, /test "\$BE_IP_BEFORE" != "\$BE_IP_AFTER"/);

  const lines = wf.split(/\r?\n/);
  let inRunBlock = false;
  let runIndent = 0;
  for (const line of lines) {
    const runMatch = line.match(/^(\s*)run:\s*\|/);
    if (runMatch) {
      inRunBlock = true;
      runIndent = runMatch[1].length;
      continue;
    }
    if (inRunBlock) {
      if (line.trim() && (line.match(/^(\s*)/)[1].length <= runIndent)) {
        inRunBlock = false;
      } else {
        assert.doesNotMatch(line, /\$\{\{\s*inputs\./);
      }
    }
  }
});

test('OCI archive parser verifies USTAR/PAX, complete graph hashes, platform and ordered Docker cross-checks', async t => {
  const temp = makeTempDir('edutrack-oci-parser-');
  const tarPath = path.join(temp, 'image.tar');
  const inspect = opts => {
    const fixture = makeOciFixture(opts);
    fs.writeFileSync(tarPath, fixture.buffer);
    return { fixture, run: expected => inspectOciArchiveIdentity(tarPath, expected) };
  };
  try {
    for (const opts of [{}, { pax: true }, { compressed: true }]) {
      const { fixture, run } = inspect(opts);
      assert.deepEqual(run({ expectedPlatform: 'linux/arm64', expectedConfigDigest: fixture.identity.configDigest }), fixture.identity);
    }
    const cases = [
      ['duplicate', { mutateEntries: e => e.push(e[0]) }, 'ARCHIVE_DUPLICATE_ENTRY'],
      ['ambiguous index', { indexChanges: i => i.manifests.push(i.manifests[0]) }, 'ARCHIVE_AMBIGUOUS_INDEX'],
      ['ambiguous Docker manifest', { dockerChanges: d => d.push(d[0]) }, 'ARCHIVE_AMBIGUOUS_DOCKER_MANIFEST'],
      ['nested index', { manifestChanges: m => { m.manifests = []; } }, 'ARCHIVE_UNSUPPORTED_NESTED_INDEX'],
      ['wrong config path', { dockerChanges: d => { d[0].Config = 'other'; } }, 'ARCHIVE_CONFIG_CROSSCHECK_MISMATCH'],
      ['wrong layer order', { dockerChanges: d => d[0].Layers.reverse() }, 'ARCHIVE_LAYERS_CROSSCHECK_MISMATCH'],
      ['invalid rootfs', { configChanges: c => { c.rootfs.diff_ids = []; } }, 'ARCHIVE_INVALID_ROOTFS_DIFF_IDS'],
      ['uncompressed diff ID mismatch', { configChanges: c => { c.rootfs.diff_ids[0] = 'sha256:' + 'f'.repeat(64); } }, 'ARCHIVE_UNCOMPRESSED_DIFF_ID_MISMATCH'],
      ['missing layer', { mutateEntries: e => e.pop() }, 'ARCHIVE_LAYER_DIGEST_MISMATCH'],
      ['size mismatch', { manifestChanges: m => { m.layers[0].size++; } }, 'ARCHIVE_LAYER_DIGEST_MISMATCH'],
      ['unsafe path', { mutateEntries: e => e.push({ name: '../escape' }) }, 'ARCHIVE_UNSAFE_PATH'],
      ...[['manifest', 2], ['config', 3], ['layer', 4]].map(([name, at]) => [
        'tampered ' + name,
        { mutateEntries: e => { e[at].data = Buffer.from(e[at].data); e[at].data[0] ^= 1; } },
        'ARCHIVE_' + name.toUpperCase() + '_DIGEST_MISMATCH',
      ]),
    ];
    for (const [name, opts, code] of cases) await t.test(name, () => {
      const { run } = inspect(opts);
      assert.throws(() => run(), { code });
    });
    assert.throws(() => inspect({ platform: 'linux/amd64' }).run({ expectedPlatform: 'linux/arm64' }), { code: 'ARCHIVE_PLATFORM_MISMATCH' });
    assert.throws(() => inspect({}).run({ expectedConfigDigest: 'sha256:' + 'f'.repeat(64) }), { code: 'ARCHIVE_EXPECTED_CONFIG_MISMATCH' });
    const { fixture } = inspect({});
    fs.writeFileSync(tarPath, fixture.buffer.subarray(0, fixture.buffer.length - 1024));
    assert.throws(() => inspectOciArchiveIdentity(tarPath), { code: 'ARCHIVE_INVALID_END' });
    const badHeader = Buffer.from(fixture.buffer); badHeader[0] ^= 1;
    fs.writeFileSync(tarPath, badHeader);
    assert.throws(() => inspectOciArchiveIdentity(tarPath), { code: 'ARCHIVE_HEADER_CHECKSUM_MISMATCH' });
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
});

test('buildOneService binds canonical config digest and portable OCI identity on classic/containerd, rejecting unknown Docker identity', () => {
  const temp = makeTempDir('edutrack-oci-build-');
  const fixture = makeOciFixture();
  const pinned = 'sha256:' + 'a'.repeat(64);
  const spawnImpl = (_cmd, args) => ({ status: 0, stdout: JSON.stringify({ manifests: [{ platform: { os: 'linux', architecture: 'arm64' }, digest: pinned }] }) });
  const build = img => buildOneService({ name: 'backend', dockerfileRel: 'unused', contextDir: temp, outputDir: temp,
    tag: 'fixture:one', platform: 'linux/arm64', distribution: 'oci-archive', mode: 'release', baseImageRef: 'node@' + pinned, spawnImpl,
    execImpl: (_cmd, args) => {
      if (args[0] === 'save') { fs.writeFileSync(args[2], fixture.buffer); return ''; }
      assert.deepEqual(args, ['image', 'inspect', 'fixture:one']);
      return JSON.stringify([img]);
    },
  });
  try {
    for (const containerd of [false, true]) {
      const svc = build(dockerInspect(fixture.identity, containerd));
      assert.equal(svc.imageId, fixture.identity.configDigest);
      assert.deepEqual(svc.imageIdentity.rootfsDiffIds, fixture.identity.rootfsDiffIds);
      assert.equal(svc.imageIdentity.ociManifestDigest, fixture.identity.ociManifestDigest);
      const valid = { buildMode: 'release', imagesBuilt: true, distribution: 'oci-archive', application: { onMain: true },
        pipelineTooling: { toolingDirty: false }, ciBinding: { runId: '1', attempt: '1', jobId: '1', mergeRefSha: 'a'.repeat(40) }, services: { backend: svc, frontend: svc } };
      assert.equal(evaluateDeployability(valid).deployable, true);
      for (const bad of [null, { ...svc.imageIdentity, configDigest: pinned }, { ...svc.imageIdentity, rootfsDiffIds: [] },
        { ...svc.imageIdentity, platform: 'linux/amd64' }, { ...svc.imageIdentity, ociManifestDigest: 'wrong' }]) {
        const result = evaluateDeployability({ ...valid, services: { ...valid.services, backend: { ...svc, imageIdentity: bad } } });
        assert.ok(result.blockingReasons.includes('INVALID_IMAGE_IDENTITY_BACKEND'));
      }
    }
    for (const img of [
      { ...dockerInspect(fixture.identity), Id: pinned },
      { ...dockerInspect(fixture.identity), Architecture: 'amd64' },
      { ...dockerInspect(fixture.identity), RootFS: { Layers: [] } },
    ]) assert.throws(() => build(img), { code: 'MANIFEST_BUILD_IDENTITY_MISMATCH' });
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
});
