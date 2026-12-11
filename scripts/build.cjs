const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
const root = path.join(__dirname, '..');
const out = path.join(root, 'public');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const name of ['index.html', 'admin.html', '404.html', 'politica-de-privacidade.html', 'termos-de-uso.html', 'robots.txt', 'sitemap.xml', 'site.webmanifest']) {
  fs.copyFileSync(path.join(root, name), path.join(out, name));
}
fs.cpSync(path.join(root, 'assets'), path.join(out, 'assets'), { recursive: true });
let admin = fs.readFileSync(path.join(out, 'admin.html'), 'utf8');
admin = admin.replace('<body>', '<body data-storage="vercel">').replace('<script src="assets/js/admin.js" defer></script>', '<script src="assets/js/blob-client.js" defer></script>\n  <script src="assets/js/admin.js" defer></script>');
fs.writeFileSync(path.join(out, 'admin.html'), admin);
esbuild.buildSync({ entryPoints: [path.join(root, 'scripts', 'blob-client.js')], outfile: path.join(out, 'assets', 'js', 'blob-client.js'), bundle: true, minify: true, platform: 'browser', target: 'es2020' });
console.log('Arquivos públicos preparados para Vercel.');
