/**
 * Where this page finds its config and API, so the wizard can live under a
 * path on a larger site (meshtexas.org/lasso) as well as at a domain's root.
 *
 *   <meta name="lasso-base" content="/lasso">      config.json, boards.json
 *   <meta name="lasso-api"  content="/api/lasso">  boards, releases, firmware
 *
 * Without the tags everything is at the root, as on a standalone deploy.
 */
const meta = (name) => (typeof document === 'undefined'
  ? null
  : document.querySelector(`meta[name="${name}"]`)?.content?.replace(/\/+$/, ''));

export const BASE = meta('lasso-base') ?? '';
export const API = meta('lasso-api') ?? '/api';
/** localStorage key for the chosen region, shareable with the rest of a site. */
export const REGION_KEY = meta('lasso-region-key') ?? 'lasso.region';
