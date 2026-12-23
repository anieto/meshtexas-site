// Preview behavior is based on the request hostname so it also covers Functions.
const productionHosts = new Set([
  "meshtexas.org",
  "www.meshtexas.org",
  "meshtexas.net",
]);
const previewWritable = /^\/api\/(?:admin\/directory|directory-suggestions)(?:\/|$)/;
const retiredApi =
  /^\/api\/(?:repeaters|edit-requests|deletion-requests|auth|callback)(?:\/|$)|^\/api\/admin\/(?:edit-requests|deletion-requests)(?:\/|$)/;

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const preview = !productionHosts.has(url.hostname);
  // The pages.dev addresses skip Cloudflare Access. The admin APIs still refuse
  // there (they verify the Access token themselves), but send the admin pages
  // to the hostnames Access protects: production to meshtexas.org, branch
  // previews to new.meshtexas.org.
  if (url.hostname.endsWith(".pages.dev") && /^\/admin(?:\/|$)/.test(url.pathname)) {
    const target = url.hostname === "meshtexas-site.pages.dev" ? "meshtexas.org" : "new.meshtexas.org";
    return Response.redirect(`https://${target}${url.pathname}${url.search}`, 302);
  }
  if (retiredApi.test(url.pathname)) {
    return Response.json(
      { error: "This service has retired." },
      { status: 410 },
    );
  }
  // Preview writes must never send production email or modify shared host records.
  // The directory admin and suggestions are allowed: on preview they write only
  // to the preview D1, use Turnstile test keys and send no email.
  if (
    preview &&
    url.pathname.startsWith("/api/") &&
    !previewWritable.test(url.pathname) &&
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
