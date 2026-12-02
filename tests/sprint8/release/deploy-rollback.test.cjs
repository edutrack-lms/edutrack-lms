'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { execFile, spawnSync } = require('node:child_process');

const REPO_ROOT = path.resolve(__dirname, '../../..');
const COMMON_LIB = path.join(REPO_ROOT, 'scripts/release/lib/release-common.cjs');
const SMOKE_SCRIPT = path.join(REPO_ROOT, 'scripts/release/smoke.cjs');
const DEPLOY_SCRIPT = path.join(REPO_ROOT, 'scripts/release/deploy.cjs');
const ROLLBACK_SCRIPT = path.join(REPO_ROOT, 'scripts/release/rollback.cjs');
const PROMOTE_SCRIPT = path.join(REPO_ROOT, 'scripts/release/promote-manifest.cjs');

const {
  sha256Buffer,
  computeDbTargetFingerprint,
  validateRuntimeEnvFile,
  validateGate50,
  assertIsolatedCiVerificationContext,
  validateManifestArtifact,
  acquireTargetLock,
  releaseTargetLock,
  readReleaseState,
  writeReleaseState,
  createInitialState,
  composeUpRelease,
  detectDockerPlatform,
  loadTarAndVerifyImageId,
  inspectOciArchiveIdentity,
} = require(COMMON_LIB);
const { makeOciFixture, dockerInspect } = require('./oci-fixture.cjs');
const { runSmokeChecks } = require(SMOKE_SCRIPT);
const { executeDeploy } = require(DEPLOY_SCRIPT);
const { executeRollback } = require(ROLLBACK_SCRIPT);
const { promoteManifest } = require(PROMOTE_SCRIPT);

const DEFAULT_MIGRATIONS_SHA = 'a'.repeat(40);
const DEFAULT_BACKUP_SHA = 'e'.repeat(64);
const DEFAULT_DB_FP = computeDbTargetFingerprint({
  dbHost: '127.0.0.1',
  dbPort: 5432,
  dbName: 'edutrack_release',
  dbSchema: 'public',
  dbRole: 'edutrack_app',
});

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function createFakeManifestBundle(
  dirPath,
  {
    shaChar = '1',
    platform = 'linux/arm64',
    buildMode = 'release',
    onMain = true,
    migrationsTreeSha = DEFAULT_MIGRATIONS_SHA,
    tamperManifest = false,
    tamperTar = false,
  } = {}
) {
  fs.mkdirSync(dirPath, { recursive: true, mode: 0o700 });
  const beBuf = Buffer.from(`fake-be-tar-${shaChar}`);
  const feBuf = Buffer.from(`fake-fe-tar-${shaChar}`);
  const beFile = 'edutrack-backend.tar';
  const feFile = 'edutrack-frontend.tar';
  fs.writeFileSync(path.join(dirPath, beFile), beBuf, { mode: 0o600 });
  fs.writeFileSync(path.join(dirPath, feFile), feBuf, { mode: 0o600 });

  const fullSha = shaChar.repeat(40);
  const digestA = `sha256:${'a'.repeat(64)}`;
  const digestB = `sha256:${shaChar.repeat(64)}`;
  const deployable = buildMode === 'release' && onMain === true;
  const manifest = {
    version: 1,
    kind: 'EDUTRACK_S8_RELEASE_MANIFEST',
    generatedAtUtc: new Date().toISOString(),
    buildMode,
    imagesBuilt: true,
    deployable,
    deployabilityReasons: deployable ? [] : ['NON_RELEASE_MODE', 'COMMIT_NOT_ON_MAIN', 'CI_BINDING_INCOMPLETE'],
    targetPlatform: platform,
    hostPlatform: 'linux/amd64',
    verificationScope: 'BUILT_ON_MATCHING_ARCH_PENDING_TARGET_DEPLOY',
    distribution: 'oci-archive',
    registry: null,
    viteApiUrl: '/api/v1',
    application: {
      releaseSha: fullSha,
      onMain,
      trees: {
        backend: 'b'.repeat(40),
        frontend: 'c'.repeat(40),
        migrations: migrationsTreeSha,
      },
    },
    pipelineTooling: { toolingCommitSha: fullSha, toolingDirty: false },
    ciBinding: deployable
      ? { runId: '46115564169', attempt: '1', jobId: '140888496716', mergeRefSha: fullSha }
      : { runId: '46115564169', attempt: '1', jobId: null, jobIdStatus: 'PENDING', mergeRefSha: fullSha },
    services: {
      backend: {
        localTag: `edutrack-backend:${fullSha.slice(0, 12)}`,
        targetPlatform: platform,
        distribution: 'oci-archive',
        imageId: digestB,
        registryDigest: null,
        tarArchive: { file: beFile, bytes: beBuf.length, sha256: tamperTar ? '0'.repeat(64) : sha256Buffer(beBuf) },
        baseImage: { requested: `node@${digestA}`, pinnedByDigest: true, platformVerified: true, resolvedDigest: digestA, platform },
      },
      frontend: {
        localTag: `edutrack-frontend:${fullSha.slice(0, 12)}`,
        targetPlatform: platform,
        distribution: 'oci-archive',
        imageId: `sha256:${String((Number(shaChar) + 1) % 10).repeat(64)}`,
        registryDigest: null,
        tarArchive: { file: feFile, bytes: feBuf.length, sha256: sha256Buffer(feBuf) },
        baseImage: { requested: `nginx@${digestA}`, pinnedByDigest: true, platformVerified: true, resolvedDigest: digestA, platform },
      },
    },
  };

  const manifestJson = JSON.stringify(manifest, null, 2) + '\n';
  const manifestSha = sha256Buffer(Buffer.from(manifestJson, 'utf8'));
  fs.writeFileSync(path.join(dirPath, 'release-manifest.json'), manifestJson, { mode: 0o600 });
  fs.writeFileSync(
    path.join(dirPath, 'release-manifest.sha256'),
    `${tamperManifest ? 'f'.repeat(64) : manifestSha}  release-manifest.json\n`,
    { mode: 0o600 }
  );
  return { manifest, manifestSha };
}

function writePrivateEnv(filePath, dbUrl = 'postgresql://edutrack_app:FakePass99@127.0.0.1:5432/edutrack_release') {
  const content = [
    'NODE_ENV=production',
    `DATABASE_URL=${dbUrl}`,
    'JWT_ACCESS_SECRET=FakeProdAccessSecretKey_9f8e7d6c5b4a3210_AlphaBeta',
    'JWT_REFRESH_SECRET=FakeProdRefreshSecretKey_1234567890abcdef_GammaDelta',
  ].join('\n') + '\n';
  fs.writeFileSync(filePath, content, { mode: 0o600 });
}

function writeGate50Receipt(filePath, { manifestSha, releaseSha = '1'.repeat(40), overrides = {} } = {}) {
  const payload = {
    kind: 'EDUTRACK_GATE50_RECEIPT',
    gate50Approved: true,
    operatorVerified: true,
    verifiedBy: 'tu-db-owner',
    targetAlias: 'mac-quan-demo',
    composeProject: 'mock-proj',
    targetPlatform: 'linux/arm64',
    dbName: 'edutrack_release',
    dbHost: '127.0.0.1',
    dbPort: 5432,
    dbSchema: 'public',
    dbRole: 'edutrack_app',
    dbTargetFingerprint: DEFAULT_DB_FP,
    schemaFingerprint: DEFAULT_MIGRATIONS_SHA,
    releaseSha,
    manifestSha256: manifestSha,
    backupSha256: DEFAULT_BACKUP_SHA,
    verifiedAtUtc: new Date().toISOString(),
    ...overrides,
  };
  fs.writeFileSync(filePath, JSON.stringify(payload, null, 2) + '\n', { mode: 0o600 });
}

function createPortableBundle(dir, { shaChar = '1', legacy = false, fixtureOptions = {}, changeService } = {}) {
  const { manifest } = createFakeManifestBundle(dir, { shaChar });
  const identities = {};
  for (const name of ['backend', 'frontend']) {
    const fixture = makeOciFixture({ salt: name + shaChar, ...fixtureOptions });
    const svc = manifest.services[name];
    fs.writeFileSync(path.join(dir, svc.tarArchive.file), fixture.buffer);
    svc.tarArchive.bytes = fixture.buffer.length;
    svc.tarArchive.sha256 = sha256Buffer(fixture.buffer);
    svc.imageId = fixture.identity.configDigest;
    if (!legacy) svc.imageIdentity = { configDigest: fixture.identity.configDigest,
      ociManifestDigest: fixture.identity.ociManifestDigest, platform: fixture.identity.platform,
      rootfsDiffIds: fixture.identity.rootfsDiffIds };
    identities[name] = fixture.identity;
    changeService?.(svc);
  }
  const text = JSON.stringify(manifest, null, 2) + '\n';
  const manifestSha = sha256Buffer(Buffer.from(text));
  fs.writeFileSync(path.join(dir, 'release-manifest.json'), text);
  fs.writeFileSync(path.join(dir, 'release-manifest.sha256'), manifestSha + '  release-manifest.json\n');
  return { manifest, manifestSha, identities };
}

function mockStoreLoader(containerd, changeInspect = () => {}) {
  // Real archive validator + loader; only the Docker process boundary is mocked.
  return (tar, expected, service) => {
    const identity = inspectOciArchiveIdentity(tar);
    const img = dockerInspect(identity, containerd);
    changeInspect(img);
    return loadTarAndVerifyImageId(tar, expected, service, (_cmd, args) => {
      if (args[0] === 'load') return 'Loaded image: fixture:loaded\n';
      assert.deepEqual(args, ['image', 'inspect', 'fixture:loaded']);
      return JSON.stringify([img]);
    });
  };
}

test('portable load/deploy/rollback v1->v2->v1 supports classic and containerd stores with new and legacy manifests', async t => {
  for (const containerd of [false, true]) for (const legacy of [false, true]) {
    await t.test(`${containerd ? 'containerd' : 'classic'} / ${legacy ? 'legacy 7a0547a8 schema' : 'imageIdentity metadata'}`, async () => {
      const temp = makeTempDir('edutrack-portable-positive-');
      try {
        const envFile = path.join(temp, 'runtime.env'); writePrivateEnv(envFile);
        const opts = { targetAlias: 'mac-quan-demo', composeProject: 'mock-proj', httpPort: 5173,
          envFile, stateFile: path.join(temp, 'state.json'), lockFile: path.join(temp, 'target.lock') };
        let lastCompose;
        const deps = { detectDockerPlatform: () => 'linux/arm64', loadTarAndVerifyImageId: mockStoreLoader(containerd),
          composeUpRelease: params => { lastCompose = params; }, runSmokeChecks: async () => ({ passed: true, checks: [], scope: 'MOCK_NOT_MAC_T07' }) };
        const bundles = [];
        for (const shaChar of ['1', '2']) {
          const dir = path.join(temp, 'v' + shaChar);
          const bundle = createPortableBundle(dir, { shaChar, legacy }); bundles.push(bundle);
          const gate50 = path.join(temp, 'gate' + shaChar + '.json');
          writeGate50Receipt(gate50, { manifestSha: bundle.manifestSha, releaseSha: shaChar.repeat(40) });
          const result = await executeDeploy({ ...opts, manifestDir: dir, gate50 }, deps);
          const expected = bundle.identities.backend;
          assert.equal(result.activeRelease.backendImageId, expected.configDigest);
          assert.equal(result.activeRelease.backendOciManifestDigest, expected.ociManifestDigest);
          assert.equal(result.activeRelease.backendLoadedStoreId, containerd ? expected.ociManifestDigest : expected.configDigest);
          assert.equal(result.activeRelease.backendStoreIdentityType, containerd ? 'containerd-oci-manifest-digest' : 'classic-config-digest');
          assert.equal(lastCompose.backendImage, result.activeRelease.backendLoadedStoreId);
          assert.equal(lastCompose.frontendImage, result.activeRelease.frontendLoadedStoreId);
          assert.ok(result.activeRelease.executionTooling.toolingCommitSha);
        }
        const rb = await executeRollback({ ...opts, manifestDir: path.join(temp, 'v1'), mode: 'rollback-active' }, deps);
        assert.equal(rb.status, 'ROLLBACK_PASS');
        assert.equal(rb.activeRelease.backendImageId, bundles[0].identities.backend.configDigest);
        assert.equal(rb.activeRelease.backendOciManifestDigest, bundles[0].identities.backend.ociManifestDigest);
        assert.equal(rb.activeRelease.backendLoadedStoreId, lastCompose.backendImage);
        assert.equal(rb.activeRelease.frontendLoadedStoreId, lastCompose.frontendImage);
        assert.equal(rb.dbAction, 'NONE_NO_RESTORE_OR_DROP');
        assert.equal(fs.existsSync(opts.lockFile), false);
        // Legacy string argument is still strictly verified, never blindly accepted.
        const identity = bundles[0].identities.backend;
        const direct = mockStoreLoader(containerd)(path.join(temp, 'v1', 'edutrack-backend.tar'), identity.configDigest, 'backend');
        assert.equal(direct.configDigest, identity.configDigest);
      } finally { fs.rmSync(temp, { recursive: true, force: true }); }
    });
  }
});

test('portable identity negative controls fail before Compose for both deploy and rollback, preserving active state and releasing lock', async t => {
  const cases = [
    ['unknown loaded ID', {}, img => { img.Id = 'sha256:' + 'f'.repeat(64); }, 'DEPLOY_IMAGE_ID_MISMATCH_BACKEND'],
    ['wrong loaded platform', {}, img => { img.Architecture = 'amd64'; }, 'DEPLOY_LOADED_PLATFORM_MISMATCH_BACKEND'],
    ['wrong loaded layers', {}, img => { img.RootFS.Layers.reverse(); }, 'DEPLOY_LOADED_LAYERS_MISMATCH_BACKEND'],
    ['wrong loaded descriptor', {}, img => { img.Descriptor.digest = 'sha256:' + 'f'.repeat(64); }, 'DEPLOY_IMAGE_ID_MISMATCH_BACKEND'],
    ['wrong expected config', { legacy: true, changeService: svc => { svc.imageId = 'sha256:' + 'f'.repeat(64); } }, null, 'ARCHIVE_EXPECTED_CONFIG_MISMATCH'],
    ['wrong archive platform', { legacy: true, fixtureOptions: { platform: 'linux/amd64' } }, null, 'ARCHIVE_PLATFORM_MISMATCH'],
    ['wrong recorded OCI identity', { changeService: svc => { svc.imageIdentity.ociManifestDigest = 'sha256:' + 'f'.repeat(64); } }, null, 'DEPLOY_ARCHIVE_IDENTITY_MISMATCH_BACKEND'],
    ['ambiguous index', { fixtureOptions: { indexChanges: idx => idx.manifests.push(idx.manifests[0]) } }, null, 'ARCHIVE_AMBIGUOUS_INDEX'],
    ['ambiguous Docker manifest', { fixtureOptions: { dockerChanges: d => d.push(d[0]) } }, null, 'ARCHIVE_AMBIGUOUS_DOCKER_MANIFEST'],
    ['duplicate entries', { fixtureOptions: { mutateEntries: e => e.push(e[0]) } }, null, 'ARCHIVE_DUPLICATE_ENTRY'],
    ['Docker cross-check', { fixtureOptions: { dockerChanges: d => d[0].Layers.reverse() } }, null, 'ARCHIVE_LAYERS_CROSSCHECK_MISMATCH'],
    ...[['manifest', 2], ['config', 3], ['layer', 4]].map(([kind, at]) => [
      'tampered ' + kind, { fixtureOptions: { mutateEntries: e => { e[at].data = Buffer.from(e[at].data); e[at].data[0] ^= 1; } } }, null,
      'ARCHIVE_' + kind.toUpperCase() + '_DIGEST_MISMATCH',
    ]),
  ];
  for (const [name, bundleOptions, changeInspect, code] of cases) await t.test(name, async () => {
    const temp = makeTempDir('edutrack-portable-negative-');
    try {
      const dir = path.join(temp, 'bad');
      const bad = createPortableBundle(dir, bundleOptions);
      const envFile = path.join(temp, 'runtime.env'); writePrivateEnv(envFile);
      const gate50 = path.join(temp, 'gate.json'); writeGate50Receipt(gate50, { manifestSha: bad.manifestSha });
      const opts = { manifestDir: dir, gate50, envFile, stateFile: path.join(temp, 'state.json'),
        lockFile: path.join(temp, 'target.lock'), httpPort: 5173, composeProject: 'mock-proj', targetAlias: 'mac-quan-demo' };
      const target = { releaseSha: '1'.repeat(40), manifestSha256: bad.manifestSha, targetPlatform: 'linux/arm64',
        backendImageId: bad.manifest.services.backend.imageId, frontendImageId: bad.manifest.services.frontend.imageId,
        migrationsTreeSha: DEFAULT_MIGRATIONS_SHA };
      let seed = createInitialState('mac-quan-demo');
      seed = require(COMMON_LIB).recordDeploySuccess(seed, target);
      seed = require(COMMON_LIB).recordDeploySuccess(seed, { ...target, releaseSha: '2'.repeat(40), manifestSha256: '2'.repeat(64) });
      let composeCalls = 0;
      let dockerCalls = 0;
      const deps = { detectDockerPlatform: () => 'linux/arm64',
        loadTarAndVerifyImageId: (tar, expected, service) => loadTarAndVerifyImageId(tar, expected, service, (_cmd, args) => {
          dockerCalls++;
          if (args[0] === 'load') return 'Loaded image: fixture:loaded\n';
          const img = dockerInspect(bad.identities[service], true);
          changeInspect?.(img);
          return JSON.stringify([img]);
        }), composeUpRelease: () => { composeCalls++; }, runSmokeChecks: () => assert.fail('must stop before smoke') };
      for (const action of ['deploy', 'rollback']) {
        writeReleaseState(opts.stateFile, REPO_ROOT, seed);
        await assert.rejects(action === 'deploy' ? executeDeploy(opts, deps) : executeRollback({ ...opts, mode: 'rollback-active' }, deps), { code });
        assert.equal(composeCalls, 0);
        assert.equal(fs.existsSync(opts.lockFile), false);
        assert.deepEqual(JSON.parse(fs.readFileSync(opts.stateFile)).activeRelease, seed.activeRelease);
      }
      if (code.startsWith('ARCHIVE_') || code.startsWith('DEPLOY_ARCHIVE_')) assert.equal(dockerCalls, 0);
    } finally { fs.rmSync(temp, { recursive: true, force: true }); }
  });
});

test('rollback refuses a recorded OCI digest mismatch even when the legacy config identity matches', async () => {
  const temp = makeTempDir('edutrack-rollback-oci-');
  try {
    const dir = path.join(temp, 'v1'); const v1 = createPortableBundle(dir, { legacy: true });
    const target = { releaseSha: '1'.repeat(40), manifestSha256: v1.manifestSha, migrationsTreeSha: DEFAULT_MIGRATIONS_SHA,
      backendImageId: v1.manifest.services.backend.imageId, frontendImageId: v1.manifest.services.frontend.imageId,
      backendOciManifestDigest: 'sha256:' + 'f'.repeat(64) };
    let state = require(COMMON_LIB).recordDeploySuccess(createInitialState('mac-quan-demo'), target);
    state = require(COMMON_LIB).recordDeploySuccess(state, { ...target, releaseSha: '2'.repeat(40) });
    const stateFile = path.join(temp, 'state.json'); writeReleaseState(stateFile, REPO_ROOT, state);
    const envFile = path.join(temp, 'runtime.env'); writePrivateEnv(envFile);
    const lockFile = path.join(temp, 'lock');
    await assert.rejects(executeRollback({ manifestDir: dir, envFile, stateFile, lockFile,
      targetAlias: 'mac-quan-demo', composeProject: 'mock-proj', httpPort: 5173, mode: 'rollback-active' }, {
      detectDockerPlatform: () => 'linux/arm64', loadTarAndVerifyImageId: mockStoreLoader(true),
      composeUpRelease: () => assert.fail('must not replace containers'),
    }), { code: 'ROLLBACK_OCI_MANIFEST_MISMATCH' });
    assert.equal(fs.existsSync(lockFile), false);
    assert.deepEqual(JSON.parse(fs.readFileSync(stateFile)).activeRelease, state.activeRelease);
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
});

test('validateRuntimeEnvFile unconditionally forbids neon.tech and CLI rejects --allow-neon flag', () => {
  const temp = makeTempDir('edutrack-s8-env-');
  try {
    const localEnv = path.join(temp, 'local.env');
    writePrivateEnv(localEnv);
    const ok = validateRuntimeEnvFile(localEnv);
    assert.equal(ok.nodeEnv, 'production');
    assert.equal(ok.dbName, 'edutrack_release');
    assert.equal(ok.targetDbClass, 'non-neon-postgres');
    assert.equal(JSON.stringify(ok).includes('FakePass99'), false);
    assert.equal(JSON.stringify(ok).includes('FakeProdAccessSecretKey'), false);

    const neonEnv = path.join(temp, 'neon.env');
    writePrivateEnv(neonEnv, 'postgresql://edutrack:FakeNeonSecret99@ep-cool-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require');
    assert.throws(() => validateRuntimeEnvFile(neonEnv), /DEPLOY_FORBIDDEN_NEON_TARGET/);

    const neonRoot = path.join(temp, 'neon-root.env');
    writePrivateEnv(neonRoot, 'postgres://u:p@neon.tech:5432/edutrack_release');
    assert.throws(() => validateRuntimeEnvFile(neonRoot), /DEPLOY_FORBIDDEN_NEON_TARGET/);

    const depNeonFlag = spawnSync(process.execPath, [DEPLOY_SCRIPT, '--allow-neon'], { encoding: 'utf8' });
    assert.notEqual(depNeonFlag.status, 0);
    assert.match(depNeonFlag.stderr, /DEPLOY_UNKNOWN_ARG/);

    const rbNeonFlag = spawnSync(process.execPath, [ROLLBACK_SCRIPT, '--allow-neon'], { encoding: 'utf8' });
    assert.notEqual(rbNeonFlag.status, 0);
    assert.match(rbNeonFlag.stderr, /ROLLBACK_UNKNOWN_ARG/);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('validateGate50, validateManifestArtifact, and readReleaseState enforce full target/DB/schema/artifact bindings', () => {
  const temp = makeTempDir('edutrack-s8-validate-');
  try {
    const goodDir = path.join(temp, 'good');
    const { manifestSha } = createFakeManifestBundle(goodDir);
    const verified = validateManifestArtifact(goodDir);
    assert.equal(verified.manifest.targetPlatform, 'linux/arm64');

    const badSumDir = path.join(temp, 'bad-sum');
    createFakeManifestBundle(badSumDir, { tamperManifest: true });
    assert.throws(() => validateManifestArtifact(badSumDir), /MANIFEST_CHECKSUM_MISMATCH/);

    const badTarDir = path.join(temp, 'bad-tar');
    createFakeManifestBundle(badTarDir, { tamperTar: true });
    assert.throws(() => validateManifestArtifact(badTarDir), /MANIFEST_TAR_CHECKSUM_MISMATCH_BACKEND/);

    const expected = {
      targetAlias: 'mac-quan-demo',
      composeProject: 'mock-proj',
      targetPlatform: 'linux/arm64',
      dbName: 'edutrack_release',
      dbHost: '127.0.0.1',
      dbPort: 5432,
      dbSchema: 'public',
      dbRole: 'edutrack_app',
      dbTargetFingerprint: DEFAULT_DB_FP,
      schemaFingerprint: DEFAULT_MIGRATIONS_SHA,
      releaseSha: '1'.repeat(40),
      manifestSha256: manifestSha,
    };

    const gValid = path.join(temp, 'gate50-ok.json');
    writeGate50Receipt(gValid, { manifestSha });
    assert.equal(validateGate50(gValid, expected).verifiedBy, 'tu-db-owner');

    const negativeCases = [
      [{ gate50Approved: false }, /DEPLOY_GATE50_NOT_APPROVED/],
      [{ verifiedBy: '' }, /DEPLOY_GATE50_MISSING_VERIFIER/],
      [{ targetAlias: 'other-machine' }, /DEPLOY_GATE50_TARGET_MISMATCH/],
      [{ composeProject: 'other-compose' }, /DEPLOY_GATE50_COMPOSE_PROJECT_MISMATCH/],
      [{ targetPlatform: 'linux/amd64' }, /DEPLOY_GATE50_PLATFORM_MISMATCH/],
      [{ dbName: 'wrong_db' }, /DEPLOY_GATE50_DB_MISMATCH/],
      [{ dbHost: '10.0.0.55' }, /DEPLOY_GATE50_DB_HOST_MISMATCH/],
      [{ dbPort: 5433 }, /DEPLOY_GATE50_DB_PORT_MISMATCH/],
      [{ dbSchema: 'staging' }, /DEPLOY_GATE50_DB_SCHEMA_MISMATCH/],
      [{ dbRole: 'postgres' }, /DEPLOY_GATE50_DB_ROLE_MISMATCH/],
      [{ dbTargetFingerprint: '1'.repeat(64) }, /DEPLOY_GATE50_DB_FINGERPRINT_MISMATCH/],
      [{ schemaFingerprint: 'f'.repeat(40) }, /DEPLOY_GATE50_SCHEMA_MISMATCH/],
      [{ releaseSha: '9'.repeat(40) }, /DEPLOY_GATE50_RELEASE_SHA_MISMATCH/],
      [{ manifestSha256: '0'.repeat(64) }, /DEPLOY_GATE50_MANIFEST_HASH_MISMATCH/],
    ];
    negativeCases.forEach(([overrides, pattern], idx) => {
      const p = path.join(temp, `gate50-bad-${idx}.json`);
      writeGate50Receipt(p, { manifestSha, overrides });
      assert.throws(() => validateGate50(p, expected), pattern);
    });

    // Two DBs with SAME dbName on different host/port must yield distinct dbTargetFingerprint
    const sameNameEnv = path.join(temp, 'same-dbname.env');
    writePrivateEnv(sameNameEnv, 'postgresql://edutrack_app:FakePass99@10.1.2.3:5433/edutrack_release');
    const sameNameParsed = validateRuntimeEnvFile(sameNameEnv);
    assert.equal(sameNameParsed.dbName, 'edutrack_release');
    assert.notEqual(sameNameParsed.dbTargetFingerprint, DEFAULT_DB_FP);

    // State file target, composeProject, and dbTargetFingerprint mismatch guards
    const statePath = path.join(temp, 'state.json');
    writeReleaseState(
      statePath,
      REPO_ROOT,
      createInitialState('mac-quan-demo', { composeProject: 'mock-proj', dbTargetFingerprint: DEFAULT_DB_FP })
    );
    assert.throws(() => readReleaseState(statePath, REPO_ROOT, { targetAlias: 'ci-isolated-e2e' }), /STATE_TARGET_MISMATCH/);
    assert.throws(
      () => readReleaseState(statePath, REPO_ROOT, { targetAlias: 'mac-quan-demo', composeProject: 'other-proj', dbTargetFingerprint: DEFAULT_DB_FP }),
      /STATE_COMPOSE_PROJECT_MISMATCH/
    );
    assert.throws(
      () => readReleaseState(statePath, REPO_ROOT, { targetAlias: 'mac-quan-demo', composeProject: 'mock-proj', dbTargetFingerprint: sameNameParsed.dbTargetFingerprint }),
      /STATE_DB_TARGET_MISMATCH/
    );

    // Verification bundle requires real CI env, ci-* targetAlias, edutrack-ci-* composeProject, and isolated DB host/name
    assert.throws(
      () => assertIsolatedCiVerificationContext({ targetAlias: 'ci-isolated', composeProject: 'edutrack-ci-e2e', envSummary: { dbHost: 'database', dbName: 'edutrack_e2e' }, env: {} }),
      /DEPLOY_VERIFICATION_REQUIRES_CI_CONTEXT/
    );
    assert.throws(
      () => assertIsolatedCiVerificationContext({ targetAlias: 'ci-isolated', composeProject: 'prod-compose', envSummary: { dbHost: 'database', dbName: 'edutrack_e2e' }, env: { CI: 'true', GITHUB_ACTIONS: 'true' } }),
      /DEPLOY_VERIFICATION_COMPOSE_PROJECT_NOT_ISOLATED/
    );
    assert.throws(
      () => assertIsolatedCiVerificationContext({ targetAlias: 'ci-isolated', composeProject: 'edutrack-ci-e2e', envSummary: { dbHost: '10.0.0.5', dbName: 'edutrack_release' }, env: { CI: 'true', GITHUB_ACTIONS: 'true' } }),
      /DEPLOY_VERIFICATION_DB_NOT_ISOLATED/
    );
    assertIsolatedCiVerificationContext({
      targetAlias: 'ci-isolated-e2e',
      composeProject: 'edutrack-ci-e2e',
      envSummary: { dbHost: 'database', dbName: 'edutrack_e2e' },
      env: { CI: 'true', GITHUB_ACTIONS: 'true' },
    });

    // Verification bundle allowed ONLY on ci-* targets
    const verDir = path.join(temp, 'verif');
    createFakeManifestBundle(verDir, { buildMode: 'verification', onMain: false });
    assert.throws(
      () => validateManifestArtifact(verDir, { requireDeployable: true, allowVerificationBundle: true, targetAlias: 'mac-quan-demo' }),
      /DEPLOY_VERIFICATION_BUNDLE_CI_TARGET_ONLY/
    );
    const ciAllowed = validateManifestArtifact(verDir, {
      requireDeployable: true,
      allowVerificationBundle: true,
      targetAlias: 'ci-isolated-e2e',
    });
    assert.equal(ciAllowed.manifest.buildMode, 'verification');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('composeUpRelease uses imported spawnSync directly without ReferenceError and wraps failure via DEPLOY_COMPOSE_UP_FAILED', () => {
  const temp = makeTempDir('edutrack-s8-compose-');
  try {
    const envFile = path.join(temp, 'release.env');
    writePrivateEnv(envFile);
    assert.throws(
      () =>
        composeUpRelease({
          repoRoot: REPO_ROOT,
          composeProject: 'nonexistent-compose-check',
          envFilePath: envFile,
          backendImage: 'sha256:' + 'a'.repeat(64),
          frontendImage: 'sha256:' + 'b'.repeat(64),
          httpPort: 59999,
        }),
      /DEPLOY_COMPOSE_UP_FAILED/
    );
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('acquireTargetLock prevents concurrent deploy/rollback on same target and cleans up on release', () => {
  const temp = makeTempDir('edutrack-s8-lock-');
  try {
    const lockPath = path.join(temp, 'target.lock');
    const handle = acquireTargetLock(lockPath, REPO_ROOT, { action: 'deploy' });
    assert.throws(() => acquireTargetLock(lockPath, REPO_ROOT, { action: 'rollback' }), /TARGET_LOCK_HELD/);
    releaseTargetLock(handle);
    const handle2 = acquireTargetLock(lockPath, REPO_ROOT, { action: 'rollback' });
    releaseTargetLock(handle2);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('smoke.cjs validates /health, /, /fixtures blocking, /api/v1/courses, and 401 /api/v1/auth/me against live HTTP server', async () => {
  const temp = makeTempDir('edutrack-s8-smoke-');
  let serveFixtureMp4 = false;
  const server = http.createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'OK', message: 'Database connected' }));
      return;
    }
    if (req.url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<!doctype html><html><body><div id="root"></div></body></html>');
      return;
    }
    if (req.url === '/fixtures/lesson-120s.mp4') {
      if (serveFixtureMp4) {
        res.writeHead(200, { 'Content-Type': 'video/mp4' });
        res.end('fake-mp4');
      } else {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not Found');
      }
      return;
    }
    if (req.url === '/api/v1/courses') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ items: [{ id: 1, title: 'Demo' }] }));
      return;
    }
    if (req.url === '/api/v1/auth/me') {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { code: 'UNAUTHORIZED' } }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    const outFile = path.join(temp, 'smoke-report.json');
    const cliOk = await new Promise(resolve => {
      execFile(process.execPath, [SMOKE_SCRIPT, '--base-url', baseUrl, '--output', outFile], { encoding: 'utf8' }, (error, stdout, stderr) => {
        resolve({ status: error ? (typeof error.code === 'number' ? error.code : 1) : 0, stdout, stderr });
      });
    });
    assert.equal(cliOk.status, 0, cliOk.stderr);
    const saved = JSON.parse(fs.readFileSync(outFile, 'utf8'));
    assert.equal(saved.scope, 'POST_DEPLOY_HEALTH_AND_ORIGIN_SMOKE_NOT_FULL_AC');
    assert.equal(saved.passed, true);
    assert.equal(saved.checks.length, 5);

    serveFixtureMp4 = true;
    const failed = await runSmokeChecks({ baseUrl });
    assert.equal(failed.passed, false);
    assert.equal(failed.checks.find(c => c.name === 'no_test_fixture_video').ok, false);
  } finally {
    server.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('deploy.cjs and rollback.cjs enforce cross-arch, DB/schema compatibility, failure state preservation, and rollback verification', async () => {
  const temp = makeTempDir('edutrack-s8-orchestrate-');
  try {
    const v1Dir = path.join(temp, 'v1');
    const v2Dir = path.join(temp, 'v2');
    const v3Dir = path.join(temp, 'v3');
    const v2SchemaChangedDir = path.join(temp, 'v2-schema-changed');
    const v1 = createFakeManifestBundle(v1Dir, { shaChar: '1', platform: 'linux/arm64' });
    const v2 = createFakeManifestBundle(v2Dir, { shaChar: '2', platform: 'linux/arm64' });
    const v3 = createFakeManifestBundle(v3Dir, { shaChar: '3', platform: 'linux/arm64' });
    const v2SchemaChanged = createFakeManifestBundle(v2SchemaChangedDir, {
      shaChar: '2',
      platform: 'linux/arm64',
      migrationsTreeSha: 'f'.repeat(40),
    });

    const envFile = path.join(temp, 'release.env');
    writePrivateEnv(envFile);
    const wrongDbEnv = path.join(temp, 'wrong-db.env');
    writePrivateEnv(wrongDbEnv, 'postgresql://edutrack_app:FakePass99@127.0.0.1:5432/other_db');

    const g1 = path.join(temp, 'gate50-v1.json');
    const g2 = path.join(temp, 'gate50-v2.json');
    const g3 = path.join(temp, 'gate50-v3.json');
    const g2Schema = path.join(temp, 'gate50-v2-schema.json');
    writeGate50Receipt(g1, { manifestSha: v1.manifestSha, releaseSha: '1'.repeat(40) });
    writeGate50Receipt(g2, { manifestSha: v2.manifestSha, releaseSha: '2'.repeat(40) });
    writeGate50Receipt(g3, { manifestSha: v3.manifestSha, releaseSha: '3'.repeat(40) });
    writeGate50Receipt(g2Schema, {
      manifestSha: v2SchemaChanged.manifestSha,
      releaseSha: '2'.repeat(40),
      overrides: { schemaFingerprint: 'f'.repeat(40) },
    });

    const stateFile = path.join(temp, 'state.json');
    const lockFile = path.join(temp, 'target.lock');

    const dryOpts = {
      targetAlias: 'mac-quan-demo', manifestDir: v1Dir, envFile,
      gate50: g1, stateFile, lockFile, composeProject: 'mock-proj',
      httpPort: 5173, dryRun: true,
    };
    await assert.rejects(executeDeploy(dryOpts, {
      detectDockerPlatform: () => 'linux/amd64',
    }), /DEPLOY_PLATFORM_MISMATCH/);
    const dryJson = await executeDeploy(dryOpts, {
      detectDockerPlatform: () => 'linux/arm64',
      composeUpRelease: () => assert.fail('dry-run must not replace containers'),
      loadTarAndVerifyImageId: () => assert.fail('dry-run must not load images'),
    });
    assert.equal(dryJson.status, 'DEPLOY_DRY_RUN_READY');
    assert.equal(dryJson.executionScope, 'RELEASE_TARGET_DEPLOY');
    assert.equal(dryJson.activeRelease, null);
    assert.equal(dryJson.hostPlatform, 'linux/arm64');
    assert.equal(dryJson.crossArchOverride, false);
    assert.equal(fs.existsSync(lockFile), false);

    const mockDepsPass = {
      detectDockerPlatform: () => 'linux/arm64',
      loadTarAndVerifyImageId: (_tar, expectedId) => ({ loadedRef: 'loaded:tag', imageId: expectedId.imageId }),
      composeUpRelease: () => {},
      runSmokeChecks: async () => ({
        scope: 'POST_DEPLOY_HEALTH_AND_ORIGIN_SMOKE_NOT_FULL_AC',
        passed: true,
        checks: [],
      }),
    };

    const dep1 = await executeDeploy({
      targetAlias: 'mac-quan-demo',
      manifestDir: v1Dir,
      envFile,
      gate50: g1,
      stateFile,
      lockFile,
      composeProject: 'mock-proj',
      httpPort: 5173,
      smokeTimeoutMs: 5000,
    }, mockDepsPass);
    assert.equal(dep1.status, 'DEPLOY_PASS');
    assert.equal(dep1.activeRelease.releaseSha, '1'.repeat(40));

    const dep2 = await executeDeploy({
      targetAlias: 'mac-quan-demo',
      manifestDir: v2Dir,
      envFile,
      gate50: g2,
      stateFile,
      lockFile,
      composeProject: 'mock-proj',
      httpPort: 5173,
      smokeTimeoutMs: 5000,
    }, mockDepsPass);
    assert.equal(dep2.activeRelease.releaseSha, '2'.repeat(40));
    assert.equal(dep2.rollbackTarget.releaseSha, '1'.repeat(40));

    // Failed deploy v3 keeps activeRelease=v2
    await assert.rejects(
      executeDeploy({
        targetAlias: 'mac-quan-demo',
        manifestDir: v3Dir,
        envFile,
        gate50: g3,
        stateFile,
        lockFile,
        composeProject: 'mock-proj',
        httpPort: 5173,
        smokeTimeoutMs: 5000,
      }, {
        ...mockDepsPass,
        runSmokeChecks: async () => ({
          scope: 'POST_DEPLOY_HEALTH_AND_ORIGIN_SMOKE_NOT_FULL_AC',
          passed: false,
          checks: [{ name: 'health_gateway_db', ok: false }],
        }),
      }),
      /DEPLOY_SMOKE_FAILED/
    );

    const stateAfterV3Fail = readReleaseState(stateFile, REPO_ROOT, 'mac-quan-demo');
    assert.equal(stateAfterV3Fail.activeRelease.releaseSha, '2'.repeat(40));
    assert.equal(stateAfterV3Fail.lastFailedAttempt.attempted.releaseSha, '3'.repeat(40));

    // Rollback negative checks: wrong platform, wrong DB, wrong targetAlias, wrong schema
    await assert.rejects(
      executeRollback({
        targetAlias: 'mac-quan-demo',
        manifestDir: v2Dir,
        envFile,
        stateFile,
        lockFile,
        composeProject: 'mock-proj',
        httpPort: 5173,
        mode: 'auto',
        smokeTimeoutMs: 5000,
      }, { ...mockDepsPass, detectDockerPlatform: () => 'linux/amd64' }),
      /ROLLBACK_PLATFORM_MISMATCH/
    );

    const sameDbNameDiffHostEnv = path.join(temp, 'same-name-diff-host.env');
    writePrivateEnv(sameDbNameDiffHostEnv, 'postgresql://edutrack_app:FakePass99@10.0.0.99:5432/edutrack_release');

    await assert.rejects(
      executeRollback({
        targetAlias: 'mac-quan-demo',
        manifestDir: v2Dir,
        envFile: wrongDbEnv,
        stateFile,
        lockFile,
        composeProject: 'mock-proj',
        httpPort: 5173,
        mode: 'auto',
        smokeTimeoutMs: 5000,
      }, mockDepsPass),
      /STATE_DB_TARGET_MISMATCH|ROLLBACK_DB_MISMATCH/
    );

    await assert.rejects(
      executeRollback({
        targetAlias: 'mac-quan-demo',
        manifestDir: v2Dir,
        envFile: sameDbNameDiffHostEnv,
        stateFile,
        lockFile,
        composeProject: 'mock-proj',
        httpPort: 5173,
        mode: 'auto',
        smokeTimeoutMs: 5000,
      }, mockDepsPass),
      /STATE_DB_TARGET_MISMATCH|ROLLBACK_DB_MISMATCH/
    );

    await assert.rejects(
      executeRollback({
        targetAlias: 'mac-quan-demo',
        manifestDir: v1Dir,
        envFile,
        stateFile,
        lockFile,
        composeProject: 'mock-proj',
        httpPort: 5173,
        mode: 'auto',
        smokeTimeoutMs: 5000,
      }, mockDepsPass),
      /ROLLBACK_MANIFEST_TARGET_MISMATCH/
    );

    // Deploy schema-changed v2 and verify rollback to v1 rejects schema incompatibility
    const schemaStateFile = path.join(temp, 'schema-state.json');
    await executeDeploy({
      targetAlias: 'mac-quan-demo',
      manifestDir: v1Dir,
      envFile,
      gate50: g1,
      stateFile: schemaStateFile,
      lockFile,
      composeProject: 'mock-proj',
      httpPort: 5173,
      smokeTimeoutMs: 5000,
    }, mockDepsPass);
    await executeDeploy({
      targetAlias: 'mac-quan-demo',
      manifestDir: v2SchemaChangedDir,
      envFile,
      gate50: g2Schema,
      stateFile: schemaStateFile,
      lockFile,
      composeProject: 'mock-proj',
      httpPort: 5173,
      smokeTimeoutMs: 5000,
    }, mockDepsPass);
    await assert.rejects(
      executeRollback({
        targetAlias: 'mac-quan-demo',
        manifestDir: v1Dir,
        envFile,
        stateFile: schemaStateFile,
        lockFile,
        composeProject: 'mock-proj',
        httpPort: 5173,
        mode: 'rollback-active',
        smokeTimeoutMs: 5000,
      }, mockDepsPass),
      /ROLLBACK_SCHEMA_INCOMPATIBLE/
    );

    // Recover failed deploy -> restores v2 cleanly
    const recover = await executeRollback({
      targetAlias: 'mac-quan-demo',
      manifestDir: v2Dir,
      envFile,
      stateFile,
      lockFile,
      composeProject: 'mock-proj',
      httpPort: 5173,
      mode: 'auto',
      smokeTimeoutMs: 5000,
    }, mockDepsPass);
    assert.equal(recover.status, 'ROLLBACK_PASS');
    assert.equal(recover.mode, 'recover-failed-deploy');
    assert.equal(recover.dbAction, 'NONE_NO_RESTORE_OR_DROP');
    assert.equal(recover.activeRelease.releaseSha, '2'.repeat(40));

    // CLI dry-run rollback rejects mismatched compose project and succeeds with matching compose project
    const rbMismatchProj = spawnSync(process.execPath, [
      ROLLBACK_SCRIPT,
      '--target-alias', 'mac-quan-demo',
      '--compose-project', 'other-proj',
      '--manifest-dir', v1Dir,
      '--env-file', envFile,
      '--state-file', stateFile,
      '--lock-file', lockFile,
      '--allow-cross-arch',
      '--dry-run',
    ], { encoding: 'utf8' });
    assert.notEqual(rbMismatchProj.status, 0);
    assert.match(rbMismatchProj.stderr, /STATE_COMPOSE_PROJECT_MISMATCH/);

    const rbDryJson = await executeRollback({
      targetAlias: 'mac-quan-demo', composeProject: 'mock-proj',
      manifestDir: v1Dir, envFile, stateFile, lockFile, httpPort: 5173,
      dryRun: true,
    }, {
      detectDockerPlatform: () => 'linux/arm64',
      composeUpRelease: () => assert.fail('dry-run must not replace containers'),
      loadTarAndVerifyImageId: () => assert.fail('dry-run must not load images'),
    });
    assert.equal(rbDryJson.hostPlatform, 'linux/arm64');
    assert.equal(rbDryJson.status, 'ROLLBACK_DRY_RUN_READY');
    assert.equal(rbDryJson.plan.targetRelease.releaseSha, '1'.repeat(40));
    assert.equal(rbDryJson.plan.dbAction, 'NONE_NO_RESTORE_OR_DROP');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('runtime env rejects in-repo, relative and symlink paths before reading secrets or Docker for deploy/rollback', async t => {
  const temp = makeTempDir('edutrack-s8-private-path-');
  const inRepoDir = fs.mkdtempSync(path.join(REPO_ROOT, '.qa-release-env-control-'));
  const createdLinks = [];
  try {
    const insideEnv = path.join(inRepoDir, 'runtime.env');
    const outsideEnv = path.join(temp, 'runtime.env');
    writePrivateEnv(insideEnv);
    writePrivateEnv(outsideEnv);
    fs.chmodSync(inRepoDir, 0o700);
    fs.chmodSync(insideEnv, 0o600);
    fs.chmodSync(outsideEnv, 0o600);

    const parentLink = path.join(temp, 'parent-link');
    fs.symlinkSync(inRepoDir, parentLink, process.platform === 'win32' ? 'junction' : 'dir');
    createdLinks.push(parentLink);
    const directLink = path.join(temp, 'direct-link');
    // Windows junctions need no file-symlink privilege; Linux CI also exercises
    // a direct file symlink. Both must be refused by the shared guard itself.
    fs.symlinkSync(process.platform === 'win32' ? temp : outsideEnv, directLink,
      process.platform === 'win32' ? 'junction' : 'file');
    createdLinks.push(directLink);

    const v1Dir = path.join(temp, 'v1');
    const v2Dir = path.join(temp, 'v2');
    const v1 = createFakeManifestBundle(v1Dir, { shaChar: '1' });
    const v2 = createFakeManifestBundle(v2Dir, { shaChar: '2' });
    const gate1 = path.join(temp, 'gate50-v1.json');
    const gate2 = path.join(temp, 'gate50-v2.json');
    writeGate50Receipt(gate1, { manifestSha: v1.manifestSha, releaseSha: '1'.repeat(40) });
    writeGate50Receipt(gate2, { manifestSha: v2.manifestSha, releaseSha: '2'.repeat(40) });
    const stateFile = path.join(temp, 'state.json');
    const lockFile = path.join(temp, 'target.lock');
    const commonOpts = {
      targetAlias: 'mac-quan-demo', envFile: outsideEnv, stateFile, lockFile,
      composeProject: 'mock-proj', httpPort: 5173, allowCrossArch: false,
    };
    const seedDeps = {
      detectDockerPlatform: () => 'linux/arm64',
      loadTarAndVerifyImageId: (_tar, identity) => ({ imageId: identity.imageId }),
      composeUpRelease: () => {},
      runSmokeChecks: async () => ({ passed: true, checks: [] }),
    };
    await executeDeploy({ ...commonOpts, manifestDir: v1Dir, gate50: gate1 }, seedDeps);
    await executeDeploy({ ...commonOpts, manifestDir: v2Dir, gate50: gate2 }, seedDeps);
    const stateBefore = fs.readFileSync(stateFile, 'utf8');
    const deployOpts = { ...commonOpts, manifestDir: v2Dir, gate50: gate2, dryRun: true };
    const rollbackOpts = { ...commonOpts, manifestDir: v1Dir, mode: 'rollback-active', dryRun: true };
    let engineCalls = 0;
    const dryDeps = {
      detectDockerPlatform: () => { engineCalls += 1; return 'linux/arm64'; },
      loadTarAndVerifyImageId: () => assert.fail('dry-run must not load images'),
      composeUpRelease: () => assert.fail('dry-run must not replace containers'),
      runSmokeChecks: () => assert.fail('dry-run must not run HTTP smoke'),
    };
    const negatives = [
      [insideEnv, 'DEPLOY_ENV_OUTSIDE_REPOSITORY_REQUIRED'],
      [path.relative(process.cwd(), insideEnv), 'DEPLOY_ENV_ABSOLUTE_PATH_REQUIRED'],
      [path.join('..', 'runtime.env'), 'DEPLOY_ENV_ABSOLUTE_PATH_REQUIRED'],
      [path.join(parentLink, 'runtime.env'), 'DEPLOY_ENV_OUTSIDE_REPOSITORY_REQUIRED'],
      [path.join(parentLink, 'missing.env'), 'DEPLOY_ENV_OUTSIDE_REPOSITORY_REQUIRED'],
      [directLink, 'DEPLOY_ENV_SYMLINK_REFUSED'],
    ];
    if (path.sep === '\\') {
      negatives.push([insideEnv.toUpperCase(), 'DEPLOY_ENV_OUTSIDE_REPOSITORY_REQUIRED']);
      assert.throws(() => validateRuntimeEnvFile(insideEnv, REPO_ROOT.toLowerCase()),
        { code: 'DEPLOY_ENV_OUTSIDE_REPOSITORY_REQUIRED' });
    }
    const blockedReads = new Set(negatives.map(([file]) => path.resolve(file)));
    const realReadFileSync = fs.readFileSync;
    let checkingRejectedPath = true;
    t.mock.method(fs, 'readFileSync', (file, ...args) => {
      if (checkingRejectedPath && blockedReads.has(path.resolve(String(file)))) {
        assert.fail('rejected runtime env must not be read');
      }
      return realReadFileSync(file, ...args);
    });
    for (const [envFile, code] of negatives) {
      assert.throws(() => validateRuntimeEnvFile(envFile), { code });
      assert.throws(() => validateRuntimeEnvFile(envFile, REPO_ROOT), { code });
      for (const [execute, opts] of [[executeDeploy, deployOpts], [executeRollback, rollbackOpts]]) {
        await assert.rejects(execute({ ...opts, envFile }, dryDeps), err => {
          assert.equal(err.code, code);
          assert.equal(err.message.includes('FakePass99'), false);
          assert.equal(err.message.includes('FakeProdAccessSecretKey'), false);
          return true;
        });
        assert.equal(fs.existsSync(lockFile), false);
      }
    }
    assert.equal(engineCalls, 0, 'all invalid paths must fail before Docker preflight');
    checkingRejectedPath = false;
    const summary = validateRuntimeEnvFile(outsideEnv);
    assert.equal(summary.envPath, fs.realpathSync(outsideEnv));
    const deploy = await executeDeploy(deployOpts, dryDeps);
    const rollback = await executeRollback(rollbackOpts, dryDeps);
    assert.equal(deploy.status, 'DEPLOY_DRY_RUN_READY');
    assert.equal(rollback.status, 'ROLLBACK_DRY_RUN_READY');
    assert.equal(engineCalls, 2);
    assert.equal(fs.existsSync(lockFile), false);
    const publicOutput = JSON.stringify({ summary, deploy, rollback });
    assert.equal(publicOutput.includes('FakePass99'), false);
    assert.equal(publicOutput.includes('FakeProdAccessSecretKey'), false);
    assert.equal(fs.readFileSync(stateFile, 'utf8'), stateBefore);
  } finally {
    t.mock.restoreAll();
    // Remove only the links themselves, never traverse their repository targets.
    for (const link of createdLinks.reverse()) fs.unlinkSync(link);
    assert.equal(path.dirname(path.resolve(inRepoDir)), path.resolve(REPO_ROOT));
    assert.ok(path.basename(inRepoDir).startsWith('.qa-release-env-control-'));
    fs.rmSync(inRepoDir, { recursive: true, force: true });
    assert.equal(path.dirname(path.resolve(temp)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(temp).startsWith('edutrack-s8-private-path-'));
    fs.rmSync(temp, { recursive: true, force: true });
  }
  assert.equal(fs.existsSync(inRepoDir), false, 'leave no private fixture in the real repository');
});

test('unsupported DB schema/startup overrides stop deploy before Docker or container changes', async () => {
  const temp = makeTempDir('edutrack-s8-db-overrides-');
  try {
    const envFile = path.join(temp, 'runtime.env');
    const lockFile = path.join(temp, 'target.lock');
    for (const query of [
      '?schema=isolated_demo', '?schema=public',
      '?options=-c%20search_path%3Dother_schema',
      '?options=-c%20role%3Dother_role', '?host=other-db',
    ]) {
      writePrivateEnv(envFile, `postgresql://edutrack_app:FakePass99@127.0.0.1:5432/edutrack_release${query}`);
      await assert.rejects(executeDeploy({
        targetAlias: 'mac-quan-demo', manifestDir: path.join(temp, 'not-loaded'),
        gate50: path.join(temp, 'not-read.json'), envFile,
        stateFile: path.join(temp, 'state.json'), lockFile,
        composeProject: 'mock-proj', httpPort: 5173,
      }, {
        detectDockerPlatform: () => assert.fail('reject before Docker access'),
        composeUpRelease: () => assert.fail('reject before container changes'),
      }), /DEPLOY_ENV_UNSUPPORTED_DB_QUERY/);
      assert.equal(fs.existsSync(lockFile), false);
    }
    writePrivateEnv(envFile);
    fs.appendFileSync(envFile, 'PGOPTIONS=-c search_path=other_schema\n');
    assert.throws(() => validateRuntimeEnvFile(envFile), /DEPLOY_ENV_UNSUPPORTED_PG_OVERRIDE/);
    writePrivateEnv(envFile);
    assert.equal(validateRuntimeEnvFile(envFile).dbSchema, 'public');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('simulated Mac Node darwin/arm64 + Linux/arm64 Docker dry-runs deploy and rollback without cross-arch override (not real Mac T07)', async t => {
  const platformDescriptor = Object.getOwnPropertyDescriptor(process, 'platform');
  const archDescriptor = Object.getOwnPropertyDescriptor(process, 'arch');
  const originalPlatform = process.platform;
  const temp = makeTempDir('edutrack-s8-mac-preflight-');
  try {
    // All fixture paths are resolved by the actual host before simulating Node OS.
    const v1Dir = path.join(temp, 'v1');
    const v2Dir = path.join(temp, 'v2');
    const v1 = createFakeManifestBundle(v1Dir, { shaChar: '1' });
    const v2 = createFakeManifestBundle(v2Dir, { shaChar: '2' });
    const envFile = path.join(temp, 'runtime.env');
    const gate1 = path.join(temp, 'gate50-v1.json');
    const gate2 = path.join(temp, 'gate50-v2.json');
    const stateFile = path.join(temp, 'state.json');
    const lockFile = path.join(temp, 'target.lock');
    writePrivateEnv(envFile);
    writeGate50Receipt(gate1, { manifestSha: v1.manifestSha, releaseSha: '1'.repeat(40) });
    writeGate50Receipt(gate2, { manifestSha: v2.manifestSha, releaseSha: '2'.repeat(40) });
    const commonOpts = {
      targetAlias: 'mac-quan-demo', envFile, stateFile, lockFile,
      composeProject: 'mock-proj', httpPort: 5173, allowCrossArch: false,
    };
    const seedDeps = {
      detectDockerPlatform: () => 'linux/arm64',
      loadTarAndVerifyImageId: (_tar, identity) => ({ imageId: identity.imageId }),
      composeUpRelease: () => {},
      runSmokeChecks: async () => ({ passed: true, checks: [] }),
    };
    // Establish v1 -> v2 only in fake orchestration state; no Docker/DB is run.
    await executeDeploy({ ...commonOpts, manifestDir: v1Dir, gate50: gate1 }, seedDeps);
    await executeDeploy({ ...commonOpts, manifestDir: v2Dir, gate50: gate2 }, seedDeps);
    const stateBefore = fs.readFileSync(stateFile, 'utf8');
    assert.equal(JSON.parse(stateBefore).activeRelease.releaseSha, '2'.repeat(40));
    assert.equal(JSON.parse(stateBefore).rollbackTarget.releaseSha, '1'.repeat(40));

    function chmodFixtures(dir) {
      fs.chmodSync(dir, 0o700);
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) chmodFixtures(full);
        else fs.chmodSync(full, 0o600);
      }
    }
    chmodFixtures(temp);
    if (originalPlatform === 'win32') {
      // Windows cannot expose POSIX chmod bits. Emulate that metadata only for
      // these fake fixtures; preserve file type/symlink checks and all guards.
      // Linux CI uses real 0700/0600 metadata without this fixture adapter.
      const realLstatSync = fs.lstatSync;
      t.mock.method(fs, 'lstatSync', (target, ...args) => {
        const stat = realLstatSync(target, ...args);
        const relative = path.relative(temp, path.resolve(String(target)));
        if (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith(`..${path.sep}`)) {
          stat.mode = (stat.mode & ~0o777) | (stat.isDirectory() ? 0o700 : 0o600);
        }
        return stat;
      });
    }
    Object.defineProperty(process, 'platform', { ...platformDescriptor, value: 'darwin' });
    Object.defineProperty(process, 'arch', { ...archDescriptor, value: 'arm64' });
    assert.equal(process.platform, 'darwin');
    assert.equal(process.arch, 'arm64');
    assert.equal(fs.lstatSync(envFile).mode & 0o077, 0);

    const engine = output => () => {
      assert.equal(process.platform, 'darwin');
      assert.equal(process.arch, 'arm64');
      return detectDockerPlatform((command, args) => {
        assert.equal(command, 'docker');
        assert.deepEqual(args, ['version', '--format', '{{.Server.Os}}/{{.Server.Arch}}']);
        return output;
      });
    };
    const dryDeps = {
      detectDockerPlatform: engine('linux/aarch64\n'),
      loadTarAndVerifyImageId: () => assert.fail('dry-run must not load images'),
      composeUpRelease: () => assert.fail('dry-run must not replace containers'),
      runSmokeChecks: () => assert.fail('dry-run must not run HTTP smoke'),
    };
    const deployOpts = { ...commonOpts, manifestDir: v2Dir, gate50: gate2, dryRun: true };
    const rollbackOpts = { ...commonOpts, manifestDir: v1Dir, mode: 'rollback-active', dryRun: true };
    const deployed = await executeDeploy(deployOpts, dryDeps);
    assert.equal(deployed.status, 'DEPLOY_DRY_RUN_READY');
    assert.equal(deployed.hostPlatform, 'linux/arm64');
    assert.equal(deployed.crossArchOverride, false);
    assert.equal(fs.existsSync(lockFile), false);
    const rolledBack = await executeRollback(rollbackOpts, dryDeps);
    assert.equal(rolledBack.status, 'ROLLBACK_DRY_RUN_READY');
    assert.equal(rolledBack.hostPlatform, 'linux/arm64');
    assert.equal(rolledBack.plan.targetRelease.releaseSha, '1'.repeat(40));
    assert.equal(fs.existsSync(lockFile), false);

    const unavailableEngine = () => detectDockerPlatform(() => { throw new Error('engine unavailable'); });
    for (const [execute, opts, mismatchCode] of [
      [executeDeploy, deployOpts, 'DEPLOY_PLATFORM_MISMATCH'],
      [executeRollback, rollbackOpts, 'ROLLBACK_PLATFORM_MISMATCH'],
    ]) {
      await assert.rejects(execute(opts, { ...dryDeps, detectDockerPlatform: unavailableEngine }),
        { code: 'DEPLOY_DOCKER_PLATFORM_UNKNOWN' });
      assert.equal(fs.existsSync(lockFile), false);
      await assert.rejects(execute(opts, { ...dryDeps, detectDockerPlatform: engine('linux/amd64\n') }),
        { code: mismatchCode });
      assert.equal(fs.existsSync(lockFile), false);
    }
    assert.equal(fs.readFileSync(stateFile, 'utf8'), stateBefore, 'dry-runs must not mutate release state');
  } finally {
    Object.defineProperty(process, 'platform', platformDescriptor);
    Object.defineProperty(process, 'arch', archDescriptor);
    t.mock.restoreAll();
    fs.rmSync(temp, { recursive: true, force: true });
  }
  assert.deepEqual(Object.getOwnPropertyDescriptor(process, 'platform'), platformDescriptor);
  assert.deepEqual(Object.getOwnPropertyDescriptor(process, 'arch'), archDescriptor);
});

test('smoke deadline includes response body and releases deploy/rollback locks on timeout', async () => {
  const temp = makeTempDir('edutrack-s8-smoke-body-');
  const server = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.flushHeaders();
    const timer = setTimeout(() => res.end('{"status":"OK"}'), 1000);
    res.on('close', () => clearTimeout(timer));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    const manifestDir = path.join(temp, 'bundle');
    const { manifestSha } = createFakeManifestBundle(manifestDir);
    const envFile = path.join(temp, 'runtime.env');
    const gate50 = path.join(temp, 'gate50.json');
    writePrivateEnv(envFile);
    writeGate50Receipt(gate50, { manifestSha });
    const lockFile = path.join(temp, 'target.lock');
    const opts = {
      targetAlias: 'mac-quan-demo', manifestDir, envFile, gate50,
      stateFile: path.join(temp, 'state.json'), lockFile,
      composeProject: 'mock-proj', httpPort: 5173, smokeTimeoutMs: 100,
    };
    const deps = {
      detectDockerPlatform: () => 'linux/arm64',
      loadTarAndVerifyImageId: (_tar, identity) => ({ imageId: identity.imageId }),
      composeUpRelease: () => {},
      runSmokeChecks: ({ timeoutMs }) => runSmokeChecks({ baseUrl, timeoutMs }),
    };
    const start = performance.now();
    await assert.rejects(executeDeploy(opts, deps), /SMOKE_TIMEOUT/);
    assert.ok(performance.now() - start < 900, 'must not wait for the 1000ms body');
    assert.equal(fs.existsSync(lockFile), false);
    assert.equal(readReleaseState(opts.stateFile, REPO_ROOT, 'mac-quan-demo').activeRelease, null);
    // Establish a prior release without HTTP; subsequent rollback uses real slow-body HTTP.
    await executeDeploy(opts, { ...deps, runSmokeChecks: async () => ({ passed: true, checks: [] }) });
    await assert.rejects(executeDeploy(opts, deps), /SMOKE_TIMEOUT/);
    await assert.rejects(executeRollback({ ...opts, mode: 'auto' }, deps), /SMOKE_TIMEOUT/);
    assert.equal(fs.existsSync(lockFile), false);
    assert.equal(readReleaseState(opts.stateFile, REPO_ROOT, 'mac-quan-demo').activeRelease.releaseSha, '1'.repeat(40));
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('promote-manifest.cjs binds post-build numeric jobId without rebuilding tarballs and rejects unpromotable bundles', () => {
  const temp = makeTempDir('edutrack-s8-promote-');
  try {
    const pendingDir = path.join(temp, 'pending-release');
    createFakeManifestBundle(pendingDir, { shaChar: '4', buildMode: 'release', onMain: true });
    // Convert manifest to realistic pending jobId state produced by workflow_dispatch
    const pendingManifestPath = path.join(pendingDir, 'release-manifest.json');
    const pendingManifest = JSON.parse(fs.readFileSync(pendingManifestPath, 'utf8'));
    pendingManifest.deployable = false;
    pendingManifest.deployabilityReasons = ['CI_BINDING_INCOMPLETE'];
    pendingManifest.ciBinding.jobId = null;
    pendingManifest.ciBinding.jobIdStatus = 'PENDING';
    const pendingJson = JSON.stringify(pendingManifest, null, 2) + '\n';
    const pendingSha = sha256Buffer(Buffer.from(pendingJson, 'utf8'));
    fs.writeFileSync(pendingManifestPath, pendingJson, { mode: 0o600 });
    fs.writeFileSync(path.join(pendingDir, 'release-manifest.sha256'), `${pendingSha}  release-manifest.json\n`, { mode: 0o600 });

    const promotedDir = path.join(temp, 'promoted-release');
    const result = promoteManifest({
      inputDir: pendingDir,
      outputDir: promotedDir,
      ciJobId: '9876543210',
      promotedBy: 'tai-release-operator',
    });
    assert.equal(result.status, 'MANIFEST_PROMOTED');
    assert.equal(result.deployable, true);
    assert.equal(result.rebuildPerformed, false);
    assert.equal(result.sourceManifestSha256, pendingSha);

    const validatedPromoted = validateManifestArtifact(promotedDir, { requireDeployable: true });
    assert.equal(validatedPromoted.manifest.ciBinding.jobId, '9876543210');
    assert.equal(validatedPromoted.manifest.ciBinding.jobIdStatus, 'BOUND_POST_BUILD');
    assert.equal(validatedPromoted.manifest.promotion.rebuildPerformed, false);

    // Verification bundles must never be promotable
    const verifDir = path.join(temp, 'verif-bundle');
    createFakeManifestBundle(verifDir, { shaChar: '5', buildMode: 'verification', onMain: false });
    assert.throws(
      () => promoteManifest({
        inputDir: verifDir,
        outputDir: path.join(temp, 'promoted-verif'),
        ciJobId: '9876543210',
        promotedBy: 'tai-release-operator',
      }),
      /PROMOTE_UNPROMOTABLE_MANIFEST/
    );
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
