import { recommendedSettings } from "../../data/recommended-settings.mjs";

// Static JSON copy of the recommended settings, built at deploy time.
export function GET() {
  return new Response(JSON.stringify(recommendedSettings, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
