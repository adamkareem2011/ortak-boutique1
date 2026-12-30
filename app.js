const grid = document.getElementById('products-grid');
const statusMsg = document.getElementById('status-msg');
const modal = document.getElementById('product-modal');
const form = document.getElementById('product-form');
const saveBtn = document.getElementById('save-btn');

let allProducts = [];
let currentFilter = 'All';

function parseColors(raw) {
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
    const colors = parseColors(p.colors);
    return `
    <article class="card">
      <div class="card-img-wrap">
        ${p.image_url ? `<img src="${p.image_url}" alt="${p.name}" />` : `<span>${p.id}</span>`}
      </div>
      <div class="card-body">
        <div class="card-category">${p.category} · ${p.origin || 'Turkish'} · ${p.size || 'One Size'}</div>
        <h3 class="card-title">${p.name}</h3>
        <div class="card-price">EGP ${Number(p.price).toLocaleString()} · <span style="font-size:0.85rem; color:#7D7166;">${stock > 0 ? `${stock} pcs` : 'Out of stock'}</span></div>
        ${colors.length ? `<div style="font-size:0.78rem; color:#7D7166;">Colors: ${colors.join(', ')}</div>` : ''}
        <p style="font-size:0.8rem; color:#7D7166;">${p.description || ''}</p>
        <div class="card-actions">
          <button class="btn btn-outline" onclick="editProduct('${p.id}')">Edit</button>
          <button class="btn btn-danger" onclick="deleteProduct('${p.id}')">Delete</button>
        </div>
      </div>
    </article>
  `;
  }).join('');
}

// Filters
document.querySelectorAll('.filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.filter;
    renderProducts();
  });
});

// Modal controls
document.getElementById('open-modal-btn').addEventListener('click', () => {
  form.reset();
  document.getElementById('prod-origin').value = 'Turkish';
  document.getElementById('prod-stock').value = 10;
  document.querySelectorAll('input[name="prod-color"]').forEach(cb => {
    cb.checked = false;
  });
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

  const savedColors = parseColors(p.colors);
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

// Save product (Upload image to R2 first if selected, then save data to D1)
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

// Init
loadProducts();
