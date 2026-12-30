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
  const filtered = currentFilter === 'All'
    ? allProducts
    : allProducts.filter(p => p.category === currentFilter);

  if (!filtered.length) {
    grid.innerHTML = '<p style="color:#7D7166;">No products found.</p>';
    return;
  }

  grid.innerHTML = filtered.map(p => {
    const stock = p.stock ?? 10;
    const colors = parseJSONArray(p.colors);
    return `
    <article class="card">
      <div class="card-img-wrap">
        ${p.image_url ? `<img src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.name)}" />` : `<span>${escapeHtml(p.id)}</span>`}
      </div>
      <div class="card-body">
        <div class="card-category">${escapeHtml(p.category)} · ${escapeHtml(p.origin || 'Turkish')} · ${escapeHtml(p.size || 'One Size')}</div>
        <h3 class="card-title">${escapeHtml(p.name)}</h3>
        <div class="card-price">EGP ${Number(p.price).toLocaleString()} · <span style="font-size:0.85rem; color:#7D7166;">${stock > 0 ? `${stock} pcs` : 'Out of stock'}</span></div>
        ${colors.length ? `<div style="font-size:0.78rem; color:#7D7166;">Colors: ${escapeHtml(colors.join(', '))}</div>` : ''}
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
  document.getElementById('prod-origin').value = 'Turkish';
  document.getElementById('prod-stock').value = 10;
  document.querySelectorAll('input[name="prod-color"]').forEach(cb => { cb.checked = false; });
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
  document.getElementById('prod-origin').value = p.origin || 'Turkish';
  document.getElementById('prod-price').value = p.price;
  document.getElementById('prod-stock').value = p.stock ?? 10;
  document.getElementById('prod-desc').value = p.description || '';

  const savedColors = parseJSONArray(p.colors);
  document.querySelectorAll('input[name="prod-color"]').forEach(cb => {
    cb.checked = savedColors.includes(cb.value);
  });

  modal.classList.add('open');
};

window.deleteProduct = async (id) => {
  if (!confirm(`Delete ${id}?`)) return;
  try {
    const res = await fetch(`/api/products?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: adminHeaders()
    });
    if (res.status === 401) sessionStorage.removeItem('admin-pw');
    if (!res.ok) throw new Error('Delete failed');
    await loadProducts();
  } catch (err) {
    alert(err.message);
  }
};

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  saveBtn.disabled = true;
  saveBtn.textContent = 'Saving...';

  try {
    const id = document.getElementById('prod-id').value.trim();
    const imageFile = document.getElementById('prod-image').files[0];
    let imageUrl = null;

    if (imageFile) {
      const formData = new FormData();
      formData.append('file', imageFile);
      formData.append('id', id);

      const uploadRes = await fetch('/api/upload', {
        method: 'POST',
        headers: adminHeaders(),
        body: formData
      });
      if (uploadRes.status === 401) sessionStorage.removeItem('admin-pw');
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok) throw new Error(uploadData.error || 'Image upload failed');
      imageUrl = uploadData.url;
    }

    const colors = Array.from(document.querySelectorAll('input[name="prod-color"]:checked'))
      .map(cb => cb.value);

    const payload = {
      id,
      name: document.getElementById('prod-name').value.trim(),
      category: document.getElementById('prod-category').value,
      origin: document.getElementById('prod-origin').value,
      price: Number(document.getElementById('prod-price').value),
      stock: Math.max(0, Number(document.getElementById('prod-stock').value || 0)),
      colors,
      size: 'One Size',
      description: document.getElementById('prod-desc').value.trim(),
      image_url: imageUrl
    };

    const res = await fetch('/api/products', {
      method: 'POST',
      headers: adminHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload)
    });
    if (res.status === 401) sessionStorage.removeItem('admin-pw');
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || 'Save failed');

    modal.classList.remove('open');
    await loadProducts();
  } catch (err) {
    alert(err.message);
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = 'Save';
  }
});

function updateOrdersBadge() {
  const pendingCount = allOrders.filter(o => (o.status || 'Pending') === 'Pending').length;
  if (pendingCount > 0) {
    ordersBadge.textContent = pendingCount;
    ordersBadge.style.display = 'inline-flex';
  } else {
    ordersBadge.style.display = 'none';
  }
}

async function loadOrders() {
  ordersStatusMsg.textContent = 'Loading orders...';
  try {
    const res = await fetch('/api/orders', { headers: adminHeaders() });
    if (res.status === 401) {
      sessionStorage.removeItem('admin-pw');
      throw new Error('Wrong password');
    }
    if (!res.ok) throw new Error('Failed to load orders');
    allOrders = await res.json();
    updateOrdersBadge();
    ordersStatusMsg.textContent = `${allOrders.length} order(s) total`;
    renderOrders();
  } catch (err) {
    ordersStatusMsg.textContent = 'Error loading orders: ' + err.message;
  }
}

function renderOrders() {
  if (!allOrders.length) {
    ordersList.innerHTML = '<p style="color:#7D7166;">No orders yet.</p>';
    return;
  }
  const statuses = ['Pending', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled'];
  ordersList.innerHTML = allOrders.map(o => {
    const items = parseJSONArray(o.items);
    const itemsHtml = items.map(i => `
      <div class="order-item-row">
        <span>${escapeHtml(i.name)} (${escapeHtml(i.color || 'Default')}, ${escapeHtml(i.size || 'One Size')}) × ${Number(i.qty || 1)}</span>
        <strong>EGP ${(Number(i.priceEGP || 0) * Number(i.qty || 1)).toLocaleString()}</strong>
      </div>
    `).join('');
    const statusOptions = statuses.map(s =>
      `<option value="${s}" ${(o.status || 'Pending') === s ? 'selected' : ''}>${s}</option>`
    ).join('');
    return `
      <article class="order-card">
        <div class="order-head">
          <div>
            <div class="order-id">${escapeHtml(o.id)}</div>
            <div class="order-date">${escapeHtml(o.date || '')} ${o.created_at ? '· ' + escapeHtml(o.created_at) : ''}</div>
          </div>
          <div style="display:flex; align-items:center; gap:0.5rem;">
            <select class="order-status-select" onchange="updateOrderStatus('${escapeHtml(o.id)}', this.value)">
              ${statusOptions}
            </select>
            <button class="btn btn-danger" type="button" onclick="deleteOrder('${escapeHtml(o.id)}')">Delete</button>
          </div>
        </div>
        <div class="order-meta">
          <div><span>Name:</span> ${escapeHtml(o.customer)}</div>
          <div><span>Phone:</span> <a href="tel:${escapeHtml(o.phone)}" style="color:#231F1C; text-decoration:underline;">${escapeHtml(o.phone)}</a></div>
          <div><span>Area:</span> ${escapeHtml(o.city)}, ${escapeHtml(o.gov)} (${escapeHtml(o.days || '')})</div>
          <div><span>Address:</span> ${escapeHtml(o.address)}</div>
          <div><span>Payment:</span> ${escapeHtml(o.payment || 'Cash on Delivery')}</div>
          ${o.notes ? `<div><span>Notes:</span> ${escapeHtml(o.notes)}</div>` : ''}
        </div>
        <div class="order-items">${itemsHtml}</div>
        <div class="order-totals">
          <div style="color:#7D7166; font-size:0.84rem;">
            Subtotal: EGP ${Number(o.subtotal || 0).toLocaleString()} ·
            Shipping: ${Number(o.shipping || 0) === 0 ? 'FREE' : 'EGP ' + Number(o.shipping || 0).toLocaleString()}
          </div>
          <div style="font-weight:600; color:#231F1C;">
            Total: EGP ${Number(o.total || 0).toLocaleString()}
          </div>
        </div>
      </article>
    `;
  }).join('');
}

window.updateOrderStatus = async (id, status) => {
  try {
    const res = await fetch('/api/orders', {
      method: 'PATCH',
      headers: adminHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ id, status })
    });
    if (res.status === 401) sessionStorage.removeItem('admin-pw');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Status update failed');
    const order = allOrders.find(o => o.id === id);
    if (order) order.status = status;
    updateOrdersBadge();
  } catch (err) {
    alert(err.message);
  }
};

window.deleteOrder = async (id) => {
  if (!confirm(`Delete order ${id}?`)) return;
  try {
    const res = await fetch(`/api/orders?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: adminHeaders()
    });
    if (res.status === 401) sessionStorage.removeItem('admin-pw');
    if (!res.ok) throw new Error('Delete failed');
    allOrders = allOrders.filter(o => o.id !== id);
    updateOrdersBadge();
    ordersStatusMsg.textContent = `${allOrders.length} order(s) total`;
    renderOrders();
  } catch (err) {
    alert(err.message);
  }
};

loadProducts();
if (sessionStorage.getItem('admin-pw')) {
  loadOrders();
}
