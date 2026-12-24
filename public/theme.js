// Applies the theme chosen on the main page to the example pages, before anything is drawn.
// src/ui/ThemeChoice.tsx saves it.
try {
  document.documentElement.dataset.theme = localStorage.getItem("seepipe-theme") ?? "auto";
} catch {
  // Storage can be blocked. The device's own setting then decides.
}
