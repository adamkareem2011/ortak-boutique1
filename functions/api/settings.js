async function ensureSettingsTable(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS site_settings (
        key TEXT PRIMARY KEY,
        value TEXT
      )`
    )
    .run();
}

export async function onRequestGet({ env }) {
  try {
    await ensureSettingsTable(env.DB);
    const { results } = await env.DB.prepare(
      "SELECT key, value FROM site_settings"
    ).all();

    const map = {};
    for (const row of results || []) {
      map[row.key] = row.value;
    }

    let lookbook = [];
    if (map.lookbook) {
      try {
        const parsed = JSON.parse(map.lookbook);
        if (Array.isArray(parsed)) lookbook = parsed;
      } catch (_) {
        lookbook = [];
      }
    }

    return new Response(
      JSON.stringify({
        store_open: map.store_open !== "0",
        closed_message:
          map.closed_message ||
          "We're preparing our next curated drop. Follow @ortak.boutique on Instagram for the reopening.",
        lookbook
      }),
      { headers: { "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}

export async function onRequestPost({ request, env }) {
  try {
    await ensureSettingsTable(env.DB);
    const body = await request.json();

    const upsert = env.DB.prepare(
      `INSERT INTO site_settings (key, value)
       VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    );

    if (typeof body.store_open === "boolean") {
      await upsert.bind("store_open", body.store_open ? "1" : "0").run();
    }

    if (typeof body.closed_message === "string") {
      await upsert.bind("closed_message", body.closed_message.trim()).run();
    }

    if (Array.isArray(body.lookbook)) {
      const cleaned = body.lookbook
        .filter((item) => item && typeof item.url === "string" && item.url.trim())
        .map((item, idx) => ({
          id: String(item.id || `LOOK-${Date.now()}-${idx}`),
          url: item.url.trim()
        }));
      await upsert.bind("lookbook", JSON.stringify(cleaned)).run();
    }

    const { results } = await env.DB.prepare(
      "SELECT key, value FROM site_settings"
    ).all();
    const map = {};
    for (const row of results || []) map[row.key] = row.value;

    let lookbook = [];
    if (map.lookbook) {
      try {
        const parsed = JSON.parse(map.lookbook);
        if (Array.isArray(parsed)) lookbook = parsed;
      } catch (_) {}
    }

    return new Response(
      JSON.stringify({
        success: true,
        store_open: map.store_open !== "0",
        closed_message: map.closed_message || "",
        lookbook
      }),
      { headers: { "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
