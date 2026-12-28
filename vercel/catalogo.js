// Buscador y ficha con link propio de cada producto. Solo se usa en Vercel: lo agrega vercel/armar.mjs.
// Usa D, NUM, cur, list, q, chips, esc, link y thumb, que define el index.html.
(() => {
  // ---------- Buscador ----------
  const VACIAS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'para', 'con', 'y', 'en', 'un', 'una']);
  // Sin acentos ni letras dobles, así «lancome» y «latafa» también encuentran.
  const llano = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/([a-z])\1/g, '$1');
  const palabras = s => llano(s).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);

  // Cómo lo pide la gente → a qué productos corresponde (se mira sección, marca y nombre).
  const SINONIMOS = [
    [/masculinos/i, 'hombre hombres varon caballero'],
    [/femeninos/i, 'mujer mujeres dama'],
    [/perfumes .*unisex/i, 'hombre hombres mujer mujeres'],
    [/perfumes/i, 'fragancia fragancias colonia'],
    [/skincare/i, 'crema cremas cara rostro facial piel cosmetica'],
    [/hair care/i, 'pelo cabello cosmetica'],
    [/shampoo/i, 'champu'], [/conditioner/i, 'acondicionador'], [/hair mask/i, 'mascarilla'], [/skincare.*mask/i, 'mascarilla'],
    [/buds|airpods|headset/i, 'auriculares auricular inalambricos bluetooth'],
    [/sound (pocket|outdoor)|parlante/i, 'parlantes parlante bluetooth'],
    [/smartwatch/i, 'relojes reloj inteligente'],
    [/power bank/i, 'cargadores cargador portatil bateria'],
    [/cable/i, 'cargadores cargador iphone'],
    [/joystick/i, 'mando control play playstation'],
    [/afeitadora/i, 'maquina de afeitar'],
    [/yves saint laurent/i, 'ysl'], [/jean paul gaultier/i, 'jpg'], [/carolina herrera/i, 'ch'],
    [/calvin klein/i, 'ck'], [/parfums de marly/i, 'pdm'], [/1 million/i, 'one million'],
  ];
  const indice = new Map(D.map(x => {
    const texto = [x.cat, x.sec, x.marca, x.prod, x.pres, x.ref].join(' ');
    const propio = [x.cat, x.sec, x.marca, x.prod].join(' ');
    const extra = SINONIMOS.filter(([r]) => r.test(propio)).map(([, s]) => s).join(' ');
    // Se guarda también pegado: «victorias» y «10000» encuentran «Victoria's» y «10.000».
    return [x, palabras(texto + ' ' + extra + ' ' + texto.replace(/['’.]/g, ''))];
  }));
  function buscar(texto) {
    const todas = palabras(texto), utiles = todas.filter(p => !VACIAS.has(p));
    const pedido = utiles.length ? utiles : todas;
    const esta = (p, w) => p.length < 4 ? w.startsWith(p) : w.includes(p);
    return D.filter(x => pedido.every(p => indice.get(x).some(w =>
      esta(p, w) || (p.length > 4 && p.endsWith('s') && esta(p.slice(0, -1), w)))));
  }

  // ---------- Lista ----------
  const nombre = x => [x.marca, x.prod].filter(Boolean).join(' ');
  const meta = x => [x.pres, x.dur && 'Duración ' + x.dur].filter(Boolean).join(' · ');
  const precio = x => x.precio ? `<div class="pr">${esc(x.precio)}</div>` : '<div class="pr no">Consultá el precio</div>';
  const tarjeta = x => `<div class="card"><a class="ver" href="${esc(x.url)}" data-id="${esc(x.id)}" tabindex="-1" aria-hidden="true">${thumb(x)}</a>`
    + `<div class="info"><a class="nm ver" href="${esc(x.url)}" data-id="${esc(x.id)}">${esc(nombre(x))}</a>`
    + (x.ref ? `<div class="mt ref">${esc(x.ref)}</div>` : '') + (meta(x) ? `<div class="mt">${esc(meta(x))}</div>` : '') + precio(x)
    + `<a class="btn" target="_blank" rel="noopener" href="${esc(link(x))}">Consultar</a></div></div>`;

  function pintar() {
    const texto = q.value.trim();
    let f = buscar(texto);
    const enCategoria = f.filter(x => cur === 'Todos' || x.cat === cur);
    // Si está en otra categoría, se muestra igual en vez de decir que no hay.
    if (texto && !enCategoria.length && f.length) cur = 'Todos'; else f = enCategoria;
    chips.innerHTML = cats.map(c => `<div class="chip ${c === cur ? 'on' : ''}" data-c="${esc(c)}">${esc(c)}</div>`).join('');
    if (!f.length) { list.innerHTML = '<div class="empty">No encontramos nada.</div>'; return; }
    const grupos = new Map();
    for (const x of f) {
      const g = x.cat + (x.sec ? ' · ' + x.sec : '');
      if (!grupos.has(g)) grupos.set(g, []);
      grupos.get(g).push(x);
    }
    list.innerHTML = [...grupos].map(([g, xs]) => `<h2>${esc(g)}</h2><div class="grid">${xs.map(tarjeta).join('')}</div>`).join('');
  }

  // ---------- Ficha con link propio ----------
  const css = document.createElement('style');
  css.textContent = `
a.ver{color:inherit;text-decoration:none}
.pr{font-weight:800;font-size:1.05rem;margin-top:6px}
.pr.no{font-weight:400;font-size:.88rem;color:var(--mut)}
.ficha .pr{font-size:1.35rem;margin-top:10px}
.ficha .pr.no{font-size:1rem}
a.nm.ver:hover{text-decoration:underline}
a:focus-visible,button:focus-visible{outline:2px solid #fff;outline-offset:2px}
.ficha{width:min(420px,calc(100vw - 24px));max-height:calc(100dvh - 24px);padding:0;border:1px solid var(--line);border-radius:16px;background:var(--card);color:var(--tx);overflow:auto}
.ficha::backdrop{background:rgba(0,0,0,.8)}
.ficha .foto{background:#fff;height:min(300px,42dvh);display:flex;align-items:center;justify-content:center;padding:16px}
.ficha .foto img{height:100%;width:100%;object-fit:contain}
.ficha .cuerpo{padding:16px}
.ficha h3{margin:0;font-size:1.2rem;line-height:1.25;overflow-wrap:anywhere}
.ficha .mt{font-size:.92rem;margin-top:6px}
.ficha .acc{display:flex;flex-direction:column;gap:10px;margin-top:16px}
.ficha .acc>*{margin:0;align-self:stretch;justify-content:center;min-height:46px;font-size:1rem}
.ficha .sec{border:1px solid #3a3a3a;background:none;color:var(--tx);border-radius:10px;font:inherit;font-weight:600;cursor:pointer}
.ficha .x{position:absolute;top:10px;right:10px;width:44px;height:44px;border:0;border-radius:50%;background:rgba(0,0,0,.75);color:#fff;font-size:1.4rem;line-height:1;cursor:pointer}`;
  document.head.append(css);

  const ficha = document.createElement('dialog');
  ficha.className = 'ficha';
  ficha.setAttribute('aria-labelledby', 'ficha-t');
  document.body.append(ficha);
  const INICIO = 'MSB Shop · Catálogo';

  function abrir(html, titulo) {
    ficha.innerHTML = '<button class="x" type="button" aria-label="Cerrar">×</button>' + html;
    document.title = titulo;
    if (!ficha.open) ficha.showModal();
    ficha.scrollTop = 0;
  }
  function abrirProducto(x) {
    abrir(`<div class="foto"><img src="img/products/${esc(x.id)}.jpg" alt="${esc(nombre(x))}"></div><div class="cuerpo"><h3 id="ficha-t">${esc(nombre(x))}</h3>`
      + (x.ref ? `<div class="mt ref">${esc(x.ref)}</div>` : '') + (meta(x) ? `<div class="mt">${esc(meta(x))}</div>` : '') + precio(x)
      + `<div class="acc"><a class="btn" target="_blank" rel="noopener" href="${esc(link(x))}">Consultar por WhatsApp</a>`
      + `<button class="sec" type="button" data-compartir="${esc(x.id)}">Compartir</button></div></div>`, nombre(x) + ' · MSB Shop');
  }
  // El link de un producto que se agotó no se rompe: ofrece encargarlo.
  function abrirAgotado(producto) {
    const wa = 'https://wa.me/' + NUM + '?text=' + encodeURIComponent('Hola Nico! Quiero hacer un pedido por encargo. Producto: ' + producto);
    abrir(`<div class="cuerpo" style="padding-top:60px"><h3 id="ficha-t">${esc(producto)}</h3><div class="mt">Ahora no está en el catálogo, pero lo podés encargar.</div>`
      + `<div class="acc"><a class="btn" target="_blank" rel="noopener" href="${esc(wa)}">Pedir por encargo</a><button class="sec" type="button" data-cerrar>Ver el catálogo</button></div></div>`, INICIO);
  }
  function segunLink() {
    const m = location.pathname.match(/^\/p\/([a-z]+-\d+)(?:-([a-z0-9-]*))?\/?$/i);
    if (!m) { if (ficha.open) ficha.close(); document.title = INICIO; return; }
    const x = D.find(d => d.id.toLowerCase() === m[1].toLowerCase());
    if (x) return abrirProducto(x);
    const producto = (m[2] || '').split('-').filter(Boolean).map(p => p[0].toUpperCase() + p.slice(1)).join(' ');
    abrirAgotado(producto || 'Este producto');
  }
  async function compartir(x, boton) {
    const url = location.origin + x.url;
    if (navigator.share && matchMedia('(pointer:coarse)').matches) {
      try { await navigator.share({ title: nombre(x), url }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); boton.textContent = 'Link copiado'; }
    catch { prompt('Copiá el link:', url); }
  }

  list.addEventListener('click', e => {
    const a = e.target.closest('a.ver');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    // Un solo paso de historial por ficha, aunque se abra otra mientras se cierra la anterior.
    history[history.state?.ficha ? 'replaceState' : 'pushState']({ ficha: 1 }, '', a.getAttribute('href'));
    segunLink();
  });
  ficha.addEventListener('click', e => {
    const c = e.target.closest('[data-compartir]');
    if (c) return void compartir(D.find(x => x.id === c.dataset.compartir), c);
    if (e.target === ficha || e.target.closest('.x,[data-cerrar]')) ficha.close();
  });
  ficha.addEventListener('close', () => {
    if (ficha.open) return; // ya abrieron otro producto
    document.title = INICIO;
    if (!location.pathname.startsWith('/p/')) return;
    // Si la abrió desde la lista, vuelve atrás; si entró por el link, queda en el catálogo.
    if (history.state?.ficha) history.back(); else history.replaceState(null, '', '/');
  });
  addEventListener('popstate', segunLink);

  render = pintar; // los botones de categoría llaman a render()
  q.oninput = pintar;
  pintar();
  segunLink();
})();
