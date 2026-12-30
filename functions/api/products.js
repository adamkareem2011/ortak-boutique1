export async function onRequestGet({ env }) {
  try {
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
      description,
      image_url,
      is_best_seller
    } = data;

    if (!id || !name || price === undefined) {
      return new Response(JSON.stringify({ error: "الاسم والـ ID والسعر مطلوبين" }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    const parsedStock =
      stock !== undefined && stock !== null && stock !== "" && Number.isFinite(Number(stock))
        ? Math.max(0, Number(stock))
        : 10;

    const serializedColors = Array.isArray(colors)
      ? JSON.stringify(colors)
      : typeof colors === "string"
        ? colors
        : "[]";

    await env.DB.prepare(`
      INSERT INTO products (id, name, category, origin, price, stock, colors, size, description, image_url, is_best_seller, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        category = excluded.category,
        origin = excluded.origin,
        price = excluded.price,
        stock = excluded.stock,
        colors = excluded.colors,
        size = excluded.size,
        description = excluded.description,
        image_url = COALESCE(excluded.image_url, products.image_url),
        is_best_seller = excluded.is_best_seller,
        updated_at = CURRENT_TIMESTAMP
    `)
      .bind(
        id,
        name,
        category || "Jackets",
        origin || "Turkish",
        Number(price),
        parsedStock,
        serializedColors,
        size || "One Size",
        description || "",
        image_url || null,
        is_best_seller ? 1 : 0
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
