// Pedidos por encargo: aviso arriba, tarjeta al final y botón cuando la búsqueda no encuentra nada.
// Solo se usa en Vercel: lo agrega vercel/armar.mjs al publicar. Toma el número (NUM) y el buscador del catálogo.
(() => {
  const css = document.createElement('style');
  css.textContent = `
.enc{max-width:876px;margin:14px auto 0;padding:14px 16px;border:1px solid var(--red);border-radius:14px;background:var(--card);display:flex;flex-wrap:wrap;align-items:center;gap:12px;text-align:left}
.enc div{flex:1 1 240px;min-width:0}
.enc strong{display:block;font-size:1rem;line-height:1.3}
.enc span{display:block;color:var(--mut);font-size:.88rem;line-height:1.4;margin-top:3px;overflow-wrap:anywhere}
.enc .btn{margin:0;align-self:center;min-height:44px}
.enc-w{padding:0 12px}
#list+.enc-w{padding-bottom:24px}
.empty .enc{margin-top:0}
@media(max-width:560px){.enc .btn{width:100%;justify-content:center}}`;
  document.head.append(css);

  const numero = typeof NUM === 'string' ? NUM : '5491140856738';
  const bloque = (titulo, texto, producto) => {
    const caja = document.createElement('div'), info = document.createElement('div');
    const t = document.createElement('strong'), p = document.createElement('span'), a = document.createElement('a');
    caja.className = 'enc'; t.textContent = titulo; p.textContent = texto;
    a.className = 'btn'; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Pedir por encargo';
    a.href = 'https://wa.me/' + numero + '?text=' + encodeURIComponent('Hola Nico! Quiero hacer un pedido por encargo. Producto: ' + (producto || ''));
    info.append(t, p); caja.append(info, a);
    return caja;
  };
  const envolver = c => { const w = document.createElement('div'); w.className = 'enc-w'; w.append(c); return w; };

  const lista = document.getElementById('list'), buscador = document.getElementById('q');
  const TITULO = '¿El producto que buscás no está en stock?', TEXTO = 'Lo podés encargar. Escribinos por WhatsApp y decinos cuál querés.';
  document.querySelector('header').after(envolver(bloque(TITULO, TEXTO)));
  const final = envolver(bloque(TITULO, TEXTO));
  lista.after(final);

  const revisar = () => {
    const vacio = lista.querySelector('.empty');
    final.hidden = !!vacio;
    if (!vacio || vacio.querySelector('.enc')) return;
    const b = buscador.value.trim();
    vacio.replaceChildren(bloque(b ? `No encontramos «${b}» en stock` : 'No encontramos nada', 'Lo podés encargar. Escribinos por WhatsApp y te ayudamos.', b));
  };
  new MutationObserver(revisar).observe(lista, { childList: true });
  revisar();
})();
