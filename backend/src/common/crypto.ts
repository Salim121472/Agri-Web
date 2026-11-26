import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/** SHA-256 hex. Used for high-entropy random tokens (refresh tokens, email links, recovery codes). */
export function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

/** URL-safe random token. 32 bytes = 256 bits. */
export function randomToken(bytes = 32) {
  return randomBytes(bytes).toString('base64url');
}

/** AES-256-GCM encryption for secrets that must be read back (MFA secrets). */
export function encryptSecret(plain: string, base64Key: string) {
  const key = Buffer.from(base64Key, 'base64');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, encrypted].map((part) => part.toString('base64')).join('.');
}

export function decryptSecret(stored: string, base64Key: string) {
  const [iv, tag, encrypted] = stored.split('.').map((part) => Buffer.from(part, 'base64'));
  const decipher = createDecipheriv('aes-256-gcm', Buffer.from(base64Key, 'base64'), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
}