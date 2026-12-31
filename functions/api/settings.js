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

function buildSettingsResponse(map) {
  let lookbook = [];
  if (map.lookbook) {
    try {
      const parsed = JSON.parse(map.lookbook);
      if (Array.isArray(parsed)) lookbook = parsed;
    } catch (_) {
      lookbook = [];
    }
  }

  return {
    store_open: map.store_open !== "0",
    closed_message:
      map.closed_message ||
      "We're preparing our next curated drop. Follow @ortak.boutique on Instagram for the reopening.",
    lookbook,
    hero_01_url: Object.prototype.hasOwnProperty.call(map, "hero_01_url")
      ? map.hero_01_url
      : null,
    new_01_url: Object.prototype.hasOwnProperty.call(map, "new_01_url")
      ? map.new_01_url
      : null,
    new_02_url: Object.prototype.hasOwnProperty.call(map, "new_02_url")
      ? map.new_02_url
      : null
  };
}

export async function onRequestGet({ env }) {
  try {
    await ensureSettingsTable(env.DB);
    const { results } = await env.DB.prepare(
      "SELECT key, value FROM site_settings"
    ).all();

    const map = {};
    for (const row of results || []) map[row.key] = row.value;

    return new Response(JSON.stringify(buildSettingsResponse(map)), {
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

    if (typeof body.hero_01_url === "string") {
      await upsert.bind("hero_01_url", body.hero_01_url.trim()).run();
    }

    if (typeof body.new_01_url === "string") {
      await upsert.bind("new_01_url", body.new_01_url.trim()).run();
    }

    if (typeof body.new_02_url === "string") {
      await upsert.bind("new_02_url", body.new_02_url.trim()).run();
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

    return new Response(
      JSON.stringify({ success: true, ...buildSettingsResponse(map) }),
      { headers: { "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
