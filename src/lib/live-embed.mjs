export const ANALYZER_ORIGIN = "https://analyzer.meshtexas.org";
export function embedUrl(theme) {
  return `${ANALYZER_ORIGIN}/#/live?embed=1&region=all&theme=${theme === "dark" ? "dark" : "light"}`;
}
export function readEmbedMessage(event, frameWindow) {
  if (
    !frameWindow ||
    event.source !== frameWindow ||
    event.origin !== ANALYZER_ORIGIN
  )
    return null;
  const m = event.data;
  if (!m || m.source !== "corescope-live-embed" || m.version !== 1) return null;
  if (m.type === "ready") return "ready";
  if (m.type === "transport" && ["connected", "disconnected"].includes(m.state))
    return m.state;
  if (
    m.type === "error" &&
    m.fatal === true &&
    ["init_failed", "data_unavailable"].includes(m.code)
  )
    return "error";
  return null;
}

export function shouldAutoStart({
  visible,
  pageReady = true,
  hidden,
  reducedMotion,
  saveData,
  stopped,
}) {
  return (
    pageReady && visible && !hidden && !reducedMotion && !saveData && !stopped
  );
}
