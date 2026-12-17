// Builds the site search index. Static pages come from dist/; articles live in
// Ghost, so their published HTML is fetched from the live site and added too.
// If Ghost can't be reached the index is still written, just without articles.
import { readdir, readFile } from "node:fs/promises";
import * as pagefind from "pagefind";

const SITEMAPS = [
  "https://meshtexas.org/articles/sitemap-posts.xml",
  "https://meshtexas.org/articles/sitemap-pages.xml",
];
const SKIP = new Set(["https://meshtexas.org/articles/"]);

async function fetchText(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.text();
}

async function articleUrls() {
  const urls = [];
  for (const sitemap of SITEMAPS) {
    try {
      const xml = await fetchText(sitemap);
      for (const [, loc] of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
        if (!SKIP.has(loc)) urls.push(loc);
      }
    } catch (error) {
      console.warn(
        `pagefind: sitemap unavailable: ${sitemap} (${error.message})`,
      );
    }
  }
  return [...new Set(urls)];
}

const fail = (errors) => {
  if (errors.length) throw new Error(errors.join("\n"));
};

const { index, errors } = await pagefind.createIndex();
fail(errors);

// Private admin screens, retired routes, and layout fragments are omitted.
let pages = 0;
for (const file of await readdir("dist", { recursive: true })) {
  if (!file.endsWith(".html") || /^(partials|admin|repeaters)\//.test(file)
    || file === "previews/merch/index.html")
    continue;
  const url = "/" + file.replace(/(^|\/)index\.html$/, "$1");
  const page = await index.addHTMLFile({
    url,
    content: await readFile(`dist/${file}`, "utf8"),
  });
  fail(page.errors);
  pages++;
}
console.log(`pagefind: ${pages} pages from dist`);

let added = 0;
for (const url of await articleUrls()) {
  let content;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!res.ok || res.headers.get("X-MeshTexas-Fallback")) {
      console.warn(`pagefind: skipping ${url} (HTTP ${res.status})`);
      continue;
    }
    content = await res.text();
  } catch (error) {
    console.warn(`pagefind: skipping ${url} (${error.message})`);
    continue;
  }
  const file = await index.addHTMLFile({ url: new URL(url).pathname, content });
  fail(file.errors);
  added++;
}
console.log(`pagefind: ${added} articles from Ghost`);

fail((await index.writeFiles({ outputPath: "dist/pagefind" })).errors);
await pagefind.close();
