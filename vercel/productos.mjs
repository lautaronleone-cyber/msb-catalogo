// Limpieza de los datos que escribe el bot de stock y link de cada producto.
export function limpiar(productos, conFoto) {
  return productos.filter(x => conFoto(x.id)).map(x => {
    const y = {
      ...x, img: 1,
      ref: (x.ref || '').replace(/^\s*(dupe\s+de|inspirado\s+en)\s+/i, 'Inspirado en '),
      pres: /^\s*no indicad[ao]\s*$/i.test(x.pres || '') ? '' : x.pres || '',
    };
    return { ...y, url: ruta(y) };
  });
}
export const nombre = x => [x.marca, x.prod].filter(Boolean).join(' ');
export const detalle = x => [x.ref, x.pres, x.dur && 'Duración ' + x.dur].filter(Boolean).join(' · ');
// El ID va primero: el link sigue andando aunque después cambie el nombre.
export function ruta(x) {
  const texto = nombre(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `/p/${x.id.toLowerCase()}-${texto}`;
}
