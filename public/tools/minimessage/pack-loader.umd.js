(() => {
  // adventure-global:minimessage-js
  var g = typeof globalThis === "object" ? globalThis : window;
  if (!g.adventure)
    throw new Error("pack-loader.umd.js requires minimessage.umd.js to be loaded first");
  var Key = g.adventure.Key;

  // node_modules/wrauz/dist/internal/reader.js
  class AbstractReader {
    static _SCRATCH = (() => {
      const buffer = new ArrayBuffer(8);
      const u8 = new Uint8Array(buffer);
      const u16 = new Uint16Array(buffer);
      const u32 = new Uint32Array(buffer);
      const u64 = new BigUint64Array(buffer);
      u8[0] = 170;
      u8[1] = 187;
      const nativeEndianIsBig = u16[0] === 43707;
      return { u8, u16, u32, u64, nativeEndianIsBig };
    })();
    _open = true;
    async readUint16LE() {
      const { u8, u16, nativeEndianIsBig } = AbstractReader._SCRATCH;
      await this._into(u8, 2, "uint16");
      if (nativeEndianIsBig)
        this._bswap(u8, 2);
      return u16[0];
    }
    async readUint32LE() {
      const { u8, u32, nativeEndianIsBig } = AbstractReader._SCRATCH;
      await this._into(u8, 4, "uint32");
      if (nativeEndianIsBig)
        this._bswap(u8, 4);
      return u32[0];
    }
    async readUint64LE() {
      const { u8, u64, nativeEndianIsBig } = AbstractReader._SCRATCH;
      await this._into(u8, 8, "uint64");
      if (nativeEndianIsBig)
        this._bswap(u8, 8);
      return u64[0];
    }
    async close() {
      if (!this._open)
        return;
      try {
        await this.onClose();
      } finally {
        this._open = false;
      }
    }
    onClose() {
      return Promise.resolve();
    }
    checkOpen() {
      if (!this._open)
        throw new Error("reader has been closed");
    }
    async _into(u8, count, descriptor) {
      let head = 0;
      let read;
      while (head < count) {
        read = await this.read(u8, head, count - head);
        if (read === -1)
          throw new Error(`Failed to read ${descriptor} (encountered EOF after ${head} bytes)`);
        head += read;
      }
    }
    _bswap(u8, count) {
      const hc = count >>> 1;
      let q = count;
      for (let i = 0;i < hc; i++) {
        const tmp = u8[--q];
        u8[q] = u8[0];
        u8[0] = tmp;
      }
    }
  }

  class BytesReader extends AbstractReader {
    _data;
    _off;
    constructor(data) {
      super();
      this._data = data;
      this._off = 0;
    }
    get position() {
      return BigInt(this._off);
    }
    async next() {
      this.checkOpen();
      const head = this._off;
      if (head >= this._data.length)
        return -1;
      const ret = this._data[head];
      this._off = head + 1;
      return ret;
    }
    async read(dest, offset, length) {
      this.checkOpen();
      if (length === 0)
        return 0;
      offset = offset || 0;
      length = length || dest.length - offset;
      const head = this._off;
      const rem = this._data.length - head;
      if (rem === 0)
        return -1;
      const count = Math.min(length, rem);
      const end = head + count;
      dest.set(this._data.subarray(head, end), offset);
      this._off = end;
      return count;
    }
    async skipExact(n) {
      let v = Number(n);
      if (!Number.isFinite(v) || v > Number.MAX_SAFE_INTEGER)
        throw new Error(`cannot skip ${n} bytes`);
      v = Math.trunc(v);
      if (v <= 0)
        return;
      const head = this._off;
      const rem = this._data.length - head;
      if (rem < v)
        throw new Error(`cannot skip ${n} bytes (${rem} bytes remain)`);
      this._off = head + v;
    }
  }

  class StreamReader extends AbstractReader {
    _stream;
    _handle;
    _chunk;
    _position;
    constructor(stream) {
      super();
      this._stream = stream;
      this._handle = stream.getReader();
      this._chunk = null;
      this._position = 0n;
    }
    get position() {
      return this._position;
    }
    async next() {
      this.checkOpen();
      const chunk = await this._nextChunk();
      if (!chunk)
        return -1;
      this._position++;
      return chunk.data[chunk.head++];
    }
    async read(dest, offset, length) {
      this.checkOpen();
      if (length === 0)
        return 0;
      offset = offset || 0;
      length = length || dest.length - offset;
      let chunk = await this._nextChunk();
      if (!chunk)
        return -1;
      let read = 0;
      while (read < length) {
        const brem = length - read;
        const crem = chunk.data.length - chunk.head;
        let nextChunk, count;
        if (crem < brem) {
          count = crem;
          this._chunk = null;
          nextChunk = await this._nextChunk();
        } else {
          count = brem;
          nextChunk = chunk;
        }
        const cend = chunk.head + count;
        const sub = chunk.data.subarray(chunk.head, cend);
        dest.set(sub, offset + read);
        chunk.head = cend;
        read += count;
        if (!nextChunk)
          break;
        chunk = nextChunk;
      }
      this._position += BigInt(read);
      return read;
    }
    async skipExact(n) {
      this.checkOpen();
      let count = BigInt(typeof n === "number" ? Math.trunc(n) : n);
      while (count > 0n) {
        const chunk = await this._nextChunk();
        if (!chunk)
          throw new Error(`failed to skip ${n} bytes (reached eof)`);
        const k = BigInt(chunk.data.length);
        if (count < k) {
          chunk.head += Number(count);
          break;
        }
        this._chunk = null;
        count -= k;
      }
      this._position += count;
    }
    async _nextChunk() {
      let ret = this._chunk;
      if (!!ret && ret.head < ret.data.length)
        return ret;
      const reader = this._handle;
      let result;
      do {
        result = await reader.read();
        if (result.done)
          return null;
      } while (result.value.length === 0);
      this._chunk = ret = {
        data: result.value,
        head: 0
      };
      return ret;
    }
    async onClose() {
      try {
        await this._handle.cancel();
      } finally {
        try {
          await this._stream.cancel();
        } catch (ignored) {}
      }
    }
  }

  class LimitedReader extends AbstractReader {
    _src;
    _limit;
    _used;
    constructor(src, limit) {
      super();
      this._src = src;
      this._limit = limit;
      this._used = 0n;
    }
    get position() {
      return this._used;
    }
    async next() {
      this.checkOpen();
      const position = this._used;
      if (position >= this._limit)
        return -1;
      const ret = await this._src.next();
      if (ret === -1)
        return -1;
      this._used = position + 1n;
      return ret;
    }
    async read(dest, offset, length) {
      this.checkOpen();
      if (length === 0)
        return 0;
      offset = offset || 0;
      length = length || dest.length - offset;
      const position = this._used;
      const rem = this._limit - position;
      if (rem <= 0n)
        return -1;
      const read = BigInt(length) <= rem ? await this._src.read(dest, offset, length) : await this._src.read(dest, offset, Number(rem));
      if (read === -1)
        return -1;
      this._used = position + BigInt(read);
      return read;
    }
    async skipExact(n) {
      this.checkOpen();
      const count = BigInt(typeof n === "number" ? Math.trunc(n) : n);
      if (count <= 0n)
        return;
      const position = this._used;
      const rem = this._limit - position;
      if (count > rem)
        throw new Error(`Cannot skip ${count} bytes (${rem} bytes remaining)`);
      await this._src.skipExact(count);
      this._used = position + count;
    }
    onClose() {
      return this._src.close();
    }
  }
  function readerToWebStream(reader) {
    const buffer = new Uint8Array(8192);
    return new ReadableStream({
      async pull(controller) {
        const read = await reader.read(buffer);
        if (read !== -1) {
          controller.enqueue(buffer.slice(0, read));
          return;
        }
        try {
          await reader.close();
        } finally {
          controller.close();
        }
      },
      async cancel() {
        return reader.close();
      }
    });
  }

  // node_modules/wrauz/dist/internal/cdfh.js
  async function readRecord(reader, zip64) {
    const header = await reader.readUint32LE();
    if (header === 101010256)
      return null;
    if (header !== 33639248)
      throw new Error(`Malformed ZIP file (mismatched CDFH header, got ${header})`);
    await reader.skipExact(6);
    const method = await reader.readUint16LE();
    const modTime = await reader.readUint16LE();
    const modDate = await reader.readUint16LE();
    const crc = await reader.readUint32LE();
    let compressedSize = BigInt(await reader.readUint32LE());
    let uncompressedSize = BigInt(await reader.readUint32LE());
    const fileNameLength = await reader.readUint16LE();
    const extraFieldLength = await reader.readUint16LE();
    const fileCommentLength = await reader.readUint16LE();
    await reader.skipExact(8);
    let offset = BigInt(await reader.readUint32LE());
    const name = await (async (len) => {
      const buf = new Uint8Array(len);
      let head = 0;
      let read;
      while (head < len) {
        read = await reader.read(buf, head, len - head);
        if (read === -1)
          throw new Error(`Malformed ZIP file (reached EOF while reading entry name)`);
        head += read;
      }
      return new TextDecoder().decode(buf);
    })(fileNameLength);
    let extraSkip = extraFieldLength;
    if (extraSkip > 0) {
      if (zip64) {
        do {
          const id = await reader.readUint16LE();
          const size = await reader.readUint16LE();
          extraSkip -= 4 + size;
          if (id !== 1) {
            await reader.skipExact(size);
            continue;
          }
          let readOffset = false;
          let skipNumber = false;
          if (size === 28) {
            readOffset = true;
            skipNumber = true;
          } else if (size === 24) {
            readOffset = true;
          } else if (size !== 16) {
            throw new Error(`Invalid size for ZIP64 extra field (${size})`);
          }
          uncompressedSize = await reader.readUint64LE();
          compressedSize = await reader.readUint64LE();
          if (readOffset)
            offset = await reader.readUint64LE();
          if (skipNumber)
            await reader.skipExact(4);
          break;
        } while (extraSkip > 0);
      }
      await reader.skipExact(extraSkip);
    }
    await reader.skipExact(fileCommentLength);
    return {
      method,
      modDate,
      modTime,
      crc,
      compressedSize,
      uncompressedSize,
      name,
      offset
    };
  }
  function findEOCD(tail) {
    let eocd = tail.length - 21;
    while (true) {
      eocd = tail.lastIndexOf(80, eocd - 1);
      if (eocd === -1)
        throw new Error("Malformed ZIP file (no EOCD record)");
      if (tail[eocd + 1] === 75 && tail[eocd + 2] === 5 && tail[eocd + 3] === 6)
        break;
    }
    return eocd;
  }
  async function locateCentralDirectoryWithRegion(region, regionOffset, more) {
    const eocd = findEOCD(region);
    const dv = new DataView(region.buffer, region.byteOffset, region.byteLength);
    const eocdOffset = regionOffset + BigInt(eocd);
    const diskNumber = dv.getUint16(eocd + 4, true);
    const startDiskNumber = dv.getUint16(eocd + 6, true);
    const statedCentralDirectoryRecords = dv.getUint16(eocd + 10, true);
    const statedCentralDirectoryOffset = dv.getUint32(eocd + 16, true);
    if (diskNumber !== startDiskNumber)
      throw new Error("Unsupported ZIP file (multi-disk)");
    let zip64;
    let centralDirectoryRecords;
    let centralDirectoryOffset;
    if ((statedCentralDirectoryOffset === 4294967295 || statedCentralDirectoryRecords === 65535) && eocd >= 20 && dv.getUint32(eocd - 20, true) === 117853008) {
      const diskCount = dv.getUint32(eocd - 4, true);
      if (diskCount !== 1)
        throw new Error("Unsupported ZIP file (multi-disk)");
      const start = dv.getBigUint64(eocd - 12, true);
      const end = start + 56n;
      if (end >= eocdOffset)
        throw new Error(`Malformed ZIP64 file (EOCD64 overlaps EOCD)`);
      let eocd64;
      if (start >= regionOffset) {
        eocd64 = new DataView(region.buffer, region.byteOffset + Number(start - regionOffset), 56);
      } else {
        eocd64 = new DataView(await more(start, end));
      }
      if (eocd64.getUint32(0, true) !== 101075792) {
        throw new Error(`Malformed ZIP64 file (bad EOCD64 header)`);
      }
      const records = eocd64.getBigUint64(32, true);
      if (records > BigInt(Number.MAX_SAFE_INTEGER))
        throw new Error(`Too many records in ZIP64 file (got ${records})`);
      zip64 = true;
      centralDirectoryRecords = Number(records);
      centralDirectoryOffset = eocd64.getBigUint64(48, true);
    } else {
      zip64 = false;
      centralDirectoryRecords = statedCentralDirectoryRecords;
      centralDirectoryOffset = BigInt(statedCentralDirectoryOffset);
    }
    if (centralDirectoryOffset > eocdOffset) {
      throw new Error(`Malformed ZIP file (CDFH positioned after EOCD)`);
    }
    return { centralDirectoryRecords, centralDirectoryOffset, zip64 };
  }
  async function readCentralDirectoryWithoutRange(url, opts) {
    const newReader = async (cache) => {
      const r = await fetch(url, opts.makeRequestInit(cache));
      if (r.status < 200 || r.status > 299)
        throw new Error(`Non-2XX status code ${r.status} (${r.statusText})`);
      const { body } = r;
      if (!body)
        throw new Error(`Response has no body`);
      return new StreamReader(body);
    };
    const initialReader = await newReader();
    const [region, regionOffset] = await (async (reader) => {
      let regionOffset = 0n;
      let regionCDFH;
      const preRegionStep = async () => {
        const next = await reader.next();
        if (next === -1)
          throw new Error(`Malformed ZIP file (reached EOF before header)`);
        regionOffset++;
        return next;
      };
      while (true) {
        if (await preRegionStep() !== 80)
          continue;
        if (await preRegionStep() !== 75)
          continue;
        const v = await preRegionStep();
        if (v === 1) {
          if (await preRegionStep() !== 2)
            continue;
          regionCDFH = true;
          break;
        } else if (v === 5) {
          if (await preRegionStep() !== 6)
            continue;
          regionCDFH = false;
          break;
        }
      }
      let regionBuffer = new ArrayBuffer(8192);
      let region = new Uint8Array(regionBuffer);
      let regionPosition = 4;
      let read;
      region.set(regionCDFH ? [80, 75, 1, 2] : [80, 75, 5, 6], 0);
      while ((read = await reader.read(region, regionPosition, region.length - regionPosition)) != -1) {
        regionPosition += read;
        let cap = region.length;
        if (regionPosition === cap) {
          if (cap === 2147483647)
            throw new Error(`Refusing to grow buffer past ${cap}`);
          cap = cap >= 1073741824 ? 2147483647 : cap << 1;
          regionBuffer = regionBuffer.transfer(cap);
          region = new Uint8Array(regionBuffer);
        }
      }
      region = new Uint8Array(regionBuffer, 0, regionPosition);
      return [region, regionOffset - 4n];
    })(initialReader).finally(() => initialReader.close());
    const { centralDirectoryRecords, centralDirectoryOffset, zip64 } = await locateCentralDirectoryWithRegion(region, regionOffset, () => Promise.reject("Tried to read ZIP data outside of buffered region"));
    const records = new Array(centralDirectoryRecords);
    const recordReader = await newReader(true);
    try {
      await recordReader.skipExact(centralDirectoryOffset);
      let head = 0;
      for (let i = 0;i < centralDirectoryRecords; i++) {
        const next = await readRecord(recordReader, zip64);
        if (next === null)
          break;
        if (!opts.entryPassesFilter(next.name)) {
          if (head !== 0)
            break;
          continue;
        }
        records[head++] = next;
      }
      records.length = head;
    } finally {
      await recordReader.close();
    }
    return {
      records,
      zip64,
      supportsRange: false
    };
  }
  async function readCentralDirectoryWithRange(url, tail, tailOffset, opts) {
    const { centralDirectoryRecords, centralDirectoryOffset, zip64 } = await locateCentralDirectoryWithRegion(tail, tailOffset, async (start, end) => {
      const r = await fetch(url, opts.makeRequestInit(true, { start, end }));
      if (r.status !== 206)
        throw new Error(`Non-206 status code ${r.status} while reading ZIP64 data (${r.statusText})`);
      return r.arrayBuffer();
    });
    let reader;
    let readerOffset = centralDirectoryOffset;
    if (centralDirectoryOffset >= tailOffset) {
      const start = Number(centralDirectoryOffset - tailOffset);
      reader = new BytesReader(tail.subarray(start, tail.length));
    } else {
      const r = await fetch(url, opts.makeRequestInit(true, { start: centralDirectoryOffset }));
      if (r.status !== 206)
        throw new Error(`Non-206 status code ${r.status} while reading ZIP data (${r.statusText})`);
      const { body } = r;
      if (!body)
        throw new Error(`Response for ZIP data has no body`);
      reader = new StreamReader(body);
    }
    const records = new Array(centralDirectoryRecords);
    let retryAt = 0;
    let retryAtOffset = centralDirectoryOffset;
    let readHead = 0;
    let writeHead = 0;
    try {
      while (true) {
        let retries = 0n;
        try {
          let queuedRetry = false;
          let queuedRetryData = new Array(2);
          while (readHead < centralDirectoryRecords) {
            const index = readHead++;
            const next = await readRecord(reader, zip64);
            if (!next)
              break;
            if (opts.entryPassesFilter(next.name)) {
              records[writeHead++] = next;
            } else if (writeHead !== 0) {
              break;
            }
            if (queuedRetry) {
              [retryAt, retryAtOffset] = queuedRetryData;
              retries = 0n;
            }
            queuedRetryData[0] = index;
            queuedRetryData[1] = readerOffset + reader.position;
            queuedRetry = true;
          }
          break;
        } catch (e) {
          if (retries >= opts.maxRetries)
            throw new Error(`Failed to read ZIP records (retried x${retries})`, { cause: e });
          retries += 1n;
          const r = await fetch(url, opts.makeRequestInit(true, { start: retryAtOffset }));
          if (r.status !== 206)
            throw new Error(`Non-206 status code ${r.status} while resuming ZIP data (${r.statusText})`);
          const { body } = r;
          if (!body)
            throw new Error(`Response for resumed ZIP data has no body`);
          readHead = retryAt;
          reader = new StreamReader(body);
          readerOffset = retryAtOffset;
        }
      }
      records.length = writeHead;
    } finally {
      await reader.close();
    }
    return {
      records,
      zip64,
      supportsRange: true
    };
  }
  function readCentralDirectory(handle, opts) {
    return handle(async (url) => {
      if (opts.range === "never")
        return readCentralDirectoryWithoutRange(url, opts);
      const r = await fetch(url, opts.makeRequestInit(false, { suffix: 65579 }));
      const { status } = r;
      if (status === 416)
        return readCentralDirectoryWithoutRange(url, opts);
      if (status < 200 || status > 299)
        throw new Error(`Non-2XX status code ${status} (${r.statusText})`);
      if (status !== 206)
        return readCentralDirectoryWithoutRange(url, opts);
      const range = r.headers.get("Content-Range");
      if (!range)
        return readCentralDirectoryWithoutRange(url, opts);
      const match = /^bytes\x20(\d+)-/i.exec(range);
      if (!match)
        return readCentralDirectoryWithoutRange(url, opts);
      const tail = await r.bytes();
      if (tail.length < 22)
        throw new Error(`Truncated ZIP file (read ${tail.length} bytes)`);
      return readCentralDirectoryWithRange(url, tail, BigInt(match[1]), opts);
    });
  }

  // node_modules/wrauz/dist/internal/handle.js
  function newSimpleHandle(url) {
    return (use) => {
      return use(url);
    };
  }
  function newBlobHandle(blob) {
    return (use) => {
      const url = URL.createObjectURL(blob);
      let value;
      try {
        value = use(url);
      } catch (e) {
        URL.revokeObjectURL(url);
        throw e;
      }
      Promise.resolve(value).catch(() => {}).finally(() => URL.revokeObjectURL(url));
      return value;
    };
  }
  function urlHandle(source) {
    switch (typeof source) {
      case "string":
        return newSimpleHandle(source);
      case "object":
        if (source === null)
          throw new Error("source must not be null");
        if (source instanceof URL)
          return newSimpleHandle(source.href);
        const blob = source instanceof Blob ? source : new Blob([source]);
        return newBlobHandle(blob);
      default:
        throw new Error(`source must be string or object, got ${typeof source}`);
    }
  }

  // node_modules/wrauz/dist/internal/options.js
  var DEFAULT_STORE = {
    filter: null,
    range: "auto",
    signal: null,
    headers: null,
    maxRetries: 3n
  };

  class ParsedConstructorOptions {
    static _parseStore(src) {
      let store = { ...DEFAULT_STORE };
      if (!src)
        return store;
      if (typeof src !== "object")
        throw new Error(`options must be an object`);
      const { signal, filter, range, headers, maxRetries } = src;
      if (signal) {
        if (typeof signal !== "object" || !(signal instanceof AbortSignal)) {
          throw new Error(`"signal" must be an AbortSignal`);
        }
        store.signal = signal;
      }
      if (filter) {
        if (typeof filter !== "function") {
          throw new Error(`"filter" must be a function`);
        }
        store.filter = filter;
      }
      if (range) {
        if (typeof range !== "string") {
          throw new Error(`"range" must be a string`);
        }
        const v = range.toLowerCase();
        if (["auto", "never"].indexOf(v) === -1) {
          throw new Error(`illegal value for "range": ${range}`);
        }
        store.range = v;
      }
      if (headers) {
        store.headers = new Headers(headers);
      }
      if (maxRetries) {
        switch (typeof maxRetries) {
          case "number":
            if (!Number.isFinite(maxRetries))
              throw new Error(`"maxRetries" must be finite`);
            if (maxRetries < 0)
              throw new Error(`"maxRetries" must be positive`);
            store.maxRetries = BigInt(Math.trunc(maxRetries));
            break;
          case "bigint":
            if (maxRetries < 0n)
              throw new Error(`"maxRetries" must be positive`);
            store.maxRetries = maxRetries;
            break;
          default:
            throw new Error(`"maxRetries" must be a number or bigint`);
        }
      }
      return store;
    }
    _store;
    constructor(src) {
      this._store = ParsedConstructorOptions._parseStore(src);
    }
    get range() {
      return this._store.range;
    }
    get maxRetries() {
      return this._store.maxRetries;
    }
    entryPassesFilter(name) {
      const { filter } = this._store;
      if (!filter)
        return true;
      return !!filter(name);
    }
    makeRequestInit(cache, range) {
      const { signal } = this._store;
      let ret = { headers: this.makeHeaders(range) };
      if (cache)
        ret.cache = "force-cache";
      if (signal)
        ret.signal = signal;
      return ret;
    }
    makeHeaders(range) {
      const base = this._store.headers;
      const ret = base ? new Headers(base) : new Headers;
      if (range) {
        let v;
        if ("start" in range) {
          if ("end" in range) {
            v = `bytes=${range.start}-${range.end}`;
          } else {
            v = `bytes=${range.start}-`;
          }
        } else if ("suffix" in range) {
          v = `bytes=-${range.suffix}`;
        } else {
          throw new Error(`invalid range`);
        }
        ret.set("Range", v);
      }
      return ret;
    }
  }

  // node_modules/wrauz/dist/index.js
  var stringCompare = (a, b) => {
    const al = a.length;
    const bl = b.length;
    let ml;
    let lc;
    if (al <= bl) {
      ml = al;
      lc = al === bl ? 0 : -1;
    } else {
      ml = bl;
      lc = 1;
    }
    for (let i = 0;i < ml; i++) {
      const ac = a.charCodeAt(i);
      const bc = b.charCodeAt(i);
      if (ac === bc)
        continue;
      return ac - bc;
    }
    return lc;
  };
  var search = (entries, limit, name, hit, miss) => {
    let off = 0;
    let len = limit;
    while (len > 0) {
      const hl = len >>> 1;
      const s = off + hl;
      const c = stringCompare(name, entries[s].name);
      if (c === 0)
        return hit(s);
      if (c < 0) {
        len = hl;
      } else {
        off += hl + 1;
        len -= hl + 1;
      }
    }
    return miss(off);
  };

  class ZipEntryImpl {
    parent;
    record;
    constructor(parent, record) {
      this.parent = parent;
      this.record = record;
    }
    get name() {
      return this.record.name;
    }
    get size() {
      return Number(this.record.uncompressedSize);
    }
    get crc() {
      return this.record.crc;
    }
    get lastModified() {
      return (this.record.modDate << 16 | this.record.modTime) >>> 0;
    }
    toString() {
      return this.name;
    }
    [Symbol.toStringTag]() {
      return "ZipEntry";
    }
  }

  class ZipFileImpl {
    entries;
    originalEntries;
    _handle;
    _supportsRange;
    _opts;
    constructor(handle, cd, opts) {
      const { supportsRange } = cd;
      const [entries, originalEntries] = ((records) => {
        const entries = new Array(records.length);
        const originalEntries = new Array(records.length);
        for (let i = 0;i < records.length; i++) {
          const entry = new ZipEntryImpl(this, records[i]);
          originalEntries[i] = entry;
          search(entries, i, entry.record.name, (_) => {
            throw new Error("Malformed ZIP (duplicate entry)");
          }, (k) => {
            if (k !== i)
              entries.copyWithin(k + 1, k, i);
            entries[k] = entry;
          });
        }
        return [
          Object.freeze(entries),
          Object.freeze(originalEntries)
        ];
      })(cd.records);
      this.entries = entries;
      this.originalEntries = originalEntries;
      this._handle = handle;
      this._supportsRange = supportsRange;
      this._opts = opts;
    }
    entry(name) {
      return search(this.entries, this.entries.length, name, (i) => this.entries[i], () => null);
    }
    read(entry, ...encoding) {
      const resolvedEntry = this._normalizeEntry(entry);
      const resolvedEncoding = this._normalizeEncoding(encoding);
      const { method, offset, compressedSize } = resolvedEntry.record;
      const deflate = this._normalizeMethod(method);
      return this._useReader(offset, async (r) => {
        await this._consumeLocalFileHeader(r);
        const src = new LimitedReader(r, compressedSize);
        const final = deflate ? this._deflate(src) : readerToWebStream(src);
        switch (resolvedEncoding) {
          case "stream":
            return final;
          case "bytes":
            return this._collectWebStreamAsBytes(final);
          case "utf8":
            return this._collectWebStreamAsString(final);
          default:
            return this._neverError(resolvedEncoding);
        }
      });
    }
    list(path, full) {
      if (path.length === 0)
        return this.entries;
      const prefix = path.endsWith("/") ? path : `${path}/`;
      return this._inPrefix(prefix, full);
    }
    [Symbol.iterator]() {
      return this.entries[Symbol.iterator]();
    }
    [Symbol.toStringTag]() {
      return "ZipFile";
    }
    _neverError(x) {
      throw new Error(`Unhandled case: ${x}`);
    }
    _deflate(reader) {
      const stream = readerToWebStream(reader);
      const decompressionStream = new DecompressionStream("deflate-raw");
      return stream.pipeThrough(decompressionStream);
    }
    async _consumeLocalFileHeader(reader) {
      const magic = await reader.readUint32LE();
      if (magic !== 67324752)
        throw new Error(`Malformed ZIP entry (bad local file header)`);
      await reader.skipExact(22);
      const nameLength = await reader.readUint16LE();
      const extraLength = await reader.readUint16LE();
      await reader.skipExact(nameLength);
      await reader.skipExact(extraLength);
    }
    _useReader(offset, fn) {
      const range = this._supportsRange;
      return this._handle(async (url) => {
        let r;
        if (range) {
          r = await fetch(url, { cache: "force-cache", headers: this._opts.makeHeaders({ start: offset }) });
          if (r.status !== 206) {
            throw new Error("Non-206 status code for range request while " + `reading ZIP entry @ ${offset} (got HTTP ${r.status}: ${r.statusText})`);
          }
        } else {
          r = await fetch(url, { cache: "force-cache", headers: this._opts.makeHeaders() });
          if (r.status < 200 || r.status > 299) {
            throw new Error(`Non-2XX status code while reading ZIP entry (got HTTP ${r.status}: ${r.statusText})`);
          }
        }
        const { body } = r;
        if (!body)
          throw new Error(`No response body while reading ZIP entry at ${offset}`);
        const reader = new StreamReader(body);
        let ok = false;
        try {
          if (!range)
            await reader.skipExact(offset);
          const ret = await fn(reader);
          ok = true;
          return ret;
        } finally {
          if (!ok)
            await reader.close();
        }
      });
    }
    _normalizeMethod(method) {
      if (method === 8)
        return true;
      if (method === 0)
        return false;
      throw new Error(`Unsupported ZIP compression method (${method})`);
    }
    _normalizeEntry(entry) {
      switch (typeof entry) {
        case "string":
          const found = this.entry(entry);
          if (!found)
            throw new Error(`No entry with name "${entry}" in this ZIP file`);
          return found;
        case "object":
          if (entry !== null && entry instanceof ZipEntryImpl && entry.parent === this)
            return entry;
          throw new Error(`Object (${entry}) is not a ZIP entry owned by this ZIP file`);
        default:
          throw new Error(`Value of type "${typeof entry}" cannot be interpreted as ZIP entry`);
      }
    }
    _normalizeEncoding(encoding) {
      if (encoding.length === 0)
        return "stream";
      const e0 = encoding[0];
      switch (typeof e0) {
        case "undefined":
          return "stream";
        case "string":
          if (e0 === "stream" || e0 === "bytes" || e0 === "utf8")
            return e0;
          throw new Error(`Unrecognized encoding "${e0}"`);
        case "object":
          if (e0 === null)
            return "stream";
        default:
          throw new Error(`Value of type "${typeof e0}" cannot be interpreted as encoding`);
      }
    }
    async _collectWebStreamAsBytes(stream) {
      let capacity = 8192;
      let head = 0;
      let buffer = new ArrayBuffer(capacity);
      let view = new Uint8Array(buffer);
      const reader = stream.getReader();
      try {
        while (true) {
          const chunk = await reader.read();
          if (chunk.done)
            return view.subarray(0, head);
          const { value } = chunk;
          let available = capacity - head;
          if (value.length > available) {
            let nc = capacity;
            do {
              if (nc === 2147483647)
                throw new Error(`Refusing to grow buffer past ${nc}`);
              nc = nc >= 1073741824 ? 2147483647 : nc << 1;
              available = nc - head;
            } while (value.length > available);
            capacity = nc;
            buffer = buffer.transfer(nc);
            view = new Uint8Array(buffer);
          }
          view.set(value, head);
          head += value.length;
        }
      } finally {
        await reader.cancel();
      }
    }
    async _collectWebStreamAsString(stream) {
      const stringStream = stream.pipeThrough(new TextDecoderStream);
      const reader = stringStream.getReader();
      try {
        let ret = "";
        while (true) {
          const chunk = await reader.read();
          if (chunk.done)
            return ret;
          ret += chunk.value;
        }
      } finally {
        await reader.cancel();
      }
    }
    *_inPrefix(prefix, full) {
      let head = search(this.entries, this.entries.length, prefix, (i) => i + 1, (i) => i);
      while (head < this.entries.length) {
        const entry = this.entries[head++];
        if (!entry.name.startsWith(prefix))
          break;
        if (!full) {
          const slash = entry.name.indexOf("/", prefix.length);
          if (slash !== -1 && slash !== entry.name.length - 1)
            continue;
        }
        yield entry;
      }
    }
  }
  var wrauz = async function wrauz(source, options) {
    const o = new ParsedConstructorOptions(options);
    const handle = urlHandle(source);
    const cd = await readCentralDirectory(handle, o);
    return new ZipFileImpl(handle, cd, o);
  };
  var dist_default = wrauz;

  // src/index.ts
  class KeyMap {
    static _strcmp(a, b) {
      for (let i = 0;i < Math.min(a.length, b.length); i++) {
        const d = a.charCodeAt(i) - b.charCodeAt(i);
        if (d !== 0)
          return d;
      }
      return a.length - b.length;
    }
    static _cmp(a, b) {
      const ns = this._strcmp(a.namespace(), b.namespace());
      if (ns !== 0)
        return ns;
      return this._strcmp(a.value(), b.value());
    }
    _data;
    constructor() {
      this._data = [];
    }
    get size() {
      return this._data.length >>> 1;
    }
    get(key) {
      return this._search(key, (i) => this._data[i << 1 | 1], () => null);
    }
    put(key, value) {
      return this._search(key, (i) => {
        const q = i << 1;
        const j = q | 1;
        const old = this._data[j];
        this._data[q] = key;
        this._data[j] = value;
        return old;
      }, (i) => {
        this._data.splice(i << 1, 0, key, value);
        return null;
      });
    }
    [Symbol.iterator]() {
      return this._entries();
    }
    _search(needle, hit, miss) {
      let len = this.size;
      let off = 0;
      while (len > 0) {
        const hl = len >>> 1;
        const s = off + hl;
        const c = KeyMap._cmp(needle, this._data[s << 1]);
        if (c === 0)
          return hit(s);
        if (c < 0) {
          len = hl;
        } else {
          off += hl + 1;
          len -= hl + 1;
        }
      }
      return miss(off);
    }
    *_entries() {
      const tmp = new Array(2);
      for (let i = 0;i < this._data.length; i += 2) {
        tmp[0] = this._data[i];
        tmp[1] = this._data[i | 1];
        yield tmp;
      }
    }
  }
  var moveMap = (map, index) => {
    const ret = new Array(map.size);
    let head = 0;
    for (const entry of map)
      ret[head++] = entry[index];
    ret.length = head;
    return ret;
  };

  class Texture {
    static _IDLE = Object.freeze({ type: "idle" });
    static _RECLAIM_DELAY_MS = 200;
    file;
    entry;
    meta;
    _state;
    constructor(file, entry, meta) {
      this.file = file;
      this.entry = entry;
      this.meta = meta;
      this._state = Texture._IDLE;
    }
    async use(cb) {
      const data = await this._data();
      data.refcount++;
      try {
        return await cb(data.info);
      } finally {
        if (--data.refcount === 0)
          this._initiateReclaim(data);
      }
    }
    _initiateReclaim(data) {
      const id = ++data.reclaim;
      setTimeout(() => {
        if (id !== data.reclaim)
          return;
        const url = data.info.url;
        URL.revokeObjectURL(url);
        const ms = this._state;
        if (ms.type !== "loaded" || url !== ms.value.info.url)
          return;
        this._state = { type: "idle" };
      }, Texture._RECLAIM_DELAY_MS);
    }
    _data() {
      const state = this._state;
      switch (state.type) {
        case "loading":
          return state.value;
        case "loaded":
          return Promise.resolve(state.value);
        default:
          const ret = this._fetch();
          this._state = { type: "loading", value: ret };
          ret.then((v) => {
            this._state = { type: "loaded", value: v };
          });
          return ret;
      }
    }
    async _fetch() {
      const stream = await this.file.read(this.entry);
      try {
        const reader = stream.getReader();
        try {
          return await this._fetchWithReader(reader);
        } finally {
          await reader.cancel();
        }
      } finally {
        try {
          await stream.cancel();
        } catch (ignored) {}
      }
    }
    async _fetchWithReader(reader) {
      const parts = [];
      let next;
      while (!(next = await reader.read()).done)
        parts.push(next.value);
      let header;
      if (parts.length !== 0 && parts[0].length >= 24) {
        header = parts[0].subarray(0, 24);
      } else {
        header = new Uint8Array(24);
        let head = 0;
        for (const part of parts) {
          const rem = 24 - head;
          if (part.length >= rem) {
            header.set(part.subarray(0, rem), head);
            break;
          } else {
            header.set(part, head);
            head += part.length;
          }
        }
        if (head !== 24) {
          throw new Error(`Truncated PNG data (expected at least 24 bytes, got ${head})`);
        }
      }
      const dv = new DataView(header.buffer, header.byteOffset, header.byteLength);
      if (dv.getBigUint64(0, false) !== 0x89504e470d0a1a0an)
        throw new Error(`Invalid PNG data (mismatched signature)`);
      const width = dv.getUint32(16, false);
      const height = dv.getUint32(20, false);
      const blob = new Blob(parts, { type: "image/png" });
      const url = URL.createObjectURL(blob);
      const info = { url, blob, width, height };
      return { info, refcount: 0, reclaim: 0 };
    }
  }

  class SpriteImpl {
    key;
    atlas;
    _texture;
    constructor(key, atlas, texture) {
      this.key = key;
      this.atlas = atlas;
      this._texture = texture;
    }
    use(cb) {
      return this._texture.use(({ url, blob, width, height }) => {
        const me = this;
        const getAnimation = () => me._parseAnimation(me._texture.meta, width, height);
        return cb({
          url,
          blob,
          width,
          height,
          get animation() {
            return getAnimation();
          }
        });
      });
    }
    _parseAnimation(json, textureWidth, textureHeight) {
      if (!json)
        return null;
      const anim = json.animation;
      if (!anim)
        return null;
      const frameWidth = anim.width ?? textureWidth;
      const frameHeight = anim.height ?? frameWidth;
      if (frameWidth <= 0 || frameHeight <= 0)
        return null;
      const totalRows = Math.floor(textureHeight / frameHeight);
      if (totalRows <= 0)
        return null;
      const defaultFrametime = anim.frametime ?? 1;
      let frames;
      if (!anim.frames || anim.frames.length === 0) {
        frames = [];
        for (let r = 0;r < totalRows; r++) {
          frames.push({ row: r, durationMs: defaultFrametime * 50 });
        }
      } else {
        frames = anim.frames.map((f) => {
          const row = typeof f === "number" ? f : f.index;
          const ticks = typeof f === "number" ? defaultFrametime : f.time ?? defaultFrametime;
          return { row, durationMs: ticks * 50 };
        });
      }
      if (frames.length < 2)
        return null;
      const durationMs = frames.reduce((sum, f) => sum + f.durationMs, 0);
      return { frameWidth, frameHeight, totalRows, frames, durationMs, interpolate: anim.interpolate === true };
    }
  }

  class ResourcePacksImpl {
    _textures;
    _atlases;
    constructor(textures, atlases) {
      this._textures = textures;
      this._atlases = atlases;
    }
    get textures() {
      return moveMap(this._textures, 0);
    }
    get atlases() {
      return moveMap(this._atlases, 0);
    }
    atlasTextures(atlas) {
      const map = this._atlases.get(atlas);
      if (!map)
        return null;
      return moveMap(map, 1);
    }
    atlasSprites(atlas) {
      const map = this._atlases.get(atlas);
      if (!map)
        return null;
      return moveMap(map, 0);
    }
    sprite(key, atlas) {
      const texture = this._texture(key, atlas);
      if (!texture)
        return null;
      return new SpriteImpl(key, atlas ? atlas : null, texture);
    }
    _texture(key, atlas) {
      if (atlas) {
        const map = this._atlases.get(atlas);
        if (!map)
          return null;
        const resolved = map.get(key);
        if (!resolved)
          return null;
        key = resolved;
      }
      return this._textures.get(key);
    }
  }
  function resolveAtlasIndex(namespace, json, textures) {
    const result = new KeyMap;
    const { sources } = json;
    if (!sources)
      return result;
    for (const src of sources) {
      const rawType = src.type;
      if (!rawType)
        continue;
      const type = Key.key(rawType);
      if (Key.MINECRAFT_NAMESPACE !== type.namespace())
        continue;
      const typeId = type.value();
      switch (typeId) {
        case "single":
          const resource = Key.key(src.resource);
          const sprite = src.sprite ? Key.key(src.sprite) : resource;
          result.put(sprite, resource);
          break;
        case "directory":
          const dirPrefix = `${src.source}/`;
          const spritePrefix = src.prefix ?? "";
          for (const [textureKey, _] of textures) {
            const path = textureKey.value();
            if (namespace !== textureKey.namespace())
              continue;
            if (!path.startsWith(dirPrefix))
              continue;
            const rest = path.substring(dirPrefix.length);
            result.put(Key.key(namespace, `${spritePrefix}${rest}`), textureKey);
          }
          break;
      }
    }
    return result;
  }
  async function loadResourcePacks(...sources) {
    const layers = sources.map(() => ({ textures: [], atlases: [] }));
    const controller = new AbortController;
    const { signal } = controller;
    let ok = false;
    try {
      await Promise.all(sources.map((v, layerIndex) => (async (source) => {
        const layer = layers[layerIndex];
        const zip = await dist_default(source, { signal });
        const namespaces = new Set;
        for (const e of zip) {
          const match = /^assets\/([^\/]+)\//.exec(e.name);
          if (match)
            namespaces.add(match[1]);
        }
        for (const namespace of namespaces) {
          const nsPrefix = `assets/${namespace}/`;
          const texturesPrefix = nsPrefix + "textures/";
          const atlasesPrefix = nsPrefix + "atlases/";
          for (const entry of zip.list(texturesPrefix, true)) {
            if (!entry.name.endsWith(".png"))
              continue;
            const path = entry.name.substring(texturesPrefix.length, entry.name.length - 4);
            let meta = null;
            const metaEntry = zip.entry(entry.name + ".mcmeta");
            if (metaEntry) {
              try {
                const json = JSON.parse(await zip.read(metaEntry, "utf8"));
                meta = json;
              } catch (ignored) {}
            }
            if (signal.aborted)
              return;
            const texture = new Texture(zip, entry, meta);
            layer.textures.push([Key.key(namespace, path), texture]);
          }
          for (const entry of zip.list(atlasesPrefix, true)) {
            if (!entry.name.endsWith(".json"))
              continue;
            const path = entry.name.substring(atlasesPrefix.length, entry.name.length - 5);
            let data;
            try {
              data = JSON.parse(await zip.read(entry, "utf8"));
            } catch (ignored) {}
            if (signal.aborted)
              return;
            if (data)
              layer.atlases.push([Key.key(namespace, path), data]);
          }
        }
      })(v)));
      ok = true;
    } finally {
      if (!ok)
        controller.abort();
    }
    const textures = new KeyMap;
    const rawAtlases = new KeyMap;
    for (const layer of layers) {
      for (const [key, texture] of layer.textures)
        textures.put(key, texture);
      for (const [key, json] of layer.atlases) {
        const existing = rawAtlases.get(key);
        const merged = existing ? { sources: [...existing.sources ?? [], ...json.sources ?? []] } : { sources: [...json.sources ?? []] };
        rawAtlases.put(key, merged);
      }
    }
    const atlas = new KeyMap;
    for (const [key, json] of rawAtlases) {
      atlas.put(key, resolveAtlasIndex(key.namespace(), json, textures));
    }
    return new ResourcePacksImpl(textures, atlas);
  }

  // src/browser.ts
  ((g) => {
    Object.defineProperty(g, "adventurePackLoader", {
      value: Object.freeze({ loadResourcePacks }),
      writable: false,
      enumerable: true,
      configurable: false
    });
  })(typeof globalThis === "object" ? globalThis : window);
})();
