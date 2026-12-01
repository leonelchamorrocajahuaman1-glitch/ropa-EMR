// Utilidades compartidas por todas las páginas: API, sesión, carrito, cabecera y tarjetas de producto.

import { PRINTS, isLight, luminance, poloSVG } from './polo.js';

export { PRINTS, isLight, luminance, poloSVG };

export const STORE = {
  name: 'BRANDANY',
  collection: 'STREET EDITION',
  tagline: 'Streetwear y urbana fashion · Huancayo, Perú',
  // WhatsApp de atención (código de Perú 51 + número, sin espacios ni signos).
  whatsapp: '51931929672',
  whatsappDisplay: '+51 931 929 672',
};

// Enlace de WhatsApp con un mensaje ya escrito; el cliente lo revisa y lo envía.
export const whatsappLink = (text = '') =>
  `https://wa.me/${STORE.whatsapp}${text ? `?text=${encodeURIComponent(text)}` : ''}`;

export const STATUS = {
  pendiente: { label: 'Pendiente', tone: 'warn' },
  pagado: { label: 'Pagado', tone: 'info' },
  enviado: { label: 'Enviado', tone: 'accent' },
  entregado: { label: 'Entregado', tone: 'ok' },
  cancelado: { label: 'Cancelado', tone: 'muted' },
};
export const STATUS_FLOW = ['pendiente', 'pagado', 'enviado', 'entregado'];

export const PAYMENT = {
  yape: 'Yape / Plin',
  transferencia: 'Transferencia bancaria',
  contraentrega: 'Pago contra entrega',
};

export const DESIGNS = { liso: 'Liso', franja: 'Franja central', lineas: 'Líneas en hombros' };

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);

export const money = (cents) => `S/ ${(Number(cents || 0) / 100).toFixed(2)}`;

export function fmtDate(sqlDate, withTime = true) {
  const d = new Date(`${String(sqlDate).replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('es-PE', withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' });
}

export const qs = (sel, root = document) => root.querySelector(sel);
export const qsa = (sel, root = document) => [...root.querySelectorAll(sel)];

// ---------- API ----------
export async function api(path, { method = 'GET', body, form } = {}) {
  const opts = { method, headers: {}, credentials: 'same-origin' };
  if (form) opts.body = form;
  else if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(`/api${path}`, opts);
  } catch {
    throw new Error('No se pudo conectar con el servidor');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(data?.error || 'Ocurrió un error inesperado');
    err.status = res.status;
    throw err;
  }
  return data;
}

let mePromise;
export function getMe(refresh = false) {
  if (!mePromise || refresh) mePromise = api('/auth/me').then((r) => r.user).catch(() => null);
  return mePromise;
}

let configPromise;
export function getConfig() {
  configPromise ??= api('/config');
  return configPromise;
}

export async function logout() {
  await api('/auth/logout', { method: 'POST' }).catch(() => {});
  location.href = '/';
}

// Solo se aceptan rutas internas para evitar redirecciones a otros sitios.
export function safeNext(value, fallback) {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : fallback;
}

// ---------- Carrito (se guarda en el navegador) ----------
const CART_KEY = 'brandany_cart_v1';
const sameLine = (a, b) => a.productId === b.productId && a.size === b.size && (a.custom || '') === (b.custom || '');

export const cart = {
  read() {
    try {
      const items = JSON.parse(localStorage.getItem(CART_KEY));
      return Array.isArray(items) ? items.filter((i) => i && i.productId && i.size && i.qty > 0) : [];
    } catch {
      return [];
    }
  },
  write(items) {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(items));
    } catch {
      // Navegación privada sin almacenamiento: el carrito vive solo en esta página.
    }
    updateCartBadge(items);
  },
  add(line, max = 20) {
    const items = cart.read();
    const found = items.find((i) => sameLine(i, line));
    if (found) found.qty = Math.min(found.qty + line.qty, max);
    else items.push({ productId: line.productId, size: line.size, qty: line.qty, custom: line.custom || '' });
    cart.write(items);
  },
  setQty(index, qty) {
    const items = cart.read();
    if (!items[index]) return;
    items[index].qty = qty;
    cart.write(items.filter((i) => i.qty > 0));
  },
  remove(index) {
    const items = cart.read();
    items.splice(index, 1);
    cart.write(items);
  },
  clear() {
    cart.write([]);
  },
  count(items = cart.read()) {
    return items.reduce((n, i) => n + i.qty, 0);
  },
};

export function updateCartBadge(items) {
  const n = cart.count(items);
  qsa('[data-cart-count]').forEach((el) => {
    el.textContent = n > 99 ? '99+' : String(n);
    el.hidden = n === 0;
  });
}

// ---------- Avisos ----------
export function toast(message, tone = 'ok') {
  let box = qs('.toasts');
  if (!box) {
    box = document.createElement('div');
    box.className = 'toasts';
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    document.body.append(box);
  }
  const el = document.createElement('div');
  el.className = `toast toast-${tone}`;
  el.textContent = message;
  box.append(el);
  setTimeout(() => el.classList.add('is-leaving'), 3200);
  setTimeout(() => el.remove(), 3600);
}

export function statusChip(status) {
  const s = STATUS[status] || { label: status, tone: 'muted' };
  return `<span class="chip chip-${s.tone}">${esc(s.label)}</span>`;
}

export function productVisual(p, { text = '', view = 'front', className = '', flat = false } = {}) {
  const name = p.product_name || p.name || 'Prenda';
  if (p.image) return `<img class="polo polo-img ${esc(className)}" src="${esc(p.image)}" alt="${esc(name)}" loading="lazy" decoding="async" data-photo>`;
  return poloSVG({
    color: p.color, accent: p.accent, design: p.design, print: p.print, text, view, className, flat,
    label: `${name}${view === 'back' ? ', espalda' : ''}`,
  });
}

// ---------- Fotos de modelos de cuerpo completo ----------
// Una foto vertical (más alta que 1.3 veces su ancho) se trata como modelo de cuerpo completo:
// su contenedor recibe .is-model y se presenta de pie sobre un escenario. Si la foto tiene fondo
// transparente, se mide el espacio vacío bajo los pies para que la suela toque el piso.
const MODEL_RATIO = 1.3;
const MODEL_HOSTS = '.card, .stage-item, .story-visual, .product-stage, .look-figure';
const footCache = new Map();

export function isModelPhoto(img) {
  return img.naturalWidth > 0 && img.naturalHeight / img.naturalWidth >= MODEL_RATIO;
}

function measureFoot(img) {
  const key = img.currentSrc || img.src;
  if (footCache.has(key)) return footCache.get(key);
  let foot = 0;
  try {
    const w = 48;
    const h = Math.max(1, Math.round((img.naturalHeight / img.naturalWidth) * w));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    let last = -1;
    for (let y = h - 1; y >= 0 && last < 0; y--) {
      for (let x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] > 40) {
          last = y;
          break;
        }
      }
    }
    // Sin transparencia (JPG o fondo sólido) la última fila ya tiene píxeles: el desplazamiento queda en 0.
    if (last >= 0) foot = Math.min(Math.max((h - 1 - last) / h, 0), 0.4);
  } catch {
    foot = 0; // Imagen de otro dominio: se deja como está.
  }
  footCache.set(key, foot);
  return foot;
}

export function fitPhoto(img) {
  if (!img.complete || !img.naturalWidth) return;
  const model = isModelPhoto(img);
  img.classList.toggle('is-model', model);
  img.closest(MODEL_HOSTS)?.classList.toggle('is-model', model);
  if (model) img.style.setProperty('--foot', measureFoot(img).toFixed(4));
}

// Las imágenes se insertan después con innerHTML: se escucha su carga en fase de captura.
document.addEventListener('load', (e) => {
  if (e.target instanceof HTMLImageElement && e.target.hasAttribute('data-photo')) fitPhoto(e.target);
}, true);

// Para imágenes que ya estaban en caché antes de que llegara el evento.
export function fitPhotos(root = document) {
  qsa('img[data-photo]', root).forEach(fitPhoto);
}

// Tarjeta del catálogo: al pasar el mouse se muestra la espalda del polo.
export function productCard(p) {
  const soldOut = p.total_stock === 0;
  return `<a class="card" href="/producto.html?id=${p.id}" style="--accent:${esc(p.accent)}">
    <div class="card-stage">
      <div class="card-tags">
        ${p.featured ? `<span class="tag">${esc(STORE.collection)}</span>` : ''}
        ${soldOut ? '<span class="tag tag-muted">Agotado</span>' : ''}
      </div>
      <div class="card-views ${p.image ? '' : 'has-back'}">
        ${productVisual(p, { className: 'card-polo card-front' })}
        ${p.image ? '' : productVisual(p, { view: 'back', className: 'card-polo card-back' })}
      </div>
    </div>
    <div class="card-info">
      <span class="card-cat">${esc(p.category || 'Prenda')}</span>
      <h3>${esc(p.name)}</h3>
      <span class="card-price">${money(p.price)}</span>
    </div>
  </a>`;
}

// ---------- Iconos ----------
const svg = (d, extra = '') =>
  `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
export const icons = {
  bag: svg('<path d="M5 8h14l-1.2 12H6.2z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>'),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  minus: svg('<path d="M5 12h14"/>'),
  trash: svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  edit: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13 7 4 4"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  arrow: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  logout: svg('<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>'),
  truck: svg('<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>'),
  refresh: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>'),
  card: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/>'),
  menu: svg('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  grid: svg('<rect x="4" y="4" width="7" height="7"/><rect x="13" y="4" width="7" height="7"/><rect x="4" y="13" width="7" height="7"/><rect x="13" y="13" width="7" height="7"/>'),
  shirt: svg('<path d="M8 3 3 6l2 5 3-1v11h8V10l3 1 2-5-5-3a4 4 0 0 1-8 0z"/>'),
  box: svg('<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>'),
  tag: svg('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>'),
  users: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 15c2 .6 3.2 2.2 3.8 5"/>'),
  store: svg('<path d="M4 9h16l-1-5H5zM5 9v11h14V9M10 20v-6h4v6"/>'),
  star: svg('<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'),
  printer: svg('<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>'),
  receipt: svg('<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1z"/><path d="M8 7h8M8 11h8M8 15h4"/>'),
};

export const logoMark = () =>
  `<svg class="logo-mark" viewBox="0 0 32 24" width="30" height="22" aria-hidden="true"><path d="M2 22 13 4l6 9 4-6 7 15z" fill="currentColor"/></svg>`;

// ---------- Cabecera y pie ----------
export async function mountChrome({ overlay = false } = {}) {
  const header = qs('[data-header]');
  const footer = qs('[data-footer]');
  const user = await getMe();

  if (header) {
    header.className = `site-header${overlay ? ' is-overlay' : ''}`;
    header.innerHTML = `
      <a class="brand" href="/" aria-label="${esc(STORE.name)}, inicio">${logoMark()}<span>${esc(STORE.name)}</span></a>
      <nav class="main-nav" aria-label="Principal">
        <a href="/tienda.html">Tienda</a>
        ${user?.role === 'admin' ? '<a href="/admin.html">Panel admin</a>' : ''}
      </nav>
      <div class="header-actions">
        <a class="btn-ghost btn-sm hide-sm" href="/tienda.html">Ver la colección</a>
        <a class="icon-btn" href="/carrito.html" aria-label="Carrito">${icons.bag}<span class="badge" data-cart-count hidden></span></a>
        ${user
          ? `<a class="icon-btn" href="${user.role === 'admin' ? '/admin.html' : '/cuenta.html'}" aria-label="Mi cuenta" title="${esc(user.name)}">${icons.user}</a>`
          : '<a class="header-link" href="/login.html">Ingresar</a>'}
      </div>`;
    const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  if (footer) {
    footer.className = 'site-footer';
    footer.innerHTML = `
      <div class="footer-brand">${logoMark()}<strong>${esc(STORE.name)}</strong><span>${esc(STORE.tagline)}</span></div>
      <nav class="footer-links" aria-label="Pie de página">
        <a href="/tienda.html">Tienda</a>
        <a href="/cuenta.html">Mis pedidos</a>
        <a href="/login.html">Ingresar</a>
      </nav>
      <small>© ${new Date().getFullYear()} ${esc(STORE.name)} · Términos y condiciones · Privacidad · Libro de reclamaciones</small>`;
  }
  updateCartBadge();
  mountWhatsapp();
  return user;
}

// ---------- Efectos ----------
export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+=/<>';
export function scramble(el, duration = 900) {
  const final = el.dataset.text ?? el.textContent;
  el.dataset.text = final;
  if (reducedMotion()) {
    el.textContent = final;
    return;
  }
  const start = performance.now();
  const tick = (now) => {
    const progress = Math.min((now - start) / duration, 1);
    const fixed = Math.floor(final.length * progress);
    let out = final.slice(0, fixed);
    for (let i = fixed; i < final.length; i++) {
      out += final[i] === ' ' ? ' ' : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
    }
    el.textContent = out;
    if (progress < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// Añade .in-view a los elementos [data-reveal] cuando aparecen en pantalla.
export function observeReveal(root = document) {
  const items = qsa('[data-reveal]', root);
  if (!('IntersectionObserver' in window)) {
    items.forEach((el) => el.classList.add('in-view'));
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('in-view');
        qsa('[data-scramble]', entry.target).forEach((el) => scramble(el));
        io.unobserve(entry.target);
      }
    },
    { threshold: 0.25 },
  );
  items.forEach((el) => io.observe(el));
}

// ---------- WhatsApp ----------
const WHATSAPP_SVG = '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path fill="currentColor" d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2Zm0 18.15c-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24 4.54 0 8.24 3.7 8.24 8.24 0 4.55-3.7 8.24-8.24 8.24Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.12-.17.25-.64.81-.78.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.12-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.11-.22-.17-.47-.29Z"/></svg>';
export const whatsappIcon = () => WHATSAPP_SVG;

// Botón flotante en todas las páginas de la tienda (el panel de administración no lo muestra).
function mountWhatsapp() {
  if (qs('.wa-float')) return;
  const a = document.createElement('a');
  a.className = 'wa-float';
  a.href = whatsappLink(`Hola ${STORE.name}, quisiera hacer una consulta.`);
  a.target = '_blank';
  a.rel = 'noopener';
  a.setAttribute('aria-label', `Escríbenos por WhatsApp al ${STORE.whatsappDisplay}`);
  a.title = `WhatsApp ${STORE.whatsappDisplay}`;
  a.innerHTML = `${WHATSAPP_SVG}<span>Escríbenos</span>`;
  document.body.append(a);
}

// Mensaje de un pedido para enviarlo por WhatsApp.
export function orderWhatsappText(o) {
  const lines = o.items.map((it) =>
    `• ${it.product_name} (talla ${it.size}${it.custom_text ? `, estampado "${it.custom_text}"` : ''}) x${it.quantity} — ${money(it.unit_price * it.quantity)}`);
  return [
    `Hola ${STORE.name}, acabo de hacer el pedido #${o.id}:`,
    '',
    ...lines,
    '',
    `Subtotal: ${money(o.subtotal)}`,
    `Envío: ${o.shipping ? money(o.shipping) : 'gratis'}`,
    `Total: ${money(o.total)}`,
    '',
    `Entrega: ${o.ship_name}, ${o.ship_address}, ${o.ship_city}`,
    `Celular: ${o.ship_phone}`,
    `Pago: ${PAYMENT[o.payment_method] || o.payment_method}`,
    '',
    'Por favor, confírmenme el pedido.',
  ].join('\n');
}
