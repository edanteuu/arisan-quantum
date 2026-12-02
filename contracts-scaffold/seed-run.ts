// Temporary runner: wraps global fetch with retries (sandbox egress to
// api-testnet.qore.host intermittently resets sockets: UND_ERR_SOCKET),
// then executes the project's seed-demo.ts unchanged.
const origFetch = globalThis.fetch;
globalThis.fetch = async (input: any, init?: any) => {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= 12; attempt++) {
    try {
      return await origFetch(input, init);
    } catch (err) {
      lastErr = err;
      const url = typeof input === "string" ? input : input?.url ?? "";
      console.log(`fetch retry ${attempt}/12: ${url.slice(0, 90)}`);
      await new Promise((r) => setTimeout(r, Math.min(1000 * attempt, 6000)));
    }
  }
  throw lastErr;
};
await import("./scripts/seed-demo.ts");
