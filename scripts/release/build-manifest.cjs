'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const {
  SUPPORTED_PLATFORMS,
  SUPPORTED_DISTRIBUTIONS,
  SUPPORTED_BUILD_MODES,
  fail,
  sha256Buffer,
  sha256File,
  redactSecrets,
  formatCliError,
  isPinnedImageRef,
  isSha256Digest,
  extractDigestFromPinnedRef,
  evaluateDeployability,
  assertOutsideRepository,
  assertFullSha40,
  collectApplicationBinding,
  collectToolingBinding,
  inspectOciArchiveIdentity,
  verifyLoadedImageIdentity,
} = require('./lib/release-common.cjs');

const REPO_ROOT = path.resolve(__dirname, '../..');
const DEFAULT_NODE_BASE_IMAGE = 'node:22-bookworm-slim';
const DEFAULT_NGINX_BASE_IMAGE = 'nginx:stable-alpine';

function parseArgs(argv) {
  const opts = {
    mode: 'verification',
    buildImages: false,
    allowNonMainCandidate: false,
    viteApiUrl: '/api/v1',
    artifactLabel: 'release',
    nodeBaseImage: DEFAULT_NODE_BASE_IMAGE,
    nginxBaseImage: DEFAULT_NGINX_BASE_IMAGE,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) fail('MANIFEST_MISSING_ARG_VALUE', arg);
      i += 1;
      return argv[i];
    };
    if (arg === '--sha') opts.sha = next();
    else if (arg === '--output') opts.output = next();
    else if (arg === '--platform') opts.platform = next();
    else if (arg === '--distribution') opts.distribution = next();
    else if (arg === '--mode') opts.mode = next();
    else if (arg === '--node-base-image') opts.nodeBaseImage = next();
    else if (arg === '--nginx-base-image') opts.nginxBaseImage = next();
    else if (arg === '--registry') opts.registry = next();
    else if (arg === '--vite-api-url') opts.viteApiUrl = next();
    else if (arg === '--artifact-label') opts.artifactLabel = next();
    else if (arg === '--ci-run-id') opts.ciRunId = next();
    else if (arg === '--ci-attempt') opts.ciAttempt = next();
    else if (arg === '--ci-job-id') opts.ciJobId = next();
    else if (arg === '--ci-job-name') opts.ciJobName = next();
    else if (arg === '--ci-merge-sha') opts.ciMergeSha = next();
    else if (arg === '--build-images') opts.buildImages = true;
    else if (arg === '--allow-non-main-candidate') opts.allowNonMainCandidate = true;
    else fail('MANIFEST_UNKNOWN_ARG', arg);
  }
  return opts;
}

function hostPlatformString() {
  const archMap = { arm64: 'arm64', x64: 'amd64' };
  const osMap = { linux: 'linux', darwin: 'darwin', win32: 'windows' };
  return `${osMap[process.platform] || process.platform}/${archMap[process.arch] || process.arch}`;
}

function ensureCleanOutputDir(outputDir) {
  const target = assertOutsideRepository(outputDir, REPO_ROOT, 'MANIFEST');
  if (fs.existsSync(target)) {
    const stat = fs.lstatSync(target);
    if (!stat.isDirectory() || stat.isSymbolicLink()) fail('MANIFEST_OUTPUT_INVALID');
    if (fs.readdirSync(target).length > 0) fail('MANIFEST_OUTPUT_NONEMPTY_REFUSED');
  } else {
    fs.mkdirSync(target, { recursive: true, mode: 0o700 });
  }
  return target;
}

function exportCleanArchive(sha, destDir) {
  const tarBuf = execFileSync('git', ['archive', '--format=tar', sha], {
    cwd: REPO_ROOT,
    maxBuffer: 200 * 1024 * 1024,
  });
  const tarPath = path.join(destDir, 'source.tar');
  fs.writeFileSync(tarPath, tarBuf, { mode: 0o600 });
  const srcDir = path.join(destDir, 'src');
  fs.mkdirSync(srcDir, { recursive: true, mode: 0o700 });
  execFileSync('tar', ['-xf', tarPath, '-C', srcDir]);
  // Overlay pipeline tooling from current release checkout while keeping app source at exact releaseSha.
  for (const rel of ['deploy/release/backend.Dockerfile', 'deploy/release/frontend.Dockerfile', 'deploy/release/nginx.conf']) {
    const dst = path.join(srcDir, rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(path.join(REPO_ROOT, rel), dst);
  }
  return srcDir;
}

function resolvePlatformBaseDigest(baseRef, platform, spawnImpl = spawnSync) {
  const pinnedByDigest = isPinnedImageRef(baseRef);
  const requestedDigest = extractDigestFromPinnedRef(baseRef);
  if (!baseRef || !platform) {
    return {
      requested: baseRef || null,
      pinnedByDigest,
      requestedDigest,
      platformVerified: false,
      resolvedDigest: null,
      platform: platform || null,
      inspectReason: 'INVALID_ARGS',
    };
  }
  const res = spawnImpl('docker', ['buildx', 'imagetools', 'inspect', baseRef, '--raw'], { encoding: 'utf8' });
  if (res.error || res.status !== 0) {
    return {
      requested: baseRef,
      pinnedByDigest,
      requestedDigest,
      platformVerified: false,
      resolvedDigest: null,
      platform,
      inspectReason: 'INSPECT_FAILED',
    };
  }
  try {
    const [targetOs, targetArch] = platform.split('/');
    const parsed = JSON.parse(res.stdout);
    if (Array.isArray(parsed.manifests)) {
      const matched = parsed.manifests.find(
        m => m.platform?.os === targetOs && m.platform?.architecture === targetArch
      );
      if (matched?.digest && isSha256Digest(matched.digest)) {
        return {
          requested: baseRef,
          pinnedByDigest,
          requestedDigest,
          platformVerified: true,
          resolvedDigest: matched.digest,
          platform,
        };
      }
      return {
        requested: baseRef,
        pinnedByDigest,
        requestedDigest,
        platformVerified: false,
        resolvedDigest: null,
        platform,
        inspectReason: 'PLATFORM_NOT_FOUND_IN_INDEX',
      };
    }
    return {
      requested: baseRef,
      pinnedByDigest,
      requestedDigest,
      platformVerified: false,
      resolvedDigest: null,
      platform,
      inspectReason: 'MISSING_MULTIARCH_INDEX',
    };
  } catch {
    return {
      requested: baseRef,
      pinnedByDigest,
      requestedDigest,
      platformVerified: false,
      resolvedDigest: null,
      platform,
      inspectReason: 'INSPECT_PARSE_FAILED',
    };
  }
}

function buildOneService({
  name,
  dockerfileRel,
  contextDir,
  tag,
  platform,
  distribution,
  outputDir,
  baseImageRef,
  mode,
  buildArgs = [],
  spawnImpl = spawnSync,
  execImpl = execFileSync,
}) {
  const baseImage = resolvePlatformBaseDigest(baseImageRef, platform, spawnImpl);
  if ((mode === 'release' || baseImage.pinnedByDigest) && !baseImage.platformVerified) {
    fail(
      'MANIFEST_BASE_IMAGE_PLATFORM_UNVERIFIED',
      `${name}: cannot verify platform digest for ${baseImageRef} on ${platform} (${baseImage.inspectReason || 'UNVERIFIED'})`
    );
  }
  if (mode === 'release' && !baseImage.pinnedByDigest) {
    fail('MANIFEST_BASE_IMAGE_DIGEST_REQUIRED', `${name}: release mode requires pinned @sha256 digest`);
  }

  const args = ['buildx', 'build', '--platform', platform, '--load', '-f', path.join(contextDir, dockerfileRel), '-t', tag];
  for (const ba of buildArgs) {
    args.push('--build-arg', ba);
  }
  args.push(contextDir);

  const res = spawnImpl('docker', args, { encoding: 'utf8' });
  if (res.error || res.status !== 0) {
    const rawDetail = res.stderr || res.error?.message || '';
    fail('MANIFEST_DOCKER_BUILD_FAILED', `${name}: ${redactSecrets(rawDetail).trim()}`);
  }

  const fileName = `edutrack-${name}-${platform.replace('/', '-')}.tar`;
  const tarPath = path.join(outputDir, fileName);
  execImpl('docker', ['save', '-o', tarPath, tag]);
  const identity = inspectOciArchiveIdentity(tarPath, { expectedPlatform: platform });
  try {
    const images = JSON.parse(execImpl('docker', ['image', 'inspect', tag], { encoding: 'utf8' }));
    if (!Array.isArray(images) || images.length !== 1) fail('MANIFEST_BUILD_IDENTITY_MISMATCH');
    verifyLoadedImageIdentity(images[0], identity, 'MANIFEST_BUILD');
  } catch {
    fail('MANIFEST_BUILD_IDENTITY_MISMATCH');
  }
  const stat = fs.statSync(tarPath);
  const tarArchive = {
    file: fileName,
    bytes: stat.size,
    sha256: sha256File(tarPath),
  };

  return {
    localTag: tag,
    targetPlatform: platform,
    distribution,
    imageId: identity.configDigest,
    imageIdentity: {
      configDigest: identity.configDigest,
      ociManifestDigest: identity.ociManifestDigest,
      rootfsDiffIds: identity.rootfsDiffIds,
      platform: identity.platform,
    },
    registryDigest: null,
    tarArchive,
    baseImage,
  };
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  assertFullSha40(opts.sha, 'MANIFEST_INVALID_SHA');
  if (!SUPPORTED_BUILD_MODES.includes(opts.mode)) {
    fail('MANIFEST_UNSUPPORTED_MODE', opts.mode);
  }
  if (!SUPPORTED_PLATFORMS.includes(opts.platform)) {
    fail('MANIFEST_UNSUPPORTED_PLATFORM', opts.platform);
  }
  if (opts.distribution === 'registry') {
    fail('MANIFEST_REGISTRY_NOT_IMPLEMENTED', 'Registry distribution requires an approved registry target and buildx --push workflow; use oci-archive');
  }
  if (!SUPPORTED_DISTRIBUTIONS.includes(opts.distribution)) {
    fail('MANIFEST_UNSUPPORTED_DISTRIBUTION', opts.distribution);
  }
  if (opts.mode === 'release' && (!isPinnedImageRef(opts.nodeBaseImage) || !isPinnedImageRef(opts.nginxBaseImage))) {
    fail('MANIFEST_BASE_IMAGE_DIGEST_REQUIRED', 'Release mode requires @sha256:<64-hex> pinned --node-base-image and --nginx-base-image');
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(String(opts.artifactLabel ?? ''))) {
    fail('MANIFEST_INVALID_ARTIFACT_LABEL');
  }
  if (!opts.output) {
    fail('MANIFEST_OUTPUT_REQUIRED');
  }

  const outputDir = ensureCleanOutputDir(opts.output);
  const application = collectApplicationBinding(REPO_ROOT, opts.sha, {
    allowNonMainCandidate: opts.allowNonMainCandidate,
  });
  const pipelineTooling = collectToolingBinding(REPO_ROOT);
  const hostPlatform = hostPlatformString();
  const verificationScope =
    opts.platform === 'linux/arm64' && !hostPlatform.endsWith('/arm64')
      ? 'CROSS_ARCH_BUILD_OR_METADATA_ONLY_NOT_ARM64_RUNTIME_PROOF'
      : opts.buildImages
        ? 'BUILT_ON_MATCHING_ARCH_PENDING_TARGET_DEPLOY'
        : 'METADATA_ONLY_IMAGES_NOT_BUILT';

  const shortSha = opts.sha.slice(0, 12);
  let services;
  if (opts.buildImages) {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'edutrack-s8-build-'));
    try {
      const srcDir = exportCleanArchive(opts.sha, tempDir);
      services = {
        backend: buildOneService({
          name: 'backend',
          dockerfileRel: 'deploy/release/backend.Dockerfile',
          contextDir: srcDir,
          tag: `edutrack-backend:${shortSha}`,
          platform: opts.platform,
          distribution: opts.distribution,
          outputDir,
          baseImageRef: opts.nodeBaseImage,
          mode: opts.mode,
          buildArgs: [
            `NODE_BASE_IMAGE=${opts.nodeBaseImage}`,
            `RELEASE_ARTIFACT_LABEL=${opts.artifactLabel}`,
          ],
        }),
        frontend: buildOneService({
          name: 'frontend',
          dockerfileRel: 'deploy/release/frontend.Dockerfile',
          contextDir: srcDir,
          tag: `edutrack-frontend:${shortSha}`,
          platform: opts.platform,
          distribution: opts.distribution,
          outputDir,
          baseImageRef: opts.nginxBaseImage,
          mode: opts.mode,
          buildArgs: [
            `NODE_BASE_IMAGE=${opts.nodeBaseImage}`,
            `NGINX_BASE_IMAGE=${opts.nginxBaseImage}`,
            `VITE_API_URL=${opts.viteApiUrl}`,
            `RELEASE_ARTIFACT_LABEL=${opts.artifactLabel}`,
          ],
        }),
      };
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  } else {
    services = {
      backend: {
        localTag: null,
        targetPlatform: opts.platform,
        distribution: opts.distribution,
        imageId: null,
        registryDigest: null,
        tarArchive: null,
        baseImage: {
          requested: opts.nodeBaseImage,
          pinnedByDigest: isPinnedImageRef(opts.nodeBaseImage),
          requestedDigest: extractDigestFromPinnedRef(opts.nodeBaseImage),
          platformVerified: false,
          resolvedDigest: null,
          platform: opts.platform,
        },
      },
      frontend: {
        localTag: null,
        targetPlatform: opts.platform,
        distribution: opts.distribution,
        imageId: null,
        registryDigest: null,
        tarArchive: null,
        baseImage: {
          requested: opts.nginxBaseImage,
          pinnedByDigest: isPinnedImageRef(opts.nginxBaseImage),
          requestedDigest: extractDigestFromPinnedRef(opts.nginxBaseImage),
          platformVerified: false,
          resolvedDigest: null,
          platform: opts.platform,
        },
      },
    };
  }

  const ciBinding = {
    runId: opts.ciRunId || null,
    attempt: opts.ciAttempt || null,
    jobId: opts.ciJobId || null,
    jobIdStatus: opts.ciJobId ? 'PROVIDED' : 'PENDING',
    jobName: opts.ciJobName || null,
    mergeRefSha: opts.ciMergeSha || null,
  };

  const { deployable, blockingReasons } = evaluateDeployability({
    mode: opts.mode,
    imagesBuilt: opts.buildImages,
    distribution: opts.distribution,
    application,
    pipelineTooling,
    ciBinding,
    services,
  });

  const manifest = {
    version: 1,
    kind: 'EDUTRACK_S8_RELEASE_MANIFEST',
    generatedAtUtc: new Date().toISOString(),
    buildMode: opts.mode,
    imagesBuilt: opts.buildImages,
    deployable,
    deployabilityReasons: blockingReasons,
    targetPlatform: opts.platform,
    hostPlatform,
    verificationScope,
    distribution: opts.distribution,
    registry: null,
    artifactLabel: opts.artifactLabel,
    viteApiUrl: opts.viteApiUrl,
    application,
    pipelineTooling,
    ciBinding,
    services,
  };

  const manifestJson = JSON.stringify(manifest, null, 2) + '\n';
  const manifestSha256 = sha256Buffer(Buffer.from(manifestJson, 'utf8'));
  const manifestPath = path.join(outputDir, 'release-manifest.json');
  const checksumPath = path.join(outputDir, 'release-manifest.sha256');

  fs.writeFileSync(manifestPath, manifestJson, { flag: 'wx', mode: 0o600 });
  fs.writeFileSync(checksumPath, `${manifestSha256}  release-manifest.json\n`, { flag: 'wx', mode: 0o600 });

  console.log(
    JSON.stringify({
      status: 'MANIFEST_WRITTEN',
      outputDir,
      manifestPath,
      manifestSha256,
      buildMode: opts.mode,
      imagesBuilt: opts.buildImages,
      deployable,
      releaseSha: opts.sha,
      targetPlatform: opts.platform,
    })
  );
}

if (require.main === module) {
  try {
    main();
  } catch (err) {
    console.error(formatCliError(err, 'MANIFEST_BUILD_FAILED'));
    process.exitCode = 1;
  }
}

module.exports = { parseArgs, hostPlatformString, resolvePlatformBaseDigest, buildOneService };
