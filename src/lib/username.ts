import { z } from "zod";

export const USERNAME_PATTERN = /^[a-z0-9_]{3,30}$/;

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

export const usernameSchema = z
  .string()
  .transform(normalizeUsername)
  .pipe(z.string().regex(USERNAME_PATTERN));

export function memberProfileHref(username: string): string {
  return `/members/${encodeURIComponent(username)}`;
}
