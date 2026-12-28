// Vercel lo corre en cada publicación: copia el catálogo a public/ y le suma lo que es solo de Vercel:
// datos limpios, buscador, link por producto y pedidos por encargo.
// El index.html del repo no se modifica, así el bot de stock lo puede reescribir sin perder nada.
// En stock           = lo que el bot dejó visible en index.html (con foto).
// Sin stock, por encargo = lo que alguna versión anterior de index.html mostró (o vercel/agregados.json) y hoy no está.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { limpiar, ruta, nombre, detalle } from './productos.mjs';

const SITIO = 'https://' + (process.env.VERCEL_PROJECT_PRODUCTION_URL || 'msbshop.vercel.app');
const REPO = 'https://github.com/lautaronleone-cyber/msb-catalogo.git';
const RESPALDO = 'vercel/historico.json';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const leer = html => {
  const m = html.match(/const D\s*=\s*(\[[\s\S]*?\])\s*;\s*(?:const AGOTADOS=[\s\S]*?;\s*)?const NUM/);
  return m ? JSON.parse(m[1]) : null;
};
// Solo los datos del producto: nunca precios (los viejos ya no valen) ni nada que no sea del catálogo.
const CAMPOS = ['id', 'cat', 'sec', 'marca', 'prod', 'pres', 'ref', 'dur', 'img'];
const soloCatalogo = p => Object.fromEntries(CAMPOS.filter(k => k in p).map(k => [k, p[k]]));
const clave = p => [p.marca, p.prod, p.pres].join('|').toLowerCase();

const html = readFileSync('index.html', 'utf8');
const datos = html.match(/const D\s*=\s*(\[[\s\S]*?\])\s*;\s*(?:const AGOTADOS=[\s\S]*?;\s*)?const NUM/);
if (!datos) throw new Error('index.html no tiene la lista de productos (const D=[…];const NUM)');
const PIE = /<footer>[\s\S]*?<\/footer>/;
for (const marca of ['<head>', '</head>', '</body>']) if (!html.includes(marca)) throw new Error('index.html no tiene ' + marca);

const todos = JSON.parse(datos[1]);
const agregados = JSON.parse(readFileSync('vercel/agregados.json', 'utf8'));
// Productos con stock que el bot todavía no manda. Si el bot suma alguno, manda el del bot. Van al final de su sección.
// Si uno se agota y el bot lo saca de index.html, pasa solo a «Sin stock · Disponibles por encargo».
for (const x of agregados) {
  if (todos.some(y => y.id === x.id)) continue;
  const i = todos.findLastIndex(y => y.cat === x.cat && y.sec === x.sec);
  if (i < 0) throw new Error(`agregados.json: ${x.id} tiene una sección que no existe (${x.cat} · ${x.sec})`);
  todos.splice(i + 1, 0, x);
}
const conFoto = id => existsSync(`img/products/${id}.jpg`);
const productos = limpiar(todos, conFoto);
const sinFoto = todos.filter(x => !conFoto(x.id)).map(x => x.id);

// ---------- historial: todas las versiones anteriores de index.html ----------
const git = (cwd, ...a) => execFileSync('git', ['-C', cwd, ...a], { encoding: 'utf8', maxBuffer: 1e9, timeout: 90000, stdio: ['ignore', 'pipe', 'pipe'] });
function versionesDe(dir) {
  return git(dir, 'log', '--format=%H', '--', 'index.html').trim().split('\n').filter(Boolean)
    .flatMap(v => { try { return leer(git(dir, 'show', v + ':index.html')) || []; } catch { return []; } });
}
function historial() {
  // Si el repo local tiene todo el historial, se usa ese (sin red).
  try {
    if (git('.', 'rev-parse', '--is-shallow-repository').trim() === 'false') {
      const h = versionesDe('.');
      if (h.length) return h;
    }
  } catch {}
  // Si no (por ejemplo, Vercel clona poco historial), se clona el repo completo.
  const tmp = mkdtempSync(join(tmpdir(), 'msb-'));
  try {
    execFileSync('git', ['clone', '--quiet', '--bare', '--single-branch', REPO, tmp], { encoding: 'utf8', timeout: 90000, stdio: ['ignore', 'pipe', 'pipe'] });
    return versionesDe(tmp);
  } catch (e) {
    console.warn('Sin historial de git, se usa vercel/historico.json:', e.message.split('\n')[0]);
    return [];
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

// IDs históricos que duplican otro ID del catálogo y no deben aparecer en «por encargo».
const OCULTOS_ENCARGO = new Set([
  'DIS-005', // Mismo producto que DIS-006 (Azzaro Forever Wanted Absolu)
]);
const respaldo = existsSync(RESPALDO) ? JSON.parse(readFileSync(RESPALDO, 'utf8')) : [];
const idsHoy = new Set(todos.map(p => p.id)), clavesHoy = new Set(todos.map(clave));
const conocidos = new Map([...todos, ...agregados].map(p => [p.id, soloCatalogo(p)])), viejos = [];
for (const p of [...historial(), ...respaldo, ...agregados]) {
  if (!p || !p.id || conocidos.has(p.id)) continue;
  conocidos.set(p.id, soloCatalogo(p));
  if (idsHoy.has(p.id) || OCULTOS_ENCARGO.has(p.id)) continue;
  if (clavesHoy.has(clave(p))) continue; // el mismo producto ya está en stock con otro ID
  if (!conFoto(p.id)) continue; // sin foto no se publica
  clavesHoy.add(clave(p)); viejos.push(soloCatalogo(p));
}
// Se limpian igual que los de stock, pero sin precio: se muestran como «Por encargo · Consultá precio y demora».
// Mismo orden de categorías y secciones que los productos en stock.
const orden = [...new Set(todos.map(x => x.cat))];
const secciones = [...new Set(todos.map(x => x.cat + ' · ' + x.sec))];
const pos = (l, v) => l.includes(v) ? l.indexOf(v) : l.length;
const agotados = limpiar(viejos, conFoto).map(({ precio, ...p }) => ({ ...p, agotado: 1 }))
  .sort((x, y) => pos(orden, x.cat) - pos(orden, y.cat) || pos(secciones, x.cat + ' · ' + x.sec) - pos(secciones, y.cat + ' · ' + y.sec));
if (process.argv.includes('--guardar'))
  writeFileSync(RESPALDO, '[\n' + [...conocidos.values()].sort((a, b) => a.id < b.id ? -1 : 1).map(p => JSON.stringify(p)).join(',\n') + '\n]\n');

const lista = JSON.stringify(productos).replace(/</g, '\\u003c');
const listaAgotados = JSON.stringify(agotados).replace(/</g, '\\u003c');
const base = html.replace(datos[1], () => lista)
  .replace(';const NUM', () => ';const AGOTADOS=' + listaAgotados + ';const NUM')
  .replace(PIE, () => '<footer>Precios desde, en pesos argentinos. Confirmá precio final y disponibilidad por WhatsApp. Productos sujetos a stock.</footer>');
if (!base.includes('const AGOTADOS=')) throw new Error('index.html no tiene «;const NUM» para sumar los productos por encargo');

// Arma la página con su título y la vista previa que muestra WhatsApp al compartir el link.
function pagina({ titulo, texto, imagen, camino }) {
  const meta = `<meta name="description" content="${esc(texto)}">
<link rel="canonical" href="${SITIO}${camino}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="MSB Shop">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(texto)}">
<meta property="og:url" content="${SITIO}${camino}">
<meta property="og:image" content="${SITIO}/${imagen}">
`;
  const fin = base.lastIndexOf('</body>');
  return (base.slice(0, fin) + '<script src="encargo.js"></script><script src="catalogo.js"></script>' + base.slice(fin))
    .replace('<head>', () => '<head><base href="/">')
    .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(titulo)}</title>`)
    .replace('</head>', () => meta + '</head>');
}

rmSync('public', { recursive: true, force: true });
mkdirSync('public');
cpSync('img', 'public/img', { recursive: true });
for (const f of ['encargo.js', 'catalogo.js']) cpSync('vercel/' + f, 'public/' + f);

writeFileSync('public/index.html', pagina({
  titulo: 'MSB Shop · Catálogo',
  texto: 'Perfumes árabes y de diseñador, belleza, libros y tecnología. Consultá por WhatsApp.',
  imagen: 'img/logo.png', camino: '/',
}));
for (const x of productos) {
  const carpeta = 'public' + ruta(x);
  mkdirSync(carpeta, { recursive: true });
  writeFileSync(carpeta + '/index.html', pagina({
    titulo: nombre(x) + ' · MSB Shop',
    texto: [detalle(x), 'Consultá por WhatsApp'].filter(Boolean).join(' · '),
    imagen: `img/products/${x.id}.jpg`, camino: ruta(x),
  }));
}
for (const x of agotados) {
  const carpeta = 'public' + ruta(x);
  if (existsSync(carpeta)) continue; // nunca pisa la página de un producto en stock
  mkdirSync(carpeta, { recursive: true });
  writeFileSync(carpeta + '/index.html', pagina({
    titulo: nombre(x) + ' · Sin stock, por encargo · MSB Shop',
    texto: [detalle(x), 'Sin stock · Disponible por encargo. Pedilo por WhatsApp'].filter(Boolean).join(' · '),
    imagen: `img/products/${x.id}.jpg`, camino: ruta(x),
  }));
}
const sinPrecio = productos.filter(x => !x.precio).map(x => x.id);
if (sinPrecio.length) console.log(`Sin precio, dicen «Consultá el precio» (${sinPrecio.length}): ${sinPrecio.join(', ')}`);
console.log(`Catálogo listo: ${productos.length} productos en stock y ${agotados.length} sin stock por encargo, cada uno con su link`
  + (sinFoto.length ? `. Sin foto, no se publican: ${sinFoto.join(', ')}` : ''));
console.log('Por encargo: ' + agotados.map(x => x.id).join(', '));
