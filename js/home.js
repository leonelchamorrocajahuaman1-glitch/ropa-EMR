import {
  api, esc, fitPhotos, icons, isLight, isModelPhoto, money, mountChrome, observeReveal, productCard, productVisual, qs, reducedMotion,
} from './core.js';

const chrome = mountChrome({ overlay: true });
const products = await api('/products').catch(() => []);
await chrome;

// Looks editoriales con modelos de cuerpo completo (fotos sin fondo en /img/looks).
const EDITORIAL = [
  {
    image: '/img/looks/look-1.webp', width: 318, height: 1010, name: 'Negro total',
    pieces: [
      { label: 'Polera con capucha', q: 'polera', match: /poler|capucha|hood|buso|sudadera/i },
      { label: 'Pantalón cargo', q: 'cargo', match: /cargo|pantal/i },
      { label: 'Zapatillas blancas', q: 'zapatilla', match: /zapatill|sneaker/i },
    ],
  },
  {
    image: '/img/looks/look-2.webp', width: 342, height: 1018, name: 'Oversize & denim',
    pieces: [
      { label: 'Polo oversize', q: 'polo', match: /polo|camiseta|t-?shirt/i },
      { label: 'Jean baggy', q: 'jean', match: /jean|denim/i },
      { label: 'Zapatillas blancas', q: 'zapatilla', match: /zapatill|sneaker/i },
    ],
  },
  {
    image: '/img/looks/look-3.webp', width: 322, height: 997, name: 'Varsity',
    pieces: [
      { label: 'Casaca varsity', q: 'casaca', match: /casaca|chaqueta|varsity|jacket/i },
      { label: 'Polo blanco', q: 'polo', match: /polo|camiseta|t-?shirt/i },
      { label: 'Jogger negro', q: 'jogger', match: /jogger|buzo|pantal/i },
    ],
  },
];

// ---------- Escenario de la portada: los tres modelos de los looks ----------
// El del centro va adelante y los de los lados atrás; cada uno lleva a su look en el lookbook.
const stageItem = (look, n, center) => {
  const img = (cls = '') => `<img class="polo polo-img ${cls}" src="${look.image}" width="${look.width}" height="${look.height}"
    alt="" decoding="async" ${center ? 'fetchpriority="high"' : ''} data-photo>`;
  return `
  <a class="stage-item ${center ? 'is-center' : 'is-side'}" href="#look-${n + 1}" aria-label="Ver el look ${esc(look.name)}">
    <div>${img()}</div>
    <div class="stage-reflection" aria-hidden="true">${img()}</div>
  </a>`;
};

// Orden en escena: look 1 a la izquierda, look 2 al centro, look 3 a la derecha.
qs('[data-stage]').innerHTML = EDITORIAL.map((look, n) => stageItem(look, n, n === 1)).join('');
fitPhotos(qs('[data-stage]'));

// Movimiento suave del escenario siguiendo el mouse.
const hero = qs('[data-hero]');
const stage = qs('[data-stage]');
if (!reducedMotion() && window.matchMedia('(pointer: fine)').matches) {
  hero.addEventListener('pointermove', (e) => {
    const x = e.clientX / window.innerWidth - 0.5;
    const y = e.clientY / window.innerHeight - 0.5;
    stage.style.transform = `translate3d(${x * -18}px, ${y * -10}px, 0)`;
  });
  hero.addEventListener('pointerleave', () => {
    stage.style.transform = '';
  });
}

// ---------- Polos de cada capítulo ----------
const featured = products.filter((p) => p.featured);
const drawn = products.filter((p) => !p.image);
const pick = (test, fallback) => drawn.find(test) || fallback;
const material = pick((p) => p.design === 'lineas' && !isLight(p.color), products[0]);
const origen = pick((p) => p !== material && !p.featured && p.design !== 'liso' && !isLight(p.color), products[1] || material);
const edicion = featured[0] || products[0];
const crear = pick((p) => isLight(p.color), products[0]);

const visuals = { material, origen, edicion, crear };
for (const [key, product] of Object.entries(visuals)) {
  const el = qs(`[data-visual="${key}"]`);
  if (!product) continue;
  el.innerHTML = key === 'crear' ? productVisual(product, { text: 'TU NOMBRE', view: 'back' }) : productVisual(product);
}

// ---------- Personalización en vivo ----------
const nameInput = qs('[data-name-input]');
const customLink = qs('[data-custom-link]');
const updateCustom = () => {
  if (!crear) return;
  const name = nameInput.value.trim().toUpperCase();
  qs('[data-visual="crear"]').innerHTML = productVisual(crear, { text: name || 'TU NOMBRE', view: 'back' });
  customLink.href = `/producto.html?id=${crear.id}${name ? `&nombre=${encodeURIComponent(name)}` : ''}`;
};
nameInput.addEventListener('input', updateCustom);
updateCustom();

// ---------- Beneficios y colección ----------
qs('[data-perks]').innerHTML = [
  [icons.truck, 'Envío gratis', 'En compras desde S/ 150 a todo el Perú'],
  [icons.refresh, 'Cambios fáciles', 'Tienes 30 días para cambiar tu talla'],
  [icons.card, 'Paga como quieras', 'Yape, Plin, transferencia o contra entrega'],
  [icons.shirt, 'Streetwear', 'Busos, polos, poleras y jeans urbanos'],
]
  .map(([icon, title, text]) => `<div class="perk">${icon}<div><strong>${title}</strong><span>${text}</span></div></div>`)
  .join('');

qs('[data-grid]').innerHTML = products.length
  ? products.slice(0, 8).map(productCard).join('')
  : '<div class="empty"><h3>Muy pronto</h3><p>Estamos preparando la nueva colección urbana.</p></div>';

// ---------- Lookbook: outfits completos con modelos ----------
// Looks editoriales fijos (fotos en /img/looks) y, además, cada foto vertical de producto subida
// desde el admin. Las piezas de los looks editoriales se enlazan a productos reales del catálogo
// cuando hay uno parecido; si no, llevan a la búsqueda de la tienda.

const loadImage = (src) => new Promise((resolve) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => resolve(null);
  img.src = src;
});

const inStock = products.filter((p) => p.total_stock !== 0);

// Busca un producto para la pieza: primero por nombre, luego por categoría, sin repetir dentro del look.
function findProduct(piece, used) {
  const free = inStock.filter((p) => !used.has(p.id));
  return free.find((p) => piece.match.test(p.name)) || free.find((p) => piece.match.test(p.category || ''));
}

const pieceRow = (piece, i) => {
  const p = piece.product;
  const thumb = p ? productVisual(p, { flat: true }) : icons.shirt;
  return `
    <li>
      <a class="look-piece" href="${p ? `/producto.html?id=${p.id}` : `/tienda.html?q=${encodeURIComponent(piece.q)}`}">
        <span class="look-thumb ${p ? '' : 'is-empty'}">${thumb}<span class="look-num">${i + 1}</span></span>
        <span class="look-piece-info">
          <span class="card-cat">${esc(p ? p.category || 'Prenda' : piece.label)}</span>
          <strong>${esc(p ? p.name : piece.label)}</strong>
          <span class="look-price">${p ? money(p.price) : 'Ver en la tienda'}</span>
        </span>
      </a>
    </li>`;
};

function editorialLooks() {
  return EDITORIAL.map((look) => {
    const used = new Set();
    const pieces = look.pieces.map((piece) => {
      const product = findProduct(piece, used);
      if (product) used.add(product.id);
      return { ...piece, product };
    });
    const figure = `<img class="polo polo-img look-model" src="${look.image}" width="${look.width}" height="${look.height}"
      alt="Modelo con el look ${esc(look.name)}" loading="lazy" decoding="async" data-photo>`;
    return { name: look.name, href: `/tienda.html`, figure, pieces };
  });
}

// Fotos verticales de productos subidas desde el admin.
async function productLooks() {
  const withPhoto = inStock.filter((p) => p.image).slice(0, 12);
  const checked = await Promise.all(withPhoto.map(async (p) => ({ p, img: await loadImage(p.image) })));
  const models = checked.filter(({ img }) => img && isModelPhoto(img)).map(({ p }) => p).slice(0, 3);
  return models.map((model, n) => {
    // Rotar la lista según el número de look para que cada outfit muestre piezas distintas.
    const others = inStock.filter((p) => p.id !== model.id);
    const shift = others.length ? n % others.length : 0;
    const pool = others.slice(shift).concat(others.slice(0, shift));
    const chosen = [model];
    const usedCats = new Set([model.category_id]);
    for (const p of pool) {
      if (chosen.length >= 3) break;
      if (usedCats.has(p.category_id)) continue;
      usedCats.add(p.category_id);
      chosen.push(p);
    }
    for (const p of pool) {
      if (chosen.length >= 3) break;
      if (!chosen.includes(p)) chosen.push(p);
    }
    return {
      name: model.name,
      href: `/producto.html?id=${model.id}`,
      figure: productVisual(model, { className: 'look-model' }),
      pieces: chosen.map((p) => ({ product: p })),
    };
  });
}

async function renderLooks() {
  const looks = [...editorialLooks(), ...(await productLooks())];
  qs('[data-looks-grid]').innerHTML = looks.map((look, n) => {
    const matched = look.pieces.filter((piece) => piece.product);
    const total = matched.reduce((sum, piece) => sum + Number(piece.product.price || 0), 0);
    const number = String(n + 1).padStart(2, '0');
    return `
    <article class="look" id="look-${n + 1}">
      <a class="look-figure" href="${look.href}" aria-label="Look ${number}: ${esc(look.name)}">
        <span class="look-label">Look ${number}</span>
        ${look.figure}
      </a>
      <div class="look-body">
        <div class="look-head"><h3>${esc(look.name)}</h3><span>${look.pieces.length} ${look.pieces.length === 1 ? 'pieza' : 'piezas'}</span></div>
        <ul class="clean look-pieces">${look.pieces.map(pieceRow).join('')}</ul>
        ${matched.length > 1 && matched.length === look.pieces.length
          ? `<div class="look-total"><span>Look completo</span><strong>${money(total)}</strong></div>` : ''}
      </div>
    </article>`;
  }).join('');
  qs('[data-looks]').hidden = false;
  fitPhotos(qs('[data-looks]'));
}

await renderLooks();
fitPhotos();
observeReveal();
