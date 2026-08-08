import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve, relative, sep } from 'node:path';

const root = resolve(new URL('../release-content/', import.meta.url).pathname);
const manifestPath = resolve(root, 'manifest.json');

const fail = (message) => {
  throw new Error(`[release-content] ${message}`);
};

const readJson = async (path, label) => {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    fail(`${label} 无法读取或不是有效 JSON：${error.message}`);
  }
};

const isSemver = (value) =>
  typeof value === 'string' && /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(value);

const compareVersions = (left, right) => {
  const parse = (value) => value.split('-')[0].split('.').map(Number);
  const a = parse(left);
  const b = parse(right);
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) return a[index] - b[index];
  }
  return 0;
};

const safeContentPath = (url, label) => {
  if (typeof url !== 'string' || url.length === 0 || url.startsWith('/') || url.includes('..')) {
    fail(`${label} 必须是 release-content 内的相对路径`);
  }
  const path = resolve(root, url);
  const rel = relative(root, path);
  if (rel.startsWith(`..${sep}`) || rel === '..') fail(`${label} 超出了 release-content 目录`);
  return path;
};

const sha256 = async (path) => {
  const bytes = await readFile(path);
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
};

const manifest = await readJson(manifestPath, 'manifest.json');
if (manifest.schemaVersion !== 1) fail('schemaVersion 必须为 1');
if (!manifest.appID || typeof manifest.appID !== 'string') fail('appID 不能为空');
if (!isSemver(manifest.latestVersion)) fail('latestVersion 必须是语义化版本号');
if (typeof manifest.storeURL !== 'string' || !manifest.storeURL.startsWith('https://')) {
  fail('storeURL 必须使用 HTTPS');
}
if (!Array.isArray(manifest.releases) || manifest.releases.length === 0) {
  fail('releases 不能为空');
}

const seenVersions = new Set();
for (const release of manifest.releases) {
  if (!isSemver(release.version)) fail('release.version 必须是语义化版本号');
  if (seenVersions.has(release.version)) fail(`重复的 release 版本：${release.version}`);
  seenVersions.add(release.version);
  if (compareVersions(release.version, manifest.latestVersion) > 0) {
    fail(`release ${release.version} 高于 latestVersion ${manifest.latestVersion}`);
  }

  const releasePath = safeContentPath(release.releaseURL, `${release.version} releaseURL`);
  const helpPath = safeContentPath(release.helpURL, `${release.version} helpURL`);
  const [releaseHash, helpHash] = await Promise.all([sha256(releasePath), sha256(helpPath)]);
  if (releaseHash !== release.releaseSHA256) {
    fail(`${release.version} releaseSHA256 不匹配，应为 ${releaseHash}`);
  }
  if (helpHash !== release.helpSHA256) {
    fail(`${release.version} helpSHA256 不匹配，应为 ${helpHash}`);
  }

  const releaseContent = await readJson(releasePath, `${release.version} release`);
  const helpContent = await readJson(helpPath, `${release.version} help`);
  if (releaseContent.version !== release.version) fail(`${release.version} release 内容版本不一致`);
  if (helpContent.version !== release.helpVersion) fail(`${release.version} help 内容版本不一致`);
}

for (const [channel, config] of Object.entries(manifest.channels ?? {})) {
  if (!isSemver(config.latestVersion)) fail(`渠道 ${channel} 的 latestVersion 无效`);
  if (!seenVersions.has(config.latestVersion)) fail(`渠道 ${channel} 指向了不存在的版本`);
  if (typeof config.downloadURL !== 'string' || !config.downloadURL.startsWith('https://')) {
    fail(`渠道 ${channel} 的 downloadURL 必须使用 HTTPS`);
  }
}

console.log(`[release-content] 校验通过：${manifest.appID} ${manifest.latestVersion}，${manifest.releases.length} 个版本`);
