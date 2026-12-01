// =============================================================================
// BRANDANY — servidor de demostración que corre en el navegador.
//
// Responde las mismas rutas que la API real (/api/...) para poder publicar la
// tienda completa sin servidor: catálogo, cuentas, carrito, pedidos, clientes,
// boletas y panel de administración. Todo se guarda en el navegador de cada
// visitante (localStorage), así que cada persona ve su propia copia de la demo.
//
// Solo se usa en la versión de demostración (tools/build-demo.mjs). La tienda
// real sigue usando su servidor.
// =============================================================================

const DB_KEY = 'brandany_demo_db_v2';
const SESSION_KEY = 'brandany_demo_session_v1';

const SIZES = ['S', 'M', 'L', 'XL'];
const CONFIG = {
  sizes: SIZES,
  customMaxLength: 12,
  customFee: 1000,
  freeShippingFrom: 15000,
  shippingCost: 1000,
  maxQtyPerLine: 10,
  demoAccounts: true,
};
const STATUSES = ['pendiente', 'pagado', 'enviado', 'entregado', 'cancelado'];
const PAYMENTS = ['yape', 'transferencia', 'contraentrega'];

// ---------- utilidades ----------
const clone = (v) => JSON.parse(JSON.stringify(v));
const pad = (n, w = 2) => String(n).padStart(w, '0');
const sqlDate = (d = new Date()) =>
  `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
const localDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseSql = (s) => new Date(`${String(s).replace(' ', 'T')}Z`);
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const money = (cents) => `S/ ${(Number(cents || 0) / 100).toFixed(2)}`;

function fail(status, message) {
  const err = new Error(message);
  err.status = status;
  throw err;
}

async function hash(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`brandany:${text}`));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ---------- almacenamiento ----------
let memory = null; // si el navegador bloquea localStorage, la demo vive solo en esta pestaña

function readStore(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeStore(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

async function load() {
  if (memory) return memory;
  const raw = readStore(DB_KEY);
  if (raw) {
    try {
      memory = JSON.parse(raw);
      return memory;
    } catch {
      // datos dañados: se vuelve a crear la demo
    }
  }
  memory = await seed();
  save();
  return memory;
}

function save() {
  if (!writeStore(DB_KEY, JSON.stringify(memory))) {
    // Sin espacio (por ejemplo, muchas fotos): se mantiene en memoria.
    console.warn('BRANDANY demo: no se pudo guardar en el navegador; los cambios duran hasta cerrar la pestaña.');
  }
}

const nextId = (db, key) => {
  db.seq[key] = (db.seq[key] || 0) + 1;
  return db.seq[key];
};

// ---------- datos de ejemplo ----------
async function seed() {
  const db = {
    seq: {},
    users: [],
    categories: [],
    products: [],
    orders: [],
    receipts: [],
    settings: {
      print_method: 'central',
      central_jobs_url: '',
      central_site_access_token: '',
      central_submit_token: '',
      central_source_name: 'BRANDANY',
      printer_name: 'POS58 Printer',
      printer_paper_width: '58mm',
      printer_auto_cut: '1',
      printer_auto_print: 'on_paid',
      store_business_name: 'BRANDANY Streetwear',
      store_ruc: '',
      store_address: 'Huancayo, Perú',
      store_phone: '',
      receipt_series: 'B001',
    },
  };

  const now = new Date();
  const daysAgo = (n, h = 15) => {
    const d = new Date(now);
    d.setDate(d.getDate() - n);
    d.setHours(h, 20, 0, 0);
    return sqlDate(d);
  };

  const addUser = async (name, email, password, role, phone, created, passwordHash = null) => {
    const u = { id: nextId(db, 'users'), name, email, phone, role, active: 1, password: passwordHash || (await hash(password)), created_at: created };
    db.users.push(u);
    return u;
  };
  // Administrador de la tienda. La contraseña se guarda solo como hash (SHA-256), nunca en texto.
  await addUser('Administrador BRANDANY', 'emersoncristobalcristobal@gmail.com', null, 'admin', '', daysAgo(30),
    '066aa0818c7c67e4355cd3daa087a83abcdde02dc2d96e72e05d0c9f1fa6c1aa');
  const cliente = await addUser('Cliente Demo', 'cliente@brandany.pe', 'cliente123', 'customer', '987 654 321', daysAgo(20));
  const maria = await addUser('María Demo', 'maria.demo@brandany.pe', 'demo12345', 'customer', '912 345 678', daysAgo(12));

  for (const name of ['Polos', 'Busos', 'Poleras', 'Casacas']) db.categories.push({ id: nextId(db, 'categories'), name });

  const P = [
    ['Polo Lima Noche', 1, '#141416', '#00e676', 'lineas', 'logo', true, 5990, { S: 4, M: 6, L: 5, XL: 2 }],
    ['Polo Franja Roja', 1, '#f2f2f2', '#ff2a2a', 'franja', 'ninguno', true, 6490, { S: 3, M: 8, L: 6, XL: 4 }],
    ['Polo Pacífico', 1, '#1b2a44', '#5aa9ff', 'liso', 'ola', true, 6990, { S: 5, M: 5, L: 3, XL: 0 }],
    ['Polo Atardecer', 1, '#0d0d0f', '#ff7a00', 'liso', 'atardecer', false, 6990, { S: 2, M: 7, L: 6, XL: 3 }],
    ['Polo Lima 26', 1, '#e9e4da', '#00b368', 'liso', 'lima26', false, 5990, { S: 6, M: 6, L: 6, XL: 6 }],
    ['Polo Blanco Clásico', 1, '#fafafa', '#141416', 'liso', 'logo', false, 4990, { S: 10, M: 12, L: 9, XL: 5 }],
    ['Buso Street Negro', 2, '#18181a', '#ffffff', 'lineas', 'ninguno', false, 8990, { S: 4, M: 5, L: 4, XL: 2 }],
    ['Polera Verde Neón', 3, '#0f2a1c', '#00e676', 'franja', 'logo', false, 9990, { S: 3, M: 4, L: 2, XL: 1 }],
  ];
  for (const [name, category_id, color, accent, design, print, featured, price, stock] of P) {
    db.products.push({
      id: nextId(db, 'products'), name, category_id, color, accent, design, print, featured, active: true, price, stock,
      image: null, created_at: daysAgo(25),
      description: 'Algodón peinado 100 %, corte urbano y estampado resistente al lavado. Producto de ejemplo de la demo.',
    });
  }

  // Pedidos de ejemplo para que el panel muestre ventas, estados y boletas.
  const ship = (u, city, address) => ({ name: u.name, phone: u.phone, city, address });
  const demoOrders = [
    [cliente, 6, [[1, 'M', 1, ''], [5, 'L', 1, '']], 'yape', 'entregado', ship(cliente, 'Huancayo', 'Jr. Real 245')],
    [maria, 5, [[2, 'S', 2, 'MARIA']], 'transferencia', 'enviado', ship(maria, 'Lima', 'Av. Arequipa 1450, Lince')],
    [cliente, 3, [[7, 'L', 1, '']], 'contraentrega', 'pagado', ship(cliente, 'Huancayo', 'Jr. Real 245')],
    [maria, 2, [[3, 'M', 1, ''], [6, 'M', 2, '']], 'yape', 'pagado', ship(maria, 'Lima', 'Av. Arequipa 1450, Lince')],
    [cliente, 1, [[8, 'M', 1, 'LEO']], 'yape', 'pendiente', ship(cliente, 'Huancayo', 'Jr. Real 245')],
    [maria, 0, [[4, 'XL', 1, '']], 'transferencia', 'cancelado', ship(maria, 'Lima', 'Av. Arequipa 1450, Lince')],
  ];
  for (const [user, ago, lines, payment, status, shipping] of demoOrders) {
    const order = buildOrder(db, user, lines.map(([product_id, size, quantity, custom_text]) => ({ product_id, size, quantity, custom_text })), shipping, payment, '', daysAgo(ago, 11 + ago));
    order.status = status;
    if (status !== 'cancelado') takeStock(db, order, -1);
    db.orders.push(order);
    if (status === 'pagado' || status === 'enviado' || status === 'entregado') {
      const r = createReceipt(db, order, order.created_at);
      if (status !== 'pagado') Object.assign(r, { print_status: 'impresa', printed_at: order.created_at, printer_name: 'POS58 Printer' });
    }
  }
  return db;
}

// ---------- reglas de negocio ----------
const categoryName = (db, id) => db.categories.find((c) => c.id === id)?.name || null;
const totalStock = (p) => SIZES.reduce((n, s) => n + (Number(p.stock?.[s]) || 0), 0);

function productOut(db, p) {
  return { ...clone(p), category: categoryName(db, p.category_id), total_stock: totalStock(p) };
}

function unitPrice(product, customText) {
  return product.price + (customText ? CONFIG.customFee : 0);
}

function buildOrder(db, user, items, shipping, payment_method, notes, created_at = sqlDate()) {
  const lines = items.map((it) => {
    const p = db.products.find((x) => x.id === Number(it.product_id));
    const custom = String(it.custom_text || '').trim().toUpperCase();
    return {
      product_id: p.id, product_name: p.name, size: it.size, quantity: Number(it.quantity), custom_text: custom,
      unit_price: unitPrice(p, custom), color: p.color, accent: p.accent, design: p.design, print: p.print, image: p.image,
    };
  });
  const subtotal = lines.reduce((n, l) => n + l.unit_price * l.quantity, 0);
  const shippingCost = subtotal >= CONFIG.freeShippingFrom ? 0 : CONFIG.shippingCost;
  return {
    id: nextId(db, 'orders'), user_id: user.id, status: 'pendiente', items: lines,
    ship_name: shipping.name, ship_phone: shipping.phone, ship_city: shipping.city, ship_address: shipping.address,
    payment_method, notes: notes || '', subtotal, shipping: shippingCost, total: subtotal + shippingCost, created_at,
  };
}

// sign = -1 descuenta, +1 devuelve
function takeStock(db, order, sign) {
  for (const l of order.items) {
    const p = db.products.find((x) => x.id === l.product_id);
    if (p) p.stock[l.size] = Math.max(0, (Number(p.stock[l.size]) || 0) + sign * l.quantity);
  }
}

function orderOut(db, o) {
  const u = db.users.find((x) => x.id === o.user_id);
  const r = db.receipts.find((x) => x.order_id === o.id);
  return {
    ...clone(o),
    customer_name: u?.name || o.ship_name,
    customer_email: u?.email || '',
    units: o.items.reduce((n, l) => n + l.quantity, 0),
    receipt: r ? receiptSummary(db, r) : null,
  };
}

function createReceipt(db, order, issue_date = sqlDate()) {
  const existing = db.receipts.find((r) => r.order_id === order.id);
  if (existing) return existing;
  const id = nextId(db, 'receipts');
  const series = db.settings.receipt_series || 'B001';
  const r = {
    id, order_id: order.id, receipt_number: `${series}-${pad(id, 8)}`, issue_date,
    total: order.total, print_status: 'pendiente', printed_at: null, printer_name: null, last_error: null,
  };
  db.receipts.push(r);
  return r;
}

function receiptSummary(db, r) {
  const o = db.orders.find((x) => x.id === r.order_id);
  const u = o && db.users.find((x) => x.id === o.user_id);
  return { ...clone(r), customer_name: u?.name || o?.ship_name || '', customer_phone: o?.ship_phone || '' };
}

function receiptHtml(db, r) {
  const o = db.orders.find((x) => x.id === r.order_id);
  const u = db.users.find((x) => x.id === o.user_id);
  const s = db.settings;
  const width = s.printer_paper_width === '80mm' ? 'thermal-80' : 'thermal-58';
  const rows = o.items.map((l) => `<tr>
      <td class="tr-col-qty">${l.quantity}</td>
      <td>${esc(l.product_name)} (${esc(l.size)})${l.custom_text ? `<br><small>Estampado: ${esc(l.custom_text)}</small>` : ''}</td>
      <td class="tr-col-price">${money(l.unit_price * l.quantity)}</td>
    </tr>`).join('');
  const issued = parseSql(r.issue_date).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' });
  return `<div class="thermal-receipt ${width}" data-receipt-print>
    <div class="tr-header">
      <div class="tr-brand">${esc(s.store_business_name || 'BRANDANY')}</div>
      ${s.store_ruc ? `<div class="tr-sub">RUC ${esc(s.store_ruc)}</div>` : ''}
      ${s.store_address ? `<div class="tr-sub">${esc(s.store_address)}</div>` : ''}
      ${s.store_phone ? `<div class="tr-sub">Tel. ${esc(s.store_phone)}</div>` : ''}
    </div>
    <div class="tr-divider">--------------------------------</div>
    <div class="tr-title">BOLETA DE VENTA</div>
    <div class="tr-num">${esc(r.receipt_number)}</div>
    <div class="tr-divider">--------------------------------</div>
    <div class="tr-info">
      <div><strong>Fecha:</strong> ${esc(issued)}</div>
      <div><strong>Pedido:</strong> #${o.id}</div>
      <div><strong>Cliente:</strong> ${esc(u?.name || o.ship_name)}</div>
      <div><strong>Cel.:</strong> ${esc(o.ship_phone)}</div>
    </div>
    <table class="tr-table">
      <thead><tr><th class="tr-col-qty">Cant</th><th>Descripción</th><th class="tr-col-price">Importe</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="tr-totals">
      <div class="tr-row"><span>Subtotal</span><span>${money(o.subtotal)}</span></div>
      <div class="tr-row"><span>Envío</span><span>${o.shipping ? money(o.shipping) : 'Gratis'}</span></div>
      <div class="tr-row tr-total"><span>TOTAL</span><span>${money(o.total)}</span></div>
    </div>
    <div class="tr-footer">
      <p>¡Gracias por tu compra!</p>
      <span>Documento de demostración, sin valor tributario.</span>
    </div>
  </div>`;
}

// ---------- sesión ----------
function currentUser(db) {
  const id = Number(readStore(SESSION_KEY) || sessionMemory);
  const u = db.users.find((x) => x.id === id);
  return u && u.active ? u : null;
}
let sessionMemory = '';
function setSession(id) {
  sessionMemory = id ? String(id) : '';
  writeStore(SESSION_KEY, id ? String(id) : null);
}
const userOut = (u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role });

function requireUser(db) {
  const u = currentUser(db);
  if (!u) fail(401, 'Inicia sesión para continuar.');
  return u;
}
function requireAdmin(db) {
  const u = requireUser(db);
  if (u.role !== 'admin') fail(403, 'Necesitas una cuenta de administrador.');
  return u;
}

// ---------- fotos ----------
async function photoToDataUrl(file) {
  if (!(file instanceof Blob) || !file.size) return null;
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) fail(400, 'La foto debe ser JPG, PNG o WEBP.');
  if (file.size > 8 * 1024 * 1024) fail(400, 'La foto pesa demasiado (máximo 8 MB).');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 900 / bitmap.width, 1600 / bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return canvas.toDataURL('image/webp', 0.82);
}

// ---------- validación de productos (panel) ----------
async function productFromForm(db, form, current = null) {
  const get = (k) => (form.get(k) ?? '').toString().trim();
  const name = get('name');
  if (name.length < 3) fail(400, 'El nombre debe tener al menos 3 caracteres.');
  const price = Math.round(Number(get('price').replace(',', '.')) * 100);
  if (!Number.isFinite(price) || price < 0) fail(400, 'Escribe un precio válido.');
  const hex = (v, fb) => (/^#[0-9a-f]{6}$/i.test(v) ? v : fb);
  const catId = get('category_id') ? Number(get('category_id')) : null;
  const stock = {};
  for (const s of SIZES) {
    const n = Math.floor(Number(get(`stock_${s}`) || 0));
    if (!Number.isFinite(n) || n < 0) fail(400, `Revisa el stock de la talla ${s}.`);
    stock[s] = n;
  }
  let image = current?.image ?? null;
  if (form.get('remove_image')) image = null;
  const file = form.get('image');
  if (file instanceof Blob && file.size) image = await photoToDataUrl(file);
  return {
    name, description: get('description').slice(0, 800), price,
    category_id: db.categories.some((c) => c.id === catId) ? catId : null,
    color: hex(get('color'), '#18181a'), accent: hex(get('accent'), '#ff2a2a'),
    design: ['liso', 'franja', 'lineas'].includes(get('design')) ? get('design') : 'liso',
    print: get('print') || 'ninguno', stock, image,
    active: Boolean(form.get('active')), featured: Boolean(form.get('featured')),
  };
}

// ---------- rutas ----------
const routes = [];
const route = (method, pattern, handler) => {
  const keys = [];
  const re = new RegExp(`^${pattern.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)'))}$`);
  routes.push({ method, re, keys, handler });
};

route('GET', '/config', () => CONFIG);

// Cuentas
route('GET', '/auth/me', ({ db }) => ({ user: currentUser(db) ? userOut(currentUser(db)) : null }));
route('POST', '/auth/login', async ({ db, body }) => {
  const email = String(body.email || '').trim().toLowerCase();
  const u = db.users.find((x) => x.email === email);
  if (!u || u.password !== (await hash(String(body.password || '')))) fail(401, 'Correo o contraseña incorrectos.');
  if (!u.active) fail(403, 'Tu cuenta está bloqueada. Escríbenos para ayudarte.');
  setSession(u.id);
  return { user: userOut(u) };
});
route('POST', '/auth/register', async ({ db, body }) => {
  const name = String(body.name || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (name.length < 2) fail(400, 'Escribe tu nombre.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail(400, 'Escribe un correo válido.');
  if (password.length < 6) fail(400, 'La contraseña debe tener al menos 6 caracteres.');
  if (db.users.some((x) => x.email === email)) fail(409, 'Ya existe una cuenta con ese correo.');
  const u = { id: nextId(db, 'users'), name, email, phone: String(body.phone || '').trim(), role: 'customer', active: 1, password: await hash(password), created_at: sqlDate() };
  db.users.push(u);
  setSession(u.id);
  return { user: userOut(u) };
});
route('POST', '/auth/logout', () => {
  setSession(null);
  return { ok: true };
});
route('PUT', '/auth/me', async ({ db, body }) => {
  const u = requireUser(db);
  const name = String(body.name || '').trim();
  if (name.length < 2) fail(400, 'Escribe tu nombre.');
  if (body.new_password) {
    if (u.password !== (await hash(String(body.current_password || '')))) fail(400, 'La contraseña actual no es correcta.');
    if (String(body.new_password).length < 6) fail(400, 'La nueva contraseña debe tener al menos 6 caracteres.');
    u.password = await hash(String(body.new_password));
  }
  u.name = name;
  u.phone = String(body.phone || '').trim().slice(0, 20);
  return { user: userOut(u) };
});

// Catálogo público
route('GET', '/categories', ({ db }) =>
  db.categories.map((c) => ({ ...c, count: db.products.filter((p) => p.active && p.category_id === c.id).length })));

route('GET', '/products', ({ db, query }) => {
  let list = db.products.filter((p) => p.active);
  if (query.get('ids')) {
    const ids = query.get('ids').split(',').map(Number);
    list = db.products.filter((p) => ids.includes(p.id)); // el carrito necesita ver también los ocultos
  }
  if (query.get('category')) list = list.filter((p) => String(p.category_id) === query.get('category'));
  if (query.get('featured')) list = list.filter((p) => p.featured);
  if (query.get('exclude')) list = list.filter((p) => String(p.id) !== query.get('exclude'));
  if (query.get('q')) {
    const q = query.get('q').toLowerCase();
    list = list.filter((p) => `${p.name} ${categoryName(db, p.category_id) || ''}`.toLowerCase().includes(q));
  }
  const sort = query.get('sort');
  list = [...list].sort((a, b) =>
    sort === 'nuevo' ? b.id - a.id
      : sort === 'precio-asc' ? a.price - b.price
        : sort === 'precio-desc' ? b.price - a.price
          : Number(b.featured) - Number(a.featured) || a.id - b.id);
  if (query.get('limit')) list = list.slice(0, Number(query.get('limit')));
  return list.map((p) => productOut(db, p));
});

route('GET', '/products/:id', ({ db, params }) => {
  const p = db.products.find((x) => x.id === Number(params.id) && x.active);
  if (!p) fail(404, 'Prenda no encontrada.');
  return productOut(db, p);
});

// Pedidos del cliente
route('POST', '/orders', ({ db, body }) => {
  const u = requireUser(db);
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length) fail(400, 'Tu carrito está vacío.');
  const need = {};
  for (const it of items) {
    const p = db.products.find((x) => x.id === Number(it.product_id) && x.active);
    if (!p) fail(409, 'Una de las prendas ya no está disponible. Revisa tu carrito.');
    if (!SIZES.includes(it.size)) fail(400, 'Elige una talla válida.');
    const qty = Number(it.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > CONFIG.maxQtyPerLine) fail(400, `Puedes llevar de 1 a ${CONFIG.maxQtyPerLine} unidades por prenda.`);
    const custom = String(it.custom_text || '').trim();
    if (custom && (p.image || custom.length > CONFIG.customMaxLength)) fail(400, `El texto a estampar admite hasta ${CONFIG.customMaxLength} caracteres.`);
    const key = `${p.id}:${it.size}`;
    need[key] = (need[key] || 0) + qty;
    if (need[key] > (Number(p.stock[it.size]) || 0)) fail(409, `Solo quedan ${p.stock[it.size] || 0} unidades de ${p.name} en talla ${it.size}.`);
  }
  const s = body.shipping || {};
  for (const [k, label] of [['name', 'quién recibe'], ['phone', 'celular'], ['city', 'ciudad'], ['address', 'dirección']]) {
    if (!String(s[k] || '').trim()) fail(400, `Completa el campo "${label}".`);
  }
  const payment = PAYMENTS.includes(body.payment_method) ? body.payment_method : 'yape';
  const clean = (v, n) => String(v || '').trim().slice(0, n);
  const order = buildOrder(db, u, items, { name: clean(s.name, 80), phone: clean(s.phone, 20), city: clean(s.city, 60), address: clean(s.address, 160) }, payment, clean(body.notes, 300));
  takeStock(db, order, -1);
  db.orders.push(order);
  if (db.settings.printer_auto_print === 'on_order') createReceipt(db, order);
  return orderOut(db, order);
});

route('GET', '/orders', ({ db }) => {
  const u = requireUser(db);
  return db.orders.filter((o) => o.user_id === u.id).sort((a, b) => b.id - a.id).map((o) => orderOut(db, o));
});

route('POST', '/orders/:id/cancel', ({ db, params }) => {
  const u = requireUser(db);
  const o = db.orders.find((x) => x.id === Number(params.id) && x.user_id === u.id);
  if (!o) fail(404, 'Pedido no encontrado.');
  if (o.status !== 'pendiente') fail(409, 'Solo puedes cancelar pedidos pendientes.');
  o.status = 'cancelado';
  takeStock(db, o, +1);
  return orderOut(db, o);
});

route('GET', '/orders/:id/receipt', ({ db, params }) => {
  const u = requireUser(db);
  const o = db.orders.find((x) => x.id === Number(params.id) && (x.user_id === u.id || u.role === 'admin'));
  const r = o && db.receipts.find((x) => x.order_id === o.id);
  if (!r) fail(404, 'Este pedido aún no tiene boleta.');
  return { ...receiptSummary(db, r), preview_html: receiptHtml(db, r) };
});

// ---------- panel de administración ----------
route('GET', '/admin/stats', ({ db }) => {
  requireAdmin(db);
  const valid = db.orders.filter((o) => o.status !== 'cancelado');
  const revenue = valid.reduce((n, o) => n + o.total, 0);
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, db.orders.filter((o) => o.status === s).length]));
  const today = new Date();
  const salesByDay = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const day = localDay(d);
    const list = valid.filter((o) => localDay(parseSql(o.created_at)) === day);
    salesByDay.push({ day, total: list.reduce((n, o) => n + o.total, 0), orders: list.length });
  }
  const top = {};
  for (const o of valid) {
    for (const l of o.items) {
      const t = (top[l.product_id] ||= { id: l.product_id, name: l.product_name, units: 0, revenue: 0, color: l.color, accent: l.accent, design: l.design, print: l.print, image: l.image });
      t.units += l.quantity;
      t.revenue += l.unit_price * l.quantity;
    }
  }
  const lowStock = [];
  for (const p of db.products.filter((x) => x.active)) {
    for (const s of SIZES) if ((Number(p.stock[s]) || 0) <= 3) lowStock.push({ id: p.id, name: p.name, size: s, stock: Number(p.stock[s]) || 0 });
  }
  lowStock.sort((a, b) => a.stock - b.stock);
  return {
    revenue,
    orders: db.orders.length,
    averageTicket: valid.length ? Math.round(revenue / valid.length) : 0,
    byStatus,
    customers: db.users.filter((u) => u.role === 'customer').length,
    products: db.products.filter((p) => p.active).length,
    salesByDay,
    topProducts: Object.values(top).sort((a, b) => b.units - a.units).slice(0, 5),
    recentOrders: [...db.orders].sort((a, b) => b.id - a.id).slice(0, 6).map((o) => orderOut(db, o)),
    lowStock: lowStock.slice(0, 8),
  };
});

route('GET', '/admin/products', ({ db }) => {
  requireAdmin(db);
  return [...db.products].sort((a, b) => b.id - a.id).map((p) => productOut(db, p));
});
route('POST', '/admin/products', async ({ db, form }) => {
  requireAdmin(db);
  const data = await productFromForm(db, form);
  const p = { id: nextId(db, 'products'), ...data, created_at: sqlDate() };
  db.products.push(p);
  return productOut(db, p);
});
route('PUT', '/admin/products/:id', async ({ db, params, form }) => {
  requireAdmin(db);
  const p = db.products.find((x) => x.id === Number(params.id));
  if (!p) fail(404, 'Producto no encontrado.');
  Object.assign(p, await productFromForm(db, form, p));
  return productOut(db, p);
});
route('DELETE', '/admin/products/:id', ({ db, params }) => {
  requireAdmin(db);
  db.products = db.products.filter((x) => x.id !== Number(params.id));
  return { ok: true };
});

route('GET', '/admin/categories', ({ db }) => {
  requireAdmin(db);
  return db.categories.map((c) => ({ ...c, count: db.products.filter((p) => p.category_id === c.id).length }));
});
const catName = (body) => {
  const name = String(body.name || '').trim();
  if (name.length < 2 || name.length > 40) fail(400, 'El nombre de la categoría debe tener entre 2 y 40 caracteres.');
  return name;
};
route('POST', '/admin/categories', ({ db, body }) => {
  requireAdmin(db);
  const name = catName(body);
  if (db.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) fail(409, 'Ya existe una categoría con ese nombre.');
  const c = { id: nextId(db, 'categories'), name };
  db.categories.push(c);
  return c;
});
route('PUT', '/admin/categories/:id', ({ db, params, body }) => {
  requireAdmin(db);
  const c = db.categories.find((x) => x.id === Number(params.id));
  if (!c) fail(404, 'Categoría no encontrada.');
  c.name = catName(body);
  return c;
});
route('DELETE', '/admin/categories/:id', ({ db, params }) => {
  requireAdmin(db);
  const id = Number(params.id);
  db.categories = db.categories.filter((c) => c.id !== id);
  db.products.forEach((p) => {
    if (p.category_id === id) p.category_id = null;
  });
  return { ok: true };
});

route('GET', '/admin/orders', ({ db, query }) => {
  requireAdmin(db);
  let list = [...db.orders].sort((a, b) => b.id - a.id);
  if (query.get('status')) list = list.filter((o) => o.status === query.get('status'));
  return list.map((o) => orderOut(db, o));
});
route('GET', '/admin/orders/:id', ({ db, params }) => {
  requireAdmin(db);
  const o = db.orders.find((x) => x.id === Number(params.id));
  if (!o) fail(404, 'Pedido no encontrado.');
  return orderOut(db, o);
});
route('PATCH', '/admin/orders/:id', ({ db, params, body }) => {
  requireAdmin(db);
  const o = db.orders.find((x) => x.id === Number(params.id));
  if (!o) fail(404, 'Pedido no encontrado.');
  if (!STATUSES.includes(body.status)) fail(400, 'Estado no válido.');
  if (o.status === 'cancelado') fail(409, 'Un pedido cancelado no se puede reactivar.');
  if (body.status === 'cancelado') takeStock(db, o, +1);
  o.status = body.status;
  if (body.status === 'pagado' && db.settings.printer_auto_print === 'on_paid') createReceipt(db, o);
  return orderOut(db, o);
});
route('POST', '/admin/orders/:id/receipt', ({ db, params }) => {
  requireAdmin(db);
  const o = db.orders.find((x) => x.id === Number(params.id));
  if (!o) fail(404, 'Pedido no encontrado.');
  if (o.status === 'cancelado') fail(409, 'No se emite boleta de un pedido cancelado.');
  return receiptSummary(db, createReceipt(db, o));
});

route('GET', '/admin/customers', ({ db }) => {
  requireAdmin(db);
  return db.users.filter((u) => u.role === 'customer').map((u) => {
    const mine = db.orders.filter((o) => o.user_id === u.id);
    const valid = mine.filter((o) => o.status !== 'cancelado');
    const last = mine.reduce((m, o) => (!m || o.created_at > m ? o.created_at : m), null);
    return { id: u.id, name: u.name, email: u.email, phone: u.phone, created_at: u.created_at, active: u.active, orders: mine.length, spent: valid.reduce((n, o) => n + o.total, 0), last_order: last };
  });
});
route('PATCH', '/admin/customers/:id', ({ db, params, body }) => {
  requireAdmin(db);
  const u = db.users.find((x) => x.id === Number(params.id) && x.role === 'customer');
  if (!u) fail(404, 'Cliente no encontrado.');
  u.active = body.active ? 1 : 0;
  return { id: u.id, active: u.active };
});

route('GET', '/admin/receipts', ({ db }) => {
  requireAdmin(db);
  return [...db.receipts].sort((a, b) => b.id - a.id).map((r) => receiptSummary(db, r));
});
route('GET', '/admin/receipts/:id', ({ db, params }) => {
  requireAdmin(db);
  const r = db.receipts.find((x) => x.id === Number(params.id));
  if (!r) fail(404, 'Boleta no encontrada.');
  return { ...receiptSummary(db, r), preview_html: receiptHtml(db, r) };
});
const NO_PRINTER = 'En la demo no hay una impresora conectada. En tu tienda real se envía a tu impresora térmica.';
route('POST', '/admin/receipts/:id/print', ({ db, params }) => {
  requireAdmin(db);
  const r = db.receipts.find((x) => x.id === Number(params.id));
  if (!r) fail(404, 'Boleta no encontrada.');
  Object.assign(r, { print_status: 'fallida', last_error: NO_PRINTER });
  return { ok: false, error: NO_PRINTER };
});

route('GET', '/admin/printer', ({ db }) => {
  requireAdmin(db);
  return { settings: clone(db.settings), printers: [] };
});
route('PUT', '/admin/printer', ({ db, body }) => {
  requireAdmin(db);
  for (const k of Object.keys(db.settings)) if (k in body) db.settings[k] = String(body[k] ?? '').slice(0, 200);
  if (!db.settings.store_business_name.trim()) fail(400, 'Escribe el nombre de la empresa o marca.');
  return { ok: true };
});
route('POST', '/admin/printer/test', ({ db }) => {
  requireAdmin(db);
  return { ok: false, error: NO_PRINTER };
});
route('POST', '/admin/printer/test-central', ({ db }) => {
  requireAdmin(db);
  return { ok: false, error: 'La demo no se conecta con la Central de Impresión.' };
});

// ---------- punto de entrada ----------
let queue = Promise.resolve();

export function demoApi(path, { method = 'GET', body, form } = {}) {
  // Las peticiones se atienden una por una para que dos cambios no se pisen.
  const run = queue.then(() => handle(path, method, body, form));
  queue = run.catch(() => {});
  return run;
}

async function handle(path, method, body, form) {
  const db = await load();
  const url = new URL(path, 'https://demo.local');
  for (const r of routes) {
    if (r.method !== method) continue;
    const m = url.pathname.match(r.re);
    if (!m) continue;
    const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
    const result = await r.handler({ db, params, query: url.searchParams, body: body || {}, form: form || new FormData() });
    if (method !== 'GET') save();
    return clone(result);
  }
  fail(404, 'Ruta no encontrada.');
}

// Reinicia la demo a sus datos de ejemplo (botón en el pie de página).
export function resetDemo() {
  memory = null;
  writeStore(DB_KEY, null);
  setSession(null);
}
