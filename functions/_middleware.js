// Preview behavior is based on the request hostname so it also covers Functions.
const productionHosts = new Set([
  "meshtexas.org",
  "www.meshtexas.org",
  "meshtexas.net",
]);
const retiredApi =
  /^\/api\/(?:repeaters|edit-requests|deletion-requests|auth|callback)(?:\/|$)|^\/api\/admin\/(?:edit-requests|deletion-requests)(?:\/|$)/;

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const preview = !productionHosts.has(url.hostname);
  if (retiredApi.test(url.pathname)) {
    return Response.json(
      { error: "This service has retired." },
      { status: 410 },
    );
  }
  // Preview writes must never send production email or modify shared host records.
  if (
    preview &&
    url.pathname.startsWith("/api/") &&
    !["GET", "HEAD", "OPTIONS"].includes(context.request.method)
  ) {
    return Response.json(
      {
        error:
          "Submissions are unavailable in this design preview. Please use the contact links or the production site.",
      },
      { status: 409 },
    );
  }
  const response = await context.next();
  if (!preview && !url.pathname.startsWith("/admin")) return response;
  const out = new Response(response.body, response);
  out.headers.set("X-Robots-Tag", "noindex, nofollow");
  return out;
}
