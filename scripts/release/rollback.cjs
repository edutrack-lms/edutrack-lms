'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {
  fail,
  redactSecrets,
  formatCliError,
  assertOutsideRepository,
  collectToolingBinding,
  selectRollbackPlan,
  recordRollbackSuccess,
  recordRollbackFailure,
  validateRuntimeEnvFile,
  assertIsolatedCiVerificationContext,
  validateManifestArtifact,
  acquireTargetLock,
  releaseTargetLock,
  readReleaseState,
  writeReleaseState,
  detectDockerPlatform,
  loadTarAndVerifyImageId,
  composeUpRelease,
} = require('./lib/release-common.cjs');
const { runSmokeChecks } = require('./smoke.cjs');

const REPO_ROOT = path.resolve(__dirname, '../..');

function parseArgs(argv) {
  const opts = {
    composeProject: 'edutrack-release',
    httpPort: 5173,
    smokeTimeoutMs: 10000,
    mode: 'auto',
    allowCrossArch: false,
    allowVerificationBundle: false,
    dryRun: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) fail('ROLLBACK_MISSING_ARG_VALUE', arg);
      i += 1;
      return argv[i];
    };
    if (arg === '--manifest-dir') opts.manifestDir = next();
    else if (arg === '--target-alias') opts.targetAlias = next();
    else if (arg === '--env-file') opts.envFile = next();
    else if (arg === '--state-file') opts.stateFile = next();
    else if (arg === '--lock-file') opts.lockFile = next();
    else if (arg === '--compose-project') opts.composeProject = next();
    else if (arg === '--http-port') opts.httpPort = Number(next());
    else if (arg === '--mode') opts.mode = next();
    else if (arg === '--smoke-output') opts.smokeOutput = next();
    else if (arg === '--smoke-timeout-ms') opts.smokeTimeoutMs = Number(next());
    else if (arg === '--allow-cross-arch') opts.allowCrossArch = true;
    else if (arg === '--allow-verification-bundle') opts.allowVerificationBundle = true;
    else if (arg === '--dry-run') opts.dryRun = true;
    else fail('ROLLBACK_UNKNOWN_ARG', arg);
  }
  return opts;
}

async function executeRollback(opts, deps = {}) {
  const detectPlatformFn = deps.detectDockerPlatform || detectDockerPlatform;
  const loadTarFn = deps.loadTarAndVerifyImageId || loadTarAndVerifyImageId;
  const composeUpFn = deps.composeUpRelease || composeUpRelease;
  const smokeFn = deps.runSmokeChecks || runSmokeChecks;
  const envVars = deps.env || process.env;

  if (!opts.targetAlias || typeof opts.targetAlias !== 'string') fail('ROLLBACK_TARGET_ALIAS_REQUIRED');
  if (!opts.manifestDir) fail('ROLLBACK_MANIFEST_DIR_REQUIRED');
  if (!opts.envFile) fail('ROLLBACK_ENV_FILE_REQUIRED');
  if (!opts.stateFile) fail('ROLLBACK_STATE_FILE_REQUIRED');
  if (!opts.lockFile) fail('ROLLBACK_LOCK_FILE_REQUIRED');
  if (!Number.isInteger(opts.httpPort) || opts.httpPort <= 0 || opts.httpPort > 65535) {
    fail('ROLLBACK_INVALID_HTTP_PORT');
  }

  const lock = acquireTargetLock(opts.lockFile, REPO_ROOT, {
    action: 'rollback',
    targetAlias: opts.targetAlias,
  });
  try {
    const envSummary = validateRuntimeEnvFile(opts.envFile, REPO_ROOT);
    if (opts.allowVerificationBundle) {
      assertIsolatedCiVerificationContext({
        targetAlias: opts.targetAlias,
        composeProject: opts.composeProject,
        envSummary,
        env: envVars,
      });
    }

    const state = readReleaseState(opts.stateFile, REPO_ROOT, {
      targetAlias: opts.targetAlias,
      composeProject: opts.composeProject,
      dbTargetFingerprint: envSummary.dbTargetFingerprint,
    });
    const plan = selectRollbackPlan(state, { mode: opts.mode });

    const artifact = validateManifestArtifact(opts.manifestDir, {
      requireDeployable: true,
      allowVerificationBundle: opts.allowVerificationBundle,
      targetAlias: opts.targetAlias,
    });
    const { manifest, manifestSha256, tarPaths } = artifact;
    const expected = plan.targetRelease;

    // Artifact compatibility is with Docker Server, including dry-run on Mac.
    // No Node-OS fallback: an unavailable engine is an unverified preflight.
    const hostPlatform = detectPlatformFn();
    if (hostPlatform !== manifest.targetPlatform && opts.allowCrossArch !== true) {
      fail(
        'ROLLBACK_PLATFORM_MISMATCH',
        `target=${manifest.targetPlatform} host=${hostPlatform}`
      );
    }

    if (
      manifest.application.releaseSha !== expected.releaseSha ||
      manifestSha256 !== expected.manifestSha256 ||
      manifest.services.backend.imageId !== expected.backendImageId ||
      manifest.services.frontend.imageId !== expected.frontendImageId
    ) {
      fail('ROLLBACK_MANIFEST_TARGET_MISMATCH', `expected=${expected.releaseSha}`);
    }
    if (expected.composeProject && expected.composeProject !== opts.composeProject) {
      fail('ROLLBACK_COMPOSE_PROJECT_MISMATCH', `${expected.composeProject} != ${opts.composeProject}`);
    }
    if (
      (expected.dbName && expected.dbName !== envSummary.dbName) ||
      (expected.dbTargetFingerprint && expected.dbTargetFingerprint !== envSummary.dbTargetFingerprint)
    ) {
      fail('ROLLBACK_DB_MISMATCH', `${expected.dbName || 'unknown'} != ${envSummary.dbName}`);
    }
    const targetMigrations = manifest.application.trees?.migrations || null;
    const activeMigrations = state.activeRelease?.migrationsTreeSha || null;
    if (
      !targetMigrations ||
      (expected.migrationsTreeSha && targetMigrations !== expected.migrationsTreeSha) ||
      (activeMigrations && targetMigrations !== activeMigrations)
    ) {
      fail('ROLLBACK_SCHEMA_INCOMPATIBLE', 'Target rollback migrations tree does not match active schema');
    }

    const executionScope = opts.allowVerificationBundle
      ? 'CI_VERIFICATION_E2E_NOT_RELEASE_ROLLBACK'
      : 'RELEASE_TARGET_ROLLBACK';

    if (opts.dryRun) {
      return {
        status: 'ROLLBACK_DRY_RUN_READY',
        targetAlias: opts.targetAlias,
        composeProject: opts.composeProject,
        executionScope,
        hostPlatform,
        plan,
        envSummary,
      };
    }

    try {
      const beLoaded = loadTarFn(tarPaths.backend, manifest.services.backend, 'backend');
      const feLoaded = loadTarFn(tarPaths.frontend, manifest.services.frontend, 'frontend');
      if ((expected.backendOciManifestDigest && expected.backendOciManifestDigest !== beLoaded.ociManifestDigest) ||
          (expected.frontendOciManifestDigest && expected.frontendOciManifestDigest !== feLoaded.ociManifestDigest)) {
        fail('ROLLBACK_OCI_MANIFEST_MISMATCH');
      }
      const verifiedPlan = { ...plan, targetRelease: {
        ...expected,
        backendOciManifestDigest: beLoaded.ociManifestDigest,
        frontendOciManifestDigest: feLoaded.ociManifestDigest,
        backendLoadedStoreId: beLoaded.imageId,
        frontendLoadedStoreId: feLoaded.imageId,
        backendStoreIdentityType: beLoaded.storeIdentityType,
        frontendStoreIdentityType: feLoaded.storeIdentityType,
        executionTooling: collectToolingBinding(REPO_ROOT),
      } };

      composeUpFn({
        repoRoot: REPO_ROOT,
        composeProject: opts.composeProject,
        envFilePath: envSummary.envPath,
        backendImage: beLoaded.imageId,
        frontendImage: feLoaded.imageId,
        httpPort: opts.httpPort,
      });

      const baseUrl = `http://127.0.0.1:${opts.httpPort}`;
      const smokeReport = await smokeFn({ baseUrl, timeoutMs: opts.smokeTimeoutMs });
      if (opts.smokeOutput) {
        const smokeOutPath = assertOutsideRepository(opts.smokeOutput, REPO_ROOT, 'ROLLBACK_SMOKE_OUTPUT');
        fs.mkdirSync(path.dirname(smokeOutPath), { recursive: true, mode: 0o700 });
        fs.writeFileSync(smokeOutPath, JSON.stringify(smokeReport, null, 2) + '\n', { mode: 0o600 });
      }
      if (!smokeReport.passed) {
        const failed = smokeReport.checks.filter(c => !c.ok).map(c => c.name).join(',');
        fail('ROLLBACK_SMOKE_FAILED', failed);
      }

      const nextState = recordRollbackSuccess(state, verifiedPlan, { smokePassed: true });
      writeReleaseState(opts.stateFile, REPO_ROOT, nextState);

      return {
        status: 'ROLLBACK_PASS',
        targetAlias: opts.targetAlias,
        composeProject: opts.composeProject,
        executionScope,
        hostPlatform,
        mode: plan.mode,
        dbAction: plan.dbAction,
        activeRelease: nextState.activeRelease,
        rollbackTarget: nextState.rollbackTarget,
        smokeScope: smokeReport.scope,
      };
    } catch (err) {
      const failedState = recordRollbackFailure(state, plan, {
        reason: `${err.code || 'ROLLBACK_ERROR'}: ${redactSecrets(err.message || '')}`,
      });
      writeReleaseState(opts.stateFile, REPO_ROOT, failedState);
      throw err;
    }
  } finally {
    releaseTargetLock(lock);
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const result = await executeRollback(opts);
  console.log(JSON.stringify(result));
}

if (require.main === module) {
  main().catch(err => {
    console.error(formatCliError(err, 'ROLLBACK_FAILED'));
    process.exitCode = 1;
  });
}

module.exports = { parseArgs, executeRollback };
