import { describe, expect, it } from "vitest";
import { readCommentsResponse } from "./comments";

const validComment = {
  id: "c1",
  text: "Good recipe",
  createdAt: "2026-10-20T08:00:00.000Z",
  authorName: "Reader",
  authorUsername: null,
  authorHref: null,
  isStaff: false,
};

describe("readCommentsResponse", () => {
  it("returns a valid empty response as the real empty state", async () => {
    await expect(readCommentsResponse({ ok: true, json: async () => ({ comments: [] }) })).resolves.toEqual([]);
  });

  it("rejects a failed HTTP response instead of converting it to an empty list", async () => {
    await expect(readCommentsResponse({ ok: false, json: async () => ({ error: "server_error" }) })).rejects.toThrow(
      "comments_unavailable",
    );
  });

  it("rejects malformed payloads and comment rows", async () => {
    await expect(readCommentsResponse({ ok: true, json: async () => ({}) })).rejects.toThrow(
      "invalid_comments_response",
    );
    await expect(
      readCommentsResponse({ ok: true, json: async () => ({ comments: [{ ...validComment, isStaff: "no" }] }) }),
    ).rejects.toThrow("invalid_comments_response");
  });

  it("preserves the public comment projection", async () => {
    await expect(readCommentsResponse({ ok: true, json: async () => ({ comments: [validComment] }) })).resolves.toEqual([
      validComment,
    ]);
  });
});
