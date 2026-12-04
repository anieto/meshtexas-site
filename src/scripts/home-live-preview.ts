import { embedUrl, readEmbedMessage } from "../lib/live-embed.mjs";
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
  let ready = false;
  let connected = false;
  let timeout: ReturnType<typeof setTimeout>;
  const active = (value: boolean) =>
    document.dispatchEvent(
      new CustomEvent("live-preview-active", { detail: value }),
    );
  const stop = (message = "Recorded preview · live activity stopped.") => {
    clearTimeout(timeout);
    frame?.remove();
    frame = null;
    ready = connected = false;
    heading.textContent = "Recorded network activity";
    caption.hidden = false;
    button.textContent = "Watch live activity";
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
    button.textContent = "Stop live activity";
    button.setAttribute("aria-pressed", "true");
    status.textContent =
      "Connecting to live activity… Recording shown while the map loads.";
    timeout = setTimeout(
      () =>
        stop(
          "Live map unavailable. Showing the recorded preview; you can try again.",
        ),
      35000,
    );
  }
  button.addEventListener("click", () => (frame ? stop() : start()));
  window.addEventListener("message", (event) => {
    const result = readEmbedMessage(event, frame?.contentWindow);
    if (!result || !frame) return;
    if (result === "error") {
      stop(
        "Live map unavailable. Showing the recorded preview; you can try again.",
      );
      return;
    }
    if (result === "ready") {
      ready = true;
      clearTimeout(timeout);
      frame.style.visibility = "visible";
      caption.hidden = true;
      active(true);
    } else connected = result === "connected";
    if (ready) {
      heading.textContent = connected
        ? "Live network activity"
        : "Network activity · connecting";
      status.textContent = connected
        ? "Live connection open · packets appear as they arrive."
        : "Connection interrupted or not yet open · waiting to connect.";
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && frame)
      stop(
        "Live activity stopped while this tab was hidden. Choose Watch live activity to reconnect.",
      );
  });
  window.addEventListener("pagehide", () => stop());
  new IntersectionObserver((entries) => {
    if (!entries[0].isIntersecting && frame)
      stop(
        "Live activity stopped while the map was offscreen. Choose Watch live activity to reconnect.",
      );
  }).observe(figure);
  new MutationObserver(() => {
    if (frame) start();
  }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  figure.querySelector<HTMLElement>(".live-preview-actions")!.hidden = false;
  button.setAttribute("aria-pressed", "false");
}
