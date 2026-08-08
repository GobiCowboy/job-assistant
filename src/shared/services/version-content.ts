import bundledHelp from '../../../release-content/help/0.1.0.json';
import bundledManifest from '../../../release-content/manifest.json';
import bundledCurrentRelease from '../../../release-content/releases/0.1.0.json';
import bundledLatestRelease from '../../../release-content/releases/0.2.0.json';

export const APP_VERSION = '0.1.0';
export const VERSION_CONTENT_MANIFEST_URL = 'https://gobicowboy.cn/projects/job-assistant/content/manifest.json';

const VERSION_CONTENT_CACHE_KEY = 'jobAssistantVersionContentCache';
const LAST_SEEN_VERSION_KEY = 'jobAssistantLastSeenAvailableVersion';
const REQUEST_TIMEOUT_MS = 8_000;
const CONTENT_ORIGIN = new URL(VERSION_CONTENT_MANIFEST_URL).origin;

export interface ReleaseDescriptor {
  version: string;
  releaseURL: string;
  releaseSHA256: string;
  helpVersion: string;
  helpURL: string;
  helpSHA256: string;
}

export interface ReleaseManifest {
  schemaVersion: 1;
  appID: string;
  latestVersion: string;
  storeURL: string;
  feedbackURL?: string;
  channels?: Record<string, { latestVersion: string; downloadURL: string }>;
  releases: ReleaseDescriptor[];
}

export interface ReleaseContent {
  version: string;
  title: string;
  publishedAt: string;
  highlights: string[];
  videoURL?: string;
}

export interface HelpDocument {
  version: string;
  title: string;
  sections: Array<{
    id: string;
    title: string;
    icon: string;
    heading: string;
    description: string;
    steps: Array<{ title: string; text: string }>;
    note?: string;
  }>;
}

export interface VersionContentState {
  status: 'ready' | 'offline' | 'error';
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  shouldPrompt: boolean;
  fromCache: boolean;
  storeURL: string;
  manifest: ReleaseManifest;
  latestRelease: ReleaseContent;
  releaseHistory: ReleaseContent[];
  currentHelp: HelpDocument;
  error?: string;
}

interface CachedContent {
  manifest: ReleaseManifest;
  releases: Record<string, CachedEntry<ReleaseContent>>;
  helps: Record<string, CachedEntry<HelpDocument>>;
}

interface CachedEntry<T> {
  content: T;
  sha256: string;
  url: string;
}

const hasChromeStorage = typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);

export function compareSemanticVersions(left: string, right: string): number {
  const parse = (value: string) => value.split('-')[0].split('.').map(Number);
  const a = parse(left);
  const b = parse(right);
  for (let index = 0; index < 3; index += 1) {
    if ((a[index] ?? 0) !== (b[index] ?? 0)) return (a[index] ?? 0) - (b[index] ?? 0);
  }
  return 0;
}

export function isSemanticVersion(value: unknown): value is string {
  return typeof value === 'string' && /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(value);
}

export function validateVersionManifest(input: unknown): ReleaseManifest {
  if (!input || typeof input !== 'object') throw new Error('版本清单不是对象。');
  const manifest = input as Partial<ReleaseManifest>;
  if (manifest.schemaVersion !== 1) throw new Error('版本清单 schemaVersion 无效。');
  if (!manifest.appID || !isSemanticVersion(manifest.latestVersion) || !Array.isArray(manifest.releases)) {
    throw new Error('版本清单缺少必要字段。');
  }
  if (!manifest.storeURL?.startsWith('https://')) throw new Error('版本下载地址必须使用 HTTPS。');
  if (manifest.feedbackURL && !manifest.feedbackURL.startsWith('mailto:') && !manifest.feedbackURL.startsWith('https://')) {
    throw new Error('反馈地址必须使用 mailto 或 HTTPS。');
  }
  if (!manifest.releases.length) throw new Error('版本清单没有发布记录。');
  for (const release of manifest.releases) {
    if (!isSemanticVersion(release.version) || !release.releaseURL || !release.helpURL || !release.helpVersion) {
      throw new Error('版本发布记录格式无效。');
    }
    if (compareSemanticVersions(release.version, manifest.latestVersion) > 0) {
      throw new Error('版本发布记录高于 latestVersion。');
    }
  }
  return manifest as ReleaseManifest;
}

export function getBundledVersionContent(): VersionContentState {
  const manifest = validateVersionManifest(bundledManifest);
  const latestDescriptor = findRelease(manifest, manifest.latestVersion);
  const currentDescriptor = findRelease(manifest, APP_VERSION) ?? latestDescriptor;
  const latestRelease = bundledLatestRelease as ReleaseContent;
  const releaseHistory = [latestRelease, bundledCurrentRelease as ReleaseContent];
  const currentHelp = bundledHelp as HelpDocument;
  return buildState({
    status: 'ready',
    manifest,
    latestRelease,
    releaseHistory,
    currentHelp,
    fromCache: true,
    currentVersion: currentDescriptor.version
  });
}

export async function loadVersionContent(options: { forceNetwork?: boolean } = {}): Promise<VersionContentState> {
  if (!hasChromeStorage) return getBundledVersionContent();

  const cached = await readLocal<CachedContent | null>(VERSION_CONTENT_CACHE_KEY, null);
  try {
    const manifest = validateVersionManifest(await fetchJSON(VERSION_CONTENT_MANIFEST_URL));
    const latestDescriptor = findRelease(manifest, manifest.latestVersion);
    const currentDescriptor = findRelease(manifest, APP_VERSION) ?? latestDescriptor;
    const releaseHistory = await Promise.all(manifest.releases.map((descriptor) => loadRelease(descriptor, cached, options.forceNetwork === true)));
    const latestRelease = releaseHistory.find((release) => release.version === manifest.latestVersion) ?? releaseHistory[0];
    const currentHelp = await loadHelp(currentDescriptor, cached, options.forceNetwork === true);
    if (!latestRelease) throw new Error('版本清单没有可用的发布内容。');
    const nextCache: CachedContent = {
      manifest,
      releases: {
        ...(cached?.releases ?? {}),
        ...Object.fromEntries(manifest.releases.map((descriptor) => {
          const release = releaseHistory.find((item) => item.version === descriptor.version);
          if (!release) throw new Error(`版本 ${descriptor.version} 内容缺失。`);
          return [descriptor.version, { content: release, sha256: descriptor.releaseSHA256, url: descriptor.releaseURL }];
        }))
      },
      helps: {
        ...(cached?.helps ?? {}),
        [currentHelp.version]: { content: currentHelp, sha256: currentDescriptor.helpSHA256, url: currentDescriptor.helpURL }
      }
    };
    await writeLocal(VERSION_CONTENT_CACHE_KEY, nextCache);
    const state = buildState({
      status: 'ready',
      manifest,
      latestRelease,
      releaseHistory,
      currentHelp,
      fromCache: false,
      currentVersion: APP_VERSION
    });
    return { ...state, shouldPrompt: await shouldPromptFor(state.latestVersion, state.hasUpdate) };
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '版本内容暂时无法加载。';
    if (cached) {
      try {
        const manifest = validateVersionManifest(cached.manifest);
        const latestDescriptor = findRelease(manifest, manifest.latestVersion);
        const currentDescriptor = findRelease(manifest, APP_VERSION) ?? latestDescriptor;
        const releaseHistory = manifest.releases
          .map((descriptor) => cached.releases[descriptor.version]?.content)
          .filter((release): release is ReleaseContent => Boolean(release))
          .sort((left, right) => compareSemanticVersions(right.version, left.version));
        const latestRelease = releaseHistory.find((release) => release.version === manifest.latestVersion);
        const currentHelp = cached.helps[currentDescriptor.helpVersion]?.content;
        if (latestRelease && currentHelp) {
          const state = buildState({ status: 'offline', manifest, latestRelease, releaseHistory, currentHelp, fromCache: true, currentVersion: APP_VERSION, error: message });
          return { ...state, shouldPrompt: await shouldPromptFor(state.latestVersion, state.hasUpdate) };
        }
      } catch {
        // Invalid cache falls through to the bundled offline content.
      }
    }
    const fallback = getBundledVersionContent();
    return { ...fallback, status: 'offline', fromCache: true, error: message, shouldPrompt: await shouldPromptFor(fallback.latestVersion, fallback.hasUpdate) };
  }
}

export async function dismissVersionUpdate(version: string): Promise<void> {
  await writeLocal(LAST_SEEN_VERSION_KEY, version);
}

async function loadRelease(descriptor: ReleaseDescriptor, cached: CachedContent | null, forceNetwork: boolean): Promise<ReleaseContent> {
  const cachedEntry = cached?.releases[descriptor.version];
  if (!forceNetwork && cachedEntry?.sha256 === descriptor.releaseSHA256 && cachedEntry.url === descriptor.releaseURL) return cachedEntry.content;
  const content = await fetchVerifiedJSON<ReleaseContent>(descriptor.releaseURL, descriptor.releaseSHA256);
  if (content.version !== descriptor.version || !content.title || !Array.isArray(content.highlights)) {
    throw new Error(`版本 ${descriptor.version} 内容格式无效。`);
  }
  return content;
}

async function loadHelp(descriptor: ReleaseDescriptor, cached: CachedContent | null, forceNetwork: boolean): Promise<HelpDocument> {
  const cachedEntry = cached?.helps[descriptor.helpVersion];
  if (!forceNetwork && cachedEntry?.sha256 === descriptor.helpSHA256 && cachedEntry.url === descriptor.helpURL) return cachedEntry.content;
  const content = await fetchVerifiedJSON<HelpDocument>(descriptor.helpURL, descriptor.helpSHA256);
  if (content.version !== descriptor.helpVersion || !content.title || !Array.isArray(content.sections)) {
    throw new Error(`帮助版本 ${descriptor.helpVersion} 内容格式无效。`);
  }
  return content;
}

function findRelease(manifest: ReleaseManifest, version: string): ReleaseDescriptor {
  const release = manifest.releases.find((item) => item.version === version);
  if (!release) throw new Error(`版本清单缺少 ${version} 的发布记录。`);
  return release;
}

function buildState(input: Omit<VersionContentState, 'latestVersion' | 'hasUpdate' | 'shouldPrompt' | 'storeURL'>): VersionContentState {
  const hasUpdate = compareSemanticVersions(input.manifest.latestVersion, input.currentVersion) > 0;
  return {
    ...input,
    latestVersion: input.manifest.latestVersion,
    hasUpdate,
    shouldPrompt: false,
    storeURL: input.manifest.storeURL
  };
}

async function shouldPromptFor(version: string, hasUpdate: boolean): Promise<boolean> {
  if (!hasUpdate) return false;
  const lastSeen = await readLocal<string | null>(LAST_SEEN_VERSION_KEY, null);
  return lastSeen !== version;
}

async function fetchJSON(url: string): Promise<unknown> {
  const response = await fetchWithTimeout(resolveContentURL(url));
  return JSON.parse(await response.text()) as unknown;
}

async function fetchVerifiedJSON<T>(relativeURL: string, expectedHash: string): Promise<T> {
  const response = await fetchWithTimeout(resolveContentURL(relativeURL));
  const text = await response.text();
  const actualHash = await sha256(text);
  if (actualHash !== expectedHash) throw new Error(`内容校验失败：${relativeURL}`);
  return JSON.parse(text) as T;
}

async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, { cache: 'no-cache', signal: controller.signal });
    if (!response.ok) throw new Error(`内容服务返回 ${response.status}。`);
    return response;
  } finally {
    window.clearTimeout(timer);
  }
}

function resolveContentURL(value: string): string {
  const url = new URL(value, VERSION_CONTENT_MANIFEST_URL);
  if (url.protocol !== 'https:' || url.origin !== CONTENT_ORIGIN) throw new Error('版本内容地址不受信任。');
  return url.toString();
}

async function sha256(text: string): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error('当前环境不支持内容校验。');
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return `sha256:${Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

async function readLocal<T>(key: string, fallback: T): Promise<T> {
  if (hasChromeStorage) {
    const result = await chrome.storage.local.get(key);
    return (result[key] as T | undefined) ?? fallback;
  }
  const raw = window.localStorage.getItem(key);
  return raw ? JSON.parse(raw) as T : fallback;
}

async function writeLocal<T>(key: string, value: T): Promise<void> {
  if (hasChromeStorage) {
    await chrome.storage.local.set({ [key]: value });
    return;
  }
  window.localStorage.setItem(key, JSON.stringify(value));
}
