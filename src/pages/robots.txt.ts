import { isPreview } from "../data/site";
export function GET() {
  return new Response(
    `User-agent: *\n${isPreview ? "Disallow: /" : "Allow: /"}\n`,
    {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    },
  );
}
