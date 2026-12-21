function toggleTheme() {
  const root = document.documentElement;
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try {
    localStorage.setItem('sternsinger_theme', root.dataset.theme);
  } catch {}
}
(() => {
  let theme;
  try {
    theme = localStorage.getItem('sternsinger_theme');
  } catch {}
  document.documentElement.dataset.theme =
    theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
})();
