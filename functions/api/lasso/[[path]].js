// Lasso's API: board list, release list and the firmware relay.
// See functions/_shared/lasso/lists.js. LASSO_STORE is filled hourly by
// workers/lasso-refresh; without it, requests fetch upstream on demand.
import { handleLassoApi } from "../../_shared/lasso/lists.js";

export const onRequest = ({ request, env, waitUntil }) =>
  handleLassoApi(request, env.LASSO_STORE, waitUntil);
