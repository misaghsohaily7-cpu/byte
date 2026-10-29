/**
 * New BYTE passwords use bcrypt, whose input limit is 72 UTF-8 bytes.
 * Keep passwords exactly as entered; trimming before hashing would make
 * registration, sign-in, reset and change-password disagree.
 */
export function isValidNewPassword(value: string): boolean {
  return (
    value.length >= 8 &&
    value.trim().length >= 8 &&
    new TextEncoder().encode(value).length <= 72
  );
}
