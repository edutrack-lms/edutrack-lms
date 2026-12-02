'use strict';

// Small independent OCI/Docker-save fixtures; never use production images or secrets.
const { createHash } = require('node:crypto');
const { gzipSync } = require('node:zlib');
const digest = buf => 'sha256:' + createHash('sha256').update(buf).digest('hex');
const json = value => Buffer.from(JSON.stringify(value));
const blobPath = id => 'blobs/sha256/' + id.slice(7);

function tarEntry({ name, data = Buffer.alloc(0), type = '0', sizeHeader }) {
  const h = Buffer.alloc(512);
  h.write(name, 0, 100);
  h.write('0000600\0', 100);
  h.write('0000000\0', 108);
  h.write('0000000\0', 116);
  h.write((sizeHeader ?? data.length).toString(8).padStart(11, '0') + '\0', 124);
  h.write('00000000000\0', 136);
  h.fill(32, 148, 156);
  h.write(type, 156);
  h.write('ustar\0', 257);
  h.write('00', 263);
  h.write(h.reduce((sum, b) => sum + b, 0).toString(8).padStart(6, '0') + '\0 ', 148);
  return Buffer.concat([h, data, Buffer.alloc((512 - data.length % 512) % 512)]);
}

function paxRecord(key, value) {
  const rest = ` ${key}=${value}\n`;
  let length = Buffer.byteLength(rest) + 1;
  while (length !== Buffer.byteLength(String(length) + rest)) length = Buffer.byteLength(String(length) + rest);
  return Buffer.from(String(length) + rest);
}

function makeOciFixture({ salt = 'one', platform = 'linux/arm64', compressed = false,
  configChanges, manifestChanges, indexChanges, dockerChanges, mutateEntries, pax = false } = {}) {
  const plainLayers = [Buffer.from('layer-one-' + salt), Buffer.from('layer-two-' + salt)];
  const layerBuffers = compressed ? plainLayers.map(b => gzipSync(b)) : plainLayers;
  const layerDigests = layerBuffers.map(digest);
  const rootfsDiffIds = plainLayers.map(digest);
  const [os, architecture] = platform.split('/');
  const config = { os, architecture, rootfs: { type: 'layers', diff_ids: rootfsDiffIds }, config: { Labels: { salt } } };
  configChanges?.(config);
  const configBuf = json(config);
  const configDigest = digest(configBuf);
  const manifest = {
    schemaVersion: 2, mediaType: 'application/vnd.oci.image.manifest.v1+json',
    config: { mediaType: 'application/vnd.oci.image.config.v1+json', digest: configDigest, size: configBuf.length },
    layers: layerBuffers.map((b, i) => ({ mediaType: 'application/vnd.oci.image.layer.v1.tar' + (compressed ? '+gzip' : ''), digest: layerDigests[i], size: b.length })),
  };
  manifestChanges?.(manifest);
  const manifestBuf = json(manifest);
  const ociManifestDigest = digest(manifestBuf);
  const index = { schemaVersion: 2, manifests: [{ mediaType: manifest.mediaType, digest: ociManifestDigest, size: manifestBuf.length }] };
  indexChanges?.(index);
  const docker = [{ Config: blobPath(configDigest), Layers: layerDigests.map(blobPath), RepoTags: ['fixture:' + salt] }];
  dockerChanges?.(docker);
  const entries = [
    { name: 'index.json', data: json(index) },
    { name: 'manifest.json', data: json(docker) },
    { name: blobPath(ociManifestDigest), data: manifestBuf },
    { name: blobPath(configDigest), data: configBuf },
    ...layerBuffers.map((data, i) => ({ name: blobPath(layerDigests[i]), data })),
  ];
  if (pax) {
    const first = entries[0];
    entries.splice(0, 1, { name: 'PaxHeaders/index', type: 'x', data: Buffer.concat([paxRecord('path', first.name), paxRecord('size', first.data.length)]) },
      { ...first, name: 'placeholder', sizeHeader: 0 });
  }
  mutateEntries?.(entries, { configDigest, ociManifestDigest, layerDigests });
  return { buffer: Buffer.concat([...entries.map(tarEntry), Buffer.alloc(1024)]),
    identity: { configDigest, ociManifestDigest, platform, rootfsDiffIds, layerDigests, repoTags: ['fixture:' + salt] } };
}

function dockerInspect(identity, containerd = false) {
  return { Id: containerd ? identity.ociManifestDigest : identity.configDigest,
    Descriptor: containerd ? { digest: identity.ociManifestDigest } : undefined,
    Os: identity.platform.split('/')[0], Architecture: identity.platform.split('/')[1],
    RootFS: { Layers: [...identity.rootfsDiffIds] } };
}

module.exports = { makeOciFixture, dockerInspect };
