const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const file = path.join(__dirname, '..', '.env');
if (!fs.existsSync(file)) throw Error('Execute npm.cmd run setup primeiro.');
let lines = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/);
if (!lines.some(line => line.startsWith('ADMIN_SESSION_SECRET='))) {
  lines.push(`ADMIN_SESSION_SECRET=${crypto.randomBytes(32).toString('hex')}`);
  fs.writeFileSync(file, lines.join('\n') + '\n', { mode: 0o600 });
}
const env = Object.fromEntries(lines.map(line => line.split('=')));
console.log('Copie estas variáveis para Settings → Environment Variables na Vercel:');
for (const name of ['ADMIN_SALT', 'ADMIN_HASH', 'ADMIN_SESSION_SECRET']) console.log(`${name}=${env[name]}`);
console.log('Conecte a loja Blob privada com o prefixo PRIVATE para criar PRIVATE_READ_WRITE_TOKEN.');
console.log('BLOB_READ_WRITE_TOKEN é criado ao conectar o Blob público ao projeto.');
