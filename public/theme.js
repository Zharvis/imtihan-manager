// Applies the saved theme before the first paint. A file of its own, because the
// content security policy blocks inline scripts. src/client/lib/theme.ts uses it.
window.applyTheme = (theme) => {
  if (theme !== "dark" && theme !== "system") theme = "light";
  document.documentElement.dataset.theme = theme;
  // Two tags, for a light and a dark system.
  const colors = { light: "#ffffff", dark: "#171717" };
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    const system = meta.media.includes("dark") ? "dark" : "light";
    meta.content = colors[theme === "system" ? system : theme];
  }
  window.dispatchEvent(new Event("themechange"));
};

try {
  window.applyTheme(localStorage.getItem("theme"));
} catch {
  window.applyTheme("light");
}
// Another tab changed it.
window.addEventListener("storage", ({ key, newValue }) => {
  if (key === "theme") window.applyTheme(newValue);
});
