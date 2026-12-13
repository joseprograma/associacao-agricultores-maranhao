const crypto = require('node:crypto');
const { get, put, head, BlobNotFoundError, BlobPreconditionFailedError } = require('@vercel/blob');
const seed = require('../content/gallery.json');

const statePath = 'admin/site-state.json';
const cats = new Set(['producao', 'reunioes', 'sede', 'outros']);
const mediaHost = /^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/;
const mediaPath = /^\/media\/[A-Za-z0-9-]+\.(jpg|png|webp|gif|mp4|webm)$/;
const privateToken = () => process.env.PRIVATE_READ_WRITE_TOKEN;

function configured() {
  return !!(privateToken() && process.env.BLOB_READ_WRITE_TOKEN && process.env.ADMIN_SALT && process.env.ADMIN_HASH && process.env.ADMIN_SESSION_SECRET);
}
function respond(res, status, body, headers = {}) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
  res.status(status).json(body);
}
function sameOrigin(req) {
  try { return new URL(req.headers.origin).host === req.headers.host && new URL(req.headers.origin).protocol === 'https:'; }
  catch { return false; }
}
function body(req) { return typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}; }
async function state() {
  if (!configured()) throw Object.assign(Error('Configure os armazenamentos e as credenciais na Vercel.'), { status: 503 });
  // A ETag usada na gravação condicional precisa vir da API (head), não do cabeçalho de leitura (get),
  // senão a Vercel responde "ETag mismatch" e a galeria não salva.
  let meta;
  try { meta = await head(statePath, { token: privateToken() }); }
  catch (err) { if (!(err instanceof BlobNotFoundError)) throw err; }
  const result = meta && await get(statePath, { access: 'private', token: privateToken(), useCache: false });
  if (!result) return { gallery: seed, salt: process.env.ADMIN_SALT, hash: process.env.ADMIN_HASH, etag: null };
  const data = await new Response(result.stream).json();
  return { ...data, etag: meta.etag };
}
async function saveState(value) {
  const options = { access: 'private', token: privateToken(), contentType: 'application/json', allowOverwrite: !!value.etag };
  if (value.etag) options.ifMatch = value.etag;
  await put(statePath, JSON.stringify({ gallery: value.gallery, salt: value.salt, hash: value.hash }), options);
}
function verify(password, value) {
  const provided = crypto.scryptSync(password.normalize('NFC'), value.salt, 64);
  const expected = Buffer.from(value.hash, 'hex');
  return provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
}
function sign(payload) { return crypto.createHmac('sha256', process.env.ADMIN_SESSION_SECRET).update(payload).digest('base64url'); }
function cookie(req, value) {
  const cookieValue = (req.headers.cookie || '').match(/(?:^|; )admin_session=([^;]+)(?:;|$)/)?.[1];
  if (!cookieValue) return false;
  const [payload, mac] = cookieValue.split('.');
  if (!payload || !mac) return false;
  const expected = sign(payload);
  if (mac.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) return false;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return decoded.exp > Date.now() && decoded.version === crypto.createHash('sha256').update(value.hash).digest('hex');
  } catch { return false; }
}
function setCookie(value) {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + 8 * 60 * 60 * 1000, version: crypto.createHash('sha256').update(value.hash).digest('hex') })).toString('base64url');
  return `admin_session=${payload}.${sign(payload)}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=28800`;
}
const clearCookie = 'admin_session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0';
function mediaUrl(src, type) {
  try {
    const url = new URL(src);
    return url.protocol === 'https:' && mediaHost.test(url.hostname) && mediaPath.test(url.pathname) && !url.search && !url.hash && (type === 'video' ? /\.(mp4|webm)$/.test(url.pathname) : /\.(jpg|png|webp|gif)$/.test(url.pathname));
  } catch { return false; }
}
function valid(item) {
  return item && typeof item.id === 'string' && /^[a-z0-9-]{1,80}$/.test(item.id) && ['image', 'video'].includes(item.type) && cats.has(item.cat) &&
    typeof item.caption === 'string' && item.caption.length <= 500 &&
    typeof item.src === 'string' && (/^assets\/img\/galeria\/[a-z0-9-]+\.webp$/.test(item.src) && item.type === 'image' || mediaUrl(item.src, item.type)) &&
    (item.thumb === undefined || /^assets\/img\/thumbs\/[a-z0-9-]+\.webp$/.test(item.thumb));
}
async function run(req, res, action) {
  const uploadCallback = action === 'upload' && body(req).type === 'blob.upload-completed';
  if (req.method !== 'GET' && !uploadCallback && !sameOrigin(req)) return respond(res, 403, { error: 'Origem inválida.' });
  if (!configured()) return respond(res, 503, { error: 'O painel ainda precisa de configuração na Vercel.' });
  const current = await state();
  if (action === 'gallery' && req.method === 'GET') return respond(res, 200, current.gallery);
  if (action === 'login' && req.method === 'POST') {
    const input = body(req); const password = String(input.password || '');
    if (input.username !== 'admin' || password.length > 128 || !verify(password, current)) return respond(res, 401, { error: 'Usuário ou senha incorretos.' });
    return respond(res, 200, { ok: true }, { 'Set-Cookie': setCookie(current) });
  }
  if (action === 'session' && req.method === 'GET') return respond(res, cookie(req, current) ? 200 : 401, { authenticated: cookie(req, current) });
  if (action === 'upload') {
    const { handleUpload } = require('@vercel/blob/client');
    const payload = body(req);
    if (payload.type !== 'blob.upload-completed' && !cookie(req, current)) return respond(res, 401, { error: 'Faça login para continuar.' });
    try {
      const result = await handleUpload({ body: payload, request: req,
        onBeforeGenerateToken: async pathname => {
          if (!cookie(req, current) || !/^media\/[a-z0-9-]+\.(jpg|png|webp|gif|mp4|webm)$/.test(pathname)) throw Error('Envio não autorizado.');
          const video = /\.(mp4|webm)$/.test(pathname);
          return { allowedContentTypes: video ? ['video/mp4', 'video/webm'] : ['image/jpeg', 'image/png', 'image/webp', 'image/gif'], maximumSizeInBytes: (video ? 80 : 12) * 1024 * 1024, addRandomSuffix: true };
        },
        onUploadCompleted: async () => {}
      });
      return respond(res, 200, result);
    } catch (err) { return respond(res, 400, { error: err.message }); }
  }
  if (!cookie(req, current)) return respond(res, 401, { error: 'Faça login para continuar.' });
  if (action === 'logout' && req.method === 'POST') return respond(res, 200, { ok: true }, { 'Set-Cookie': clearCookie });
  if (action === 'password' && req.method === 'PUT') {
    const input = body(req); const old = String(input.current || ''); const next = String(input.next || '');
    if (!verify(old, current)) return respond(res, 401, { error: 'A senha atual está incorreta.' });
    if (next.length < 10 || next.length > 128 || next === old) return respond(res, 400, { error: 'Escolha uma senha nova com 10 a 128 caracteres.' });
    current.salt = crypto.randomBytes(16).toString('hex'); current.hash = crypto.scryptSync(next.normalize('NFC'), current.salt, 64).toString('hex');
    await saveState(current);
    return respond(res, 200, { ok: true }, { 'Set-Cookie': clearCookie });
  }
  if (action === 'gallery' && req.method === 'PUT') {
    const items = body(req);
    if (!Array.isArray(items) || items.length > 300 || !items.every(valid) || new Set(items.map(i => i.id)).size !== items.length) return respond(res, 400, { error: 'Dados da galeria inválidos.' });
    const oldIds = new Set(current.gallery.map(i => i.id));
    for (const item of items) {
      if (!oldIds.has(item.id)) {
        if (!mediaUrl(item.src, item.type) || !await head(item.src, { token: process.env.BLOB_READ_WRITE_TOKEN })) return respond(res, 400, { error: 'Arquivo enviado não encontrado.' });
      }
    }
    current.gallery = items; await saveState(current);
    return respond(res, 200, { ok: true });
  }
  return respond(res, 405, { error: 'Método não permitido.' });
}
function handler(action) {
  return (req, res) => run(req, res, action).catch(err => {
    console.error(err);
    const status = err.status || err.statusCode || (err instanceof BlobPreconditionFailedError ? 409 : 500);
    return respond(res, status, { error: status === 400 ? 'Dados inválidos.' : status === 409 ? 'A galeria mudou em outra sessão. Recarregue a página.' : err.status ? err.message : 'Erro ao acessar o armazenamento.' });
  });
}
module.exports = { handler };
