let schemaReady = false;

async function ensureProductColumns(db) {
  if (schemaReady) return;
  try {
    const { results } = await db.prepare("PRAGMA table_info(products)").all();
    const existing = new Set((results || []).map((col) => col.name));

    const needed = [
      { name: "is_new", sql: "ALTER TABLE products ADD COLUMN is_new INTEGER DEFAULT 0" },
      { name: "is_best_seller", sql: "ALTER TABLE products ADD COLUMN is_best_seller INTEGER DEFAULT 0" },
      { name: "best_seller_rank", sql: "ALTER TABLE products ADD COLUMN best_seller_rank INTEGER" },
      { name: "discount_percent", sql: "ALTER TABLE products ADD COLUMN discount_percent INTEGER" },
      { name: "sale_price", sql: "ALTER TABLE products ADD COLUMN sale_price REAL" },
      { name: "fabric", sql: "ALTER TABLE products ADD COLUMN fabric TEXT DEFAULT ''" }
    ];

    for (const col of needed) {
      if (!existing.has(col.name)) {
        try {
          await db.prepare(col.sql).run();
        } catch (_) {
          // Ignore if added concurrently by another request
        }
      }
    }
    schemaReady = true;
  } catch (_) {
    // Allow main query to report any real DB error
  }
}

function normalizeOrigin(raw) {
  const val = String(raw || "").trim().toLowerCase();
  if (val === "india" || val === "indian") return "India";
  if (val === "china" || val === "chinese") return "China";
  if (val === "turkey" || val === "turkish") return "Turkey";
  if (val === "italy" || val === "italian") return "Italy";
  return "Turkey";
}

export async function onRequestGet({ env }) {
  try {
    await ensureProductColumns(env.DB);
    const { results } = await env.DB.prepare(
      "SELECT * FROM products ORDER BY id ASC"
    ).all();

    return new Response(JSON.stringify(results), {
      headers: { "Content-Type": "application/json" }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}

export async function onRequestPost({ request, env }) {
  try {
    await ensureProductColumns(env.DB);
    const data = await request.json();
    const {
      id,
      name,
      category,
      origin,
      price,
      stock,
      colors,
      size,
      fabric,
      description,
      image_url,
      is_new,
      is_best_seller,
      best_seller_rank,
      discount_percent,
      sale_price
    } = data;

    if (!id || !name || price === undefined) {
      return new Response(JSON.stringify({ error: "الاسم والـ ID والسعر مطلوبين" }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    const numericPrice = Number(price);
    const parsedStock =
      stock !== undefined && stock !== null && stock !== "" && Number.isFinite(Number(stock))
        ? Math.max(0, Number(stock))
        : 10;

    const serializedColors = Array.isArray(colors)
      ? JSON.stringify(colors)
      : typeof colors === "string"
        ? colors
        : "[]";

    const isNewVal = is_new ? 1 : 0;
    const isBestVal = is_best_seller ? 1 : 0;
    const rankVal =
      isBestVal && best_seller_rank !== undefined && best_seller_rank !== null && best_seller_rank !== ""
        ? Math.max(1, Math.floor(Number(best_seller_rank)))
        : null;

    let cleanDiscountPct = null;
    let cleanSalePrice = null;
    const rawPct = Number(discount_percent || 0);
    const rawSale = Number(sale_price || 0);

    if (numericPrice > 0 && rawSale > 0 && rawSale < numericPrice) {
      cleanSalePrice = Math.round(rawSale);
      cleanDiscountPct =
        rawPct > 0 && rawPct < 100
          ? Math.round(rawPct)
          : Math.round(((numericPrice - cleanSalePrice) / numericPrice) * 100);
    } else if (numericPrice > 0 && rawPct > 0 && rawPct < 100) {
      cleanDiscountPct = Math.round(rawPct);
      cleanSalePrice = Math.round(numericPrice * (1 - cleanDiscountPct / 100));
    }

    await env.DB.prepare(`
      INSERT INTO products (
        id, name, category, origin, price, stock, colors, size, fabric,
        description, image_url, is_new, is_best_seller, best_seller_rank,
        discount_percent, sale_price, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        category = excluded.category,
        origin = excluded.origin,
        price = excluded.price,
        stock = excluded.stock,
        colors = excluded.colors,
        size = excluded.size,
        fabric = excluded.fabric,
        description = excluded.description,
        image_url = COALESCE(excluded.image_url, products.image_url),
        is_new = excluded.is_new,
        is_best_seller = excluded.is_best_seller,
        best_seller_rank = excluded.best_seller_rank,
        discount_percent = excluded.discount_percent,
        sale_price = excluded.sale_price,
        updated_at = CURRENT_TIMESTAMP
    `)
      .bind(
        id,
        name,
        category || "Jackets",
        normalizeOrigin(origin),
        numericPrice,
        parsedStock,
        serializedColors,
        size || "One Size",
        fabric || "",
        description || "",
        image_url || null,
        isNewVal,
        isBestVal,
        rankVal,
        cleanDiscountPct,
        cleanSalePrice
      )
      .run();

    return new Response(JSON.stringify({ success: true, id }), {
      headers: { "Content-Type": "application/json" }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}

export async function onRequestDelete({ request, env }) {
  try {
    const url = new URL(request.url);
    const id = url.searchParams.get("id");

    if (!id) {
      return new Response(JSON.stringify({ error: "مطلوب تحديد id" }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    await env.DB.prepare("DELETE FROM products WHERE id = ?").bind(id).run();

    return new Response(JSON.stringify({ success: true, deleted: id }), {
      headers: { "Content-Type": "application/json" }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
