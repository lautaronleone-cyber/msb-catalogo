// Arma la web de MSB Fragancias en fragancias/public/. Vercel lo corre en cada publicación.
// En stock      = lo que el bot dejó visible en el index.html del catálogo.
// Fuera de stock = lo que alguna versión anterior de ese index.html mostró y hoy no está.
// Portada       = portada.json: los perfumes destacados. Si uno se agota, sale solo de la portada.
// Uso: node armar.mjs            arma la web
//      node armar.mjs --guardar  además actualiza historico.json (respaldo por si no se puede leer el historial)
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { limpiar } from '../vercel/productos.mjs'; // mismos precios y tamaños que msbshop

const AQUI = dirname(fileURLToPath(import.meta.url)), RAIZ = join(AQUI, '..'), PRUEBA = process.env.SALIDA, SALIDA = PRUEBA || join(AQUI, 'public');
const REPO = 'https://github.com/lautaronleone-cyber/msb-catalogo.git';
const config = JSON.parse(readFileSync(join(AQUI, 'config.json'), 'utf8'));
const RESPALDO = join(AQUI, 'historico.json');

const leer = html => {
  const m = html.match(/const D=(\[.*?\]);\s*const NUM=/s);
  if (!m) throw new Error('No se encontró la lista de productos en index.html');
  return JSON.parse(m[1]);
};
const esNuestro = p => /^(PER|DIS|BEL)-/.test(p.id) && !config.ocultar.includes(p.id);
const clave = p => [p.marca, p.prod, p.pres].join('|').toLowerCase();

function historial() {
  // Con SALIDA=carpeta se arma una prueba local: usa el historial de este clon y no borra nada.
  if (PRUEBA) {
    const g = (...a) => execFileSync('git', ['-C', RAIZ, ...a], { encoding: 'utf8', maxBuffer: 1e9 });
    return g('log', '--format=%H', '--', 'index.html').trim().split('\n').flatMap(v => { try { return leer(g('show', v + ':index.html')); } catch { return []; } });
  }
  const tmp = mkdtempSync(join(tmpdir(), 'msb-'));
  try {
    const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1e9, timeout: 90000, stdio: ['ignore', 'pipe', 'pipe'] });
    git('clone', '--quiet', '--bare', '--single-branch', REPO, tmp);
    const versiones = git('-C', tmp, 'log', '--format=%H', '--', 'index.html').trim().split('\n');
    return versiones.flatMap(v => { try { return leer(git('-C', tmp, 'show', v + ':index.html')); } catch { return []; } });
  } catch (e) {
    console.warn('Sin historial de git, se usa historico.json:', e.message.split('\n')[0]);
    return [];
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

const stock = leer(readFileSync(join(RAIZ, 'index.html'), 'utf8')).filter(esNuestro);
if (!stock.length) throw new Error('El catálogo no trae perfumes ni belleza: no se publica');
const ids = new Set(stock.map(p => p.id)), nombres = new Set(stock.map(clave));
const respaldo = existsSync(RESPALDO) ? JSON.parse(readFileSync(RESPALDO, 'utf8')) : [];
const todos = new Map(stock.map(p => [p.id, p])), agotados = [];
for (const p of [...historial(), ...respaldo].filter(esNuestro)) {
  if (todos.has(p.id)) continue;
  todos.set(p.id, p);
  if (nombres.has(clave(p))) continue;
  if (!existsSync(join(RAIZ, `img/products/${p.id}.jpg`))) continue; // sin foto no se publica
  nombres.add(clave(p)); agotados.push(p);
}
if (process.argv.includes('--guardar'))
  writeFileSync(RESPALDO, '[\n' + [...todos.values()].sort((a, b) => a.id < b.id ? -1 : 1).map(p => JSON.stringify(p)).join(',\n') + '\n]\n');

// ---------- grupos, en el orden en que se muestran ----------
const GRUPOS = [
  ['arabes', 'Masculinos', 'Perfumes árabes masculinos'], ['arabes', 'Femeninos', 'Perfumes árabes femeninos'], ['arabes', 'Unisex', 'Perfumes árabes unisex'],
  ['disenador', 'Masculinos', 'Perfumes de diseñador masculinos'], ['disenador', 'Femeninos', 'Perfumes de diseñador femeninos'], ['disenador', 'Unisex', 'Perfumes de diseñador unisex'],
  ['splash', '', 'Body splash'], ['piel', '', 'Cuidado de la piel'], ['pelo', '', 'Cuidado del pelo'], ['belleza', '', 'Más belleza'],
];
const tipo = p => /splash/i.test(p.sec) ? 'splash' : p.id.startsWith('PER') ? 'arabes' : p.id.startsWith('DIS') ? 'disenador'
  : /skin/i.test(p.sec) ? 'piel' : /hair/i.test(p.sec) ? 'pelo' : 'belleza';
const grupoDe = p => {
  const t = tipo(p), i = GRUPOS.findIndex(g => g[0] === t && (!g[1] || g[1] === p.sec));
  return i >= 0 ? i : GRUPOS.findIndex(g => g[0] === t && (g[1] === 'Unisex' || !g[1]));
};

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const plano = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const VISIBLES = 8;
const IGUALES = { 'Giorgio Armani': 'Armani' }; // la misma marca escrita de dos formas
const marcaDe = p => IGUALES[p.marca] || p.marca || 'MSB';

// Datos que muestran la tarjeta, la portada y el carrito. El precio sale de la misma función que usa msbshop.
const [fichas, carrito] = [new Map(), {}];
function ficha(p, hay) {
  if (fichas.has(p.id)) return fichas.get(p.id);
  const [l] = limpiar([p], () => true);
  const prod = p.prod[0].toUpperCase() + p.prod.slice(1);
  const nombre = [p.marca, p.prod.startsWith(p.marca) ? prod.slice(p.marca.length).trim() : prod].filter(Boolean).join(' ');
  const precio = hay ? l.precio : '', numero = Number((precio.match(/\$([\d.]+)/) || [])[1]?.replace(/\./g, '')) || 0;
  const f = { nombre, corto: p.marca && nombre.startsWith(p.marca) ? nombre.slice(p.marca.length).trim() : nombre, pres: l.pres, ref: l.ref, precio, numero };
  fichas.set(p.id, f);
  carrito[p.id] = [[nombre, l.pres].filter(Boolean).join(' '), numero, hay ? 1 : 0];
  return f;
}
function tarjeta(p, hay, i) {
  const { nombre, corto, pres, ref, precio, numero } = ficha(p, hay);
  const meta = [pres, p.dur && `dura ${p.dur}`].filter(Boolean).join(' · ');
  const foto = existsSync(join(RAIZ, `img/products/${p.id}.jpg`))
    ? `<img src="img/products/${p.id}.jpg" alt="${esc(nombre)}" width="300" height="300" loading="lazy" decoding="async">` : '<span class="sinfoto">Foto en camino</span>';
  return `<li class="p${i >= VISIBLES ? ' mas' : ''}" data-id="${p.id}" data-m="${esc(marcaDe(p))}" data-p="${numero}" data-b="${esc(plano([nombre, pres, ref, p.sec].join(' ')))}"><div class="foto">${foto}</div>`
    + `<p class="marca">${esc(p.marca || 'MSB')}</p><h4><a href="p/${p.id}/" data-ver="${p.id}">${esc(corto)}</a></h4>`
    + (ref ? `<p class="ref">${esc(ref)}</p>` : '') + (meta ? `<p class="meta">${esc(meta)}</p>` : '')
    + `<p class="precio">${esc(precio || (hay ? 'Consultá el precio' : 'Precio a confirmar'))}</p>`
    + `<div class="acc" data-acc="${p.id}"></div></li>`;
}

// ---------- portada ----------
const portada = JSON.parse(readFileSync(join(AQUI, 'portada.json'), 'utf8')).filter(x => stock.some(p => p.id === x.id));
const escena = (x, i) => {
  const f = ficha(stock.find(p => p.id === x.id), true), src = i ? 'data-src' : 'src';
  return `<article class="esc${i ? '' : ' on'}" data-aire="${x.aire}" data-color="${x.color}" style="--c:${x.color}" aria-label="${i + 1} de ${portada.length}: ${esc(f.nombre)}"${i ? ' inert' : ''}>
<picture class="fondo"><source media="(max-width:760px)" ${src}set="portada/${x.foto}-fondo-m.webp"><img ${src}="portada/${x.foto}-fondo.webp" alt="" decoding="async"></picture>
<div class="mesa" style="--alto:${x.alto}%">${x.piezas.map((n, k) => `<i class="pz z${k + 1}"><img ${src}="portada/${x.foto}-${n}.webp" alt="" decoding="async"></i>`).join('')}<div class="frasco"><img ${src}="portada/${x.foto}-frasco.webp" alt="Frasco de ${esc(f.nombre)}" decoding="async"></div></div>
<div class="txt"><p class="mk">${esc(x.marca)}</p><h2>${esc(x.nombre)}</h2>${f.ref ? `<p class="insp">${esc(f.ref)}</p>` : ''}
<dl><div><dt>Salida</dt><dd>${esc(x.salida)}</dd></div><div><dt>Corazón</dt><dd>${esc(x.corazon)}</dd></div><div><dt>Fondo</dt><dd>${esc(x.fondo)}</dd></div></dl>
<div class="compra"><p><b>${esc(f.precio || 'Consultá el precio')}</b><span>${esc(f.pres)}</span></p><div class="acc" data-acc="${x.id}"></div></div></div></article>`;
};
const selector = portada.map((x, i) => `<button type="button" data-ir="${i}"${i ? '' : ' aria-current="true"'} style="--c:${x.color}"><img src="portada/${x.foto}-mini.webp" alt="" width="44" height="60"><span>${esc(x.nombre)}</span></button>`).join('');

const listado = (ps, hay) => GRUPOS.map(([t, g, titulo], n) => {
  const suyos = ps.filter(p => grupoDe(p) === n);
  if (!suyos.length) return '';
  return `<section class="g" data-t="${t}" data-s="${g}"><div class="gcab"><h3>${titulo} <span>${suyos.length}</span></h3>`
    + (suyos.length > VISIBLES ? `<button class="ver" type="button">Ver los ${suyos.length}</button>` : '') + `</div><ul class="grilla">${suyos.map((p, i) => tarjeta(p, hay, i)).join('\n')}</ul></section>`;
}).join('\n');

const marcas = [...new Set([...stock, ...agotados].map(marcaDe))].sort((a, b) => a.localeCompare(b, 'es')).map(m => `<option>${esc(m)}</option>`).join('');
const notas = Object.fromEntries(portada.map(x => [x.id, [x.salida, x.corazon, x.fondo]]));
const datos = { MARCAS: marcas, PORTADA: portada.map(escena).join('\n'), SELECTOR: selector, STOCK: listado(stock, true), AGOTADOS: listado(agotados, false), N_STOCK: stock.length, N_AGOTADOS: agotados.length,
  CONFIG: JSON.stringify({ num: config.whatsapp, saludo: config.saludo, url: config.url, notas, prod: carrito }).replace(/</g, '\\u003c') };
const html = readFileSync(join(AQUI, 'plantilla.html'), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, k) => {
  if (!(k in datos)) throw new Error('Falta el dato ' + k); return datos[k];
});
if (!PRUEBA) rmSync(SALIDA, { recursive: true, force: true });
mkdirSync(join(SALIDA, 'img/products'), { recursive: true });
cpSync(join(RAIZ, 'img/logo.png'), join(SALIDA, 'img/logo.png'));
for (const p of [...stock, ...agotados]) {
  const f = `img/products/${p.id}.jpg`;
  if (existsSync(join(RAIZ, f))) cpSync(join(RAIZ, f), join(SALIDA, f));
}
cpSync(join(AQUI, 'portada'), join(SALIDA, 'portada'), { recursive: true });
writeFileSync(join(SALIDA, 'index.html'), html);
// Link propio de cada producto: WhatsApp e Instagram leen de acá la foto y el nombre, y la persona cae en la ficha.
for (const [lista, hay] of [[stock, true], [agotados, false]]) for (const p of lista) {
  const f = ficha(p, hay), t = esc([f.nombre, f.pres].filter(Boolean).join(' ')), d = esc(hay ? `${f.precio || 'Consultá el precio'}. En stock en MSB Fragancias.` : 'Por encargo en MSB Fragancias.');
  const foto = `img/products/${p.id}.jpg`;
  mkdirSync(join(SALIDA, 'p', p.id), { recursive: true });
  writeFileSync(join(SALIDA, 'p', p.id, 'index.html'), `<!DOCTYPE html><html lang="es-AR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${t} · MSB Fragancias</title><meta name="description" content="${d}"><meta property="og:type" content="product"><meta property="og:title" content="${t}"><meta property="og:description" content="${d}"><meta property="og:url" content="${config.url}/p/${p.id}/">${existsSync(join(RAIZ, foto)) ? `<meta property="og:image" content="${config.url}/${foto}">` : ''}<script>location.replace('/?p=${p.id}')</script></head><body><a href="/?p=${p.id}">Ver ${t}</a></body></html>\n`);
}
console.log(`MSB Fragancias: ${stock.length} en stock, ${agotados.length} por encargo, ${portada.length} en portada`);
