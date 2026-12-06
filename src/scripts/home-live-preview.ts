import {
  embedUrl,
  readEmbedMessage,
  shouldAutoStart,
} from "../lib/live-embed.mjs";
const figure = document.querySelector<HTMLElement>("[data-live-preview]");
if (figure?.dataset.liveEnabled === "true") {
  const stage = figure.querySelector<HTMLElement>("[data-live-stage]")!;
  const button = figure.querySelector<HTMLButtonElement>("[data-live-start]")!;
  const status = figure.querySelector<HTMLElement>("[data-live-status]")!;
  const heading = figure.querySelector<HTMLElement>("[data-live-heading]")!;
  const caption = figure.querySelector<HTMLElement>(
    "[data-recording-caption]",
  )!;
  const root = document.documentElement;
  let frame: HTMLIFrameElement | null = null;
  let visible = false;
  let stopped = false;
  let pageReady = false;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const saveData =
    (navigator as Navigator & { connection?: { saveData?: boolean } })
      .connection?.saveData === true;
  const maybeStart = () => {
    if (
      !frame &&
      shouldAutoStart({
        visible,
        pageReady,
        hidden: document.hidden,
        reducedMotion: reducedMotion.matches,
        saveData,
        stopped,
      })
    )
      start();
  };
  // Let the document and its first paint finish before loading the analyzer.
  const enableAutoStart = () => {
    const enable = () => {
      pageReady = true;
      maybeStart();
    };
    if ("requestIdleCallback" in window)
      window.requestIdleCallback(enable, { timeout: 2000 });
    else setTimeout(enable, 0);
  };
  if (document.readyState === "complete") enableAutoStart();
  else window.addEventListener("load", enableAutoStart, { once: true });
  let ready = false;
  let connected = false;
  let timeout: ReturnType<typeof setTimeout>;
  const active = (value: boolean) =>
    document.dispatchEvent(
      new CustomEvent("live-preview-active", { detail: value }),
    );
  const stop = (message = "Recorded preview") => {
    clearTimeout(timeout);
    frame?.remove();
    frame = null;
    ready = connected = false;
    heading.textContent = "Recorded network activity";
    caption.closest("figcaption")!.hidden = false;
    button.textContent = "Watch live";
    button.setAttribute("aria-pressed", "false");
    status.textContent = message;
    active(false);
  };
  function start() {
    if (document.hidden) return;
    stop();
    frame = document.createElement("iframe");
    frame.title = "Live MeshTexas network activity";
    frame.className = "homepage-live-map";
    // Keep the map measurable while loading; the recording covers it until ready.
    frame.style.visibility = "hidden";
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.src = embedUrl(root.getAttribute("data-theme"));
    stage.append(frame);
    button.textContent = "Stop live";
    button.setAttribute("aria-pressed", "true");
    status.textContent = "Connecting… recorded preview shown while loading.";
    timeout = setTimeout(() => {
      stopped = true;
      stop("Live unavailable · recorded preview shown. Try Watch live.");
    }, 35000);
  }
  button.addEventListener("click", () => {
    if (frame) {
      stopped = true;
      stop();
    } else {
      stopped = false;
      start();
    }
  });
  window.addEventListener("message", (event) => {
    const result = readEmbedMessage(event, frame?.contentWindow);
    if (!result || !frame) return;
    if (result === "error") {
      stopped = true;
      stop("Live unavailable · recorded preview shown. Try Watch live.");
      return;
    }
    if (result === "ready") {
      ready = true;
      clearTimeout(timeout);
      frame.style.visibility = "visible";
      caption.closest("figcaption")!.hidden = true;
      active(true);
    } else connected = result === "connected";
    if (ready) {
      heading.textContent = connected
        ? "Live network activity"
        : "Network activity · connecting";
      status.textContent = connected
        ? "Packets appear as they arrive."
        : "Reconnecting to live activity…";
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && frame)
      stop("Recorded preview · live resumes when visible.");
    else maybeStart();
  });
  window.addEventListener("pagehide", () => stop());
  new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    if (!visible && frame)
      stop("Recorded preview · live resumes when visible.");
    else maybeStart();
  }).observe(stage);
  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches && frame)
      stop("Recorded preview · choose Watch live to connect.");
    else maybeStart();
  });
  new MutationObserver(() => {
    if (frame) start();
  }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  figure.querySelector<HTMLElement>(".live-preview-actions")!.hidden = false;
  button.setAttribute("aria-pressed", "false");
  if (reducedMotion.matches || saveData)
    status.textContent = "Recorded preview · choose Watch live to connect.";
}
