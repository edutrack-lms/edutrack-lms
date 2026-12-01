'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {
  fail,
  sha256Buffer,
  sha256File,
  formatCliError,
  isPositiveIntString,
  evaluateDeployability,
  assertOutsideRepository,
  validateManifestArtifact,
} = require('./lib/release-common.cjs');

const REPO_ROOT = path.resolve(__dirname, '../..');

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) fail('PROMOTE_MISSING_ARG_VALUE', arg);
      i += 1;
      return argv[i];
    };
    if (arg === '--input-dir') opts.inputDir = next();
    else if (arg === '--output-dir') opts.outputDir = next();
    else if (arg === '--ci-job-id') opts.ciJobId = next();
    else if (arg === '--promoted-by') opts.promotedBy = next();
    else fail('PROMOTE_UNKNOWN_ARG', arg);
  }
  return opts;
}

function ensureCleanOutputDir(outputDir) {
  const target = assertOutsideRepository(outputDir, REPO_ROOT, 'PROMOTE');
  if (fs.existsSync(target)) {
    const stat = fs.lstatSync(target);
    if (!stat.isDirectory() || stat.isSymbolicLink()) fail('PROMOTE_OUTPUT_INVALID');
    if (fs.readdirSync(target).length > 0) fail('PROMOTE_OUTPUT_NONEMPTY_REFUSED');
  } else {
    fs.mkdirSync(target, { recursive: true, mode: 0o700 });
  }
  return target;
}

/**
 * Promotes a PENDING-jobId release bundle to deployable=true WITHOUT rebuilding OCI tarballs.
 */
function promoteManifest(opts) {
  if (!opts.inputDir) fail('PROMOTE_INPUT_DIR_REQUIRED');
  if (!opts.outputDir) fail('PROMOTE_OUTPUT_DIR_REQUIRED');
  if (!isPositiveIntString(opts.ciJobId)) fail('PROMOTE_INVALID_CI_JOB_ID');
  if (typeof opts.promotedBy !== 'string' || opts.promotedBy.trim().length < 2) {
    fail('PROMOTE_OPERATOR_REQUIRED');
  }

  const inputDir = assertOutsideRepository(opts.inputDir, REPO_ROOT, 'PROMOTE');
  const { manifest, manifestSha256, tarPaths } = validateManifestArtifact(inputDir, {
    requireDeployable: false,
  });

  if (manifest.buildMode !== 'release' || manifest.imagesBuilt !== true) {
    fail('PROMOTE_UNPROMOTABLE_MANIFEST', 'Only built release-mode bundles may be promoted');
  }
  if (manifest.ciBinding?.jobId) {
    fail('PROMOTE_ALREADY_BOUND', 'Manifest already carries a ciBinding.jobId');
  }

  const preCheck = evaluateDeployability(manifest);
  if (
    preCheck.blockingReasons.length !== 1 ||
    preCheck.blockingReasons[0] !== 'CI_BINDING_INCOMPLETE'
  ) {
    fail(
      'PROMOTE_UNPROMOTABLE_MANIFEST',
      preCheck.blockingReasons.join(',') || 'MISSING_EXPECTED_PENDING_JOB_ID_STATE'
    );
  }

  const outputDir = ensureCleanOutputDir(opts.outputDir);

  for (const svcName of ['backend', 'frontend']) {
    const expectedSha = manifest.services[svcName].tarArchive.sha256;
    const dstTar = path.join(outputDir, manifest.services[svcName].tarArchive.file);
    fs.copyFileSync(tarPaths[svcName], dstTar);
    fs.chmodSync(dstTar, 0o600);
    if (sha256File(dstTar) !== expectedSha) {
      fail(`PROMOTE_TAR_COPY_CHECKSUM_MISMATCH_${svcName.toUpperCase()}`);
    }
  }

  const nextCiBinding = {
    ...manifest.ciBinding,
    jobId: String(opts.ciJobId).trim(),
    jobIdStatus: 'BOUND_POST_BUILD',
  };

  const postCheck = evaluateDeployability({
    ...manifest,
    ciBinding: nextCiBinding,
  });
  if (!postCheck.deployable) {
    fail('PROMOTE_STILL_NOT_DEPLOYABLE', postCheck.blockingReasons.join(','));
  }

  const promotedManifest = {
    ...manifest,
    deployable: true,
    deployabilityReasons: [],
    ciBinding: nextCiBinding,
    promotion: {
      promotedAtUtc: new Date().toISOString(),
      promotedBy: opts.promotedBy.trim(),
      sourceManifestSha256: manifestSha256,
      rebuildPerformed: false,
    },
  };

  const manifestJson = JSON.stringify(promotedManifest, null, 2) + '\n';
  const nextManifestSha256 = sha256Buffer(Buffer.from(manifestJson, 'utf8'));
  const manifestPath = path.join(outputDir, 'release-manifest.json');
  const checksumPath = path.join(outputDir, 'release-manifest.sha256');

  fs.writeFileSync(manifestPath, manifestJson, { flag: 'wx', mode: 0o600 });
  fs.writeFileSync(checksumPath, `${nextManifestSha256}  release-manifest.json\n`, {
    flag: 'wx',
    mode: 0o600,
  });

  return {
    status: 'MANIFEST_PROMOTED',
    outputDir,
    manifestPath,
    sourceManifestSha256: manifestSha256,
    manifestSha256: nextManifestSha256,
    deployable: true,
    rebuildPerformed: false,
    ciJobId: nextCiBinding.jobId,
  };
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const result = promoteManifest(opts);
  console.log(JSON.stringify(result));
}

if (require.main === module) {
  try {
    main();
  } catch (err) {
    console.error(formatCliError(err, 'PROMOTE_FAILED'));
    process.exitCode = 1;
  }
}

module.exports = { parseArgs, promoteManifest };
