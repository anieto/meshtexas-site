# MeshTexas emblem-only logo

Extracted from the approved Primary horizontal · Lone Star artwork, with its original Texas shape, star, and mesh intact. No lettering. One artwork works on light and dark backgrounds.

- Transparent square canvas with padding for rounded-square/squircle presentation.
- PNG sizes: 16, 32, 48, 64, 128, 180, 192, 256, 512 and 1024 pixels.
- favicon.ico includes 16, 32 and 48 pixel sizes.
- SVG is a square viewport around the existing embedded PNG artwork, not newly traced vector paths. It is self-contained.
- Use PNG 1024 as the general master; 180 for an Apple touch icon, 192/512 for web app icon candidates. Platform-specific opaque backgrounds/maskable exports are separate deliverables.
- The detailed mesh naturally loses detail at favicon sizes; the Texas silhouette and white star carry recognition.

These exports do not replace the website favicon or current header logo automatically. For a squircle, use the square asset within the platform's icon container; no baked-in corner mask is needed.

## Animated packet variants

Animated WebP (256px) and GIF (128px) are available as `meshtexas-emblem-animated` with optional `-blue-light` and `-blue-dark` suffixes. One packet travels along three existing mesh chains in a 14.4-second loop, including brief pauses. No text or emblem geometry was changed. GIF has binary transparency; WebP preserves smoother alpha edges. Colored variants use light blue #cde1f1 / dark blue #243e54 backgrounds. Static PNG remains the fallback for reduced motion and unsupported views. These exports do not add GIF support to NodeScope; that requires a separate app change.

Approved December 4, 2026: enlarged emblem scale, transparent and solid light/dark blue tiles, static and animated. Gallery: `/previews/logo-review`. Regenerate animations using `python3 scripts/brand/export-emblem-animation.py` (requires rsvg-convert and ImageMagick). The master square SVG preserves the existing raster artwork with a clipped viewport; it is not a traced vector.

## Named square lockups (saved December 4, 2026)

- `meshtexas-emblem-named-light|dark`: approved original wordmark below the emblem.
- `meshtexas-emblem-mt-corner-light|dark`: orange/blue MT in the open upper-right corner.
- Each has a 1024px static PNG, a self-contained SVG composition, a 256px animated WebP, and a 128px animated GIF. Lettering is static; the packet follows the same three routes as the emblem-only version.
- Backgrounds match the emblem-only light/dark blue tiles. Use the static PNG as the reduced-motion fallback. Name-above experiments are not part of the approved set.

## Current approved animation

Use the versioned `motion-v5/` GIF/WebP downloads for the current high-contrast, constant-speed treatment. Longer chains take longer to traverse; pulse and pause durations are equal after every chain. The gallery and site header now use the same shared renderer. Previous animation folders remain archived for rollback.

Dark icon tiles now use #52758f steel blue. Matching static dark PNGs are in motion-v5; original dark tiles remain available in the parent folder.
