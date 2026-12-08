// Applies the saved theme before first paint, so a dark-mode visit never flashes light.
// A file, not an inline script: the app's CSP is script-src 'self'. Keep the key and values
// in step with components/theme-provider.tsx (storageKey "theme": "light" | "dark" | "system").
(function () {
  try {
    var stored = localStorage.getItem("theme");
    var theme = stored === "light" || stored === "dark" ? stored : null;
    if (!theme)
      theme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    document.documentElement.classList.add(theme);
    document.documentElement.style.colorScheme = theme;
  } catch {
    // Storage blocked: the provider applies the theme once React mounts.
  }
})();
