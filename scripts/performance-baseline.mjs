/** Read-only HTTP smoke/baseline; run against a production staging process. */
import { performance } from "node:perf_hooks";
const base = process.env.BYTE_BENCH_URL;
if (!base) throw new Error("Set BYTE_BENCH_URL to an isolated staging instance.");
const url = new URL(base);
if (!["http:", "https:"].includes(url.protocol)) throw new Error("HTTP(S) origin required");
const paths = (process.env.BYTE_BENCH_PATHS || "/,/recipes,/log,/tools").split(",");
const samples = Math.min(20, Math.max(1, Number(process.env.BYTE_BENCH_SAMPLES || 3)));
const results = [];
for (const path of paths) {
  if (!path.startsWith("/") || path.startsWith("//")) throw new Error("Use relative route paths");
  for (let sample = 0; sample < samples; sample++) {
    const started = performance.now();
    const response = await fetch(new URL(path, url), { signal: AbortSignal.timeout(60000), redirect: "manual" });
    const headersMs = performance.now() - started;
    const body = await response.arrayBuffer();
    results.push({ path, sample: sample + 1, status: response.status, headersMs: Math.round(headersMs), totalMs: Math.round(performance.now() - started), decodedBytes: body.byteLength });
  }
}
console.log(JSON.stringify({ measuredAt: new Date().toISOString(), note: "Sequential HTTP baseline, not browser Web Vitals or concurrent-user capacity. Bytes are decompressed response bytes.", results }, null, 2));
if (results.some(result => result.status >= 400)) process.exitCode = 1;
