// Arma la versión de demostración publicable de BRANDANY en una carpeta aparte.
//
//   node tools/build-demo.mjs <carpeta-de-salida>
//
// - Copia las páginas, estilos, scripts e imágenes sin modificar los originales.
// - Cambia las rutas absolutas (/css/..., /tienda.html) por relativas, para que la
//   tienda funcione publicada dentro de una subcarpeta.
// - Conecta js/core.js al servidor de demostración (tools/demo/demo-api.js), que
//   guarda todo en el navegador de cada visitante.
// - Deja index.html sin <html>/<head>/<body>, como lo pide la publicación como Artifact.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const args = process.argv.slice(2);
const forVercel = args.includes('--vercel'); // en Vercel index.html se deja como documento completo
const out = path.resolve(args.find((a) => !a.startsWith('--')) || path.join(root, 'dist-demo'));
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const PAGES = fs.readdirSync(root).filter((f) => f.endsWith('.html'));
const copyDir = (dir) => fs.cpSync(path.join(root, dir), path.join(out, dir), { recursive: true });
copyDir('css');
copyDir('js');
copyDir('img');
fs.copyFileSync(path.join(root, 'tools/demo/demo-api.js'), path.join(out, 'js/demo-api.js'));

// Rutas absolutas → relativas (solo las que empiezan justo después de una comilla o paréntesis).
const relative = (text) =>
  text
    .replace(/(["'`(])\/(css|js|img)\//g, '$1$2/')
    .replace(/(["'`])\/([a-z-]+\.html)/g, '$1$2')
    .replace(/href="\/"/g, 'href="index.html"');

for (const file of fs.readdirSync(path.join(out, 'js'))) {
  const p = path.join(out, 'js', file);
  fs.writeFileSync(p, relative(fs.readFileSync(p, 'utf8')));
}
for (const file of fs.readdirSync(path.join(out, 'css'))) {
  const p = path.join(out, 'css', file);
  fs.writeFileSync(p, relative(fs.readFileSync(p, 'utf8')));
}

// ---- js/core.js: API de demostración, destinos relativos y aviso en el pie ----
const corePath = path.join(out, 'js/core.js');
let core = fs.readFileSync(corePath, 'utf8');
const swap = (from, to) => {
  if (!core.includes(from)) throw new Error(`No se encontró en core.js: ${from.slice(0, 60)}`);
  core = core.replace(from, to);
};
swap("import { PRINTS, isLight, luminance, poloSVG } from './polo.js';",
  "import { PRINTS, isLight, luminance, poloSVG } from './polo.js';\nimport { demoApi, resetDemo } from './demo-api.js';\n\n" +
  '// En la vista publicada no hay ventanas de confirmación del navegador: se acepta directamente.\n' +
  'try { window.confirm = () => true; } catch { /* sin efecto */ }');
swap('export async function api(path, { method = \'GET\', body, form } = {}) {',
  "export const api = (path, opts) => demoApi(path, opts);\n\n// Versión original contra el servidor (no se usa en la demo).\nasync function serverApi(path, { method = 'GET', body, form } = {}) {");
swap("location.href = '/';", "location.href = 'index.html';");
swap("return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : fallback;",
  "return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value.slice(1) : fallback;");
swap('<small>© ${new Date().getFullYear()} ${esc(STORE.name)} · Términos y condiciones · Privacidad · Libro de reclamaciones</small>`;',
  '<small>© ${new Date().getFullYear()} ${esc(STORE.name)} · Términos y condiciones · Privacidad · Libro de reclamaciones</small>\n' +
  '      <p class="demo-note">Versión de demostración: los productos, pedidos y cuentas se guardan solo en tu navegador. ' +
  'Cuenta de cliente de prueba: <code>cliente@brandany.pe</code> / <code>cliente123</code> · <button type="button" class="link-btn" data-reset-demo>Reiniciar demo</button></p>`;\n' +
  "    footer.querySelector('[data-reset-demo]')?.addEventListener('click', () => { resetDemo(); location.href = 'index.html'; });");
fs.writeFileSync(corePath, core);

// Estilo del aviso de demo.
fs.appendFileSync(path.join(out, 'css/styles.css'), `
/* Aviso de la versión de demostración */
.demo-note { margin-top: 10px; color: var(--dim); font-size: 12px; }
.demo-note code { color: var(--muted); }
`);

// ---- Páginas ----
// La cuenta del administrador no se muestra en la página: solo la de cliente de prueba.
const authPath = path.join(out, 'js/auth.js');
fs.writeFileSync(authPath, fs.readFileSync(authPath, 'utf8').replace("      admin: ['admin@brandany.pe', 'admin123'],\n", ''));

for (const page of PAGES) {
  let html = relative(fs.readFileSync(path.join(root, page), 'utf8'));
  html = html
    .replace(/\s*Administrador: <code>admin@brandany\.pe<\/code> \/ <code>admin123<\/code><br>/, '')
    .replace(/\s*<button type="button" class="link-btn" data-demo="admin">Usar administrador<\/button> ·/, '');
  if (page === 'index.html' && !forVercel) {
    // La página principal del Artifact se escribe sin <html>, <head> ni <body>.
    const head = html.match(/<head>([\s\S]*?)<\/head>/)[1];
    const body = html.match(/<body[^>]*>([\s\S]*?)<\/body>/)[1];
    const keep = head
      .split('\n')
      .filter((l) => /<title|<link rel="stylesheet"|<link rel="preconnect"|<script/.test(l))
      .map((l) => l.trim())
      .join('\n');
    html = `${keep}\n${body.trim()}\n`;
  }
  fs.writeFileSync(path.join(out, page), html);
}

console.log(`Demo lista en ${out}`);
console.log(fs.readdirSync(out, { recursive: true }).filter((f) => !fs.statSync(path.join(out, f)).isDirectory()).join('\n'));
