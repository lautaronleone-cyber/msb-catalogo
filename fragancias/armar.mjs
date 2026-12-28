// Arma la web de MSB Fragancias en fragancias/public/. Vercel lo corre en cada publicación.
// En stock      = lo que el bot dejó visible en el index.html del catálogo.
// Fuera de stock = lo que alguna versión anterior de ese index.html mostró y hoy no está.
// Uso: node armar.mjs            arma la web
//      node armar.mjs --guardar  además actualiza historico.json (respaldo por si no se puede leer el historial)
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url)), RAIZ = join(AQUI, '..'), SALIDA = join(AQUI, 'public');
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
const wa = t => `https://wa.me/${config.whatsapp}?text=${encodeURIComponent(`${config.saludo} ${t}`)}`;
const VISIBLES = 8;

function tarjeta(p, hay, i) {
  const pres = /^no indicad/i.test(p.pres) ? '' : p.pres, prod = p.prod[0].toUpperCase() + p.prod.slice(1);
  const nombre = [p.marca, p.prod.startsWith(p.marca) ? prod.slice(p.marca.length).trim() : prod].filter(Boolean).join(' ');
  const ref = p.ref.replace(/^(dupe de|inspirado en)\s+/i, 'Inspirado en ');
  const meta = [pres, p.dur && `dura ${p.dur}`].filter(Boolean).join(' · ');
  const completo = [nombre, pres].filter(Boolean).join(' ');
  const foto = existsSync(join(RAIZ, `img/products/${p.id}.jpg`))
    ? `<img src="img/products/${p.id}.jpg" alt="${esc(nombre)}" width="300" height="300" loading="lazy" decoding="async">` : '<span class="sinfoto">Foto en camino</span>';
  const t = hay ? `Me interesa: ${completo}. ¿Tenés disponible?` : `Quiero pedir por encargo: ${completo}. ¿Me pasás precio y demora?`;
  return `<li class="p${i >= VISIBLES ? ' mas' : ''}" data-b="${esc(plano([nombre, pres, ref, p.sec].join(' ')))}"><div class="foto">${foto}</div>`
    + `<p class="marca">${esc(p.marca || 'MSB')}</p><h4>${esc(p.marca && nombre.startsWith(p.marca) ? nombre.slice(p.marca.length).trim() : nombre)}</h4>`
    + (ref ? `<p class="ref">${esc(ref)}</p>` : '') + (meta ? `<p class="meta">${esc(meta)}</p>` : '')
    + `<a class="b ${hay ? 'si' : 'no'}" href="${esc(wa(t))}" target="_blank" rel="noopener" aria-label="${hay ? 'Consultar' : 'Pedir por encargo'} ${esc(nombre)}">${hay ? 'Consultar' : 'Pedir por encargo'}</a></li>`;
}
const listado = (ps, hay) => GRUPOS.map(([t, g, titulo], n) => {
  const suyos = ps.filter(p => grupoDe(p) === n);
  if (!suyos.length) return '';
  return `<section class="g" data-t="${t}" data-s="${g}"><h3>${titulo} <span>${suyos.length}</span></h3><ul class="grilla">${suyos.map((p, i) => tarjeta(p, hay, i)).join('\n')}</ul>`
    + (suyos.length > VISIBLES ? `<button class="ver" type="button">Ver los ${suyos.length}</button>` : '') + '</section>';
}).join('\n');

const datos = { STOCK: listado(stock, true), AGOTADOS: listado(agotados, false), N_STOCK: stock.length, N_AGOTADOS: agotados.length,
  CONFIG: JSON.stringify({ num: config.whatsapp, saludo: config.saludo }).replace(/</g, '\\u003c') };
const html = readFileSync(join(AQUI, 'plantilla.html'), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, k) => {
  if (!(k in datos)) throw new Error('Falta el dato ' + k); return datos[k];
});
rmSync(SALIDA, { recursive: true, force: true });
mkdirSync(join(SALIDA, 'img/products'), { recursive: true });
cpSync(join(RAIZ, 'img/logo.png'), join(SALIDA, 'img/logo.png'));
for (const p of [...stock, ...agotados]) {
  const f = `img/products/${p.id}.jpg`;
  if (existsSync(join(RAIZ, f))) cpSync(join(RAIZ, f), join(SALIDA, f));
}
writeFileSync(join(SALIDA, 'index.html'), html);
console.log(`MSB Fragancias: ${stock.length} en stock, ${agotados.length} por encargo`);
