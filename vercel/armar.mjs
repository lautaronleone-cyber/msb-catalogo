// Vercel lo corre en cada publicación: copia el catálogo a public/ y le suma lo que es solo de Vercel:
// datos limpios, buscador, link por producto y pedidos por encargo.
// El index.html del repo no se modifica, así el bot de stock lo puede reescribir sin perder nada.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { limpiar, ruta, nombre, detalle } from './productos.mjs';

const SITIO = 'https://' + (process.env.VERCEL_PROJECT_PRODUCTION_URL || 'msbshop.vercel.app');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const html = readFileSync('index.html', 'utf8');
const datos = html.match(/const D\s*=\s*(\[[\s\S]*?\])\s*;\s*const NUM/);
if (!datos) throw new Error('index.html no tiene la lista de productos (const D=[…];const NUM)');
const PIE = /<footer>[\s\S]*?<\/footer>/;
for (const marca of ['<head>', '</head>', '</body>']) if (!html.includes(marca)) throw new Error('index.html no tiene ' + marca);

const todos = JSON.parse(datos[1]);
// Productos con stock que el bot todavía no manda. Si el bot suma alguno, manda el del bot. Van al final de su sección.
// Ojo: al venderse el último hay que sacarlo de agregados.json, porque el bot no lo puede ocultar.
for (const x of JSON.parse(readFileSync('vercel/agregados.json', 'utf8'))) {
  if (todos.some(y => y.id === x.id)) continue;
  const i = todos.findLastIndex(y => y.cat === x.cat && y.sec === x.sec);
  if (i < 0) throw new Error(`agregados.json: ${x.id} tiene una sección que no existe (${x.cat} · ${x.sec})`);
  todos.splice(i + 1, 0, x);
}
const conFoto = id => existsSync(`img/products/${id}.jpg`);
const productos = limpiar(todos, conFoto);
const sinFoto = todos.filter(x => !conFoto(x.id)).map(x => x.id);

const lista = JSON.stringify(productos).replace(/</g, '\\u003c');
const base = html.replace(datos[1], () => lista)
  .replace(PIE, () => '<footer>Precios desde, en pesos argentinos. Confirmá precio final y disponibilidad por WhatsApp. Productos sujetos a stock.</footer>');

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
const sinPrecio = productos.filter(x => !x.precio).map(x => x.id);
if (sinPrecio.length) console.log(`Sin precio, dicen «Consultá el precio» (${sinPrecio.length}): ${sinPrecio.join(', ')}`);
console.log(`Catálogo listo: ${productos.length} productos con su link` + (sinFoto.length ? `. Sin foto, no se publican: ${sinFoto.join(', ')}` : ''));
