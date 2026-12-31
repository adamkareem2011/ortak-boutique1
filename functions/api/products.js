async function ensureProductColumns(db) {
  const migrations = [
    "ALTER TABLE products ADD COLUMN is_new INTEGER DEFAULT 0",
    "ALTER TABLE products ADD COLUMN is_best_seller INTEGER DEFAULT 0",
    "ALTER TABLE products ADD COLUMN best_seller_rank INTEGER",
    "ALTER TABLE products ADD COLUMN discount_percent INTEGER DEFAULT 0",
    "ALTER TABLE products ADD COLUMN sale_price REAL",
    "ALTER TABLE products ADD COLUMN fabric TEXT DEFAULT ''"
  ];
  for (const sql of migrations) {
    try {
      await db.prepare(sql).run();
    } catch (_) {}
  }
}

function normalizeOrigin(origin) {
  const v = String(origin || "").trim().toLowerCase();
  if (v === "turkish" || v === "turkey") return "Turkey";
  if (v === "indian" || v === "india") return "India";
  if (v === "italian" || v === "italy") return "Italy";
  if (v === "chinese" || v === "china") return "China";
  return origin || "Turkey";
}

export async function onRequestGet({ env }) {
  try {
    await ensureProductColumns(env.DB);
    const { results } = await env.DB.prepare(
      "SELECT * FROM products ORDER BY id ASC"
    ).all();

    return new Response(JSON.stringify(results || []), {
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
      return new Response(
        JSON.stringify({ error: "الاسم والـ ID والسعر مطلوبين" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const parsedPrice = Number(price);
    const parsedStock =
      stock !== undefined &&
      stock !== null &&
      stock !== "" &&
      Number.isFinite(Number(stock))
        ? Math.max(0, Math.floor(Number(stock)))
        : 10;

    const serializedColors = Array.isArray(colors)
      ? JSON.stringify(colors)
      : typeof colors === "string"
        ? colors
        : "[]";

    const parsedRank =
      is_best_seller && best_seller_rank !== undefined && best_seller_rank !== null && best_seller_rank !== ""
        ? Math.max(1, Math.floor(Number(best_seller_rank)))
        : null;

    const parsedDiscount =
      discount_percent !== undefined && discount_percent !== null && Number.isFinite(Number(discount_percent))
        ? Math.max(0, Math.min(95, Math.round(Number(discount_percent))))
        : 0;

    const parsedSalePrice =
      sale_price !== undefined && sale_price !== null && sale_price !== "" && Number(sale_price) > 0 && Number(sale_price) < parsedPrice
        ? Number(sale_price)
        : null;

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
        String(id).trim(),
        String(name).trim(),
        category || "Jackets",
        normalizeOrigin(origin),
        parsedPrice,
        parsedStock,
        serializedColors,
        size || "One Size",
        fabric || "",
        description || "",
        image_url || null,
        is_new ? 1 : 0,
        is_best_seller ? 1 : 0,
        parsedRank,
        parsedDiscount,
        parsedSalePrice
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
