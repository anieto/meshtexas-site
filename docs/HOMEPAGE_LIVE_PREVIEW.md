# Homepage live activity

The Analyzer embed is deployed and verified by its operator. Homepage integration is enabled by default; hosted integration checks follow publication to the redesign preview.

Disable for rollback with `PUBLIC_LIVE_EMBED_ENABLED=false npm run build:preview`. With that variable set to false the existing recorded preview is unchanged and the live controls stay hidden. No iframe is loaded before a visitor chooses Watch live activity.

The parent uses `https://analyzer.meshtexas.org/#/live?embed=1&region=all&theme=light|dark` and the version 1 `corescope-live-embed` protocol in the Analyzer's `docs/live-map-embed.md`. Both origin and current iframe window are checked. Readiness reveals the map; only a connected transport is labeled live. Fatal initialization/data errors and a 35-second parent readiness timeout remove the frame and retain the recording. The timeout is longer than the Analyzer's 30-second timeout.

Stopping, leaving the viewport, hiding the tab, or leaving the page removes the iframe. Reconnection after those stops requires another click. A theme change reloads an active frame using the new theme. The full-map link remains available. Reduced motion is handled by the existing recording controls and the Analyzer embed.

Validation: message/URL unit tests, preview build, and local browser start/stop and 35-second unavailable-map fallback checks. Full ready/transport/error integration with the deployed Analyzer remains pending. Before enabling on new.meshtexas.org, verify the origin allowlist, real packet traffic, failure fallback, light/dark transitions, mobile layout, offscreen/tab cleanup and absence of saved-preference changes. Keep the recording available for rollback by disabling the build variable.
