import "server-only";
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { serverEnv } from "@/lib/env";
import { getPglite } from "@/lib/db/pglite";

/** Development-only auth used when Supabase isn't configured. Passwords are scrypt-hashed; sessions are signed cookies. */

export const LOCAL_SESSION_COOKIE = "gos_session";
const SESSION_DAYS = 14;

function secret() {
  const configured = serverEnv().localAuthSecret;
  if (configured) return configured;
  const dir = path.join(process.cwd(), ".data");
  const file = path.join(dir, "local-auth-secret");
  if (!existsSync(file)) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, randomBytes(32).toString("hex"), { mode: 0o600 });
  }
  return readFileSync(file, "utf8").trim();
}

function sign(payload: string) {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

export function createSessionToken(userId: string) {
  const expires = Date.now() + SESSION_DAYS * 86400_000;
  const payload = `${userId}.${expires}`;
  return { token: `${payload}.${sign(payload)}`, maxAge: SESSION_DAYS * 86400 };
}

export function verifySessionToken(token: string | undefined) {
  if (!token) return null;
  const [userId, expires, signature] = token.split(".");
  if (!userId || !expires || !signature) return null;
  const expected = Buffer.from(sign(`${userId}.${expires}`));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  if (Number(expires) < Date.now()) return null;
  return userId;
}

function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

function checkPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password, salt, 64);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export async function localSignUp(email: string, password: string, fullName: string) {
  const pg = await getPglite();
  const existing = await pg.query("select 1 from auth.users where email = $1", [email]);
  if (existing.rows.length) return { error: "An account with this email already exists." } as const;
  const result = await pg.query<{ id: string }>(
    "insert into auth.users (email, encrypted_password, raw_user_meta_data) values ($1, $2, $3) returning id",
    [email, hashPassword(password), { full_name: fullName }],
  );
  return { userId: result.rows[0].id } as const;
}

export async function localSignIn(email: string, password: string) {
  const pg = await getPglite();
  const result = await pg.query<{ id: string; encrypted_password: string | null }>(
    "select id, encrypted_password from auth.users where email = $1",
    [email],
  );
  const user = result.rows[0];
  if (!user?.encrypted_password || !checkPassword(password, user.encrypted_password)) {
    return { error: "Incorrect email or password." } as const;
  }
  return { userId: user.id } as const;
}

export async function localChangePassword(userId: string, password: string) {
  const pg = await getPglite();
  await pg.query("update auth.users set encrypted_password = $1 where id = $2", [hashPassword(password), userId]);
}

export async function localDeleteUser(userId: string) {
  const pg = await getPglite();
  await pg.query("delete from auth.users where id = $1", [userId]);
}

export async function localFindUser(email: string) {
  const pg = await getPglite();
  const result = await pg.query<{ id: string }>("select id from auth.users where email = $1", [email]);
  return result.rows[0]?.id ?? null;
}
