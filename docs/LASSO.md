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
- `public/data/known-channels.json` is read by the MeshTexas CoreScope build;
  once the directory exists it will be generated from D1 in the same format.

## Database

- Migration 0014 removed the retired public registry's data: `edit_requests`
  and `deletion_requests` are dropped and `repeaters` is emptied but kept,
  because `host_assets.repeater_id` still references it.
