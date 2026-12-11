const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = __dirname;
const galleryFile = path.join(root, 'content', 'gallery.json');
const uploadsDir = path.join(root, 'uploads');
const envFile = path.join(root, '.env');
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.mp4': 'video/mp4', '.webm': 'video/webm', '.svg': 'image/svg+xml', '.xml': 'application/xml', '.txt': 'text/plain', '.webmanifest': 'application/manifest+json' };
const allowedCats = new Set(['producao', 'reunioes', 'sede', 'outros']);
const sessions = new Map();
const attempts = new Map();

function setup() {
  if (fs.existsSync(envFile)) throw Error('A senha já foi configurada em .env.');
  const password = crypto.randomBytes(18).toString('base64url');
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  fs.writeFileSync(envFile, `ADMIN_SALT=${salt}\nADMIN_HASH=${hash}\n`, { mode: 0o600, flag: 'wx' });
  console.log(`Senha inicial do administrador: ${password}`);
  console.log('Guarde esta senha em local seguro. Ela não é recuperável.');
}
if (process.argv[2] === 'setup') { setup(); process.exit(0); }
if (!fs.existsSync(envFile)) throw Error('Execute "node server.js setup" antes de iniciar.');
const env = Object.fromEntries(fs.readFileSync(envFile, 'utf8').split(/\r?\n/).filter(Boolean).map(line => line.split('=')));
if (!env.ADMIN_SALT || !env.ADMIN_HASH) throw Error('Credenciais ausentes no .env.');
fs.mkdirSync(uploadsDir, { recursive: true });

function verifyPassword(password) {
  const provided = crypto.scryptSync(password.normalize('NFC'), env.ADMIN_SALT, 64);
  const expected = Buffer.from(env.ADMIN_HASH, 'hex');
  return provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
}
function updatePassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password.normalize('NFC'), salt, 64).toString('hex');
  const tmp = envFile + '.tmp';
  fs.writeFileSync(tmp, `ADMIN_SALT=${salt}\nADMIN_HASH=${hash}\n${env.ADMIN_SESSION_SECRET ? `ADMIN_SESSION_SECRET=${env.ADMIN_SESSION_SECRET}\n` : ''}`, { mode: 0o600 });
  fs.renameSync(tmp, envFile);
  env.ADMIN_SALT = salt; env.ADMIN_HASH = hash;
  sessions.clear();
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
  res.end(JSON.stringify(body));
}
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', chunk => { size += chunk.length; if (size > limit) { reject(Object.assign(Error('Arquivo ou dados grandes demais.'), { status: 413 })); req.removeAllListeners('data'); req.resume(); } else chunks.push(chunk); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
function session(req) {
  const token = (req.headers.cookie || '').match(/(?:^|; )admin_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  const expires = token && sessions.get(token);
  if (!expires || expires < Date.now()) { if (token) sessions.delete(token); return null; }
  sessions.set(token, Date.now() + 8 * 60 * 60 * 1000);
  return token;
}
function sameOrigin(req) {
  const origin = req.headers.origin;
  return origin && new URL(origin).host === req.headers.host && ['http:', 'https:'].includes(new URL(origin).protocol);
}
function list() { return JSON.parse(fs.readFileSync(galleryFile, 'utf8')); }
function save(items) {
  const tmp = galleryFile + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(items, null, 2) + '\n');
  fs.renameSync(tmp, galleryFile);
}
function validItem(item) {
  return item && typeof item.id === 'string' && /^[a-z0-9-]{1,80}$/.test(item.id) &&
    ['image', 'video'].includes(item.type) && allowedCats.has(item.cat) &&
    typeof item.caption === 'string' && item.caption.length <= 500 &&
    typeof item.src === 'string' && /^(assets\/img\/galeria\/[a-z0-9-]+\.webp|uploads\/[a-f0-9-]+\.(jpg|png|webp|gif|mp4|webm))$/.test(item.src) &&
    (item.type === 'video' ? /\.(mp4|webm)$/.test(item.src) : /\.(jpg|png|webp|gif)$/.test(item.src)) &&
    (item.thumb === undefined || (typeof item.thumb === 'string' && /^(assets\/img\/thumbs\/[a-z0-9-]+\.webp|uploads\/[a-f0-9-]+\.(jpg|png|webp|gif))$/.test(item.thumb)));
}
function fileType(buf, declared) {
  const hex = buf.subarray(0, 12).toString('hex');
  if (declared === 'image/jpeg' && hex.startsWith('ffd8ff')) return 'jpg';
  if (declared === 'image/png' && hex.startsWith('89504e470d0a1a0a')) return 'png';
  if (declared === 'image/webp' && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  if (declared === 'image/gif' && /^GIF8[79]a/.test(buf.toString('ascii', 0, 6))) return 'gif';
  if (declared === 'video/mp4' && buf.toString('ascii', 4, 8) === 'ftyp') return 'mp4';
  if (declared === 'video/webm' && hex.startsWith('1a45dfa3')) return 'webm';
  return null;
}
async function api(req, res, url) {
  if (req.method !== 'GET' && !sameOrigin(req)) return send(res, 403, { error: 'Origem inválida.' });
  if (url.pathname === '/api/gallery' && req.method === 'GET') return send(res, 200, list());
  if (url.pathname === '/api/login' && req.method === 'POST') {
    const ip = req.socket.remoteAddress || 'local'; const record = attempts.get(ip) || { count: 0, until: 0 };
    if (record.until > Date.now()) return send(res, 429, { error: 'Muitas tentativas. Aguarde 15 minutos.' });
    const body = JSON.parse((await readBody(req, 1024)).toString('utf8'));
    if (String(body.username || '') !== 'admin' || !verifyPassword(String(body.password || ''))) {
      record.count++; if (record.count >= 5) { record.until = Date.now() + 15 * 60 * 1000; record.count = 0; }
      attempts.set(ip, record); return send(res, 401, { error: 'Usuário ou senha incorretos.' });
    }
    attempts.delete(ip);
    const token = crypto.randomBytes(32).toString('hex'); sessions.set(token, Date.now() + 8 * 60 * 60 * 1000);
    const secure = req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https';
    return send(res, 200, { ok: true }, { 'Set-Cookie': `admin_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${secure ? '; Secure' : ''}` });
  }
  const token = session(req);
  if (url.pathname === '/api/session' && req.method === 'GET') return send(res, token ? 200 : 401, { authenticated: !!token });
  if (!token) return send(res, 401, { error: 'Faça login para continuar.' });
  if (url.pathname === '/api/logout' && req.method === 'POST') { sessions.delete(token); return send(res, 200, { ok: true }, { 'Set-Cookie': 'admin_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' }); }
  if (url.pathname === '/api/password' && req.method === 'PUT') {
    if (!req.headers['content-type']?.startsWith('application/json')) return send(res, 415, { error: 'Formato inválido.' });
    const body = JSON.parse((await readBody(req, 1024)).toString('utf8'));
    const current = String(body.current || '');
    const next = String(body.next || '');
    if (!verifyPassword(current)) return send(res, 401, { error: 'A senha atual está incorreta.' });
    if (next.length < 10 || next.length > 128) return send(res, 400, { error: 'A nova senha deve ter entre 10 e 128 caracteres.' });
    if (next === current) return send(res, 400, { error: 'Escolha uma senha diferente da atual.' });
    updatePassword(next);
    return send(res, 200, { ok: true }, { 'Set-Cookie': 'admin_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
  }
  if (url.pathname === '/api/gallery' && req.method === 'PUT') {
    if (!req.headers['content-type']?.startsWith('application/json')) return send(res, 415, { error: 'Formato inválido.' });
    const items = JSON.parse((await readBody(req, 200000)).toString('utf8'));
    if (!Array.isArray(items) || items.length > 300 || !items.every(validItem) || new Set(items.map(x => x.id)).size !== items.length) return send(res, 400, { error: 'Dados da galeria inválidos.' });
    const current = list(); const oldIds = new Set(current.map(x => x.id));
    if (items.some(x => !oldIds.has(x.id) && !x.src.startsWith('uploads/'))) return send(res, 400, { error: 'Imagem original inválida.' });
    save(items); return send(res, 200, { ok: true });
  }
  if (url.pathname === '/api/upload' && req.method === 'POST') {
    const declared = (req.headers['content-type'] || '').split(';')[0];
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm'].includes(declared)) return send(res, 415, { error: 'Envie JPG, PNG, WebP, GIF, MP4 ou WebM.' });
    const bytes = await readBody(req, declared.startsWith('video/') ? 80 * 1024 * 1024 : 12 * 1024 * 1024);
    const ext = fileType(bytes, declared);
    if (!ext) return send(res, 415, { error: 'O arquivo não corresponde ao formato informado.' });
    const name = `${crypto.randomBytes(16).toString('hex')}.${ext}`;
    fs.writeFileSync(path.join(uploadsDir, name), bytes, { flag: 'wx' });
    return send(res, 201, { src: `uploads/${name}`, type: declared.startsWith('video/') ? 'video' : 'image' });
  }
  return send(res, 404, { error: 'Endereço não encontrado.' });
}
function staticFile(req, res, url) {
  if (!['GET', 'HEAD'].includes(req.method)) return send(res, 405, { error: 'Método não permitido.' });
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { return send(res, 400, { error: 'Endereço inválido.' }); }
  if (pathname === '/') pathname = '/index.html';
  if (pathname === '/admin') pathname = '/admin.html';
  const parts = pathname.split('/').filter(Boolean);
  if (parts.some(p => p.startsWith('.') || p === '..') || ['content', 'scripts', 'node_modules', 'api', 'lib', 'public'].includes(parts[0]) || ['server.js', 'package.json', 'package-lock.json', 'vercel.json', 'README.md'].includes(parts[0])) return send(res, 404, { error: 'Arquivo não encontrado.' });
  const file = path.join(root, ...parts);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return send(res, 404, { error: 'Arquivo não encontrado.' });
  res.writeHead(200, { 'Content-Type': (mime[path.extname(file).toLowerCase()] || 'application/octet-stream') + (['.html', '.css', '.js', '.json', '.xml', '.txt'].includes(path.extname(file).toLowerCase()) ? '; charset=utf-8' : ''), 'X-Content-Type-Options': 'nosniff', 'Cache-Control': parts[0] === 'uploads' ? 'public, max-age=86400' : 'no-cache' });
  if (req.method === 'HEAD') res.end(); else fs.createReadStream(file).pipe(res);
}
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  Promise.resolve(url.pathname.startsWith('/api/') ? api(req, res, url) : staticFile(req, res, url)).catch(err => {
    if (!res.headersSent && !req.destroyed) send(res, err.status || (err instanceof SyntaxError ? 400 : 500), { error: err.status ? err.message : err instanceof SyntaxError ? 'Dados inválidos.' : 'Erro interno.' });
    if (!(err.status || err instanceof SyntaxError)) console.error(err);
  });
});
server.listen(Number(process.env.PORT) || 3000, process.env.HOST || '127.0.0.1', () => console.log(`Site e admin: http://${process.env.HOST || '127.0.0.1'}:${Number(process.env.PORT) || 3000}/`));
