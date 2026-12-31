const grid = document.getElementById('products-grid');
const statusMsg = document.getElementById('status-msg');
const modal = document.getElementById('product-modal');
const form = document.getElementById('product-form');
const saveBtn = document.getElementById('save-btn');

const productsView = document.getElementById('products-view');
const ordersView = document.getElementById('orders-view');
const tabProductsBtn = document.getElementById('tab-products-btn');
const tabOrdersBtn = document.getElementById('tab-orders-btn');
const ordersList = document.getElementById('orders-list');
const ordersStatusMsg = document.getElementById('orders-status-msg');
const ordersBadge = document.getElementById('orders-badge');

let allProducts = [];
let allOrders = [];
let currentFilter = 'All';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseJSONArray(raw) {
  if (Array.isArray(raw)) return raw;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function normalizeOrigin(raw) {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'india' || val === 'indian') return 'India';
  if (val === 'china' || val === 'chinese') return 'China';
  if (val === 'turkey' || val === 'turkish') return 'Turkey';
  if (val === 'italy' || val === 'italian') return 'Italy';
  return 'Turkey';
}

function isTruthyFlag(val) {
  return val === true || val === 1 || val === '1' || val === 'true';
}

function getDiscountInfo(p) {
  const orig = Number(p.price || 0);
  const sale = Number(p.sale_price || 0);
  const pct = Number(p.discount_percent || 0);

  if (orig > 0 && sale > 0 && sale < orig) {
    const computedPct = pct > 0 ? Math.round(pct) : Math.round(((orig - sale) / orig) * 100);
    return { active: true, orig, sale, percent: computedPct };
  }
  if (orig > 0 && pct > 0 && pct < 100) {
    const computedSale = Math.round(orig * (1 - pct / 100));
    return { active: true, orig, sale: computedSale, percent: Math.round(pct) };
  }
  return { active: false, orig, sale: null, percent: null };
}

function adminHeaders(extra = {}) {
  let pw = sessionStorage.getItem('admin-pw');
  if (!pw) {
    pw = prompt('اكتب الباسورد');
    if (!pw) throw new Error('لازم الباسورد');
    sessionStorage.setItem('admin-pw', pw);
  }
  return { 'X-Admin-Password': pw, ...extra };
}

function switchTab(tab) {
  const showOrders = tab === 'orders';
  productsView.style.display = showOrders ? 'none' : '';
  ordersView.style.display = showOrders ? '' : 'none';
  tabProductsBtn.classList.toggle('active', !showOrders);
  tabOrdersBtn.classList.toggle('active', showOrders);
  if (showOrders) loadOrders();
}

tabProductsBtn.addEventListener('click', () => switchTab('products'));
tabOrdersBtn.addEventListener('click', () => switchTab('orders'));
document.getElementById('refresh-orders-btn').addEventListener('click', () => loadOrders());

async function loadProducts() {
  statusMsg.textContent = 'Loading products...';
  try {
    const res = await fetch('/api/products');
    if (!res.ok) throw new Error('Failed to load products');
    allProducts = await res.json();
    statusMsg.textContent = '';
    renderProducts();
  } catch (err) {
    statusMsg.textContent = 'Error loading products: ' + err.message;
  }
}

function renderProducts() {
  let filtered = allProducts;

  if (currentFilter === 'New') {
    filtered = allProducts.filter(p => isTruthyFlag(p.is_new));
  } else if (currentFilter === 'Best Sellers') {
    filtered = allProducts
      .filter(p => isTruthyFlag(p.is_best_seller))
      .slice()
      .sort((a, b) => (Number(a.best_seller_rank) || 999) - (Number(b.best_seller_rank) || 999));
  } else if (currentFilter === 'On Sale') {
    filtered = allProducts.filter(p => getDiscountInfo(p).active);
  } else if (currentFilter !== 'All') {
    filtered = allProducts.filter(p => p.category === currentFilter);
  }

  if (!filtered.length) {
    grid.innerHTML = '<p style="color:#7D7166;">No products found.</p>';
    return;
  }

  grid.innerHTML = filtered.map(p => {
    const stock = p.stock ?? 10;
    const colors = parseJSONArray(p.colors);
    const origin = normalizeOrigin(p.origin);
    const isNew = isTruthyFlag(p.is_new);
    const isBest = isTruthyFlag(p.is_best_seller);
    const rank = Number(p.best_seller_rank) || null;
    const disc = getDiscountInfo(p);

    const badges = [];
    if (isNew) badges.push('<span class="merch-badge new">New</span>');
    if (isBest) badges.push(`<span class="merch-badge bestseller">Best Seller${rank ? ` #${rank}` : ''}</span>`);
    if (disc.active) badges.push(`<span class="merch-badge sale">-${disc.percent}% OFF</span>`);

    const priceHtml = disc.active
      ? `<span style="color:#6D1D2C; font-weight:600;">EGP ${disc.sale.toLocaleString()}</span> <span style="text-decoration:line-through; color:#7D7166; font-size:0.85rem;">EGP ${disc.orig.toLocaleString()}</span>`
      : `EGP ${Number(p.price).toLocaleString()}`;

    return `
    <article class="card">
      <div class="card-img-wrap">
        ${p.image_url ? `<img src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.name)}" />` : `<span>${escapeHtml(p.id)}</span>`}
      </div>
      <div class="card-body">
        <div class="card-category">${escapeHtml(p.category)} · ${escapeHtml(origin)} · ${escapeHtml(p.size || 'One Size')}</div>
        <h3 class="card-title">${escapeHtml(p.name)}</h3>
        ${badges.length ? `<div class="badge-row">${badges.join('')}</div>` : ''} <div class="card-price">${priceHtml} · <span style="font-size:0.85rem; color:#7D7166;">${stock > 0 ? `${stock} pcs` : 'Out of stock'}</span></div>
        ${colors.length ? `<div style="font-size:0.78rem; color:#7D7166;">Colors: ${escapeHtml(colors.join(', '))}</div>` : ''}
        ${p.fabric ? `<div style="font-size:0.76rem; color:#7D7166;">Fabric: ${escapeHtml(p.fabric)}</div>` : ''}
        <p style="font-size:0.8rem; color:#7D7166;">${escapeHtml(p.description || '')}</p>
        <div class="card-actions">
          <button class="btn btn-outline" onclick="editProduct('${escapeHtml(p.id)}')">Edit</button>
          <button class="btn btn-danger" onclick="deleteProduct('${escapeHtml(p.id)}')">Delete</button>
        </div>
      </div>
    </article>
  `;
  }).join('');
}

document.querySelectorAll('.filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.filter;
    renderProducts();
  });
});

document.getElementById('open-modal-btn').addEventListener('click', () => {
  form.reset();
  document.getElementById('prod-origin').value = 'Turkey';
  document.getElementById('prod-stock').value = 10;
  document.querySelectorAll('input[name="prod-color"]').forEach(cb => { cb.checked = false; });

  const isNewEl = document.getElementById('prod-is-new');
  const isBestEl = document.getElementById('prod-is-bestseller');
  const rankEl = document.getElementById('prod-bestseller-rank');
  const hasDiscEl = document.getElementById('prod-has-discount');
  const discPctEl = document.getElementById('prod-discount-percent');
  const salePriceEl = document.getElementById('prod-sale-price');
  const fabricEl = document.getElementById('prod-fabric');

  if (isNewEl) isNewEl.checked = false;
  if (isBestEl) isBestEl.checked = false;
  if (rankEl) rankEl.value = '';
  if (hasDiscEl) hasDiscEl.checked = false;
  if (discPctEl) discPctEl.value = '';
  if (salePriceEl) salePriceEl.value = '';
  if (fabricEl) fabricEl.value = '';

  if (typeof window.syncOwnerFlagsUI === 'function') window.syncOwnerFlagsUI();
  modal.classList.add('open');
});

document.getElementById('close-modal-btn').addEventListener('click', () => {
  modal.classList.remove('open');
});

window.editProduct = (id) => {
  const p = allProducts.find(item => item.id === id);
  if (!p) return;
  document.getElementById('prod-id').value = p.id;
  document.getElementById('prod-name').value = p.name;
  document.getElementById('prod-category').value = p.category || 'Jackets';
  document.getElementById('prod-origin').value = normalizeOrigin(p.origin);
  document.getElementById('prod-price').value = p.price;
  document.getElementById('prod-stock').value = p.stock ?? 10;
  document.getElementById('prod-desc').value = p.description || '';

  const isNewEl = document.getElementById('prod-is-new');
  const isBestEl = document.getElementById('prod-is-bestseller');
  const rankEl = document.getElementById('prod-bestseller-rank');
  const hasDiscEl = document.getElementById('prod-has-discount');
  const discPctEl = document.getElementById('prod-discount-percent');
  const salePriceEl = document.getElementById('prod-sale-price');
  const fabricEl = document.getElementById('prod-fabric');

  if (isNewEl) isNewEl.checked = isTruthyFlag(p.is_new);
  if (isBestEl) isBestEl.checked = isTruthyFlag(p.is_best_seller);
  if (rankEl) rankEl.value = isTruthyFlag(p.is_best_seller) && p.best_seller_rank ? p.best_seller_rank : '';

  const disc = getDiscountInfo(p);
  if (hasDiscEl) hasDiscEl.checked = disc.active;
  if (discPctEl) discPctEl.value = disc.active ? disc.percent : '';
  if (salePriceEl) salePriceEl.value = disc.active ? disc.sale : '';
  if (fabricEl) fabricEl.value = p.fabric || '';

  const savedColors = parseJSONArray(p.colors);
  document.query
