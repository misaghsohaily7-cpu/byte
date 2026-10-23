const RETRYABLE_CODES = new Set(["P2034", "40001", "40P01"]);

/** Retry only transactions PostgreSQL confirms were aborted for concurrency. */
export async function withSerializableRetry(run, { maxAttempts = 3, wait = delay, onRetry = () => {} } = {}) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      const retryable = RETRYABLE_CODES.has(error?.code) || RETRYABLE_CODES.has(error?.meta?.code);
      if (!retryable || attempt >= maxAttempts) throw error;
      onRetry({ attempt, code: error?.code ?? error?.meta?.code ?? "unknown" });
      await wait(attempt);
    }
  }
}

function delay(attempt) {
  const milliseconds = 30 * 2 ** (attempt - 1) + Math.floor(Math.random() * 25);
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
