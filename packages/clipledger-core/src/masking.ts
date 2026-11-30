/**
 * Sensitive-content masking.
 *
 * Detects and masks likely secrets: long tokens/keys, password-like assignments,
 * JWTs, and hex/base64 blobs. Masked output replaces the secret with a fixed
 * placeholder so the shape of the content is preserved without leaking values.
 */

const MASK = '••••••••';

// Assignment-style secrets: password=..., token: ..., api_key=...
const ASSIGNMENT_RE = /\b(password|passwd|pwd|token|secret|api[_-]?key|access[_-]?key|auth|credential|private[_-]?key)\b(\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;]+)/gi;
// JWT-like: three base64url segments
const JWT_RE = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
// Long opaque tokens (20+ chars), hex strings (32+), base64 blobs (24+)
const TOKEN_RE = /\b(?=[A-Za-z0-9_+/=-]{20,})(?=[^\s]*[0-9])(?=[^\s]*[A-Za-z])[A-Za-z0-9_+/=-]{20,}={0,2}/g;

export function maskSensitive(content: string): string {
  if (!content) return content;
  let out = content.replace(ASSIGNMENT_RE, (_m, label, sep) => `${label}${sep}${MASK}`);
  out = out.replace(JWT_RE, MASK);
  out = out.replace(TOKEN_RE, MASK);
  return out;
}

export function isSensitive(content: string): boolean {
  return maskSensitive(content) !== content;
}
