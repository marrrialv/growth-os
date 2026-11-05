import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

function key() {
  const configured = process.env.INTEGRATION_ENCRYPTION_KEY;
  if (configured) {
    const buffer = Buffer.from(configured, "base64");
    if (buffer.length !== 32) throw new Error("INTEGRATION_ENCRYPTION_KEY must be 32 bytes, base64-encoded.");
    return buffer;
  }
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_LOCAL_MODE !== "true") {
    throw new Error("INTEGRATION_ENCRYPTION_KEY is required in production.");
  }
  // Development only: a fixed key, so a local database can be read across restarts.
  return createHash("sha256").update("growth-os-local-development-only").digest();
}

export type Credentials = Record<string, string>;

/** AES-256-GCM. The result carries its own IV and auth tag, so tampering makes decryption fail. */
export function encryptCredentials(credentials: Credentials) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(credentials), "utf8"), cipher.final()]);
  return `v1.${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${body.toString("base64url")}`;
}

export function decryptCredentials(value: string): Credentials {
  const [version, iv, tag, body] = value.split(".");
  if (version !== "v1" || !iv || !tag || !body) throw new Error("Unreadable credentials.");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(body, "base64url")), decipher.final()]).toString("utf8"));
}

/** Signs OAuth state, so a callback can only finish a connection this app started, for that user and workspace. */
export function signState(payload: Record<string, string>) {
  const body = Buffer.from(JSON.stringify({ ...payload, n: randomBytes(8).toString("hex"), exp: Date.now() + 10 * 60_000 })).toString("base64url");
  return `${body}.${createHmac("sha256", key()).update(body).digest("base64url")}`;
}

export function verifyState(state: string): Record<string, string> | null {
  const [body, signature] = state.split(".");
  if (!body || !signature) return null;
  const expected = Buffer.from(createHmac("sha256", key()).update(body).digest("base64url"));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  return payload.exp > Date.now() ? payload : null;
}
