const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  });
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
    const {
      id,
      customer,
      phone,
      gov,
      city,
      address,
      notes = '',
      payment = 'Cash on Delivery',
      days = '',
      subtotal = 0,
      shipping = 0,
      total = 0,
      status = 'Pending',
      date = '',
      items = [],
    } = body || {};

    if (!customer || !phone || !gov || !city || !address || !Array.isArray(items) || items.length === 0) {
      return json({ error: 'Missing required order fields.' }, 400);
    }

    const orderId = String(id || `ORT-2026-${Math.floor(10000 + Math.random() * 90000)}`).trim();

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

    await env.DB.prepare(`
      INSERT INTO orders (
        id, customer, phone, gov, city, address, notes, payment, days,
        subtotal, shipping, total, status, date, items
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
      .bind(
        orderId,
        String(customer).trim(),
        String(phone).trim(),
        String(gov).trim(),
        String(city).trim(),
        String(address).trim(),
        String(notes || '').trim(),
        String(payment || 'Cash on Delivery').trim(),
        String(days || '').trim(),
        Number(subtotal) || 0,
        Number(shipping) || 0,
        Number(total) || 0,
        String(status || 'Pending').trim(),
        String(date || new Date().toLocaleDateString('en-EG')).trim(),
        JSON.stringify(items)
      )
      .run();

    for (const item of items) {
      const qty = Math.max(0, Math.floor(Number(item.qty) || 0));
      const prodId = String(item.slotId || item.id || '').trim();
      const altId = String(item.id || '').trim();
      if (qty > 0 && (prodId || altId)) {
        try {
          await env.DB.prepare(`
            UPDATE products
            SET stock = MAX(0, COALESCE(stock, 0) - ?)
            WHERE id = ? OR id = ?
          `)
            .bind(qty, prodId, altId)
            .run();
        } catch (_) {}
      }
    }

    return json({ ok: true, id: orderId }, 201);
  } catch (err) {
    return json({ error: err.message || 'Server error' }, 500);
  }
}
