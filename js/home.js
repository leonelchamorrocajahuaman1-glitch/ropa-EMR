import {
  api, esc, fitPhotos, icons, isLight, isModelPhoto, money, mountChrome, observeReveal, productCard, productVisual, qs, reducedMotion,
} from './core.js';

const chrome = mountChrome({ overlay: true });
const products = await api('/products').catch(() => []);
await chrome;

// ---------- Escenario con los tres polos destacados ----------
const featured = products.filter((p) => p.featured);
const trio = (featured.length >= 3 ? featured : products).slice(0, 3);
const ordered = trio.length === 3 ? [trio[1], trio[0], trio[2]] : trio;

const stageItem = (p, center) => `
  <a class="stage-item ${center ? 'is-center' : 'is-side'}" href="/producto.html?id=${p.id}" aria-label="${esc(p.name)}">
    <div class="${center ? 'float' : ''}">${productVisual(p)}</div>
    <div class="stage-reflection" aria-hidden="true">${productVisual(p, { flat: true })}</div>
  </a>`;

qs('[data-stage]').innerHTML = ordered.map((p, i) => stageItem(p, ordered.length === 1 || i === 1)).join('');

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
// Cada foto vertical de un producto se usa como modelo del look. Las demás piezas se eligen
// del resto del catálogo, priorizando otras categorías para que el conjunto se complete.
const loadImage = (src) => new Promise((resolve) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => resolve(null);
  img.src = src;
});

async function renderLooks() {
  const withPhoto = products.filter((p) => p.image && p.total_stock !== 0).slice(0, 12);
  if (!withPhoto.length) return;
  const checked = await Promise.all(withPhoto.map(async (p) => ({ p, img: await loadImage(p.image) })));
  const models = checked.filter(({ img }) => img && isModelPhoto(img)).map(({ p }) => p).slice(0, 4);
  if (!models.length) return;

  const looks = models.map((model, n) => {
    // Rotar la lista según el número de look para que cada outfit muestre piezas distintas.
    const others = products.filter((p) => p.id !== model.id && p.total_stock !== 0);
    const shift = others.length ? n % others.length : 0;
    const pool = others.slice(shift).concat(others.slice(0, shift));
    const pieces = [model];
    const usedCats = new Set([model.category_id]);
    for (const p of pool) {
      if (pieces.length >= 3) break;
      if (usedCats.has(p.category_id)) continue;
      usedCats.add(p.category_id);
      pieces.push(p);
    }
    for (const p of pool) {
      if (pieces.length >= 3) break;
      if (!pieces.includes(p)) pieces.push(p);
    }
    return { model, pieces };
  });

  const pieceRow = (p, i) => `
    <li>
      <a class="look-piece" href="/producto.html?id=${p.id}">
        <span class="look-thumb">${productVisual(p, { flat: true })}<span class="look-num">${i + 1}</span></span>
        <span class="look-piece-info">
          <span class="card-cat">${esc(p.category || 'Prenda')}</span>
          <strong>${esc(p.name)}</strong>
          <span class="look-price">${money(p.price)}</span>
        </span>
      </a>
    </li>`;

  qs('[data-looks-grid]').innerHTML = looks.map(({ model, pieces }, n) => {
    const total = pieces.reduce((sum, p) => sum + Number(p.price || 0), 0);
    const number = String(n + 1).padStart(2, '0');
    return `
    <article class="look"${/^#[0-9a-f]{6}$/i.test(model.accent || '') ? ` style="--accent:${model.accent}"` : ''}>
      <a class="look-figure" href="/producto.html?id=${model.id}" aria-label="Look ${number}: ${esc(model.name)}">
        <span class="look-label">Look ${number}</span>
        ${productVisual(model, { className: 'look-model' })}
      </a>
      <div class="look-body">
        <div class="look-head"><h3>${esc(model.name)}</h3><span>${pieces.length} ${pieces.length === 1 ? 'pieza' : 'piezas'}</span></div>
        <ul class="clean look-pieces">${pieces.map(pieceRow).join('')}</ul>
        ${pieces.length > 1 ? `<div class="look-total"><span>Look completo</span><strong>${money(total)}</strong></div>` : ''}
      </div>
    </article>`;
  }).join('');
  qs('[data-looks]').hidden = false;
  fitPhotos(qs('[data-looks]'));
}

await renderLooks();
fitPhotos();
observeReveal();
