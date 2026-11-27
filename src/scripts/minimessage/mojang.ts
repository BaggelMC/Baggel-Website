const VERSION_MANIFEST =
  "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";
const CACHE_NAME = "minimessage-tool";

export interface Release {
  version: string;
  clientUrl: string;
}

let releasePromise: Promise<Release> | null = null;

export function latestRelease(): Promise<Release> {
  if (!releasePromise) {
    releasePromise = (async () => {
      const manifest = await (await fetch(VERSION_MANIFEST)).json();
      const version: string = manifest.latest.release;
      const entry = manifest.versions.find((v: any) => v.id === version);
      if (!entry) throw new Error(`Version ${version} missing from manifest`);
      const info = await (await fetch(entry.url)).json();
      return { version, clientUrl: info.downloads.client.url };
    })();
    releasePromise.catch(() => (releasePromise = null));
  }
  return releasePromise;
}

// Cache storage helpers (everything works without them)

function cacheKey(name: string): string {
  return new URL(`/__minimessage-cache/${name}`, location.origin).href;
}

async function cacheGet(name: string): Promise<Response | null> {
  try {
    const cache = await caches.open(CACHE_NAME);
    return (await cache.match(cacheKey(name))) ?? null;
  } catch {
    return null;
  }
}

async function cachePut(name: string, body: Blob | string): Promise<void> {
  try {
    const cache = await caches.open(CACHE_NAME);
    // drop older versions of the same item (name is "<kind>/<version>")
    const kind = name.substring(0, name.lastIndexOf("/") + 1);
    for (const req of await cache.keys()) {
      if (req.url.startsWith(cacheKey(kind))) await cache.delete(req);
    }
    await cache.put(cacheKey(name), new Response(body));
  } catch {
    // storage full or unavailable
  }
}

// Reading single entries from a ZIP through a byte-range reader

type RangeReader = {
  size: number;
  read(start: number, end: number): Promise<Uint8Array>; // end exclusive
};

async function urlReader(url: string): Promise<RangeReader> {
  const head = await fetch(url, { method: "HEAD" });
  const size = Number(head.headers.get("Content-Length"));
  if (!head.ok || !size) throw new Error(`Cannot determine size of ${url}`);
  return {
    size,
    async read(start, end) {
      const res = await fetch(url, {
        cache: "no-store",
        headers: { Range: `bytes=${start}-${end - 1}` },
      });
      if (res.status === 206) return new Uint8Array(await res.arrayBuffer());
      // Not expected with no-store (the CDN honors ranges), but with a cached
      // full copy the browser can answer a range request with a plain 200
      if (res.ok) return new Uint8Array(await res.arrayBuffer()).slice(start, end);
      throw new Error(`Range request failed (${res.status})`);
    },
  };
}

function blobReader(blob: Blob): RangeReader {
  return {
    size: blob.size,
    async read(start, end) {
      return new Uint8Array(await blob.slice(start, end).arrayBuffer());
    },
  };
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Reads one file from a (non-zip64) ZIP. Returns null if it isn't present. */
async function readZipEntry(
  zip: RangeReader,
  path: string,
): Promise<Uint8Array | null> {
  // End of central directory record: within the last 22 + 65535 bytes.
  const tailLen = Math.min(zip.size, 22 + 0xffff);
  const tail = await zip.read(zip.size - tailLen, zip.size);
  const tv = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i--) {
    if (tv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("Not a ZIP file");
  const cdSize = tv.getUint32(eocd + 12, true);
  const cdOffset = tv.getUint32(eocd + 16, true);

  const cd = await zip.read(cdOffset, cdOffset + cdSize);
  const cv = new DataView(cd.buffer, cd.byteOffset, cd.byteLength);
  const target = new TextEncoder().encode(path);
  let p = 0;
  while (p + 46 <= cd.length && cv.getUint32(p, true) === 0x02014b50) {
    const nameLen = cv.getUint16(p + 28, true);
    const extraLen = cv.getUint16(p + 30, true);
    const commentLen = cv.getUint16(p + 32, true);
    if (nameLen === target.length) {
      let match = true;
      for (let i = 0; i < nameLen; i++) {
        if (cd[p + 46 + i] !== target[i]) {
          match = false;
          break;
        }
      }
      if (match) {
        const method = cv.getUint16(p + 10, true);
        const compSize = cv.getUint32(p + 20, true);
        const localOffset = cv.getUint32(p + 42, true);
        const lh = await zip.read(localOffset, localOffset + 30);
        const lv = new DataView(lh.buffer, lh.byteOffset, lh.byteLength);
        const dataStart =
          localOffset + 30 + lv.getUint16(26, true) + lv.getUint16(28, true);
        const raw = await zip.read(dataStart, dataStart + compSize);
        if (method === 0) return raw;
        if (method === 8) return inflateRaw(raw);
        throw new Error(`Unsupported ZIP compression method ${method}`);
      }
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Public API

const jarPromises = new Map<string, Promise<Blob>>();

/** Cached client JAR, if it was downloaded before. */
export async function cachedClientJar(release: Release): Promise<Blob | null> {
  const hit = await cacheGet(`client-jar/${release.version}`);
  return hit ? hit.blob() : null;
}

/**
 * Downloads the full client JAR (about 40 MB) once and keeps it in Cache
 * Storage. Needed for textures: the pack loader can only stream remote ZIPs
 * through suffix range requests, which Mojang's CDN rejects cross-origin.
 */
export function clientJar(
  release: Release,
  onProgress?: (loaded: number, total: number) => void,
): Promise<Blob> {
  let promise = jarPromises.get(release.version);
  if (promise) return promise;
  promise = (async () => {
    const cached = await cachedClientJar(release);
    if (cached) return cached;

    const res = await fetch(release.clientUrl);
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
    const total = Number(res.headers.get("Content-Length")) || 0;
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.length;
      onProgress?.(loaded, total);
    }
    const blob = new Blob(chunks as BlobPart[], { type: "application/java-archive" });
    await cachePut(`client-jar/${release.version}`, blob);
    return blob;
  })();
  promise.catch(() => jarPromises.delete(release.version));
  jarPromises.set(release.version, promise);
  return promise;
}

let enUsPromise: Promise<Record<string, string>> | null = null;

/**
 * American English translations of the latest release, read straight out of
 * the client JAR. Uses the cached JAR when available, otherwise fetches only
 * the ZIP index and the lang file (a few MB) via range requests.
 */
export function englishTranslations(): Promise<Record<string, string>> {
  if (!enUsPromise) {
    enUsPromise = (async () => {
      const release = await latestRelease();
      const key = `en_us/${release.version}`;
      const cached = await cacheGet(key);
      if (cached) return cached.json();

      const jar = await cachedClientJar(release);
      const zip = jar ? blobReader(jar) : await urlReader(release.clientUrl);
      const bytes = await readZipEntry(zip, "assets/minecraft/lang/en_us.json");
      if (!bytes) throw new Error(`en_us.json missing from ${release.version} client JAR`);
      const text = new TextDecoder().decode(bytes);
      const json = JSON.parse(text);
      await cachePut(key, text);
      return json;
    })();
    enUsPromise.catch(() => (enUsPromise = null));
  }
  return enUsPromise;
}
