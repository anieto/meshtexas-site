// Explicit All-region entry resets a previously selected regional map view.
const liveMapBase = "https://analyzer.meshtexas.org/#/live";

export const regionalLiveMap = (region: string) =>
  `${liveMapBase}?region=${encodeURIComponent(region)}`;

export const site = {
  liveMap: `${liveMapBase}?region=all`,
  analyzer: "https://analyzer.meshtexas.org/#/home",
  planningMap: "https://livemap.meshtexas.org",
  discord: "https://discord.gg/MCEbb56CPa",
  email: "info@meshtexas.org",
};

export const isPreview =
  import.meta.env.DEV ||
  import.meta.env.PUBLIC_SITE_PREVIEW === "true" ||
  (import.meta.env.CF_PAGES === "1" &&
    import.meta.env.CF_PAGES_BRANCH !== "main");
