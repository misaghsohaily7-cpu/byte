import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  adminGuard: vi.fn(),
  partnerGuard: vi.fn(),
  rateLimit: vi.fn(() => true),
  put: vi.fn(async () => ({ url: "/media/test.png" })),
  validateUpload: vi.fn(() => ({ ok: true as const })),
  validateUploadWithBytes: vi.fn(() => ({ ok: true as const, mime: "image/png" as const })),
}));

vi.mock("@/lib/admin-guard", () => ({ requirePanelOrCreator: mocks.adminGuard }));
vi.mock("@/lib/partner-guard", () => ({ requirePartner: mocks.partnerGuard }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: mocks.rateLimit,
  rateLimitAsync: (...args: unknown[]) => Promise.resolve((mocks.rateLimit as (...a: unknown[]) => boolean)(...args)),
}));
vi.mock("@/lib/upload/validate", () => ({ MAX_UPLOAD_SIZE: 5 * 1024 * 1024, validateUpload: mocks.validateUpload, validateUploadWithBytes: mocks.validateUploadWithBytes }));
vi.mock("@/lib/storage", () => ({ getStorage: () => ({ put: mocks.put }), safeKey: () => "safe-key.png" }));

import { POST as uploadAdmin } from "./route";
import { POST as uploadPartner } from "../../partner/upload/route";

const allowed = { ok: true, userId: "test-user", role: "admin", isCreator: false, creatorOnly: false };

function multipartRequest(url: string): Request {
  const form = new FormData();
  form.append("file", new File([new Uint8Array([137, 80, 78, 71])], "test.png", { type: "image/png" }));
  return new Request(url, { method: "POST", body: form });
}

describe("upload request boundaries", () => {
  beforeEach(() => {
    mocks.adminGuard.mockReset().mockResolvedValue(allowed);
    mocks.partnerGuard.mockReset().mockResolvedValue({
      ok: true,
      userId: "test-partner",
      partner: { id: "partner-1", status: "approved" },
    });
    mocks.rateLimit.mockReset().mockReturnValue(true);
    mocks.put.mockReset().mockResolvedValue({ url: "/media/test.png" });
    mocks.validateUpload.mockReset().mockReturnValue({ ok: true });
    mocks.validateUploadWithBytes.mockReset().mockReturnValue({ ok: true, mime: "image/png" });
  });

  it("rejects an unauthorized upload before it reads the body", async () => {
    mocks.adminGuard.mockResolvedValue({ ok: false, res: Response.json({ error: "forbidden" }, { status: 403 }) });
    const response = await uploadAdmin(multipartRequest("http://byte.test/api/admin/upload"));
    expect(response.status).toBe(403);
    expect(mocks.rateLimit).not.toHaveBeenCalled();
    expect(mocks.put).not.toHaveBeenCalled();
  });

  it("rejects oversized multipart bodies before calling formData or storage", async () => {
    const response = await uploadAdmin(new Request("http://byte.test/api/admin/upload", {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=abc", "content-length": String(5 * 1024 * 1024 + 128 * 1024 + 1) },
    }));
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: "too_large" });
    expect(mocks.put).not.toHaveBeenCalled();
  });

  it("rejects a malformed multipart content type rather than returning a parser 500", async () => {
    const response = await uploadAdmin(new Request("http://byte.test/api/admin/upload", {
      method: "POST",
      headers: { "content-type": "multipart/form-data" },
      body: "invalid body",
    }));
    expect(response.status).toBe(415);
    expect(mocks.put).not.toHaveBeenCalled();
  });

  it("rejects a malformed multipart payload with a boundary as a client error", async () => {
    const response = await uploadAdmin(new Request("http://byte.test/api/admin/upload", {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=abc" },
      body: "not a multipart payload",
    }));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid_body" });
    expect(mocks.put).not.toHaveBeenCalled();
  });

  it("accepts bounded upload data on both admin and partner routes", async () => {
    const admin = await uploadAdmin(multipartRequest("http://byte.test/api/admin/upload"));
    const partner = await uploadPartner(multipartRequest("http://byte.test/api/partner/upload"));
    expect(admin.status).toBe(200);
    expect(partner.status).toBe(200);
    expect(mocks.put).toHaveBeenCalledTimes(2);
    expect(mocks.validateUploadWithBytes).toHaveBeenCalledTimes(2);
  });

  it("rejects non-partner or unapproved partner uploads before reading body or writing storage", async () => {
    mocks.partnerGuard.mockResolvedValue({
      ok: false,
      res: Response.json({ error: "partner_not_approved" }, { status: 403 }),
    });
    const response = await uploadPartner(multipartRequest("http://byte.test/api/partner/upload"));
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "partner_not_approved" });
    expect(mocks.rateLimit).not.toHaveBeenCalled();
    expect(mocks.put).not.toHaveBeenCalled();
  });
});
