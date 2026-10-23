import { describe, expect, it, vi } from "vitest";
import { withSerializableRetry } from "../../scripts/lib/serializable-retry.mjs";

describe("serializable transaction retry", () => {
  it("retries only after a serialization abort and returns the committed result", async () => {
    const wait = vi.fn(async () => undefined);
    const onRetry = vi.fn();
    const run = vi.fn()
      .mockRejectedValueOnce({ code: "P2034" })
      .mockResolvedValue("done");

    await expect(withSerializableRetry(run, { wait, onRetry })).resolves.toBe("done");
    expect(run).toHaveBeenCalledTimes(2);
    expect(wait).toHaveBeenCalledWith(1);
    expect(onRetry).toHaveBeenCalledWith({ attempt: 1, code: "P2034" });
  });

  it("does not retry ordinary errors or exceed the attempt limit", async () => {
    const wait = vi.fn(async () => undefined);
    const ordinary = new Error("bad query");
    await expect(withSerializableRetry(() => Promise.reject(ordinary), { wait })).rejects.toBe(ordinary);

    const conflict = Object.assign(new Error("serialization failure"), { code: "40001" });
    const run = vi.fn().mockRejectedValue(conflict);
    await expect(withSerializableRetry(run, { maxAttempts: 2, wait })).rejects.toBe(conflict);
    expect(run).toHaveBeenCalledTimes(2);
  });
});
