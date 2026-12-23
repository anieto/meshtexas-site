// Runs in the head before paint so the saved/system theme applies immediately.
(function () {
  var preference = "system";
  var media = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  function normalize(value) {
    return value === "light" || value === "dark" ? value : "system";
  }
  try { preference = normalize(localStorage.getItem("meshtexas-theme")); } catch {}
  function apply() {
    var theme = preference === "system" ? (media && media.matches ? "dark" : "light") : preference;
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.themePreference = preference;
    document.documentElement.style.colorScheme = theme;
    document.dispatchEvent(new Event("meshtexas:themechange"));
  }
  window.MeshTexasTheme = {
    setPreference: function (value) {
      preference = normalize(value);
      try { localStorage.setItem("meshtexas-theme", preference); } catch {}
      apply();
    }
  };
  function systemChanged() { if (preference === "system") apply(); }
  if (media) {
    if (media.addEventListener) media.addEventListener("change", systemChanged);
    else if (media.addListener) media.addListener(systemChanged);
  }
  apply();
})();
