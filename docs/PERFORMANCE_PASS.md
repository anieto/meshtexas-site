# Preview performance pass — December 6, 2026

Baseline: mobile PageSpeed report 8rsmxqyejb9t75zu9tcfjm (55 performance; FCP 8.5s; LCP 16.9s; TBT 160ms; CLS 0). These are simulated results, not field measurements.

## Changes

- Header-specific transparent WebP artwork, 840px wide: light 377,284 → 34,670 bytes; dark 372,090 → 35,060 bytes. Original brand masters remain available.
- Map still converted to WebP (about 134KB → 92KB). Recorded animation downloads only when requested; it no longer competes with live startup.
- Live auto-start waits for window load plus an idle callback (2s maximum idle wait), while still requiring viewport visibility and respecting reduced motion, data saving, and explicit stops. Manual Watch live remains available.
- Removed unconditional OTF font preload. Converted both complete fonts to WOFF2; previews and the sample label use system fonts unless Monaspace is selected. Code examples retain Monaspace.
- Mesh texture embedded in CSS to remove its separate request and late discovery; geometry and opacity unchanged.
- Light-mode orange contrast is at least 4.91:1 on all three section backgrounds; dark-mode contrast remains at least 6.82:1. Added underlines to inline/standalone text links flagged by the review.
- A generated robots.txt returns plain text, disallowing preview indexing and allowing production indexing. Preview noindex headers/meta remain in place.

## Validation and remaining checks

Preview build and 18 unit tests passed, including the new pre-load auto-start guard. Browser checks covered desktop/mobile, both themes, font preference, and manual recording playback. Localhost cannot receive authenticated embed messages because it is outside the analyzer parent-origin allowlist; verify real live readiness on the deployed preview.

Repeat mobile PageSpeed after deployment to measure actual score/LCP improvement. File savings are measured on disk and are not equivalent to transferred-byte savings under compression. Analyzer iframe scripts/styles/API responses (and its legacy logo request) remain separate optimization work. No analyzer deployment/config changes were made in this pass. Do not remove preview noindex restrictions to improve the SEO score.

## Live-preview startup adjustment

Removed the website window-load/idle prerequisite after the Analyzer batching deployment. A visible map now starts connecting immediately through IntersectionObserver, while still respecting reduced motion, data saving, hidden tabs and explicit stops. The Analyzer continues to batch marker rendering. This prioritizes time to live activity rather than delaying the map to improve a loading score.

## Analyzer connection hint

The homepage includes a preconnect to https://analyzer.meshtexas.org, allowing the browser to establish the iframe origin connection while parsing the document. Other pages do not request an unused preconnection. No crossorigin attribute is added because the destination is an iframe navigation, rather than an anonymous font/CORS resource. This is a browser hint, not a guarantee of a particular startup time saving; the visible-map startup/readiness behavior is unchanged.
