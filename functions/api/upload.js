export async function onRequestPost({ request, env }) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const slotId = formData.get("id") || `prod-${Date.now()}`;

    if (!file || typeof file === "string") {
      return new Response(JSON.stringify({ error: "لم يتم إرسال صورة" }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    const ext = file.name.split(".").pop() || "jpg";
    const key = `products/${slotId}-${Date.now()}.${ext}`;

    await env.BUCKET.put(key, file.stream(), {
      httpMetadata: { contentType: file.type }
    });

    const base = env.R2_PUBLIC_URL || "https://pub-e02f83b89ec14253be39289f08b0291c.r2.dev";
    const publicBaseUrl = base.replace(/\/$/, "");
    const imageUrl = `${publicBaseUrl}/${key}`;

    return new Response(JSON.stringify({ success: true, key, url: imageUrl }), {
      headers: { "Content-Type": "application/json" }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
