export async function onRequest({ request, env, next }) {
  const path = new URL(request.url).pathname;

  if (
    request.method === "GET" ||
    request.method === "OPTIONS" ||
    (path === "/api/order" && request.method === "POST")
  ) {
    return next();
  }

  const sent = request.headers.get("X-Admin-Password");
  if (!env.ADMIN_PASSWORD || sent !== env.ADMIN_PASSWORD) {
    return new Response(JSON.stringify({ error: "الباسورد غلط" }), {
      status: 401,
      headers: { "Content-Type": "application/json" }
    });
  }

  return next();
}
