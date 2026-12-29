(async function () {
  try {
    const res = await fetch('/api/products');
    if (!res.ok) return;
    const rows = await res.json();
    if (!Array.isArray(rows) || !rows.length) return;
    let changed = false;
    rows.forEach(function (row) {
      const rid = String(row.id).trim().toLowerCase();
      const p = PRODUCTS.find(function (x) {
        return String(x.id).toLowerCase() === rid;
      });
      if (!p) return;
      if (row.name) p.name = row.name;
      if (row.price) p.priceEGP = Number(row.price);
      if (row.description) p.desc = row.description;
      if (row.image_url && p.slotId) {
        SITE_IMAGES[p.slotId] = row.image_url;
      }
      changed = true;
    });
    if (changed && typeof refreshAllProductViews === 'function') {
      refreshAllProductViews();
    }
  } catch (e) {}
})();
