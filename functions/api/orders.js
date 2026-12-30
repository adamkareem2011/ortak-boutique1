const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Password',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  });
}

function isAuthorized(request, env) {
  const pw = request.headers.get('X-Admin-Password') || '';
  return Boolean(env.ADMIN_PASSWORD) && pw === env.ADMIN_PASSWORD;
}

async function ensureTable(env) {
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      customer TEXT NOT NULL,
      phone TEXT NOT NULL,
      gov TEXT NOT NULL,
      city TEXT NOT NULL,
      address TEXT NOT NULL,
      notes TEXT DEFAULT '',
      payment TEXT DEFAULT 'Cash on Delivery',
      days TEXT DEFAULT '',
      subtotal INTEGER DEFAULT 0,
      shipping INTEGER DEFAULT 0,
      total INTEGER DEFAULT 0,
      status TEXT DEFAULT 'Pending',
      date TEXT DEFAULT '',
      items TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    )
  `).run();
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestGet({ request, env }) {
  if (!isAuthorized(request, env)) {
    return json({ error: 'Unauthorized' }, 401);
  }
  try {
    await ensureTable(env);
    const { results } = await env.DB.prepare(
      'SELECT * FROM orders ORDER BY created_at DESC'
    ).all();
    return json(results || []);
  } catch (err) {
    return json({ error: err.message || 'Server error' }, 500);
  }
}

export async function onRequestPatch({ request, env }) {
  if (!isAuthorized(request, env)) {
    return json({ error: 'Unauthorized' }, 401);
  }
  try {
    await ensureTable(env);
    const { id, status } = await request.json();
    const allowed = ['Pending', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled'];
    if (!id || !allowed.includes(status)) {
      return json({ error: 'Invalid id or status' }, 400);
    }
    await env.DB.prepare('UPDATE orders SET status = ? WHERE id = ?')
      .bind(status, String(id))
      .run();
    return json({ ok: true, id, status });
  } catch (err) {
    return json({ error: err.message || 'Server error' }, 500);
  }
}

export async function onRequestDelete({ request, env }) {
  if (!isAuthorized(request, env)) {
    return json({ error: 'Unauthorized' }, 401);
  }
  try {
    await ensureTable(env);
    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    if (!id) {
      return json({ error: 'Missing order id' }, 400);
    }
    await env.DB.prepare('DELETE FROM orders WHERE id = ?')
      .bind(String(id))
      .run();
    return json({ ok: true, id });
  } catch (err) {
    return json({ error: err.message || 'Server error' }, 500);
  }
}
