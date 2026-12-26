// RxNav (NLM RxNorm REST API) client.
// Docs: https://lhncbc.nlm.nih.gov/RxNav/APIs/RxNormAPIs.html
//
// Only medication names, RxCUIs, and NDCs are ever sent. Callers must not
// pass patient information; the request paths below have no other inputs.
// NLM asks clients to stay under 20 requests per second per IP.

export const RXNAV_BASE = "https://rxnav.nlm.nih.gov/REST";

export class RxNormUnavailableError extends Error {
  constructor(message, cause) {
    super(message);
    this.name = "RxNormUnavailableError";
    this.cause = cause;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class RxNormClient {
  constructor(options = {}) {
    this.baseUrl = options.baseUrl || RXNAV_BASE;
    this.fetch = options.fetch || ((...a) => globalThis.fetch(...a));
    this.timeoutMs = options.timeoutMs ?? 8000;
    this.retries = options.retries ?? 2;
    this.minIntervalMs = options.minIntervalMs ?? 110; // about 9 requests per second
    this.backoffMs = options.backoffMs ?? 500;
    this.sleep = options.sleep || sleep;
    this.queue = Promise.resolve();
    this.lastRequestAt = 0;
    this.requestCount = 0;
    this.offlineUntil = 0;
  }

  // Serializes requests so they are spaced at least minIntervalMs apart.
  throttle() {
    const turn = this.queue.then(async () => {
      const wait = this.lastRequestAt + this.minIntervalMs - Date.now();
      if (wait > 0) await this.sleep(wait);
      this.lastRequestAt = Date.now();
    });
    this.queue = turn.catch(() => {});
    return turn;
  }

  async get(path) {
    if (Date.now() < this.offlineUntil) throw new RxNormUnavailableError("RxNorm marked unavailable after recent failures");
    const url = this.baseUrl + path;
    let lastError;
    for (let attempt = 0; attempt <= this.retries; attempt++) {
      if (attempt) await this.sleep(this.backoffMs * 2 ** (attempt - 1));
      await this.throttle();
      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = setTimeout(() => controller && controller.abort(), this.timeoutMs);
      try {
        this.requestCount++;
        const res = await this.fetch(url, {
          signal: controller ? controller.signal : undefined,
          headers: { Accept: "application/json" },
          credentials: "omit",
          referrerPolicy: "no-referrer"
        });
        if (res.status === 429 || res.status >= 500) {
          lastError = new Error("HTTP " + res.status);
          continue;
        }
        if (!res.ok) throw new RxNormUnavailableError("RxNav returned HTTP " + res.status);
        const text = await res.text();
        return text ? JSON.parse(text) : {};
      } catch (e) {
        if (e instanceof RxNormUnavailableError) throw e;
        lastError = e;
      } finally {
        clearTimeout(timer);
      }
    }
    // Back off for a minute so a dead connection does not stall every medication.
    this.offlineUntil = Date.now() + 60000;
    throw new RxNormUnavailableError("RxNav request failed: " + (lastError && lastError.message), lastError);
  }

  async version() {
    const d = await this.get("/version.json");
    return d.version || null;
  }

  async rxcuisByName(name, search = 2) {
    const d = await this.get("/rxcui.json?name=" + encodeURIComponent(name) + "&search=" + search);
    return (d.idGroup && d.idGroup.rxnormId) || [];
  }

  async rxcuisByNdc(ndc11) {
    const d = await this.get("/rxcui.json?idtype=NDC&id=" + encodeURIComponent(ndc11));
    return (d.idGroup && d.idGroup.rxnormId) || [];
  }

  async approximateTerm(term, maxEntries = 5) {
    const d = await this.get("/approximateTerm.json?term=" + encodeURIComponent(term) + "&maxEntries=" + maxEntries);
    return (d.approximateGroup && d.approximateGroup.candidate) || [];
  }

  async properties(rxcui) {
    const d = await this.get("/rxcui/" + encodeURIComponent(rxcui) + "/properties.json");
    return d.properties || null;
  }

  async allRelated(rxcui) {
    const d = await this.get("/rxcui/" + encodeURIComponent(rxcui) + "/allrelated.json");
    return groupConcepts(d.allRelatedGroup && d.allRelatedGroup.conceptGroup);
  }

  async related(rxcui, ttys = ["IN", "PIN", "MIN"]) {
    const d = await this.get("/rxcui/" + encodeURIComponent(rxcui) + "/related.json?tty=" + ttys.join("+"));
    return groupConcepts(d.relatedGroup && d.relatedGroup.conceptGroup);
  }
}

function groupConcepts(groups) {
  const out = {};
  for (const g of groups || []) {
    out[g.tty] = (g.conceptProperties || []).map((c) => ({ rxcui: c.rxcui, name: c.name, tty: c.tty, synonym: c.synonym || "" }));
  }
  return out;
}
