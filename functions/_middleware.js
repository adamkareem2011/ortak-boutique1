export async function onRequest({ request, next }) {
  const response = await next();
  const type = response.headers.get('content-type') || '';
  const path = new URL(request.url).pathname;
  if (!type.includes('text/html') || path.includes('admin')) {
    return response;
  }
  return new HTMLRewriter()
    .on('body', {
      element(el) {
        el.append('<script src="/sync.js"></script>', { html: true });
      }
    })
    .transform(response);
}
