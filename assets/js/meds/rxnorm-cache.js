// Persistent cache for RxNorm identification results and clinician
// corrections. Uses IndexedDB in the browser (the site has no server or
// database) and an in-memory store elsewhere (tests, or when IndexedDB is
// blocked). Keys are normalized medication strings or structured IDs; no
// patient information is stored.
//
// Record fields: key, original, normalized, productRxcui, productName,
// productTty, ingredients [{rxcui, name, tty}], ingredientRxcuis, genericNames,
// brandNames, formulation, route, variants, method, matchStatus, confidence,
// notes, retrievedAt, rxnormVersion.

const DB_NAME = "preop-medications";
const DB_VERSION = 1;
const STORES = ["identifications", "corrections"];
export const CACHE_TTL_MS = 30 * 24 * 3600 * 1000; // RxNorm publishes monthly

export class MemoryStore {
  constructor() { this.data = Object.fromEntries(STORES.map((s) => [s, new Map()])); }
  async get(store, key) { return this.data[store].get(key) || null; }
  async put(store, value) { this.data[store].set(value.key, value); }
  async delete(store, key) { this.data[store].delete(key); }
  async all(store) { return Array.from(this.data[store].values()); }
  async clear(store) { this.data[store].clear(); }
}

export class IndexedDbStore {
  constructor(indexedDB) { this.idb = indexedDB; this.dbPromise = null; }
  open() {
    if (!this.dbPromise) {
      this.dbPromise = new Promise((resolve, reject) => {
        const req = this.idb.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s, { keyPath: "key" });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return this.dbPromise;
  }
  async tx(store, mode, fn) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const t = db.transaction(store, mode);
      const req = fn(t.objectStore(store));
      t.oncomplete = () => resolve(req ? req.result : undefined);
      t.onerror = () => reject(t.error);
    });
  }
  async get(store, key) { return (await this.tx(store, "readonly", (s) => s.get(key))) || null; }
  async put(store, value) { await this.tx(store, "readwrite", (s) => s.put(value)); }
  async delete(store, key) { await this.tx(store, "readwrite", (s) => s.delete(key)); }
  async all(store) { return (await this.tx(store, "readonly", (s) => s.getAll())) || []; }
  async clear(store) { await this.tx(store, "readwrite", (s) => s.clear()); }
}

export function createStore() {
  try {
    if (typeof indexedDB !== "undefined" && indexedDB) return new IndexedDbStore(indexedDB);
  } catch (e) { /* blocked by browser settings */ }
  return new MemoryStore();
}

export class RxNormCache {
  constructor(store = new MemoryStore(), { ttlMs = CACHE_TTL_MS, now = () => Date.now() } = {}) {
    this.store = store;
    this.ttlMs = ttlMs;
    this.now = now;
  }

  // Falls back to memory if IndexedDB fails partway (private browsing, quota).
  async safe(fn, fallback) {
    try { return await fn(); } catch (e) {
      if (!(this.store instanceof MemoryStore)) this.store = new MemoryStore();
      return fallback;
    }
  }

  async getIdentification(key) {
    const rec = await this.safe(() => this.store.get("identifications", key), null);
    if (!rec) return null;
    const age = this.now() - Date.parse(rec.retrievedAt || 0);
    return { record: rec, stale: !(age >= 0 && age < this.ttlMs) };
  }

  async putIdentification(record) {
    await this.safe(() => this.store.put("identifications", { ...record, retrievedAt: record.retrievedAt || new Date(this.now()).toISOString() }));
  }

  async getCorrection(key) { return this.safe(() => this.store.get("corrections", key), null); }

  async putCorrection(correction) {
    await this.safe(() => this.store.put("corrections", { ...correction, correctedAt: new Date(this.now()).toISOString() }));
  }

  async deleteCorrection(key) { await this.safe(() => this.store.delete("corrections", key)); }

  async stats() {
    const ids = await this.safe(() => this.store.all("identifications"), []);
    const cor = await this.safe(() => this.store.all("corrections"), []);
    return { identifications: ids.length, corrections: cor.length, persistent: !(this.store instanceof MemoryStore) };
  }

  async clearIdentifications() { await this.safe(() => this.store.clear("identifications")); }
}
