export async function onRequest({ request, env, next }) {
  if (request.method === "GET") {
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