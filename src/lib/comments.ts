export type PublicComment = {
  id: string;
  text: string;
  createdAt: string;
  authorName: string;
  authorUsername: string | null;
  authorHref: string | null;
  isStaff: boolean;
};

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
    comments.some(
      (comment) =>
        !comment ||
        typeof comment !== "object" ||
        typeof (comment as PublicComment).id !== "string" ||
        typeof (comment as PublicComment).text !== "string" ||
        typeof (comment as PublicComment).createdAt !== "string" ||
        typeof (comment as PublicComment).authorName !== "string" ||
        !((comment as PublicComment).authorUsername === null || typeof (comment as PublicComment).authorUsername === "string") ||
        !((comment as PublicComment).authorHref === null || typeof (comment as PublicComment).authorHref === "string") ||
        typeof (comment as PublicComment).isStaff !== "boolean",
    )
  ) {
    throw new Error("invalid_comments_response");
  }
  return comments as PublicComment[];
}
