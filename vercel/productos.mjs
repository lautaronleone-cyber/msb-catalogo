// Limpieza de los datos que escribe el bot de stock y link de cada producto.
import { readFileSync } from 'node:fs';
const json = f => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
// tamanos: solo se usa si el bot dice «No indicada». unidad: a qué corresponde el precio cuando se vende suelto y por caja.
const { tamanos, unidad } = json('correcciones.json');
// Precio de venta de la planilla MSB StockBot (columna «Precio catálogo»). Si el bot suma "precio" al index.html, manda ese.
const { precios } = json('precios.json');

export function limpiar(productos, conFoto) {
  return productos.filter(x => conFoto(x.id)).map(x => {
    const y = {
      ...x, img: 1,
      ref: (x.ref || '').replace(/^\s*(dupe\s+de|inspirado\s+en)\s+/i, 'Inspirado en '),
      pres: /^\s*no indicad[ao]\s*$/i.test(x.pres || '') ? tamanos[x.id] || '' : x.pres || '',
      precio: precioDe(x),
    };
    return { ...y, url: ruta(y) };
  });
}
function precioDe(x) {
  const n = Number(x.precio) || precios[x.id];
  return n > 0 ? 'Desde $' + String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '.') + (unidad[x.id] ? ' ' + unidad[x.id] : '') : '';
}
export const nombre = x => [x.marca, x.prod].filter(Boolean).join(' ');
export const detalle = x => [x.ref, x.pres, x.dur && 'Duración ' + x.dur].filter(Boolean).join(' · ');
// El ID va primero: el link sigue andando aunque después cambie el nombre.
export function ruta(x) {
  const texto = nombre(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `/p/${x.id.toLowerCase()}-${texto}`;
}
