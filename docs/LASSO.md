# Lasso, recommended settings, and the channel & room directory

Working notes for the feature branch(es) `lasso/*`. Lasso itself (the radio
setup code) will live in its own MIT repo; this site hosts the pages, the
directory data, and a pinned Lasso release.

## Pages and the existing patterns they reuse

Build new pages only from what the redesign already has (`src/styles/redesign.css`,
`src/components/Layout.astro`). No new colors, fonts, or card styles.

- `/settings` (recommended Texas settings): `site-shell guide-layout` with
  `guide-nav` + `guide-content`, `page-intro`, `eyebrow`, `hero-sub`,
  `inline-notes`, `action-row`, `btn btn-primary`, as on `/get-started`.
- `/lasso`: same guide layout as `/settings` (steps down the side nav).
- `/channels`: `region-directory`, `directory-toolbar`, `directory-group`,
  `directory-region-title`, as on `/communities` (search box + region groups).
- `/admin/directory`: the `/admin/hosts` layout and its admin form styles.
- Suggestion form: reuse the form styles from `HostInquiryForm.astro`
  (Turnstile already wired there).

Visual check for every new page: Chrome, next to its model page above, at desktop
and 375px wide, light and dark theme.

## Data

- `src/data/recommended-settings.mjs` is the single source for radio settings,
  path hash, advert intervals, the repeater commands Lasso sends, and the limits
  Lasso enforces. Built to `/data/recommended-settings.json` (CORS open).
- Repeater CLI commands and limits come from upstream MeshCore
  `src/helpers/CommonCLI.cpp` and `CommonRadioPrefs.cpp` (checked Dec 2026):
  `set radio f,bw,sf,cr` (reboot to apply), `set tx`, `set path.hash.mode`
  (0/1/2 = 1/2/3-byte), `set advert.interval` (minutes, 60–240 or 0),
  `set flood.advert.interval` (hours, 3–168 or 0). Node names are at most 31 bytes.
- `/data/known-channels.json` is read by the MeshTexas CoreScope build
  (`knownChannelsUrl`). It is generated from D1 by
  `functions/data/known-channels.json.js`, in the same format as the old static file.

## Database

- Migration 0014 removed the retired public registry's data: `edit_requests`
  and `deletion_requests` are dropped and `repeaters` is emptied but kept,
  because `host_assets.repeater_id` still references it.
- Migrations 0015 (directory tables) and 0016 (seed) must be applied to the
  production D1 **before** the Phase 1 code deploys: `/data/known-channels.json`
  is generated from `directory_entries` now, and the analyzer reads it.
- Region codes are validated in `functions/_shared/directory.js` against
  `src/data/observer-regions.mjs` (+ `TX` for statewide), with no CHECK
  constraint, so a new region needs no migration here.

## Admin

- `/admin/directory` (Access): add, edit, hide or delete entries; find a room on
  the analyzer to fill in its key; "Check activity" stores the last message or
  advert the analyzer saw; "Channels heard but not listed" is a hint only.
- On preview hosts, writes are allowed only under `/api/admin/directory`
  (preview D1). Every other preview write still returns 409.
