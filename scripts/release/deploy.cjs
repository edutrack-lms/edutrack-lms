'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {
  fail,
  redactSecrets,
  formatCliError,
  assertOutsideRepository,
  summarizeRelease,
  collectToolingBinding,
  recordDeploySuccess,
  recordDeployFailure,
  validateRuntimeEnvFile,
  validateGate50,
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
    allowCrossArch: false,
    allowVerificationBundle: false,
    dryRun: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) fail('DEPLOY_MISSING_ARG_VALUE', arg);
      i += 1;
      return argv[i];
    };
    if (arg === '--manifest-dir') opts.manifestDir = next();
    else if (arg === '--target-alias') opts.targetAlias = next();
    else if (arg === '--env-file') opts.envFile = next();
    else if (arg === '--gate50') opts.gate50 = next();
    else if (arg === '--state-file') opts.stateFile = next();
    else if (arg === '--lock-file') opts.lockFile = next();
    else if (arg === '--compose-project') opts.composeProject = next();
    else if (arg === '--http-port') opts.httpPort = Number(next());
    else if (arg === '--smoke-output') opts.smokeOutput = next();
    else if (arg === '--smoke-timeout-ms') opts.smokeTimeoutMs = Number(next());
    else if (arg === '--allow-cross-arch') opts.allowCrossArch = true;
    else if (arg === '--allow-verification-bundle') opts.allowVerificationBundle = true;
    else if (arg === '--dry-run') opts.dryRun = true;
    else fail('DEPLOY_UNKNOWN_ARG', arg);
  }
  return opts;
}

async function executeDeploy(opts, deps = {}) {
  const detectPlatformFn = deps.detectDockerPlatform || detectDockerPlatform;
  const loadTarFn = deps.loadTarAndVerifyImageId || loadTarAndVerifyImageId;
  const composeUpFn = deps.composeUpRelease || composeUpRelease;
  const smokeFn = deps.runSmokeChecks || runSmokeChecks;
  const envVars = deps.env || process.env;

  if (!opts.targetAlias || typeof opts.targetAlias !== 'string') fail('DEPLOY_TARGET_ALIAS_REQUIRED');
  if (!opts.manifestDir) fail('DEPLOY_MANIFEST_DIR_REQUIRED');
  if (!opts.envFile) fail('DEPLOY_ENV_FILE_REQUIRED');
  if (!opts.gate50) fail('DEPLOY_GATE50_REQUIRED');
  if (!opts.stateFile) fail('DEPLOY_STATE_FILE_REQUIRED');
  if (!opts.lockFile) fail('DEPLOY_LOCK_FILE_REQUIRED');
  if (!Number.isInteger(opts.httpPort) || opts.httpPort <= 0 || opts.httpPort > 65535) {
    fail('DEPLOY_INVALID_HTTP_PORT');
  }

  const lock = acquireTargetLock(opts.lockFile, REPO_ROOT, {
    action: 'deploy',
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

    const artifact = validateManifestArtifact(opts.manifestDir, {
      requireDeployable: true,
      allowVerificationBundle: opts.allowVerificationBundle,
      targetAlias: opts.targetAlias,
    });
    const { manifest, manifestSha256, tarPaths } = artifact;

    // Artifact compatibility is with Docker Server, including dry-run on Mac.
    // No Node-OS fallback: an unavailable engine is an unverified preflight.
    const hostPlatform = detectPlatformFn();
    if (hostPlatform !== manifest.targetPlatform && opts.allowCrossArch !== true) {
      fail(
        'DEPLOY_PLATFORM_MISMATCH',
        `target=${manifest.targetPlatform} host=${hostPlatform} (pass --allow-cross-arch only for explicit cross-arch CI E2E)`
      );
    }

    const gate50Summary = validateGate50(opts.gate50, {
      targetAlias: opts.targetAlias,
      composeProject: opts.composeProject,
      targetPlatform: manifest.targetPlatform,
      dbName: envSummary.dbName,
      dbHost: envSummary.dbHost,
      dbPort: envSummary.dbPort,
      dbSchema: envSummary.dbSchema,
      dbRole: envSummary.dbRole,
      dbTargetFingerprint: envSummary.dbTargetFingerprint,
      schemaFingerprint: manifest.application.trees?.migrations || null,
      releaseSha: manifest.application.releaseSha,
      manifestSha256,
    });

    const candidateRelease = summarizeRelease({
      releaseSha: manifest.application.releaseSha,
      manifestSha256,
      targetPlatform: manifest.targetPlatform,
      distribution: manifest.distribution,
      composeProject: opts.composeProject,
      migrationsTreeSha: manifest.application.trees?.migrations || null,
      dbName: envSummary.dbName,
      dbHost: envSummary.dbHost,
      dbPort: envSummary.dbPort,
      dbSchema: envSummary.dbSchema,
      dbRole: envSummary.dbRole,
      dbTargetFingerprint: envSummary.dbTargetFingerprint,
      backendImageId: manifest.services.backend.imageId,
      frontendImageId: manifest.services.frontend.imageId,
      executionTooling: collectToolingBinding(REPO_ROOT),
      backendRegistryDigest: manifest.services.backend.registryDigest || null,
      frontendRegistryDigest: manifest.services.frontend.registryDigest || null,
    });

    const executionScope = opts.allowVerificationBundle
      ? 'CI_VERIFICATION_E2E_NOT_RELEASE_DEPLOY'
      : 'RELEASE_TARGET_DEPLOY';

    if (opts.dryRun) {
      return {
        status: 'DEPLOY_DRY_RUN_READY',
        targetAlias: opts.targetAlias,
        composeProject: opts.composeProject,
        executionScope,
        hostPlatform,
        crossArchOverride: hostPlatform !== manifest.targetPlatform,
        candidateRelease,
        gate50: gate50Summary,
        envSummary,
        activeRelease: state.activeRelease,
        rollbackTarget: state.rollbackTarget,
      };
    }

    let smokeReport = null;
    try {
      const beLoaded = loadTarFn(tarPaths.backend, manifest.services.backend, 'backend');
      const feLoaded = loadTarFn(tarPaths.frontend, manifest.services.frontend, 'frontend');
      Object.assign(candidateRelease, {
        backendOciManifestDigest: beLoaded.ociManifestDigest,
        frontendOciManifestDigest: feLoaded.ociManifestDigest,
        backendLoadedStoreId: beLoaded.imageId,
        frontendLoadedStoreId: feLoaded.imageId,
        backendStoreIdentityType: beLoaded.storeIdentityType,
        frontendStoreIdentityType: feLoaded.storeIdentityType,
      });

      composeUpFn({
        repoRoot: REPO_ROOT,
        composeProject: opts.composeProject,
        envFilePath: envSummary.envPath,
        backendImage: beLoaded.imageId,
        frontendImage: feLoaded.imageId,
        httpPort: opts.httpPort,
      });

      const baseUrl = `http://127.0.0.1:${opts.httpPort}`;
      smokeReport = await smokeFn({ baseUrl, timeoutMs: opts.smokeTimeoutMs });
      if (opts.smokeOutput) {
        const smokeOutPath = assertOutsideRepository(opts.smokeOutput, REPO_ROOT, 'DEPLOY_SMOKE_OUTPUT');
        fs.mkdirSync(path.dirname(smokeOutPath), { recursive: true, mode: 0o700 });
        fs.writeFileSync(smokeOutPath, JSON.stringify(smokeReport, null, 2) + '\n', { mode: 0o600 });
      }
      if (!smokeReport.passed) {
        const failed = smokeReport.checks.filter(c => !c.ok).map(c => c.name).join(',');
        fail('DEPLOY_SMOKE_FAILED', failed);
      }

      const nextState = recordDeploySuccess(state, candidateRelease, {
        gate50Ref: gate50Summary.backupSha256,
      });
      nextState.composeProject = opts.composeProject;
      nextState.dbTargetFingerprint = envSummary.dbTargetFingerprint;
      writeReleaseState(opts.stateFile, REPO_ROOT, nextState);

      return {
        status: 'DEPLOY_PASS',
        targetAlias: opts.targetAlias,
        composeProject: opts.composeProject,
        executionScope,
        hostPlatform,
        activeRelease: nextState.activeRelease,
        rollbackTarget: nextState.rollbackTarget,
        smokeScope: smokeReport.scope,
      };
    } catch (err) {
      const failedState = recordDeployFailure(state, candidateRelease, {
        gate: 'COMPOSE_OR_SMOKE',
        reason: `${err.code || 'DEPLOY_ERROR'}: ${redactSecrets(err.message || '')}`,
      });
      failedState.composeProject = opts.composeProject;
      failedState.dbTargetFingerprint = envSummary.dbTargetFingerprint;
      writeReleaseState(opts.stateFile, REPO_ROOT, failedState);
      throw err;
    }
  } finally {
    releaseTargetLock(lock);
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const result = await executeDeploy(opts);
  console.log(JSON.stringify(result));
}

if (require.main === module) {
  main().catch(err => {
    console.error(formatCliError(err, 'DEPLOY_FAILED'));
    process.exitCode = 1;
  });
}

module.exports = { parseArgs, executeDeploy };
