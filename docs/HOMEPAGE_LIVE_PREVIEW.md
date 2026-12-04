# Homepage live activity

The Analyzer embed is deployed and verified by its operator. Homepage integration is enabled by default on the redesign preview at https://new.meshtexas.org/. Production website promotion remains separate.

Disable for rollback with `PUBLIC_LIVE_EMBED_ENABLED=false npm run build:preview`. With that variable set to false the existing recorded preview is unchanged and the live controls stay hidden. The live iframe starts automatically when the map is visible and the tab is active, except when reduced motion or data saving is enabled. Watch live remains available for manual starts.

The parent uses `https://analyzer.meshtexas.org/#/live?embed=1&region=all&theme=light|dark` and the version 1 `corescope-live-embed` protocol in the Analyzer's `docs/live-map-embed.md`. Both origin and current iframe window are checked. Readiness reveals the map; only a connected transport is labeled live. Fatal initialization/data errors and a 35-second parent readiness timeout remove the frame and retain the recording. The timeout is longer than the Analyzer's 30-second timeout.

Stopping, leaving the viewport, hiding the tab, or leaving the page removes the iframe. It resumes automatically on return unless the visitor explicitly stopped it, loading failed, or reduced-motion/data-saving preferences prevent automatic starts. Errors require a manual retry. A theme change reloads an active frame using the new theme. The full-map link remains available. Reduced motion is handled by the existing recording controls and the Analyzer embed.

Validation: message/URL unit tests, preview build, and local browser start/stop and 35-second unavailable-map fallback checks. Hosted browser validation on new.meshtexas.org confirmed readiness and connected transport, visible real packet activity, light/dark iframe reloads, mobile layout at 390px without overflow, Stop removing the iframe, and offscreen removal. Fatal-message handling is unit tested and the unavailable-map timeout was browser tested locally. Tab-hidden cleanup and saved Analyzer preference isolation were not independently re-tested in this homepage pass; the Analyzer operator reported isolation validation. Keep the recording available for rollback by disabling the build variable.

The compact toolbar combines the activity label, short connection status, Stop/Watch live button, and full-map link. While live, the recorded caption and duplicate outer attribution are hidden; attribution remains inside the Analyzer map.
