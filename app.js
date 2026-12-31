const PRESET_COLORS = [
  "Black",
  "White",
  "Brown",
  "Jeans",
  "Burgundy",
  "Beige",
  "Grey",
  "Baby blue"
];

const ORIGIN_MAP = {
  Turkish: "Turkey",
  Turkey: "Turkey",
  Italian: "Italy",
  Italy: "Italy",
  Indian: "India",
  India: "India",
  Chinese: "China",
  China: "China"
};

const BANNER_SLOTS = {
  hero_01: {
    label: "HERO-01",
    settingKey: "hero_01_url",
    fileId: "hero-01-file",
    saveBtnId: "hero-01-save-btn",
    clearBtnId: "hero-01-clear-btn",
    imgId: "hero-01-preview",
    emptyId: "hero-01-empty"
  },
  new_01: {
    label: "NEW-01",
    settingKey: "new_01_url",
    fileId: "new-01-file",
    saveBtnId: "new-01-save-btn",
    clearBtnId: "new-01-clear-btn",
    imgId: "new-01-preview",
    emptyId: "new-01-empty"
  },
  new_02: {
    label: "NEW-02",
    settingKey: "new_02_url",
    fileId: "new-02-file",
    saveBtnId: "new-02-save-btn",
    clearBtnId: "new-02-clear-btn",
    imgId: "new-02-preview",
    emptyId: "new-02-empty"
  }
};

let allProducts = [];
let activeFilter = "all";
let storeOpen = true;
let lookbookPhotos = [];
let bannerUrls = { hero_01: "", new_01: "", new_02: "" };
let selectedColors = new Set();

function showToast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add("hidden"), 2800);
}

function getAdminPassword(forcePrompt = false) {
  let pw = sessionStorage.getItem("admin-pw");
  if (!pw || forcePrompt) {
    pw = window.prompt("اكتب الباسورد");
    if (pw) sessionStorage.setItem("admin-pw", pw);
  }
  return pw || "";
}

async function adminFetch(url, options = {}) {
  const pw = getAdminPassword();
  const headers = new Headers(options.headers || {});
  if (pw) headers.set("X-Admin-Password", pw);

  const res = await fetch(url, { ...options, headers });
  if (res.status === 401) {
    sessionStorage.removeItem("admin-pw");
    showToast("الباسورد غلط — جرب تاني");
    const retryPw = getAdminPassword(true);
    if (!retryPw) throw new Error("Unauthorized");
    headers.set("X-Admin-Password", retryPw);
    const retryRes = await fetch(url, { ...options, headers });
    if (!retryRes.ok) throw new Error("Unauthorized");
    return retryRes;
  }
  return res;
}

function normalizeOrigin(origin) {
  return ORIGIN_MAP[origin] || "Turkey";
}

function parseColors(colors) {
  if (Array.isArray(colors)) return colors;
  if (typeof colors === "string") {
    try {
      const parsed = JSON.parse(colors);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }
  return [];
}

// ---------------- TABS ----------------
function switchTab(tab) {
  const views = {
    products: document.getElementById("products-view"),
    lookbook: document.getElementById("lookbook-view"),
    orders: document.getElementById("orders-view")
  };
  const btns = {
    products: document.getElementById("tab-products-btn"),
    lookbook: document.getElementById("tab-lookbook-btn"),
    orders: document.getElementById("tab-orders-btn")
  };

  Object.keys(views).forEach((key) => {
    views[key]?.classList.toggle("hidden", key !== tab);
    if (btns[key]) {
      btns[key].classList.toggle("tab-active", key === tab);
      btns[key].classList.toggle("bg-white", key !== tab);
    }
  });

  if (tab === "lookbook") loadSettings();
  if (tab === "orders") loadOrders();
}

// ---------------- SETTINGS (STORE + BANNERS + LOOKBOOK) ----------------
function renderStoreToggle() {
  const dot = document.getElementById("store-toggle-dot");
  const text = document.getElementById("store-toggle-text");
  if (!dot || !text) return;

  if (storeOpen) {
    dot.className = "w-2.5 h-2.5 rounded-full bg-emerald-600";
    text.textContent = "Store: Open";
  } else {
    dot.className = "w-2.5 h-2.5 rounded-full bg-[#6D1D2C]";
    text.textContent = "Store: Closed";
  }
}

function renderAllBanners() {
  Object.entries(BANNER_SLOTS).forEach(([key, cfg]) => {
    const img = document.getElementById(cfg.imgId);
    const empty = document.getElementById(cfg.emptyId);
    const url = bannerUrls[key] || "";
    if (!img || !empty) return;
    if (url) {
      img.src = url;
      img.classList.remove("hidden");
      empty.classList.add("hidden");
    } else {
      img.src = "";
      img.classList.add("hidden");
      empty.classList.remove("hidden");
    }
  });
}

async function saveBannerSlot(slotKey) {
  const cfg = BANNER_SLOTS[slotKey];
  if (!cfg) return;

  const fileInput = document.getElementById(cfg.fileId);
  const btn = document.getElementById(cfg.saveBtnId);

  if (!fileInput?.files?.length) {
    showToast(`اختار صورة لـ ${cfg.label} الأول`);
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.textContent = "Saving...";
  }

  try {
    const fd = new FormData();
    fd.append("file", fileInput.files[0]);
    fd.append("id", `${cfg.label}-${Date.now()}`);

    const upRes = await adminFetch("/api/upload", { method: "POST", body: fd });
    const upData = await upRes.json();
    if (!upRes.ok || !upData.url) throw new Error(upData.error || "Upload failed");

    const saveRes = await adminFetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [cfg.settingKey]: upData.url })
    });
    const saveData = await saveRes.json();
    if (!saveRes.ok) throw new Error(saveData.error || "Save failed");

    bannerUrls[slotKey] = saveData[cfg.settingKey] || upData.url;
    fileInput.value = "";
    renderAllBanners();
    showToast(`تم تحديث ${cfg.label} على موقع الزبائن`);
  } catch (err) {
    showToast("فشل التحديث: " + err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = `Save ${cfg.label}`;
    }
  }
}

async function clearBannerSlot(slotKey) {
  const cfg = BANNER_SLOTS[slotKey];
  if (!cfg) return;
  if (!window.confirm(`تمسح صورة ${cfg.label} من الموقع؟`)) return;

  try {
    const res = await adminFetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [cfg.settingKey]: "" })
    });
    if (!res.ok) throw new Error("Failed");
    bannerUrls[slotKey] = "";
    renderAllBanners();
    showToast(`تم مسح صورة ${cfg.label}`);
  } catch (err) {
    showToast("حصل خطأ: " + err.message);
  }
}

async function loadSettings() {
  try {
    const res = await fetch("/api/settings");
    if (!res.ok) return;
    const data = await res.json();
    storeOpen = data.store_open !== false;
    lookbookPhotos = Array.isArray(data.lookbook) ? data.lookbook : [];
    bannerUrls.hero_01 = typeof data.hero_01_url === "string" ? data.hero_01_url : "";
    bannerUrls.new_01 = typeof data.new_01_url === "string" ? data.new_01_url : "";
    bannerUrls.new_02 = typeof data.new_02_url === "string" ? data.new_02_url : "";
    renderStoreToggle();
    renderAllBanners();
    renderLookbook();
  } catch (err) {
    console.error("Failed to load settings:", err);
  }
}

async function toggleStoreStatus() {
  const nextState = !storeOpen;
  const msg = nextState
    ? "تفتح الموقع للزبائن دلوقتي؟"
    : "تقفل الموقع مؤقتاً عن الزبائن؟ (صفحة الـ Owner هتفضل شغالة عادي)";
  if (!window.confirm(msg)) return;

  try {
    const res = await adminFetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ store_open: nextState })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed");
    storeOpen = data.store_open !== false;
    renderStoreToggle();
    showToast(storeOpen ? "الموقع مفتوح دلوقتي للزبائن" : "تم قفل الموقع مؤقتاً");
  } catch (err) {
    showToast("حصل خطأ: " + err.message);
  }
}

function renderLookbook() {
  const grid = document.getElementById("lookbook-grid");
  const status = document.getElementById("lookbook-status");
  if (!grid) return;

  if (status) {
    status.textContent = lookbookPhotos.length
      ? `${lookbookPhotos.length} photo(s) live on storefront`
      : "No Lookbook photos yet (section is hidden on storefront).";
  }

  if (!lookbookPhotos.length) {
    grid.innerHTML = `<div class="col-span-full text-center py-12 text-xs text-[#7D7166] bg-white border border-dashed border-[#E4DDD3] rounded-2xl">
      Upload your first Lookbook photo above to display it on the store.
    </div>`;
    return;
  }

  grid.innerHTML = lookbookPhotos
    .map(
      (item) => `
      <div class="bg-white border border-[#E4DDD3] rounded-xl overflow-hidden flex flex-col">
        <div class="aspect-[3/4] bg-[#F1ECE5] overflow-hidden">
          <img src="${item.url}" alt="Lookbook" class="w-full h-full object-cover" />
        </div>
        <div class="p-2.5 flex justify-end">
          <button type="button" onclick="deleteLookbookPhoto('${item.id}')"
            class="px-3 py-1 rounded-full text-[11px] text-[#6D1D2C] border border-[#6D1D2C]/30 hover:bg-[#6D1D2C] hover:text-white transition">
            Delete
          </button>
        </div>
      </div>`
    )
    .join("");
}

async function uploadLookbookPhotos() {
  const input = document.getElementById("lookbook-file-input");
  const btn = document.getElementById("lookbook-upload-btn");
  const files = input?.files ? Array.from(input.files) : [];
  if (!files.length) {
    showToast("اختار صورة أو أكتر الأول");
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.textContent = "Uploading...";
  }

  try {
    const uploaded = [];
    for (let i = 0; i < files.length; i++) {
      const id = `LOOK-${Date.now()}-${i}`;
      const fd = new FormData();
      fd.append("file", files[i]);
      fd.append("id", id);

      const upRes = await adminFetch("/api/upload", { method: "POST", body: fd });
      const upData = await upRes.json();
      if (!upRes.ok || !upData.url) throw new Error(upData.error || "Upload failed");
      uploaded.push({ id, url: upData.url });
    }

    const updated = [...lookbookPhotos, ...uploaded];
    const saveRes = await adminFetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lookbook: updated })
    });
    const saveData = await saveRes.json();
    if (!saveRes.ok) throw new Error(saveData.error || "Save failed");

    lookbookPhotos = Array.isArray(saveData.lookbook) ? saveData.lookbook : updated;
    if (input) input.value = "";
    renderLookbook();
    showToast(`تم رفع ${uploaded.length} صورة في الـ Lookbook`);
  } catch (err) {
    showToast("فشل الرفع: " + err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Upload Photo(s)";
    }
  }
}

window.deleteLookbookPhoto = async function (id) {
  if (!window.confirm("تمسح الصورة دي من الـ Lookbook؟")) return;
  try {
    const updated = lookbookPhotos.filter((item) => item.id !== id);
    const res = await adminFetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lookbook: updated })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed");
    lookbookPhotos = Array.isArray(data.lookbook) ? data.lookbook : updated;
    renderLookbook();
    showToast("تم مسح الصورة");
  } catch (err) {
    showToast("حصل خطأ: " + err.message);
  }
};

// ---------------- PRODUCTS ----------------
async function loadProducts() {
  try {
    const res = await fetch("/api/products");
    if (!res.ok) throw new Error("Failed to load products");
    allProducts = await res.json();
    renderProducts();
  } catch (err) {
    console.error(err);
    showToast("مقدرش يجيب المنتجات");
  }
}

function getFilteredProducts() {
  return allProducts.filter((p) => {
    if (activeFilter === "all") return true;
    if (activeFilter === "new") return Boolean(Number(p.is_new));
    if (activeFilter === "best") return Boolean(Number(p.is_best_seller));
    if (activeFilter === "sale") {
      return Number(p.discount_percent) > 0 || (Number(p.sale_price) > 0 && Number(p.sale_price) < Number(p.price));
    }
    return String(p.category || "").toLowerCase() === activeFilter.toLowerCase();
  });
}

function renderProducts() {
  const grid = document.getElementById("products-grid");
  const countEl = document.getElementById("products-count");
  if (!grid) return;

  const list = getFilteredProducts();
  if (countEl) countEl.textContent = `${list.length} piece(s)`;

  if (!list.length) {
    grid.innerHTML = `<div class="col-span-full text-center py-12 text-xs text-[#7D7166] bg-white border border-dashed border-[#E4DDD3] rounded-2xl">
      No pieces in this view. Click "+ Add Piece" to add one.
    </div>`;
    return;
  }

  grid.innerHTML = list
    .map((p) => {
      const price = Number(p.price) || 0;
      const salePrice = Number(p.sale_price) || 0;
      const disc = Number(p.discount_percent) || 0;
      const onSale = (salePrice > 0 && salePrice < price) || disc > 0;
      const displaySale = salePrice > 0 ? salePrice : Math.round(price * (1 - disc / 100));
      const stock = Number(p.stock) || 0;

      const badges = [];
      if (Number(p.is_new)) badges.push(`<span class="px-2 py-0.5 rounded-full text-[10px] bg-[#231F1C] text-white">NEW</span>`);
      if (Number(p.is_best_seller)) {
        const rk = p.best_seller_rank ? ` #${p.best_seller_rank}` : "";
        badges.push(`<span class="px-2 py-0.5 rounded-full text-[10px] bg-[#B09464] text-white">BEST${rk}</span>`);
      }
      if (onSale) {
        const pct = disc > 0 ? disc : Math.round(((price - displaySale) / price) * 100);
        badges.push(`<span class="px-2 py-0.5 rounded-full text-[10px] bg-[#6D1D2C] text-white">-${pct}%</span>`);
      }

      return `
      <div class="bg-white border border-[#E4DDD3] rounded-2xl overflow-hidden flex flex-col">
        <div class="relative aspect-[4/3] bg-[#F1ECE5]">
          ${
            p.image_url
              ? `<img src="${p.image_url}" alt="${p.name}" class="w-full h-full object-cover" />`
              : `<div class="w-full h-full flex items-center justify-center text-xs text-[#7D7166]">No Photo</div>`
          }
          <div class="absolute top-2.5 left-2.5 flex flex-wrap gap-1">${badges.join("")}</div>
        </div>

        <div class="p-4 flex-1 flex flex-col justify-between gap-3">
          <div>
            <div class="flex items-start justify-between gap-2">
              <h4 class="font-medium text-sm leading-snug">${p.name}</h4>
              <span class="text-[10px] text-[#7D7166] shrink-0">${p.id}</span>
            </div>
            <p class="text-xs text-[#7D7166] mt-1">${p.category || "Jackets"} · ${normalizeOrigin(p.origin)} · ${p.size || "One Size"}</p>

            <div class="mt-2 flex items-baseline gap-2">
              ${
                onSale
                  ? `<span class="text-sm font-semibold text-[#6D1D2C]">EGP ${displaySale.toLocaleString()}</span>
                     <span class="text-xs line-through text-[#7D7166]">EGP ${price.toLocaleString()}</span>`
                  : `<span class="text-sm font-semibold">EGP ${price.toLocaleString()}</span>`
              }
            </div>
          </div>

          <div class="pt-3 border-t border-[#F1ECE5] flex items-center justify-between gap-2">
            <div class="inline-flex items-center gap-1.5 border border-[#E4DDD3] rounded-full px-2 py-0.5">
              <button type="button" onclick="adjustStock('${p.id}', -1)"
                class="w-5 h-5 rounded-full hover:bg-[#F1ECE5] text-xs font-semibold">-</button>
              <span class="text-xs font-medium min-w-[44px] text-center">Qty: ${stock}</span>
              <button type="button" onclick="adjustStock('${p.id}', 1)"
                class="w-5 h-5 rounded-full hover:bg-[#F1ECE5] text-xs font-semibold">+</button>
            </div>

            <div class="flex items-center gap-1.5">
              <button type="button" onclick="openEditProduct('${p.id}')"
                class="px-3 py-1 rounded-full text-xs border border-[#E4DDD3] hover:bg-[#F1ECE5] transition">
                Edit
              </button>
              <button type="button" onclick="deleteProduct('${p.id}')"
                class="px-3 py-1 rounded-full text-xs text-[#6D1D2C] border border-[#6D1D2C]/30 hover:bg-[#6D1D2C] hover:text-white transition">
                Delete
              </button>
            </div>
          </div>
        </div>
      </div>`;
    })
    .join("");
}

window.adjustStock = async function (id, delta) {
  const p = allProducts.find((item) => item.id === id);
  if (!p) return;
  const nextStock = Math.max(0, (Number(p.stock) || 0) + delta);

  try {
    const payload = {
      id: p.id,
      name: p.name,
      category: p.category,
      origin: normalizeOrigin(p.origin),
      price: Number(p.price),
      stock: nextStock,
      colors: parseColors(p.colors),
      size: p.size || "One Size",
      fabric: p.fabric || "",
      description: p.description || "",
      image_url: p.image_url || null,
      is_new: Boolean(Number(p.is_new)),
      is_best_seller: Boolean(Number(p.is_best_seller)),
      best_seller_rank: p.best_seller_rank ? Number(p.best_seller_rank) : null,
      discount_percent: Number(p.discount_percent) || 0,
      sale_price: p.sale_price ? Number(p.sale_price) : null
    };

    const res = await adminFetch("/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error("Update failed");
    p.stock = nextStock;
    renderProducts();
    showToast(`الكمية بقت ${nextStock}`);
  } catch (err) {
    showToast("فشل تحديث الكمية");
  }
};

window.deleteProduct = async function (id) {
  if (!window.confirm(`تمسح المنتج ${id} نهائياً؟`)) return;
  try {
    const res = await adminFetch(`/api/products?id=${encodeURIComponent(id)}`, {
      method: "DELETE"
    });
    if (!res.ok) throw new Error("Delete failed");
    allProducts = allProducts.filter((p) => p.id !== id);
    renderProducts();
    showToast("تم مسح المنتج");
  } catch (err) {
    showToast("فشل المسح");
  }
};

// ---------------- PRODUCT MODAL ----------------
function renderColorChips() {
  const wrap = document.getElementById("prod-colors-wrap");
  if (!wrap) return;
  wrap.innerHTML = PRESET_COLORS.map((color) => {
    const active = selectedColors.has(color);
    return `<button type="button" data-color="${color}"
      class="px-3 py-1 rounded-full text-xs border transition ${
        active
          ? "bg-[#231F1C] text-[#FAF8F5] border-[#231F1C]"
          : "bg-white text-[#231F1C] border-[#E4DDD3] hover:bg-[#F1ECE5]"
      }">${color}</button>`;
  }).join("");

  wrap.querySelectorAll("button[data-color]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const c = btn.dataset.color;
      if (selectedColors.has(c)) selectedColors.delete(c);
      else selectedColors.add(c);
      renderColorChips();
    });
  });
}

function updateSalePreview() {
  const price = Number(document.getElementById("prod-price")?.value) || 0;
  const sale = Number(document.getElementById("prod-sale-price")?.value) || 0;
  const preview = document.getElementById("prod-sale-preview");
  if (!preview) return;
  if (price > 0 && sale > 0 && sale < price) {
    const saved = price - sale;
    const pct = Math.round((saved / price) * 100);
    preview.textContent = `Customer saves EGP ${saved.toLocaleString()} (${pct}% OFF)`;
  } else {
    preview.textContent = "";
  }
}

function openProductModal(product = null) {
  const modal = document.getElementById("product-modal");
  const title = document.getElementById("modal-title");
  if (!modal) return;

  const isEdit = Boolean(product);
  if (title) title.textContent = isEdit ? "Edit Piece" : "Add Piece";

  document.getElementById("prod-id").value = isEdit ? product.id : `ORT-${Date.now().toString().slice(-5)}`;
  document.getElementById("prod-id").readOnly = isEdit;
  document.getElementById("prod-name").value = isEdit ? product.name || "" : "";
  document.getElementById("prod-category").value = isEdit ? product.category || "Jackets" : "Jackets";
  document.getElementById("prod-origin").value = isEdit ? normalizeOrigin(product.origin) : "Turkey";
  document.getElementById("prod-price").value = isEdit ? product.price ?? "" : "";
  document.getElementById("prod-stock").value = isEdit ? product.stock ?? 10 : 10;
  document.getElementById("prod-size").value = isEdit ? product.size || "One Size" : "One Size";
  document.getElementById("prod-fabric").value = isEdit ? product.fabric || "" : "";
  document.getElementById("prod-description").value = isEdit ? product.description || "" : "";
  document.getElementById("prod-image-url").value = isEdit ? product.image_url || "" : "";
  document.getElementById("prod-image-file").value = "";

  const preview = document.getElementById("prod-image-preview");
  if (preview) {
    if (isEdit && product.image_url) {
      preview.src = product.image_url;
      preview.classList.remove("hidden");
    } else {
      preview.src = "";
      preview.classList.add("hidden");
    }
  }

  selectedColors = new Set(isEdit ? parseColors(product.colors) : ["Black"]);
  renderColorChips();

  const isNew = isEdit && Boolean(Number(product.is_new));
  const isBest = isEdit && Boolean(Number(product.is_best_seller));
  const disc = isEdit ? Number(product.discount_percent) || 0 : 0;
  const salePrice = isEdit ? Number(product.sale_price) || 0 : 0;
  const onSale = disc > 0 || (salePrice > 0 && salePrice < Number(product.price));

  document.getElementById("prod-is-new").checked = isNew;
  document.getElementById("prod-is-best-seller").checked = isBest;
  document.getElementById("prod-best-seller-rank").value = isEdit && product.best_seller_rank ? product.best_seller_rank : "";
  document.getElementById("prod-best-seller-rank-wrap")?.classList.toggle("hidden", !isBest);

  document.getElementById("prod-on-sale").checked = onSale;
  document.getElementById("prod-sale-fields")?.classList.toggle("hidden", !onSale);
  document.getElementById("prod-discount-percent").value = disc || "";
  document.getElementById("prod-sale-price").value = salePrice || "";
  updateSalePreview();

  modal.classList.remove("hidden");
}

window.openEditProduct = function (id) {
  const p = allProducts.find((item) => item.id === id);
  if (p) openProductModal(p);
};

function closeProductModal() {
  document.getElementById("product-modal")?.classList.add("hidden");
}

async function handleSaveProduct(e) {
  e.preventDefault();
  const btn = document.getElementById("save-product-btn");
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Saving...";
  }

  try {
    const id = document.getElementById("prod-id").value.trim();
    const fileInput = document.getElementById("prod-image-file");
    let imageUrl = document.getElementById("prod-image-url").value.trim() || null;

    if (fileInput?.files?.length) {
      const fd = new FormData();
      fd.append("file", fileInput.files[0]);
      fd.append("id", id);
      const upRes = await adminFetch("/api/upload", { method: "POST", body: fd });
      const upData = await upRes.json();
      if (!upRes.ok || !upData.url) throw new Error(upData.error || "Image upload failed");
      imageUrl = upData.url;
    }

    const price = Number(document.getElementById("prod-price").value);
    const onSale = document.getElementById("prod-on-sale").checked;
    const discountPercent = onSale ? Number(document.getElementById("prod-discount-percent").value) || 0 : 0;
    const salePriceRaw = onSale ? Number(document.getElementById("prod-sale-price").value) || 0 : 0;
    const isBest = document.getElementById("prod-is-best-seller").checked;
    const rankRaw = Number(document.getElementById("prod-best-seller-rank").value);

    const payload = {
      id,
      name: document.getElementById("prod-name").value.trim(),
      category: document.getElementById("prod-category").value,
      origin: document.getElementById("prod-origin").value,
      price,
      stock: Math.max(0, Number(document.getElementById("prod-stock").value) || 0),
      colors: Array.from(selectedColors),
      size: document.getElementById("prod-size").value.trim() || "One Size",
      fabric: document.getElementById("prod-fabric").value.trim(),
      description: document.getElementById("prod-description").value.trim(),
      image_url: imageUrl,
      is_new: document.getElementById("prod-is-new").checked,
      is_best_seller: isBest,
      best_seller_rank: isBest && rankRaw > 0 ? rankRaw : null,
      discount_percent: discountPercent,
      sale_price: onSale && salePriceRaw > 0 && salePriceRaw < price ? salePriceRaw : null
    };

    const res = await adminFetch("/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Save failed");

    closeProductModal();
    await loadProducts();
    showToast("تم حفظ المنتج بنجاح");
  } catch (err) {
    showToast("حصل خطأ: " + err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Save Piece";
    }
  }
}

// ---------------- ORDERS ----------------
async function loadOrders() {
  const listEl = document.getElementById("orders-list");
  const countEl = document.getElementById("orders-count");
  if (!listEl) return;

  try {
    const res = await adminFetch("/api/orders");
    const orders = await res.json();
    if (!res.ok) throw new Error(orders.error || "Failed");

    if (countEl) countEl.textContent = `${orders.length} order(s)`;
    if (!orders.length) {
      listEl.innerHTML = `<div class="text-center py-12 text-xs text-[#7D7166] bg-white border border-dashed border-[#E4DDD3] rounded-2xl">No orders yet.</div>`;
      return;
    }

    listEl.innerHTML = orders
      .map((o) => {
        let items = [];
        try {
          items = typeof o.items === "string" ? JSON.parse(o.items) : o.items || [];
        } catch (_) {}

        const itemsHtml = items
          .map(
            (it) =>
              `<li class="text-xs text-[#231F1C]">• ${it.name || it.id} (${it.color || "-"}, ${it.size || "One Size"}) × ${it.qty || 1} — EGP ${Number(it.priceEGP || it.price || 0).toLocaleString()}</li>`
          )
          .join("");

        return `
        <div class="bg-white border border-[#E4DDD3] rounded-2xl p-4 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span class="font-semibold text-sm">${o.customer_name || "Customer"}</span>
              <span class="text-xs text-[#7D7166] ml-2">${o.phone || ""}</span>
            </div>
            <div class="flex items-center gap-2">
              <select onchange="updateOrderStatus('${o.id}', this.value)"
                class="px-2.5 py-1 rounded-full text-xs border border-[#E4DDD3] bg-[#FAF8F5]">
                ${["pending", "confirmed", "shipped", "delivered", "cancelled"]
                  .map((s) => `<option value="${s}" ${o.status === s ? "selected" : ""}>${s}</option>`)
                  .join("")}
              </select>
              <button type="button" onclick="deleteOrder('${o.id}')"
                class="px-2.5 py-1 rounded-full text-xs text-[#6D1D2C] border border-[#6D1D2C]/30 hover:bg-[#6D1D2C] hover:text-white">
                Delete
              </button>
            </div>
          </div>
          <p class="text-xs text-[#7D7166]">${o.governorate || ""} — ${o.address || ""}</p>
          <ul class="space-y-1 pt-1">${itemsHtml}</ul>
          <div class="pt-2 border-t border-[#F1ECE5] flex justify-between text-xs font-medium">
            <span>Order #${o.id}</span>
            <span>Total: EGP ${Number(o.total || 0).toLocaleString()}</span>
          </div>
        </div>`;
      })
      .join("");
  } catch (err) {
    showToast("مقدرش يجيب الطلبات");
  }
}

window.updateOrderStatus = async function (id, status) {
  try {
    const res = await adminFetch("/api/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status })
    });
    if (!res.ok) throw new Error("Failed");
    showToast("تم تحديث حالة الأوردر");
  } catch (err) {
    showToast("فشل التحديث");
  }
};

window.deleteOrder = async function (id) {
  if (!window.confirm("تمسح الأوردر ده؟")) return;
  try {
    const res = await adminFetch(`/api/orders?id=${encodeURIComponent(id)}`, {
      method: "DELETE"
    });
    if (!res.ok) throw new Error("Failed");
    loadOrders();
    showToast("تم مسح الأوردر");
  } catch (err) {
    showToast("فشل المسح");
  }
};

// ---------------- INIT ----------------
document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("store-toggle-btn")?.addEventListener("click", toggleStoreStatus);

  document.getElementById("tab-products-btn")?.addEventListener("click", () => switchTab("products"));
  document.getElementById("tab-lookbook-btn")?.addEventListener("click", () => switchTab("lookbook"));
  document.getElementById("tab-orders-btn")?.addEventListener("click", () => switchTab("orders"));

  Object.entries(BANNER_SLOTS).forEach(([key, cfg]) => {
    document.getElementById(cfg.saveBtnId)?.addEventListener("click", () => saveBannerSlot(key));
    document.getElementById(cfg.clearBtnId)?.addEventListener("click", () => clearBannerSlot(key));
  });

  document.getElementById("add-product-btn")?.addEventListener("click", () => openProductModal(null));
  document.getElementById("close-modal-btn")?.addEventListener("click", closeProductModal);
  document.getElementById("cancel-modal-btn")?.addEventListener("click", closeProductModal);
  document.getElementById("product-form")?.addEventListener("submit", handleSaveProduct);

  document.getElementById("lookbook-upload-btn")?.addEventListener("click", uploadLookbookPhotos);
  document.getElementById("orders-refresh-btn")?.addEventListener("click", loadOrders);

  document.querySelectorAll("#products-filters button[data-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeFilter = btn.dataset.filter;
      document.querySelectorAll("#products-filters button[data-filter]").forEach((b) => {
        b.classList.toggle("filter-active", b === btn);
        b.classList.toggle("bg-white", b !== btn);
      });
      renderProducts();
    });
  });

  document.getElementById("prod-is-best-seller")?.addEventListener("change", (e) => {
    document.getElementById("prod-best-seller-rank-wrap")?.classList.toggle("hidden", !e.target.checked);
  });

  document.getElementById("prod-on-sale")?.addEventListener("change", (e) => {
    document.getElementById("prod-sale-fields")?.classList.toggle("hidden", !e.target.checked);
    updateSalePreview();
  });

  document.getElementById("prod-discount-percent")?.addEventListener("input", () => {
    const price = Number(document.getElementById("prod-price")?.value) || 0;
    const pct = Number(document.getElementById("prod-discount-percent")?.value) || 0;
    if (price > 0 && pct > 0 && pct < 100) {
      document.getElementById("prod-sale-price").value = Math.round(price * (1 - pct / 100));
    }
    updateSalePreview();
  });

  document.getElementById("prod-sale-price")?.addEventListener("input", () => {
    const price = Number(document.getElementById("prod-price")?.value) || 0;
    const sale = Number(document.getElementById("prod-sale-price")?.value) || 0;
    if (price > 0 && sale > 0 && sale < price) {
      document.getElementById("prod-discount-percent").value = Math.round(((price - sale) / price) * 100);
    }
    updateSalePreview();
  });

  document.getElementById("prod-price")?.addEventListener("input", updateSalePreview);

  loadSettings();
  loadProducts();
});
