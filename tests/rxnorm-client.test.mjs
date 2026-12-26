import { test } from "node:test";
import assert from "node:assert/strict";
import { RxNormClient, RxNormUnavailableError } from "../assets/js/meds/rxnorm-client.js";

const ok = (body) => new Response(JSON.stringify(body), { status: 200 });

test("sends only the medication text, without credentials or referrer", async () => {
  const calls = [];
  const client = new RxNormClient({ minIntervalMs: 0, fetch: async (url, init) => { calls.push({ url, init }); return ok({ idGroup: { rxnormId: ["1364436"] } }); } });
  assert.deepEqual(await client.rxcuisByName("eliquis"), ["1364436"]);
  assert.equal(calls[0].url, "https://rxnav.nlm.nih.gov/REST/rxcui.json?name=eliquis&search=2");
  assert.equal(calls[0].init.credentials, "omit");
  assert.equal(calls[0].init.referrerPolicy, "no-referrer");
});

test("retries server errors and rate limiting, then succeeds", async () => {
  const statuses = [500, 429, 200];
  const sleeps = [];
  const client = new RxNormClient({
    minIntervalMs: 0, retries: 2, backoffMs: 10, sleep: async (ms) => { sleeps.push(ms); },
    fetch: async () => { const s = statuses.shift(); return s === 200 ? ok({ properties: { rxcui: "1", tty: "IN", name: "x" } }) : new Response("", { status: s }); }
  });
  assert.equal((await client.properties("1")).name, "x");
  assert.deepEqual(sleeps, [10, 20]);
});

test("times out, raises RxNormUnavailableError, and then stays offline briefly", async () => {
  let calls = 0;
  const client = new RxNormClient({
    minIntervalMs: 0, retries: 0, timeoutMs: 20,
    fetch: (url, init) => { calls++; return new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(new Error("aborted")))); }
  });
  await assert.rejects(client.version(), RxNormUnavailableError);
  await assert.rejects(client.version(), RxNormUnavailableError);
  assert.equal(calls, 1);
});

test("rate limits consecutive requests", async () => {
  const times = [];
  const client = new RxNormClient({ minIntervalMs: 40, fetch: async () => { times.push(Date.now()); return ok({}); } });
  await Promise.all([client.properties("1"), client.properties("2"), client.properties("3")]);
  assert.ok(times[2] - times[0] >= 75, "requests should be spaced out: " + (times[2] - times[0]));
});

test("a 4xx response is not retried", async () => {
  let calls = 0;
  const client = new RxNormClient({ minIntervalMs: 0, retries: 3, fetch: async () => { calls++; return new Response("", { status: 404 }); } });
  await assert.rejects(client.properties("1"), RxNormUnavailableError);
  assert.equal(calls, 1);
});
