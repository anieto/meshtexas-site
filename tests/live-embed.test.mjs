import { test } from "node:test";
import assert from "node:assert/strict";
import {
  embedUrl,
  readEmbedMessage,
  ANALYZER_ORIGIN,
} from "../src/lib/live-embed.mjs";
const frame = {};
const message = (data, overrides = {}) => ({
  origin: ANALYZER_ORIGIN,
  source: frame,
  data: { source: "corescope-live-embed", version: 1, ...data },
  ...overrides,
});
test("embed URL explicitly selects isolated live mode, All, and theme", () => {
  assert.equal(
    embedUrl("dark"),
    `${ANALYZER_ORIGIN}/#/live?embed=1&region=all&theme=dark`,
  );
  assert.ok(embedUrl(null).endsWith("theme=light"));
});
test("accept only the expected origin, current iframe window and protocol", () => {
  assert.equal(readEmbedMessage(message({ type: "ready" }), frame), "ready");
  for (const overrides of [
    { origin: "https://example.com" },
    { source: {} },
    { data: null },
    { data: { source: "corescope-live-embed", version: 2, type: "ready" } },
  ])
    assert.equal(
      readEmbedMessage(message({ type: "ready" }, overrides), frame),
      null,
    );
  assert.equal(readEmbedMessage(message({ type: "ready" }), null), null);
});
test("transport is distinct from readiness and only known fatal errors trigger fallback", () => {
  for (const state of ["connected", "disconnected"])
    assert.equal(
      readEmbedMessage(message({ type: "transport", state }), frame),
      state,
    );
  assert.equal(
    readEmbedMessage(message({ type: "transport", state: "other" }), frame),
    null,
  );
  assert.equal(
    readEmbedMessage(
      message({ type: "error", code: "data_unavailable", fatal: true }),
      frame,
    ),
    "error",
  );
  assert.equal(
    readEmbedMessage(
      message({ type: "error", code: "init_failed", fatal: true }),
      frame,
    ),
    "error",
  );
  assert.equal(
    readEmbedMessage(
      message({ type: "error", code: "init_failed", fatal: false }),
      frame,
    ),
    null,
  );
});

test("automatic live activity respects visibility, preferences and explicit stops", async () => {
  const { shouldAutoStart } = await import("../src/lib/live-embed.mjs");
  const state = {
    visible: true,
    hidden: false,
    reducedMotion: false,
    saveData: false,
    stopped: false,
  };
  assert.equal(shouldAutoStart(state), true);
  for (const override of [
    { visible: false },
    { hidden: true },
    { reducedMotion: true },
    { saveData: true },
    { stopped: true },
  ])
    assert.equal(shouldAutoStart({ ...state, ...override }), false);
});

// The visible preview must not wait for a page-load or idle callback gate.
test("visible map starts without a page-load readiness prerequisite", async () => {
  const { shouldAutoStart } = await import("../src/lib/live-embed.mjs");
  assert.equal(shouldAutoStart({ visible: true, hidden: false, reducedMotion: false, saveData: false, stopped: false }), true);
});
