'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync, spawnSync } = require('node:child_process');

const DEFAULT_REPO_ROOT = path.resolve(__dirname, '../../..');
const SUPPORTED_PLATFORMS = ['linux/arm64', 'linux/amd64'];
// Registry distribution stays blocked until a target registry and buildx --push policy are approved.
const SUPPORTED_DISTRIBUTIONS = ['oci-archive'];
const SUPPORTED_BUILD_MODES = ['verification', 'release'];

function fail(code, detail) {
  const err = new Error(detail ? `${code}: ${detail}` : code);
  err.code = code;
  throw err;
}

function sha256Buffer(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function sha256File(filePath) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const hash = createHash('sha256');
    const chunk = Buffer.alloc(1024 * 1024);
    let bytes;
    while ((bytes = fs.readSync(fd, chunk, 0, chunk.length, null)) > 0) {
      hash.update(chunk.subarray(0, bytes));
    }
    return hash.digest('hex');
  } finally {
    fs.closeSync(fd);
  }
}

const STRICT_DIGEST = /^sha256:[a-f0-9]{64}$/;
const sameDigests = (a, b) => Array.isArray(a) && Array.isArray(b) &&
  a.length === b.length && a.every((value, i) => value === b[i]);

/** Read a Docker-save OCI graph without extracting files or buffering layers. */
function inspectOciArchiveIdentity(tarPath, { expectedPlatform, expectedConfigDigest } = {}) {
  if (!fs.lstatSync(tarPath).isFile() || fs.lstatSync(tarPath).isSymbolicLink()) fail('ARCHIVE_INVALID_FILE');
  const fd = fs.openSync(tarPath, 'r');
  try {
    const total = fs.fstatSync(fd).size;
    const chunk = Buffer.alloc(1024 * 1024);
    const entries = new Map();
    const seen = new Set();
    const read = (offset, size) => {
      if (!Number.isSafeInteger(size) || size < 0 || offset + size > total) fail('ARCHIVE_TRUNCATED');
      const buf = Buffer.alloc(size);
      let done = 0;
      while (done < size) {
        const n = fs.readSync(fd, buf, done, size - done, offset + done);
        if (!n) fail('ARCHIVE_TRUNCATED');
        done += n;
      }
      return buf;
    };
    const number = text => {
      if (!/^[0-7]+$/.test(text)) fail('ARCHIVE_INVALID_HEADER');
      const value = Number.parseInt(text, 8);
      if (!Number.isSafeInteger(value)) fail('ARCHIVE_INVALID_HEADER');
      return value;
    };
    const field = (buf, start, length) => buf.subarray(start, start + length).toString('utf8').split('\0')[0];
    const entryName = name => {
      const canonical = name.replace(/^\.\//, '').replace(/\/$/, '');
      if (!canonical || canonical.startsWith('/') || /[\\:\0\r\n]/.test(canonical) ||
          canonical.split('/').some(p => !p || p === '.' || p === '..')) fail('ARCHIVE_UNSAFE_PATH');
      return canonical;
    };
    const hashRange = (offset, size) => {
      const hash = createHash('sha256');
      for (let done = 0; done < size;) {
        const n = fs.readSync(fd, chunk, 0, Math.min(chunk.length, size - done), offset + done);
        if (!n) fail('ARCHIVE_TRUNCATED');
        hash.update(chunk.subarray(0, n));
        done += n;
      }
      return `sha256:${hash.digest('hex')}`;
    };
    let offset = 0;
    let pax = null;
    let ended = false;
    while (offset + 512 <= total) {
      const h = read(offset, 512);
      if (h.every(b => b === 0)) {
        if (pax || offset + 1024 > total || !read(offset + 512, 512).every(b => b === 0)) fail('ARCHIVE_INVALID_END');
        for (let p = offset + 1024; p < total;) {
          const n = fs.readSync(fd, chunk, 0, Math.min(chunk.length, total - p), p);
          if (!n || !chunk.subarray(0, n).every(b => b === 0)) fail('ARCHIVE_TRAILING_DATA');
          p += n;
        }
        ended = true;
        break;
      }
      const checksum = number(field(h, 148, 8).trim());
      const actual = h.reduce((sum, b, i) => sum + (i >= 148 && i < 156 ? 32 : b), 0);
      if (checksum !== actual) fail('ARCHIVE_HEADER_CHECKSUM_MISMATCH');
      const magic = field(h, 257, 6);
      if (magic && magic !== 'ustar' && magic !== 'ustar ') fail('ARCHIVE_UNSUPPORTED_HEADER');
      const type = String.fromCharCode(h[156] || 48);
      let size = number(field(h, 124, 12).trim());
      let name = [field(h, 345, 155), field(h, 0, 100)].filter(Boolean).join('/');
      if (type !== 'x' && pax) {
        name = pax.path ?? name;
        if (pax.size !== undefined) {
          if (!/^\d+$/.test(pax.size)) fail('ARCHIVE_INVALID_PAX');
          size = Number(pax.size);
        }
        pax = null;
      }
      name = entryName(name);
      if (seen.has(name)) fail('ARCHIVE_DUPLICATE_ENTRY');
      seen.add(name);
      if (seen.size > 100000 || !Number.isSafeInteger(size) || size < 0) fail('ARCHIVE_LIMIT_EXCEEDED');
      const dataOffset = offset + 512;
      if (dataOffset + Math.ceil(size / 512) * 512 > total) fail('ARCHIVE_TRUNCATED');
      if (type === 'x') {
        if (pax || size > 1024 * 1024) fail('ARCHIVE_INVALID_PAX');
        const buf = read(dataOffset, size);
        pax = Object.create(null);
        for (let p = 0; p < buf.length;) {
          const space = buf.indexOf(32, p);
          const lenText = buf.subarray(p, space).toString('ascii');
          if (space < p || !/^[1-9]\d*$/.test(lenText)) fail('ARCHIVE_INVALID_PAX');
          const length = Number(lenText);
          if (!Number.isSafeInteger(length) || length <= space - p + 2 || p + length > buf.length || buf[p + length - 1] !== 10) fail('ARCHIVE_INVALID_PAX');
          const record = buf.subarray(space + 1, p + length - 1).toString('utf8');
          const eq = record.indexOf('=');
          if (eq <= 0) fail('ARCHIVE_INVALID_PAX');
          const key = record.slice(0, eq);
          if (key in pax || /sparse|linkpath/i.test(key)) fail('ARCHIVE_INVALID_PAX');
          pax[key] = record.slice(eq + 1);
          p += length;
        }
      } else if (type === '0') {
        entries.set(name, { offset: dataOffset, size, digest: /^blobs\/sha256\/[a-f0-9]{64}$/.test(name) ? hashRange(dataOffset, size) : null });
      } else if (type !== '5' || size !== 0) {
        fail('ARCHIVE_UNSUPPORTED_ENTRY_TYPE');
      }
      offset = dataOffset + Math.ceil(size / 512) * 512;
    }
    if (!ended) fail('ARCHIVE_INVALID_END');
    const json = name => {
      const entry = entries.get(name);
      if (!entry || entry.size > 8 * 1024 * 1024) fail('ARCHIVE_INVALID_JSON_ENTRY');
      try { return JSON.parse(read(entry.offset, entry.size).toString('utf8')); }
      catch { fail('ARCHIVE_INVALID_JSON'); }
    };
    const descriptor = (d, kind) => {
      if (!d || !STRICT_DIGEST.test(d.digest) || !Number.isSafeInteger(d.size) || d.size < 0) fail(`ARCHIVE_${kind}_DIGEST_MISMATCH`);
      const name = `blobs/sha256/${d.digest.slice(7)}`;
      const entry = entries.get(name);
      if (!entry || entry.size !== d.size || entry.digest !== d.digest) fail(`ARCHIVE_${kind}_DIGEST_MISMATCH`);
      return name;
    };
    const index = json('index.json');
    const docker = json('manifest.json');
    if (!Array.isArray(index?.manifests) || index.manifests.length !== 1) fail('ARCHIVE_AMBIGUOUS_INDEX');
    if (!Array.isArray(docker) || docker.length !== 1) fail('ARCHIVE_AMBIGUOUS_DOCKER_MANIFEST');
    const selected = index.manifests[0];
    const manifest = json(descriptor(selected, 'MANIFEST'));
    if (manifest?.manifests || /index|manifest.list/.test(selected.mediaType || '')) fail('ARCHIVE_UNSUPPORTED_NESTED_INDEX');
    if (index.schemaVersion !== 2 || manifest?.schemaVersion !== 2 || selected.mediaType !== 'application/vnd.oci.image.manifest.v1+json' ||
        manifest.mediaType !== 'application/vnd.oci.image.manifest.v1+json' || manifest.config?.mediaType !== 'application/vnd.oci.image.config.v1+json') fail('ARCHIVE_UNSUPPORTED_MEDIA_TYPE');
    const configName = descriptor(manifest.config, 'CONFIG');
    if (!Array.isArray(manifest.layers) || !manifest.layers.length) fail('ARCHIVE_INVALID_LAYERS');
    const layerNames = manifest.layers.map(layer => {
      if (!['application/vnd.oci.image.layer.v1.tar', 'application/vnd.oci.image.layer.v1.tar+gzip', 'application/vnd.oci.image.layer.v1.tar+zstd'].includes(layer?.mediaType)) fail('ARCHIVE_UNSUPPORTED_MEDIA_TYPE');
      return descriptor(layer, 'LAYER');
    });
    if (docker[0]?.Config !== configName) fail('ARCHIVE_CONFIG_CROSSCHECK_MISMATCH');
    if (!sameDigests(docker[0]?.Layers, layerNames)) fail('ARCHIVE_LAYERS_CROSSCHECK_MISMATCH');
    // Also reject mismatched unreferenced content-addressed blobs.
    for (const [name, entry] of entries) {
      if (entry.digest && entry.digest !== `sha256:${name.slice('blobs/sha256/'.length)}`) fail('ARCHIVE_BLOB_DIGEST_MISMATCH');
    }
    const config = json(configName);
    const platform = normalizePlatform(config?.os, config?.architecture);
    if (!SUPPORTED_PLATFORMS.includes(platform) || (expectedPlatform && platform !== expectedPlatform) ||
        (selected.platform && normalizePlatform(selected.platform.os, selected.platform.architecture) !== platform)) fail('ARCHIVE_PLATFORM_MISMATCH');
    const rootfsDiffIds = config.rootfs?.diff_ids;
    if (config.rootfs?.type !== 'layers' || !Array.isArray(rootfsDiffIds) || rootfsDiffIds.length !== manifest.layers.length || !rootfsDiffIds.every(d => STRICT_DIGEST.test(d))) fail('ARCHIVE_INVALID_ROOTFS_DIFF_IDS');
    manifest.layers.forEach((layer, i) => {
      if (layer.mediaType === 'application/vnd.oci.image.layer.v1.tar' && rootfsDiffIds[i] !== layer.digest) fail('ARCHIVE_UNCOMPRESSED_DIFF_ID_MISMATCH');
    });
    if (expectedConfigDigest && manifest.config.digest !== expectedConfigDigest) fail('ARCHIVE_EXPECTED_CONFIG_MISMATCH');
    return { configDigest: manifest.config.digest, ociManifestDigest: selected.digest, platform,
      rootfsDiffIds, layerDigests: manifest.layers.map(l => l.digest), repoTags: docker[0].RepoTags || [] };
  } finally { fs.closeSync(fd); }
}

function verifyLoadedImageIdentity(img, identity, codePrefix) {
  if (normalizePlatform(img?.Os, img?.Architecture) !== identity.platform) fail(`${codePrefix}_PLATFORM_MISMATCH`);
  if (!sameDigests(img?.RootFS?.Layers, identity.rootfsDiffIds)) fail(`${codePrefix}_LAYERS_MISMATCH`);
  if (img?.Descriptor && img.Descriptor.digest !== identity.ociManifestDigest) fail(`${codePrefix}_ID_MISMATCH`);
  if (img?.Id === identity.configDigest) return 'classic-config-digest';
  if (img?.Id === identity.ociManifestDigest) return 'containerd-oci-manifest-digest';
  fail(`${codePrefix}_ID_MISMATCH`);
}

/**
 * Redacts potential secrets, connection URIs, Bearer/Basic tokens, GitHub PATs, and CLI secret flags from logs.
 */
function redactSecrets(text) {
  return String(text ?? '')
    .replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, 'postgresql://[REDACTED]')
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/-]+=*/gi, '$1 [REDACTED]')
    .replace(/\bgh[pousr]_[A-Za-z0-9_]+\b/g, '[REDACTED]')
    .replace(
      /\b(JWT_ACCESS_SECRET|JWT_REFRESH_SECRET|DATABASE_URL|PGPASSWORD|PASSWORD|TOKEN|SECRET|API_KEY)\s*=\s*([^\s'"]+)/gi,
      '$1=[REDACTED]'
    )
    .replace(/(--password)(?:\s+|=)([^\s'"]+)/gi, '$1=[REDACTED]');
}

/**
 * Formats an error message safely for stderr/logs without leaking secrets.
 */
function formatCliError(err, fallbackCode = 'RELEASE_COMMAND_FAILED') {
  if (!err) return fallbackCode;
  const raw = err.code ? err.message || err.code : `${fallbackCode}: ${err.message || String(err)}`;
  return redactSecrets(raw);
}

function isPinnedImageRef(ref) {
  return typeof ref === 'string' && /@sha256:[a-f0-9]{64}$/.test(ref.trim());
}

function isPositiveIntString(val) {
  if (typeof val === 'number') return Number.isInteger(val) && val > 0;
  if (typeof val === 'string') return /^[1-9]\d*$/.test(val.trim());
  return false;
}

function isSha256Digest(val) {
  return typeof val === 'string' && /^(?:sha256:)?[a-f0-9]{64}$/.test(val.trim());
}

function extractDigestFromPinnedRef(ref) {
  if (!isPinnedImageRef(ref)) return null;
  const match = ref.trim().match(/@(sha256:[a-f0-9]{64})$/);
  return match ? match[1] : null;
}

/**
 * Evaluates whether a manifest satisfies all release deployability gates.
 */
function evaluateDeployability({
  mode,
  buildMode,
  imagesBuilt,
  distribution,
  application,
  pipelineTooling,
  ciBinding,
  services,
}) {
  const effectiveMode = mode || buildMode;
  const blockingReasons = [];
  if (effectiveMode !== 'release') blockingReasons.push('NON_RELEASE_MODE');
  if (imagesBuilt !== true) blockingReasons.push('IMAGES_NOT_BUILT');
  if (!SUPPORTED_DISTRIBUTIONS.includes(distribution)) {
    blockingReasons.push('UNSUPPORTED_DISTRIBUTION');
  }
  if (application?.onMain !== true) blockingReasons.push('COMMIT_NOT_ON_MAIN');
  if (pipelineTooling?.toolingDirty !== false) blockingReasons.push('TOOLING_DIRTY');

  const validCi =
    ciBinding &&
    isPositiveIntString(ciBinding.runId) &&
    isPositiveIntString(ciBinding.attempt) &&
    isPositiveIntString(ciBinding.jobId) &&
    /^[a-f0-9]{40}$/.test(String(ciBinding.mergeRefSha ?? ''));
  if (!validCi) blockingReasons.push('CI_BINDING_INCOMPLETE');

  for (const svcName of ['backend', 'frontend']) {
    const tag = svcName.toUpperCase();
    const svc = services?.[svcName];
    if (!svc || !/^sha256:[a-f0-9]{64}$/.test(String(svc.imageId ?? ''))) {
      blockingReasons.push(`MISSING_IMAGE_ID_${tag}`);
    }
    if (svc && Object.hasOwn(svc, 'imageIdentity')) {
      const id = svc.imageIdentity;
      if (!id || id.configDigest !== svc.imageId || !STRICT_DIGEST.test(id.ociManifestDigest) ||
          !SUPPORTED_PLATFORMS.includes(id.platform) || id.platform !== svc.targetPlatform ||
          !Array.isArray(id.rootfsDiffIds) || !id.rootfsDiffIds.length || !id.rootfsDiffIds.every(d => STRICT_DIGEST.test(d))) {
        blockingReasons.push(`INVALID_IMAGE_IDENTITY_${tag}`);
      }
    }
    const tar = svc?.tarArchive;
    const validTar =
      tar &&
      typeof tar.file === 'string' &&
      tar.file.length > 0 &&
      Number.isInteger(tar.bytes) &&
      tar.bytes > 0 &&
      /^[a-f0-9]{64}$/.test(String(tar.sha256 ?? ''));
    if (!validTar) {
      blockingReasons.push(`MISSING_TAR_ARCHIVE_${tag}`);
    }
    if (svc?.baseImage?.pinnedByDigest !== true) {
      blockingReasons.push(`BASE_IMAGE_NOT_PINNED_${tag}`);
    }
    if (svc?.baseImage?.platformVerified !== true) {
      blockingReasons.push(`BASE_IMAGE_PLATFORM_UNVERIFIED_${tag}`);
    }
    if (!isSha256Digest(svc?.baseImage?.resolvedDigest)) {
      blockingReasons.push(`MISSING_BASE_IMAGE_DIGEST_${tag}`);
    }
  }

  return {
    deployable: blockingReasons.length === 0,
    blockingReasons,
  };
}

/**
 * Ensures a path is absolute, resolves symlinks safely, and sits strictly outside the repository root.
 */
function assertOutsideRepository(targetPath, repoRoot, codePrefix = 'RELEASE') {
  if (!targetPath || !path.isAbsolute(targetPath)) {
    fail(`${codePrefix}_ABSOLUTE_PATH_REQUIRED`);
  }
  const resolvedTarget = path.resolve(targetPath);
  const resolvedRoot = fs.realpathSync(repoRoot);
  let ancestor = resolvedTarget;
  while (!fs.existsSync(ancestor)) {
    const parent = path.dirname(ancestor);
    if (parent === ancestor) break;
    ancestor = parent;
  }
  const realTarget = path.resolve(fs.realpathSync(ancestor), path.relative(ancestor, resolvedTarget));
  // Windows paths are case-insensitive, including drive-letter casing.
  const comparisonTarget = path.sep === '\\' ? realTarget.toLowerCase() : realTarget;
  const comparisonRoot = path.sep === '\\' ? resolvedRoot.toLowerCase() : resolvedRoot;
  if (
    comparisonTarget === comparisonRoot ||
    comparisonTarget.startsWith(comparisonRoot + path.sep) ||
    /[\r\n']/.test(realTarget)
  ) {
    fail(`${codePrefix}_OUTSIDE_REPOSITORY_REQUIRED`);
  }
  if (fs.existsSync(resolvedTarget) && fs.lstatSync(resolvedTarget).isSymbolicLink()) {
    fail(`${codePrefix}_SYMLINK_REFUSED`);
  }
  return realTarget;
}

/**
 * Verifies POSIX directory (0700) or file (0600) permissions and rejects symlinks.
 */
function assertPrivateMode(targetPath, isDir = false, codePrefix = 'RELEASE') {
  const stat = fs.lstatSync(targetPath);
  if (stat.isSymbolicLink() || (isDir ? !stat.isDirectory() : !stat.isFile())) {
    fail(`${codePrefix}_INVALID_FILE_TYPE`);
  }
  if (process.platform !== 'win32' && (stat.mode & 0o077)) {
    fail(`${codePrefix}_INSECURE_PERMISSIONS`);
  }
}

function git(repoRoot, args, options = {}) {
  return execFileSync('git', args, {
    cwd: repoRoot,
    encoding: options.encoding ?? 'utf8',
    maxBuffer: 50 * 1024 * 1024,
  });
}

function assertFullSha40(sha, code = 'RELEASE_INVALID_SHA') {
  if (!/^[a-f0-9]{40}$/.test(String(sha ?? ''))) {
    fail(code, 'Expected 40-character lowercase git SHA');
  }
  return sha;
}

function resolveMainRef(repoRoot, preferredRef = process.env.RELEASE_MAIN_REF) {
  const candidates = [preferredRef, 'refs/heads/main', 'refs/remotes/origin/main']
    .map(r => (typeof r === 'string' ? r.trim() : ''))
    .filter(Boolean);
  for (const ref of candidates) {
    try {
      const sha = git(repoRoot, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]).trim();
      if (/^[a-f0-9]{40}$/.test(sha)) {
        return { ref, sha };
      }
    } catch {
      // Try next candidate ref.
    }
  }
  return null;
}

/**
 * Collects immutable Git tree and lockfile SHA bindings for a committed application SHA.
 */
function collectApplicationBinding(repoRoot, releaseSha, { allowNonMainCandidate = false, mainRef = null } = {}) {
  assertFullSha40(releaseSha, 'RELEASE_INVALID_SHA');
  try {
    git(repoRoot, ['cat-file', '-e', `${releaseSha}^{commit}`]);
  } catch {
    fail('RELEASE_COMMIT_NOT_FOUND', releaseSha);
  }

  const resolvedMain = resolveMainRef(repoRoot, mainRef);
  if (!resolvedMain && !allowNonMainCandidate) {
    fail('RELEASE_MAIN_REF_NOT_FOUND', 'Neither local main nor origin/main ref was found');
  }

  let onMain = false;
  if (resolvedMain) {
    try {
      execFileSync('git', ['merge-base', '--is-ancestor', releaseSha, resolvedMain.ref], { cwd: repoRoot });
      onMain = true;
    } catch {
      onMain = false;
    }
  }
  if (!onMain && !allowNonMainCandidate) {
    fail('RELEASE_COMMIT_NOT_ON_MAIN', releaseSha);
  }

  const trees = {};
  for (const dir of ['backend', 'frontend', 'migrations']) {
    trees[dir] = git(repoRoot, ['rev-parse', `${releaseSha}:${dir}`]).trim();
  }

  const lockfiles = {};
  for (const lf of ['backend/package-lock.json', 'frontend/package-lock.json']) {
    const buf = execFileSync('git', ['show', `${releaseSha}:${lf}`], {
      cwd: repoRoot,
      maxBuffer: 50 * 1024 * 1024,
    });
    lockfiles[lf] = { bytes: buf.length, sha256: sha256Buffer(buf) };
  }

  return {
    releaseSha,
    onMain,
    mainRef: resolvedMain?.ref || null,
    mainRefSha: resolvedMain?.sha || null,
    trees,
    lockfiles,
  };
}

/**
 * Collects separate pipeline tooling commit/dirty state and file SHA-256 hashes.
 */
function collectToolingBinding(repoRoot) {
  const toolingCommitSha = git(repoRoot, ['rev-parse', 'HEAD']).trim();
  const statusOut = git(repoRoot, ['status', '--porcelain', '--', 'deploy/release', 'scripts/release']).trim();
  const toolingDirty = statusOut.length > 0;

  const trackedAndLocalFiles = [
    'deploy/release/backend.Dockerfile',
    'deploy/release/frontend.Dockerfile',
    'deploy/release/nginx.conf',
    'deploy/release/docker-compose.release.yml',
    'deploy/release/docker-compose.ci-db.yml',
    'scripts/release/lib/release-common.cjs',
    'scripts/release/build-manifest.cjs',
    'scripts/release/promote-manifest.cjs',
    'scripts/release/smoke.cjs',
    'scripts/release/deploy.cjs',
    'scripts/release/rollback.cjs',
  ];

  const files = {};
  for (const rel of trackedAndLocalFiles) {
    const abs = path.join(repoRoot, rel);
    if (fs.existsSync(abs)) {
      files[rel] = sha256File(abs);
    }
  }

  return { toolingCommitSha, toolingDirty, files };
}

/**
 * Creates an initial 3-slot release state tracking activeRelease, rollbackTarget, and lastFailedAttempt.
 */
function createInitialState(targetAlias, { composeProject = null, dbTargetFingerprint = null } = {}) {
  if (!targetAlias || typeof targetAlias !== 'string') {
    fail('STATE_TARGET_ALIAS_REQUIRED');
  }
  return {
    version: 1,
    targetAlias,
    composeProject,
    dbTargetFingerprint,
    activeRelease: null,
    rollbackTarget: null,
    lastFailedAttempt: null,
    history: [],
  };
}

function summarizeRelease(release) {
  if (!release || !release.releaseSha || !release.manifestSha256) {
    fail('STATE_RELEASE_REFERENCE_INVALID');
  }
  return {
    releaseSha: release.releaseSha,
    manifestSha256: release.manifestSha256,
    targetPlatform: release.targetPlatform || null,
    distribution: release.distribution || null,
    composeProject: release.composeProject || null,
    migrationsTreeSha: release.migrationsTreeSha || null,
    dbName: release.dbName || null,
    dbHost: release.dbHost || null,
    dbPort: release.dbPort ?? null,
    dbSchema: release.dbSchema || null,
    dbRole: release.dbRole || null,
    dbTargetFingerprint: release.dbTargetFingerprint || null,
    backendImageId: release.backendImageId || null,
    frontendImageId: release.frontendImageId || null,
    backendOciManifestDigest: release.backendOciManifestDigest || null,
    frontendOciManifestDigest: release.frontendOciManifestDigest || null,
    backendLoadedStoreId: release.backendLoadedStoreId || null,
    frontendLoadedStoreId: release.frontendLoadedStoreId || null,
    backendStoreIdentityType: release.backendStoreIdentityType || null,
    frontendStoreIdentityType: release.frontendStoreIdentityType || null,
    executionTooling: release.executionTooling || null,
    backendRegistryDigest: release.backendRegistryDigest || null,
    frontendRegistryDigest: release.frontendRegistryDigest || null,
  };
}

/**
 * Advances activeRelease ONLY after post-deploy health and smoke checks pass.
 */
function recordDeploySuccess(state, release, { at = new Date().toISOString(), gate50Ref = null } = {}) {
  const nextActive = summarizeRelease(release);
  const nextRollback = state.activeRelease ? { ...state.activeRelease } : state.rollbackTarget;
  return {
    ...state,
    activeRelease: nextActive,
    rollbackTarget: nextRollback,
    lastFailedAttempt: null,
    history: [
      ...state.history,
      {
        event: 'DEPLOY_PASS',
        at,
        release: nextActive,
        previousActive: state.activeRelease,
        gate50Ref,
      },
    ],
  };
}

/**
 * Preserves activeRelease and rollbackTarget while keeping full failure evidence in history.
 */
function recordDeployFailure(state, attemptedRelease, { at = new Date().toISOString(), reason = 'DEPLOY_FAILED', gate = null } = {}) {
  const attemptSummary = summarizeRelease(attemptedRelease);
  const failedRecord = {
    event: 'DEPLOY_FAILED',
    at,
    gate,
    reason: redactSecrets(reason),
    attempted: attemptSummary,
    preservedActive: state.activeRelease,
  };
  return {
    ...state,
    lastFailedAttempt: failedRecord,
    history: [...state.history, failedRecord],
  };
}

/**
 * Selects the correct target release for rollback:
 * - Failed deploy recovery -> activeRelease (known good release before the failed attempt)
 * - Intentional rollback of a healthy active release -> rollbackTarget (previous good release, e.g. v1 when v2 is active)
 * - First deploy failed (activeRelease === null) -> throws ROLLBACK_NO_COMPATIBLE_RELEASE
 */
function selectRollbackPlan(state, { mode = 'auto' } = {}) {
  if (!['auto', 'recover-failed-deploy', 'rollback-active'].includes(mode)) {
    fail('ROLLBACK_INVALID_MODE', mode);
  }
  const effectiveMode =
    mode === 'auto'
      ? state.lastFailedAttempt
        ? 'recover-failed-deploy'
        : 'rollback-active'
      : mode;

  if (effectiveMode === 'recover-failed-deploy') {
    if (!state.activeRelease) {
      fail('ROLLBACK_NO_COMPATIBLE_RELEASE', 'No prior activeRelease exists to recover from failed deploy');
    }
    return {
      mode: effectiveMode,
      reason: 'Recovering to activeRelease active before failed attempt',
      targetRelease: state.activeRelease,
      dbAction: 'NONE_NO_RESTORE_OR_DROP',
    };
  }

  if (!state.rollbackTarget) {
    fail('ROLLBACK_NO_COMPATIBLE_RELEASE', 'No prior rollbackTarget exists behind current activeRelease');
  }
  return {
    mode: effectiveMode,
    reason: 'Rolling back activeRelease to prior compatible rollbackTarget',
    targetRelease: state.rollbackTarget,
    dbAction: 'NONE_NO_RESTORE_OR_DROP',
  };
}

/**
 * Updates release state ONLY after post-rollback health and smoke verification passes.
 */
function recordRollbackSuccess(state, plan, { at = new Date().toISOString(), smokePassed = false } = {}) {
  if (!smokePassed) {
    fail('ROLLBACK_HEALTH_SMOKE_REQUIRED');
  }
  const target = summarizeRelease(plan.targetRelease);
  const nextRollbackTarget =
    plan.mode === 'recover-failed-deploy' ? state.rollbackTarget : null;
  return {
    ...state,
    activeRelease: target,
    rollbackTarget: nextRollbackTarget,
    lastFailedAttempt: null,
    history: [
      ...state.history,
      {
        event: 'ROLLBACK_PASS',
        at,
        mode: plan.mode,
        restoredRelease: target,
        previousActive: state.activeRelease,
      },
    ],
  };
}

function recordRollbackFailure(state, plan, { at = new Date().toISOString(), reason = 'ROLLBACK_FAILED' } = {}) {
  return {
    ...state,
    history: [
      ...state.history,
      {
        event: 'ROLLBACK_FAILED',
        at,
        mode: plan.mode,
        targetRelease: plan.targetRelease,
        reason: redactSecrets(reason),
      },
    ],
  };
}

function parseKvEnvContent(content) {
  const vars = {};
  for (const rawLine of String(content || '').split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
      (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
    ) {
      val = val.slice(1, -1);
    }
    vars[key] = val;
  }
  return vars;
}

function computeDbTargetFingerprint({ dbHost, dbPort, dbName, dbSchema, dbRole }) {
  return sha256Buffer(
    Buffer.from(
      JSON.stringify({
        dbHost: String(dbHost || '').toLowerCase(),
        dbPort: Number(dbPort || 5432),
        dbName: String(dbName || ''),
        dbSchema: String(dbSchema || 'public'),
        dbRole: String(dbRole || ''),
      }),
      'utf8'
    )
  );
}

/**
 * Validates a private runtime env file without ever returning secret values.
 * Unconditionally forbids Neon targets and extracts non-secret DB target identity.
 */
function validateRuntimeEnvFile(envPath, repoRoot = DEFAULT_REPO_ROOT) {
  if (!envPath) fail('DEPLOY_ENV_PATH_REQUIRED');
  const resolved = assertOutsideRepository(envPath, repoRoot, 'DEPLOY_ENV');
  if (!fs.existsSync(resolved)) fail('DEPLOY_ENV_NOT_FOUND');
  assertPrivateMode(resolved, false, 'DEPLOY_ENV');
  const content = fs.readFileSync(resolved, 'utf8');
  const vars = parseKvEnvContent(content);
  if (vars.NODE_ENV !== 'production') {
    fail('DEPLOY_ENV_INVALID_NODE_ENV', 'NODE_ENV must be production');
  }
  const dbUrl = String(vars.DATABASE_URL || '');
  let parsedUrl;
  try {
    parsedUrl = new URL(dbUrl);
  } catch {
    fail('DEPLOY_ENV_INVALID_DATABASE_URL', 'DATABASE_URL must be a valid postgres/postgresql URL');
  }
  if (!['postgres:', 'postgresql:'].includes(parsedUrl.protocol) || !parsedUrl.hostname) {
    fail('DEPLOY_ENV_INVALID_DATABASE_URL', 'DATABASE_URL must be a valid postgres/postgresql URL');
  }
  const dbHost = parsedUrl.hostname.toLowerCase();
  const dbPort = parsedUrl.port ? Number(parsedUrl.port) : 5432;
  if (!Number.isInteger(dbPort) || dbPort <= 0 || dbPort > 65535) {
    fail('DEPLOY_ENV_INVALID_DATABASE_URL', 'DATABASE_URL contains an invalid port');
  }
  const dbName = parsedUrl.pathname.replace(/^\/+/, '').split('/')[0];
  if (!dbName) {
    fail('DEPLOY_ENV_INVALID_DATABASE_URL', 'DATABASE_URL must include a database name');
  }
  const dbRole = decodeURIComponent(parsedUrl.username || '');
  if (!dbRole) {
    fail('DEPLOY_ENV_INVALID_DATABASE_URL', 'DATABASE_URL must include a database role');
  }
  const dbSchema = 'public';
  if (dbHost === 'neon.tech' || dbHost.endsWith('.neon.tech')) {
    fail('DEPLOY_FORBIDDEN_NEON_TARGET', 'Neon targets are strictly forbidden by Sprint 8 release policy');
  }
  // This release path supports only the public schema and no startup overrides.
  // pg ignores ?schema=, while options/other query keys can override connection
  // identity or search_path. Reject them rather than attest a URL label as an
  // effective server schema. Gate #50 still requires target-owner preflight.
  if ([...parsedUrl.searchParams.keys()].some(key => key !== 'sslmode')) {
    fail('DEPLOY_ENV_UNSUPPORTED_DB_QUERY', 'Only sslmode is supported; schema/options/identity overrides require a separately reviewed target');
  }
  if (Object.keys(vars).some(key => /^PG/i.test(key))) {
    fail('DEPLOY_ENV_UNSUPPORTED_PG_OVERRIDE', 'Runtime DB configuration must use DATABASE_URL without PG startup overrides');
  }
  const dbTargetFingerprint = computeDbTargetFingerprint({
    dbHost,
    dbPort,
    dbName,
    dbSchema,
    dbRole,
  });
  const accessSecret = String(vars.JWT_ACCESS_SECRET || '');
  const refreshSecret = String(vars.JWT_REFRESH_SECRET || '');
  if (accessSecret.length < 32 || /dev|test|changeme|placeholder|default/i.test(accessSecret)) {
    fail('DEPLOY_ENV_WEAK_JWT_ACCESS_SECRET');
  }
  if (refreshSecret.length < 32 || /dev|test|changeme|placeholder|default/i.test(refreshSecret)) {
    fail('DEPLOY_ENV_WEAK_JWT_REFRESH_SECRET');
  }
  if (accessSecret === refreshSecret) {
    fail('DEPLOY_ENV_DUPLICATE_JWT_SECRETS');
  }
  return {
    envPath: resolved,
    nodeEnv: 'production',
    dbHost,
    dbPort,
    dbName,
    dbSchema,
    dbRole,
    dbTargetFingerprint,
    targetDbClass: 'non-neon-postgres',
    keysPresent: Object.keys(vars).sort(),
  };
}

/**
 * Validates Gate #50 receipt JSON with full target/Compose/DB-identity/schema/artifact/verifier bindings.
 */
function validateGate50(gate50Path, expected = {}) {
  if (!gate50Path) fail('DEPLOY_GATE50_PATH_REQUIRED');
  const resolved = path.resolve(gate50Path);
  if (!fs.existsSync(resolved)) fail('DEPLOY_GATE50_NOT_FOUND');
  assertPrivateMode(resolved, false, 'DEPLOY_GATE50');
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(resolved, 'utf8'));
  } catch (err) {
    fail('DEPLOY_GATE50_INVALID_JSON', err.message);
  }
  if (!parsed || parsed.kind !== 'EDUTRACK_GATE50_RECEIPT') {
    fail('DEPLOY_GATE50_INVALID_KIND');
  }
  if (parsed.gate50Approved !== true) {
    fail('DEPLOY_GATE50_NOT_APPROVED');
  }
  if (parsed.operatorVerified !== true) {
    fail('DEPLOY_GATE50_OPERATOR_UNVERIFIED');
  }
  if (typeof parsed.verifiedBy !== 'string' || parsed.verifiedBy.trim().length < 2) {
    fail('DEPLOY_GATE50_MISSING_VERIFIER');
  }
  if (typeof parsed.targetAlias !== 'string' || parsed.targetAlias.trim().length === 0) {
    fail('DEPLOY_GATE50_MISSING_TARGET_ALIAS');
  }
  if (expected.targetAlias && parsed.targetAlias !== expected.targetAlias) {
    fail('DEPLOY_GATE50_TARGET_MISMATCH', `${parsed.targetAlias} != ${expected.targetAlias}`);
  }
  if (typeof parsed.composeProject !== 'string' || parsed.composeProject.trim().length === 0) {
    fail('DEPLOY_GATE50_MISSING_COMPOSE_PROJECT');
  }
  if (expected.composeProject && parsed.composeProject !== expected.composeProject) {
    fail('DEPLOY_GATE50_COMPOSE_PROJECT_MISMATCH', `${parsed.composeProject} != ${expected.composeProject}`);
  }
  if (expected.targetPlatform && parsed.targetPlatform !== expected.targetPlatform) {
    fail('DEPLOY_GATE50_PLATFORM_MISMATCH', `${parsed.targetPlatform} != ${expected.targetPlatform}`);
  }
  if (typeof parsed.dbName !== 'string' || parsed.dbName.trim().length === 0) {
    fail('DEPLOY_GATE50_MISSING_DB_NAME');
  }
  if (expected.dbName && parsed.dbName !== expected.dbName) {
    fail('DEPLOY_GATE50_DB_MISMATCH', `${parsed.dbName} != ${expected.dbName}`);
  }
  if (typeof parsed.dbHost !== 'string' || parsed.dbHost.trim().length === 0) {
    fail('DEPLOY_GATE50_MISSING_DB_HOST');
  }
  if (expected.dbHost && parsed.dbHost.toLowerCase() !== expected.dbHost.toLowerCase()) {
    fail('DEPLOY_GATE50_DB_HOST_MISMATCH', `${parsed.dbHost} != ${expected.dbHost}`);
  }
  if (!Number.isInteger(Number(parsed.dbPort)) || Number(parsed.dbPort) <= 0) {
    fail('DEPLOY_GATE50_MISSING_DB_PORT');
  }
  if (expected.dbPort && Number(parsed.dbPort) !== Number(expected.dbPort)) {
    fail('DEPLOY_GATE50_DB_PORT_MISMATCH', `${parsed.dbPort} != ${expected.dbPort}`);
  }
  if (typeof parsed.dbSchema !== 'string' || parsed.dbSchema.trim().length === 0) {
    fail('DEPLOY_GATE50_MISSING_DB_SCHEMA');
  }
  if (expected.dbSchema && parsed.dbSchema !== expected.dbSchema) {
    fail('DEPLOY_GATE50_DB_SCHEMA_MISMATCH', `${parsed.dbSchema} != ${expected.dbSchema}`);
  }
  if (typeof parsed.dbRole !== 'string' || parsed.dbRole.trim().length === 0) {
    fail('DEPLOY_GATE50_MISSING_DB_ROLE');
  }
  if (expected.dbRole && parsed.dbRole !== expected.dbRole) {
    fail('DEPLOY_GATE50_DB_ROLE_MISMATCH', `${parsed.dbRole} != ${expected.dbRole}`);
  }
  if (!/^[a-f0-9]{64}$/.test(String(parsed.dbTargetFingerprint ?? ''))) {
    fail('DEPLOY_GATE50_MISSING_DB_FINGERPRINT');
  }
  if (expected.dbTargetFingerprint && parsed.dbTargetFingerprint !== expected.dbTargetFingerprint) {
    fail('DEPLOY_GATE50_DB_FINGERPRINT_MISMATCH');
  }
  if (typeof parsed.schemaFingerprint !== 'string' || parsed.schemaFingerprint.trim().length === 0) {
    fail('DEPLOY_GATE50_MISSING_SCHEMA_FINGERPRINT');
  }
  if (expected.schemaFingerprint && parsed.schemaFingerprint !== expected.schemaFingerprint) {
    fail('DEPLOY_GATE50_SCHEMA_MISMATCH', `${parsed.schemaFingerprint} != ${expected.schemaFingerprint}`);
  }
  if (!/^[a-f0-9]{40}$/.test(String(parsed.releaseSha ?? ''))) {
    fail('DEPLOY_GATE50_INVALID_RELEASE_SHA');
  }
  if (expected.releaseSha && parsed.releaseSha !== expected.releaseSha) {
    fail('DEPLOY_GATE50_RELEASE_SHA_MISMATCH', `${parsed.releaseSha} != ${expected.releaseSha}`);
  }
  if (!/^[a-f0-9]{64}$/.test(String(parsed.manifestSha256 ?? ''))) {
    fail('DEPLOY_GATE50_INVALID_MANIFEST_HASH');
  }
  if (expected.manifestSha256 && parsed.manifestSha256 !== expected.manifestSha256) {
    fail('DEPLOY_GATE50_MANIFEST_HASH_MISMATCH');
  }
  if (!/^[a-f0-9]{64}$/.test(String(parsed.backupSha256 ?? ''))) {
    fail('DEPLOY_GATE50_MISSING_BACKUP_SHA256');
  }
  if (!parsed.verifiedAtUtc || Number.isNaN(Date.parse(String(parsed.verifiedAtUtc)))) {
    fail('DEPLOY_GATE50_INVALID_TIMESTAMP');
  }
  return {
    gate50Path: resolved,
    targetAlias: parsed.targetAlias,
    composeProject: parsed.composeProject,
    targetPlatform: parsed.targetPlatform || null,
    dbName: parsed.dbName,
    dbHost: parsed.dbHost.toLowerCase(),
    dbPort: Number(parsed.dbPort),
    dbSchema: parsed.dbSchema,
    dbRole: parsed.dbRole,
    dbTargetFingerprint: parsed.dbTargetFingerprint,
    schemaFingerprint: parsed.schemaFingerprint,
    releaseSha: parsed.releaseSha,
    manifestSha256: parsed.manifestSha256,
    verifiedBy: parsed.verifiedBy.trim(),
    backupSha256: parsed.backupSha256,
    verifiedAtUtc: parsed.verifiedAtUtc,
  };
}

/**
 * Verifies isolated CI execution context before allowing a verification bundle in CI E2E.
 */
function assertIsolatedCiVerificationContext({ targetAlias, composeProject, envSummary, env = process.env }) {
  if (env?.CI !== 'true' || env?.GITHUB_ACTIONS !== 'true') {
    fail('DEPLOY_VERIFICATION_REQUIRES_CI_CONTEXT', 'Verification bundles may only run inside CI=true GITHUB_ACTIONS=true');
  }
  if (typeof targetAlias !== 'string' || !targetAlias.startsWith('ci-')) {
    fail('DEPLOY_VERIFICATION_BUNDLE_CI_TARGET_ONLY');
  }
  if (typeof composeProject !== 'string' || !composeProject.startsWith('edutrack-ci-')) {
    fail('DEPLOY_VERIFICATION_COMPOSE_PROJECT_NOT_ISOLATED');
  }
  const isolatedHosts = new Set(['database', '127.0.0.1', 'localhost']);
  if (
    !envSummary ||
    !isolatedHosts.has(String(envSummary.dbHost || '').toLowerCase()) ||
    !/(?:^|[_-])(ci|e2e|test)(?:$|[_-])/i.test(String(envSummary.dbName || ''))
  ) {
    fail('DEPLOY_VERIFICATION_DB_NOT_ISOLATED');
  }
}

/**
 * Verifies release-manifest.json checksum, deployability gates, and OCI tar archives.
 */
function validateManifestArtifact(
  manifestDir,
  { requireDeployable = true, allowVerificationBundle = false, targetAlias = null, expectedPlatform = null } = {}
) {
  if (!manifestDir || !path.isAbsolute(manifestDir)) {
    fail('MANIFEST_DIR_ABSOLUTE_PATH_REQUIRED');
  }
  const resolvedDir = path.resolve(manifestDir);
  if (!fs.existsSync(resolvedDir) || !fs.statSync(resolvedDir).isDirectory()) {
    fail('MANIFEST_DIR_NOT_FOUND');
  }
  const manifestPath = path.join(resolvedDir, 'release-manifest.json');
  const checksumPath = path.join(resolvedDir, 'release-manifest.sha256');
  if (!fs.existsSync(manifestPath) || !fs.existsSync(checksumPath)) {
    fail('MANIFEST_FILES_MISSING');
  }

  const rawManifestBuf = fs.readFileSync(manifestPath);
  const actualManifestSha256 = sha256Buffer(rawManifestBuf);
  const checksumLine = fs.readFileSync(checksumPath, 'utf8').trim();
  const checksumMatch = checksumLine.match(/^([a-f0-9]{64})\s+\*?release-manifest\.json$/);
  if (!checksumMatch || checksumMatch[1] !== actualManifestSha256) {
    fail('MANIFEST_CHECKSUM_MISMATCH');
  }

  let manifest;
  try {
    manifest = JSON.parse(rawManifestBuf.toString('utf8'));
  } catch (err) {
    fail('MANIFEST_INVALID_JSON', err.message);
  }
  if (!manifest || manifest.kind !== 'EDUTRACK_S8_RELEASE_MANIFEST') {
    fail('MANIFEST_INVALID_KIND');
  }
  if (expectedPlatform && manifest.targetPlatform !== expectedPlatform) {
    fail('MANIFEST_PLATFORM_MISMATCH', `${manifest.targetPlatform} != ${expectedPlatform}`);
  }

  const evaluation = evaluateDeployability(manifest);
  if (allowVerificationBundle) {
    if (typeof targetAlias !== 'string' || !targetAlias.startsWith('ci-')) {
      fail('DEPLOY_VERIFICATION_BUNDLE_CI_TARGET_ONLY');
    }
    if (manifest.imagesBuilt !== true) {
      fail('MANIFEST_IMAGES_NOT_BUILT');
    }
    const allowedInCiOnly = new Set(['NON_RELEASE_MODE', 'COMMIT_NOT_ON_MAIN', 'CI_BINDING_INCOMPLETE']);
    const unexpectedReasons = evaluation.blockingReasons.filter(r => !allowedInCiOnly.has(r));
    if (unexpectedReasons.length > 0) {
      fail('MANIFEST_NOT_DEPLOYABLE', unexpectedReasons.join(','));
    }
  } else if (requireDeployable) {
    if (manifest.deployable !== true || !evaluation.deployable) {
      fail('MANIFEST_NOT_DEPLOYABLE', evaluation.blockingReasons.join(',') || 'MANIFEST_FLAG_FALSE');
    }
  }

  const tarPaths = {};
  for (const svcName of ['backend', 'frontend']) {
    const tag = svcName.toUpperCase();
    const svc = manifest.services?.[svcName];
    const tar = svc?.tarArchive;
    if (!tar || !tar.file || path.basename(tar.file) !== tar.file) {
      fail(`MANIFEST_INVALID_TAR_NAME_${tag}`);
    }
    const tarPath = path.resolve(resolvedDir, tar.file);
    if (!fs.existsSync(tarPath)) {
      fail(`MANIFEST_TAR_NOT_FOUND_${tag}`, tar.file);
    }
    const stat = fs.lstatSync(tarPath);
    if (!stat.isFile() || stat.isSymbolicLink()) {
      fail(`MANIFEST_TAR_INVALID_TYPE_${tag}`, tar.file);
    }
    if (stat.size !== tar.bytes) {
      fail(`MANIFEST_TAR_SIZE_MISMATCH_${tag}`, `${stat.size} != ${tar.bytes}`);
    }
    const actualTarSha = sha256File(tarPath);
    if (actualTarSha !== tar.sha256) {
      fail(`MANIFEST_TAR_CHECKSUM_MISMATCH_${tag}`);
    }
    tarPaths[svcName] = tarPath;
  }

  return {
    manifestDir: resolvedDir,
    manifestPath,
    manifestSha256: actualManifestSha256,
    manifest,
    tarPaths,
  };
}

function acquireTargetLock(lockPath, repoRoot, metadata = {}) {
  const resolvedLock = assertOutsideRepository(lockPath, repoRoot, 'LOCK');
  fs.mkdirSync(path.dirname(resolvedLock), { recursive: true, mode: 0o700 });
  const token = `${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
  const payload = {
    token,
    pid: process.pid,
    acquiredAtUtc: new Date().toISOString(),
    ...metadata,
  };
  try {
    fs.writeFileSync(resolvedLock, JSON.stringify(payload, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  } catch (err) {
    if (err && err.code === 'EEXIST') {
      fail('TARGET_LOCK_HELD', 'Another deploy or rollback holds this target lock');
    }
    throw err;
  }
  return { lockPath: resolvedLock, token };
}

function releaseTargetLock(lockHandle) {
  if (!lockHandle || !lockHandle.lockPath || !fs.existsSync(lockHandle.lockPath)) return;
  try {
    const parsed = JSON.parse(fs.readFileSync(lockHandle.lockPath, 'utf8'));
    if (parsed.token === lockHandle.token) {
      fs.unlinkSync(lockHandle.lockPath);
    }
  } catch {
    // Ignore read/unlink errors during unlock cleanup.
  }
}

function readReleaseState(statePath, repoRoot, expected) {
  const expectedObj = typeof expected === 'string' ? { targetAlias: expected } : (expected || {});
  const { targetAlias, composeProject = null, dbTargetFingerprint = null } = expectedObj;
  if (!targetAlias || typeof targetAlias !== 'string') {
    fail('STATE_TARGET_ALIAS_REQUIRED');
  }
  const resolved = assertOutsideRepository(statePath, repoRoot, 'STATE');
  if (!fs.existsSync(resolved)) {
    return createInitialState(targetAlias, { composeProject, dbTargetFingerprint });
  }
  assertPrivateMode(resolved, false, 'STATE');
  const parsed = JSON.parse(fs.readFileSync(resolved, 'utf8'));
  if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.history)) {
    fail('STATE_FILE_CORRUPT');
  }
  if (parsed.targetAlias !== targetAlias) {
    fail('STATE_TARGET_MISMATCH', `${parsed.targetAlias} != ${targetAlias}`);
  }
  if (composeProject && parsed.composeProject && parsed.composeProject !== composeProject) {
    fail('STATE_COMPOSE_PROJECT_MISMATCH', `${parsed.composeProject} != ${composeProject}`);
  }
  if (dbTargetFingerprint && parsed.dbTargetFingerprint && parsed.dbTargetFingerprint !== dbTargetFingerprint) {
    fail('STATE_DB_TARGET_MISMATCH');
  }
  return parsed;
}

function writeReleaseState(statePath, repoRoot, state) {
  const resolved = assertOutsideRepository(statePath, repoRoot, 'STATE');
  fs.mkdirSync(path.dirname(resolved), { recursive: true, mode: 0o700 });
  const tmpPath = `${resolved}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  fs.renameSync(tmpPath, resolved);
  return resolved;
}

function normalizePlatform(osName, archName) {
  const osMap = { linux: 'linux', darwin: 'darwin', win32: 'windows' };
  const archMap = { arm64: 'arm64', aarch64: 'arm64', x64: 'amd64', x86_64: 'amd64' };
  const osNorm = osMap[String(osName || '').trim().toLowerCase()] || String(osName || '').trim().toLowerCase();
  const archNorm = archMap[String(archName || '').trim().toLowerCase()] || String(archName || '').trim().toLowerCase();
  return `${osNorm}/${archNorm}`;
}

function detectDockerPlatform(execImpl = execFileSync) {
  let raw;
  try {
    raw = String(
      execImpl('docker', ['version', '--format', '{{.Server.Os}}/{{.Server.Arch}}'], { encoding: 'utf8', timeout: 10000, stdio: ['ignore', 'pipe', 'pipe'] }) || ''
    ).trim();
  } catch {
    fail('DEPLOY_DOCKER_PLATFORM_UNKNOWN', 'Docker Server platform could not be verified; start the engine and retry preflight');
  }
  const [osPart, archPart] = raw.split('/');
  if (!osPart || !archPart) {
    fail('DEPLOY_DOCKER_PLATFORM_UNKNOWN');
  }
  return normalizePlatform(osPart, archPart);
}

function loadTarAndVerifyImageId(tarPath, expectedIdentity, serviceName, execImpl = execFileSync) {
  const expected = typeof expectedIdentity === 'string' ? { imageId: expectedIdentity } : expectedIdentity;
  const tag = serviceName.toUpperCase();
  if (!STRICT_DIGEST.test(expected?.imageId)) fail(`DEPLOY_INVALID_IMAGE_ID_${tag}`);
  const identity = inspectOciArchiveIdentity(tarPath, {
    expectedConfigDigest: expected.imageId, expectedPlatform: expected.targetPlatform,
  });
  const recorded = expected.imageIdentity;
  if (Object.hasOwn(expected, 'imageIdentity') && recorded !== undefined &&
      (!recorded || recorded.configDigest !== identity.configDigest || recorded.ociManifestDigest !== identity.ociManifestDigest ||
       recorded.platform !== identity.platform || !sameDigests(recorded.rootfsDiffIds, identity.rootfsDiffIds))) fail(`DEPLOY_ARCHIVE_IDENTITY_MISMATCH_${tag}`);
  const output = String(execImpl('docker', ['load', '-i', tarPath], { encoding: 'utf8' }) || '');
  if ((output.match(/^Loaded image(?: ID)?:/gm) || []).length !== 1) fail(`DEPLOY_DOCKER_LOAD_UNEXPECTED_OUTPUT_${tag}`);
  const refMatch =
    output.match(/Loaded image:\s*([^\r\n]+)/i) ||
    output.match(/Loaded image ID:\s*(sha256:[a-f0-9]{64})/i);
  if (!refMatch) {
    fail(`DEPLOY_DOCKER_LOAD_UNEXPECTED_OUTPUT_${serviceName.toUpperCase()}`);
  }
  const loadedRef = refMatch[1].trim();
  let images;
  try { images = JSON.parse(execImpl('docker', ['image', 'inspect', loadedRef], { encoding: 'utf8' })); }
  catch { fail(`DEPLOY_IMAGE_INSPECT_INVALID_${tag}`); }
  if (!Array.isArray(images) || images.length !== 1) fail(`DEPLOY_IMAGE_INSPECT_INVALID_${tag}`);
  const img = images[0];
  let storeIdentityType;
  try { storeIdentityType = verifyLoadedImageIdentity(img, identity, 'DEPLOY_LOADED'); }
  catch (err) {
    if (err.code === 'DEPLOY_LOADED_ID_MISMATCH') fail(`DEPLOY_IMAGE_ID_MISMATCH_${tag}`);
    fail(`${err.code}_${tag}`);
  }
  return { loadedRef, imageId: img.Id, storeIdentityType, ...identity };
}

function composeUpRelease(
  { repoRoot, composeProject, envFilePath, backendImage, frontendImage, httpPort = 5173 },
  spawnImpl = spawnSync
) {
  const composeFile = path.join(repoRoot, 'deploy/release/docker-compose.release.yml');
  const args = [
    'compose',
    '-p',
    composeProject,
    '-f',
    composeFile,
    'up',
    '--no-build',
    '--detach',
    '--wait',
    '--no-deps',
    'backend',
    'frontend',
  ];
  const res = spawnImpl('docker', args, {
    cwd: repoRoot,
    encoding: 'utf8',
    env: {
      ...process.env,
      RELEASE_BACKEND_ENV_FILE: envFilePath,
      RELEASE_BACKEND_IMAGE: backendImage,
      RELEASE_FRONTEND_IMAGE: frontendImage,
      RELEASE_HTTP_PORT: String(httpPort),
    },
  });
  if (res.error || res.status !== 0) {
    const detail = res.stderr || res.error?.message || '';
    fail('DEPLOY_COMPOSE_UP_FAILED', redactSecrets(detail).trim());
  }
}

module.exports = {
  SUPPORTED_PLATFORMS,
  SUPPORTED_DISTRIBUTIONS,
  SUPPORTED_BUILD_MODES,
  fail,
  sha256Buffer,
  sha256File,
  inspectOciArchiveIdentity,
  verifyLoadedImageIdentity,
  redactSecrets,
  formatCliError,
  isPinnedImageRef,
  isPositiveIntString,
  isSha256Digest,
  extractDigestFromPinnedRef,
  evaluateDeployability,
  assertOutsideRepository,
  assertPrivateMode,
  assertFullSha40,
  resolveMainRef,
  collectApplicationBinding,
  collectToolingBinding,
  createInitialState,
  summarizeRelease,
  recordDeploySuccess,
  recordDeployFailure,
  selectRollbackPlan,
  recordRollbackSuccess,
  recordRollbackFailure,
  parseKvEnvContent,
  computeDbTargetFingerprint,
  validateRuntimeEnvFile,
  validateGate50,
  assertIsolatedCiVerificationContext,
  validateManifestArtifact,
  acquireTargetLock,
  releaseTargetLock,
  readReleaseState,
  writeReleaseState,
  normalizePlatform,
  detectDockerPlatform,
  loadTarAndVerifyImageId,
  composeUpRelease,
};
