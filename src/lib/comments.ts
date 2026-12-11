export type PublicComment = {
  id: string;
  text: string;
  createdAt: string;
  authorName: string;
  authorUsername: string | null;
  authorHref: string | null;
  isStaff: boolean;
  parentId?: string | null;
  photoUrl?: string | null;
};

export type CommentThread = {
  parent: PublicComment;
  replies: PublicComment[];
};

/**
 * Group a flat list of published comments (newest first) into 1-level threads.
 * Top-level comments stay newest-first; replies under each parent are ordered
 * oldest-first so conversations read naturally top-to-bottom.
 */
export function groupCommentThreads(comments: readonly PublicComment[]): CommentThread[] {
  const parents: PublicComment[] = [];
  const repliesByParent = new Map<string, PublicComment[]>();

  for (const comment of comments) {
    if (!comment.parentId) {
      parents.push(comment);
    } else {
      const bucket = repliesByParent.get(comment.parentId);
      if (bucket) bucket.push(comment);
      else repliesByParent.set(comment.parentId, [comment]);
    }
  }

  return parents.map((parent) => {
    const rawReplies = repliesByParent.get(parent.id) ?? [];
    const replies = [...rawReplies].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );
    return { parent, replies };
  });
}

/** Parse the public comments response without treating server errors as an empty list. */
export async function readCommentsResponse(
  response: Pick<Response, "ok" | "json">,
): Promise<PublicComment[]> {
  if (!response.ok) throw new Error("comments_unavailable");

  const payload: unknown = await response.json();
  if (!payload || typeof payload !== "object" || !Array.isArray((payload as { comments?: unknown }).comments)) {
    throw new Error("invalid_comments_response");
  }

  const comments = (payload as { comments: unknown[] }).comments;
  if (
    comments.some((comment) => {
      if (!comment || typeof comment !== "object") return true;
      const c = comment as PublicComment;
      return (
        typeof c.id !== "string" ||
        typeof c.text !== "string" ||
        typeof c.createdAt !== "string" ||
        typeof c.authorName !== "string" ||
        !(c.authorUsername === null || typeof c.authorUsername === "string") ||
        !(c.authorHref === null || typeof c.authorHref === "string") ||
        typeof c.isStaff !== "boolean" ||
        !(c.parentId === undefined || c.parentId === null || typeof c.parentId === "string") ||
        !(c.photoUrl === undefined || c.photoUrl === null || typeof c.photoUrl === "string")
      );
    })
  ) {
    throw new Error("invalid_comments_response");
  }
  return comments as PublicComment[];
}
