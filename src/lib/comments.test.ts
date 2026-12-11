import { describe, expect, it } from "vitest";
import { groupCommentThreads, readCommentsResponse, type PublicComment } from "./comments";

const validComment: PublicComment = {
  id: "c1",
  text: "Good recipe",
  createdAt: "2026-10-20T08:00:00.000Z",
  authorName: "Reader",
  authorUsername: null,
  authorHref: null,
  isStaff: false,
  parentId: null,
  photoUrl: null,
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
    await expect(
      readCommentsResponse({ ok: true, json: async () => ({ comments: [{ ...validComment, photoUrl: 123 }] }) }),
    ).rejects.toThrow("invalid_comments_response");
    await expect(
      readCommentsResponse({ ok: true, json: async () => ({ comments: [{ ...validComment, parentId: false }] }) }),
    ).rejects.toThrow("invalid_comments_response");
  });

  it("preserves the public comment projection including parentId and photoUrl", async () => {
    const withPhoto: PublicComment = {
      ...validComment,
      id: "c2",
      parentId: "c1",
      photoUrl: "https://cdn.example.com/loaf.jpg",
    };
    await expect(
      readCommentsResponse({ ok: true, json: async () => ({ comments: [validComment, withPhoto] }) }),
    ).resolves.toEqual([validComment, withPhoto]);
  });
});

describe("groupCommentThreads", () => {
  it("keeps top-level comments newest-first and sorts replies oldest-first under each parent", () => {
    const parentNew: PublicComment = {
      ...validComment,
      id: "p-new",
      createdAt: "2026-10-21T10:00:00.000Z",
    };
    const parentOld: PublicComment = {
      ...validComment,
      id: "p-old",
      createdAt: "2026-10-20T08:00:00.000Z",
    };
    const replyLate: PublicComment = {
      ...validComment,
      id: "r-late",
      parentId: "p-old",
      createdAt: "2026-10-20T12:00:00.000Z",
    };
    const replyEarly: PublicComment = {
      ...validComment,
      id: "r-early",
      parentId: "p-old",
      createdAt: "2026-10-20T09:00:00.000Z",
    };
    const orphanReply: PublicComment = {
      ...validComment,
      id: "r-orphan",
      parentId: "missing-parent",
      createdAt: "2026-10-20T11:00:00.000Z",
    };

    const threads = groupCommentThreads([parentNew, replyLate, orphanReply, replyEarly, parentOld]);
    expect(threads.map((t) => t.parent.id)).toEqual(["p-new", "p-old"]);
    expect(threads[0]!.replies).toEqual([]);
    expect(threads[1]!.replies.map((r) => r.id)).toEqual(["r-early", "r-late"]);
  });
});
