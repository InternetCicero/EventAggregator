// Gemeinsame Hilfen für die Konten-Tests: Umgebung, Mail-Attrappe, Client mit Cookie-Speicher.
// Muss nach "process.env.EVENTS_DB_PATH = ':memory:'" geladen werden.
process.env.AUTH_ENABLED = 'true';
process.env.AUTH_PEPPER = 'pfeffer-fuer-tests-mindestens-32-zeichen-lang';
process.env.DATA_KEY = Buffer.alloc(32, 7).toString('base64');
process.env.ADMIN_USER = 'admin';
process.env.ADMIN_PASSWORD = 'geheim-und-lang-genug';
process.env.SMTP_HOST = 'smtp.invalid';
process.env.SMTP_PORT = '587';
process.env.SMTP_USER = 'u';
process.env.SMTP_PASSWORD = 'p';
process.env.MAIL_FROM = 'noreply@example.invalid';
delete process.env.PUBLIC_ORIGIN;
delete process.env.AUTH_COOKIE_SECURE;

const mailer = require('../../src/mail/mailer');
const outbox = [];
mailer.setTransport({
  sendMail: async (m) => {
    outbox.push(m);
  },
});

const adminHeaders = { Authorization: `Basic ${Buffer.from('admin:geheim-und-lang-genug').toString('base64')}` };
const codeOf = (mail) => mail.text.match(/\b(\d{8})\b/)[1];

let ipCounter = 0;
const freshIp = () => `198.51.100.${(ipCounter += 1)}`;

class Client {
  constructor(base, ip = freshIp()) {
    this.base = base;
    this.ip = ip;
    this.jar = {};
  }
  async req(method, path, { body, headers = {}, raw, manual = false } = {}) {
    const cookie = Object.entries(this.jar).map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await fetch(`${this.base}${path}`, {
      method,
      redirect: manual ? 'manual' : 'follow',
      headers: {
        'x-forwarded-for': this.ip,
        ...(body !== undefined || method === 'POST' || method === 'PUT' ? { 'content-type': 'application/json' } : {}),
        ...(cookie ? { cookie } : {}),
        ...headers,
      },
      body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : method === 'POST' || method === 'PUT' ? '{}' : undefined,
    });
    const setCookies = res.headers.getSetCookie();
    for (const sc of setCookies) {
      const [pair, ...attrs] = sc.split('; ');
      const i = pair.indexOf('=');
      const name = pair.slice(0, i);
      const value = pair.slice(i + 1);
      if (attrs.some((a) => /^Max-Age=0$/i.test(a)) || value === '') delete this.jar[name];
      else this.jar[name] = value;
    }
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* keine JSON-Antwort */
    }
    return { status: res.status, json, text, headers: res.headers, setCookies };
  }
  get(path, o) {
    return this.req('GET', path, o);
  }
  post(path, body, o = {}) {
    return this.req('POST', path, { body, ...o });
  }
  put(path, body, o = {}) {
    return this.req('PUT', path, { body, ...o });
  }
  delete(path, o) {
    return this.req('DELETE', path, o);
  }
}

// Registriert ein Konto komplett (Zugangscode, Mail, Einmalcode) und gibt den angemeldeten Client zurück
async function registerAndLogin(base, email, accessCode, { ip } = {}) {
  const c = new Client(base, ip);
  const before = outbox.length;
  const r = await c.post('/auth/register', { email, accessCode, consent: true, ageConfirmed: true });
  if (r.status !== 202) throw new Error(`Registrierung: ${r.status} ${r.text}`);
  await mailer.idle();
  const v = await c.post('/auth/login/verify', { code: codeOf(outbox[before]) });
  if (v.status !== 200) throw new Error(`Bestätigung: ${v.status} ${v.text}`);
  return c;
}

module.exports = { outbox, mailer, adminHeaders, codeOf, Client, freshIp, registerAndLogin };
