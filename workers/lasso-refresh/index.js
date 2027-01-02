// Hourly refresh of Lasso's board and release lists into KV, so the site's
// /api/lasso/* answers from a stored copy and GitHub sees one request an hour.
// It serves nothing: the site's Pages Function reads the same namespace.
import { refreshAll } from "../../functions/_shared/lasso/lists.js";

export default {
  async scheduled(_event, env) {
    await refreshAll(env.LASSO_STORE, env.GITHUB_TOKEN);
  },
  async fetch() {
    return new Response("Lasso list refresher. Nothing to see here.\n", { status: 404 });
  },
};
