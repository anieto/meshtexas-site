# MeshTexas redesign launch

Prepared December 6, 2026. No production deployment or production settings changed.

## Release baseline

- Preview branch: `codex/redesign-preview`.
- Integrated release: `747dc1a533cfc58a1a18630f80ba064b4c93c667` (this document is a subsequent documentation-only commit).
- Production rollback baseline: `fe3f321428a2ec6801e90910d11a8fc8be340e1d` on `origin/main`. Recheck before launch: if main advances, record its new pre-launch HEAD and integrate those changes first.
- Claude's commits retained: `be4a3ab` (San Angelo) and `1242337` (About/privacy wording).
- Production merged into preview. Conflicts in communities and observer setup resolved by retaining the redesigned pages: current preview already includes the corrected stable firmware instructions, reporting areas, and updated San Angelo invite. All three production commits are now ancestors.
- Existing local REDESIGN_PLAN.md edits and untracked artwork were not staged. Use a tracked-files-only checkout/CI build for release; local public/ contains untracked design experiments that must not be manually uploaded with dist/.

## Completed checks

- All 19 tests pass: `node --test tests/*.test.mjs`.
- Production build passes: `npm run build`; search indexes 29 static pages and 2 Ghost articles.
- Preview build passes: `PUBLIC_SITE_PREVIEW=true npm run build`.
- Preview generates noindex metadata and Disallow in robots.txt; production homepage omits noindex and robots.txt allows indexing. Admin remains noindex.
- Generated local link/asset scan: 1,185 references, no missing static targets except expected Cloudflare-managed `/cdn-cgi/access/logout`. Dynamic article/API/node-check routes excluded from this static scan.
- Local 390px mobile browser: menu opens, search dialog opens/closes, Corpus Christi lookup recognizes region and offers Discord without claiming coverage. Observer region picker present. This is not a full Safari or keyboard accessibility audit.
- wrangler.jsonc keeps production D1/R2 at top level and separate preview D1/R2 under env.preview; Access audiences remain distinct.
- Access verifier pins MeshTexas issuer, requires RS256, expiry and audience, and rejects missing ACCESS_AUD.
- Middleware keeps preview API writes blocked and preview pages noindex. Retired registry APIs return 410.
- Statewide map links explicitly select region=all; planning map stays separately accessible.

## Before morning deployment

1. Fetch both branches again. Check for new Claude changes and integrate them into preview. Confirm no unresolved conflicts, then rerun tests/build if code changed.
2. Read-only Cloudflare dashboard check (not completed tonight): production branch is main, build command/output are correct, PUBLIC_SITE_PREVIEW is absent/false for production, production bindings and ACCESS_AUD match wrangler.jsonc. Verify RESEND_API_KEY and TURNSTILE_SECRET_KEY exist without displaying their values. Verify Turnstile permits production hostnames and production Access still covers admin/API admin routes.
3. Read-only deployed preview check: homepage auto-loads real packets; no layout shift; stop/retry/fallback and light/dark transitions. Check article listing, an existing article URL, comments after theme switching, and search results/keyboard shortcut. Command-line preview requests returned HTTP 403 in this session; those responses do not establish site failure or successful deployment validation.
4. Record the current successful Cloudflare production deployment ID in the launch notes/dashboard. Git baseline above is recorded; dashboard deployment ID has not been retrieved.
5. Confirm hostname behavior for meshtexas.org, www.meshtexas.org and meshtexas.net, article proxy/Ghost origin, feeds, old /connect/#observer links, and node-check links. DNS does not need to change for a normal main-branch Pages deployment; do not repoint new.meshtexas.org.
6. Obtain explicit launch authorization. Preparation did not authorize a push to main. Earlier instructions prohibit pushing/merging preview into main until superseded for launch.

## Launch, after authorization

1. Use a clean release checkout based on up-to-date main; merge the approved preview HEAD. Review the final diff and run tests plus production build. Do not include unrelated local edits or experiments.
2. Use author AND committer Adam <196335+anieto@users.noreply.github.com>; stage named files only. Verify identity with `git log -1 --format='%an <%ae> | %cn <%ce>'` before pushing.
3. Push approved release to main to trigger the existing production deployment. Wait for successful deployment; record deployed commit/deployment ID.
4. Check actual production robots.txt and response headers: public pages indexable, admin protected, preview still noindex/write-blocked. Verify production forms no longer receive preview 409.
5. Smoke-test homepage/live map, mobile navigation, search results/shortcut, community lookup, observer region examples, About contact links, articles/comments, feeds and existing deep links.
6. Submit one clearly labeled test inquiry with consent: verify Turnstile, success response and delivery to info@meshtexas.org. If testing authenticated host records/uploads, use an explicit test record and remove it afterward. No submissions were made during preparation.
7. Re-run mobile/desktop PageSpeed on production after launch; compare against the earlier preview results without treating a single score as a guarantee.

## Rollback

- First response to a material regression: restore the recorded previous successful production deployment through Cloudflare Pages. Verify it serves the intended old site and functions. Dashboard rollback availability/deployment ID must be confirmed before launch.
- Keep preview branch available for fixes. Do not delete/recreate databases, change bindings, or revert Analyzer/Ghost as part of website rollback.
- Durable Git recovery: create a reviewed rollback commit on main restoring tracked files to the recorded pre-launch commit, run the old site's required build/checks, then push with launch authorization. Do not force-push or reset the shared main branch.
- Website rollback does not undo form emails or database changes; preserve records and triage separately. No schema migrations are part of this launch preparation.
