// Autenticação: senhas (scrypt), tokens de sessão (HMAC-SHA256) e cookies.
import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(crypto.scrypt);
const b64url = (buf) => Buffer.from(buf).toString('base64url');

export const COOKIE = 'sq_session';

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(String(password), salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password, stored) {
  try {
    const [alg, N, r, p, saltB64, keyB64] = String(stored).split('$');
    if (alg !== 'scrypt') return false;
    const expected = Buffer.from(keyB64, 'base64');
    const key = await scrypt(String(password), Buffer.from(saltB64, 'base64'), expected.length, { N: +N, r: +r, p: +p });
    return crypto.timingSafeEqual(key, expected);
  } catch {
    return false;
  }
}

export function randomToken(bytes = 32) { return crypto.randomBytes(bytes).toString('base64url'); }
export function sha256(text) { return crypto.createHash('sha256').update(String(text)).digest('hex'); }

/** Gera uma senha temporária legível (sem caracteres ambíguos). */
export function tempPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(10);
  let out = '';
  for (const b of bytes) out += chars[b % chars.length];
  return `${out.slice(0, 5)}-${out.slice(5)}`;
}

/** Segredo de assinatura: variável SESSION_SECRET ou um valor aleatório guardado no banco. */
let cachedSecret = null;
export async function getSecret(db) {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 32) return process.env.SESSION_SECRET;
  if (cachedSecret) return cachedSecret;
  await db.query(`INSERT INTO app_secrets (key, value) VALUES ('session', $1) ON CONFLICT (key) DO NOTHING`, [randomToken(48)]);
  cachedSecret = await db.value(`SELECT value FROM app_secrets WHERE key = 'session'`);
  return cachedSecret;
}

export function signToken(payload, secret, ttlSeconds) {
  const now = Math.floor(Date.now() / 1000);
  const body = { ...payload, iat: now, exp: now + ttlSeconds };
  const head = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const data = `${head}.${b64url(JSON.stringify(body))}`;
  const sig = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifyToken(token, secret) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const expected = crypto.createHmac('sha256', secret).update(`${parts[0]}.${parts[1]}`).digest();
  const given = Buffer.from(parts[2], 'base64url');
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  try {
    const body = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    if (!body.exp || body.exp < Math.floor(Date.now() / 1000)) return null;
    return body;
  } catch {
    return null;
  }
}

export function sessionCookie(token, maxAgeSeconds, secure) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSeconds}${secure ? '; Secure' : ''}`;
}
export function clearCookie(secure) {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}`;
}

/** Carrega o usuário com perfil e vínculos. */
export async function loadUser(db, id) {
  return db.one(
    `SELECT u.id, u.name, u.email, u.cpf, u.role_id, u.teacher_id, u.student_id, u.active,
            u.must_change_password, u.token_version, u.last_login_at,
            r.name AS role_name, r.is_system AS role_is_system, r.home AS role_home, r.permissions,
            t.name AS teacher_name, s.name AS student_name
       FROM users u
       JOIN roles r ON r.id = u.role_id
  LEFT JOIN teachers t ON t.id = u.teacher_id
  LEFT JOIN students s ON s.id = u.student_id
      WHERE u.id = $1`,
    [id],
  );
}

export function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id, name: u.name, email: u.email, role_id: u.role_id, role_name: u.role_name,
    role_home: u.role_home, is_admin: !!u.role_is_system,
    teacher_id: u.teacher_id, teacher_name: u.teacher_name,
    student_id: u.student_id, student_name: u.student_name,
    must_change_password: u.must_change_password, last_login_at: u.last_login_at,
  };
}

/** Envia e-mail pelo Resend (se RESEND_API_KEY estiver definida). Retorna true se enviou. */
export async function sendEmail({ to, subject, html, from }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.EMAIL_FROM || from, to: [to], subject, html }),
  });
  if (!res.ok) {
    console.error('[sanquim] falha ao enviar e-mail', res.status, await res.text().catch(() => ''));
    return false;
  }
  return true;
}
