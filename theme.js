(() => {
  'use strict';

  const storageKey = 'mm-theme';
  let theme = 'light';
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === 'dark' || saved === 'light') theme = saved;
  } catch (_) {}

  function applyTheme(nextTheme, save) {
    theme = nextTheme;
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    if (save) {
      try {
        localStorage.setItem(storageKey, theme);
      } catch (_) {}
    }
    document.querySelectorAll('[data-theme-toggle]').forEach(button => {
      const targetTheme = theme === 'dark' ? 'light' : 'dark';
      const label = `Switch to ${targetTheme} mode`;
      const icon = button.querySelector('i');
      if (icon) icon.className = theme === 'dark' ? 'bi bi-sun-fill' : 'bi bi-moon-stars-fill';
      button.setAttribute('aria-label', label);
      button.setAttribute('title', label);
      button.setAttribute('aria-pressed', String(theme === 'dark'));
    });
  }

  applyTheme(theme, false);
  document.addEventListener('DOMContentLoaded', () => {
    applyTheme(theme, false);
    document.querySelectorAll('[data-theme-toggle]').forEach(button => {
      button.addEventListener('click', () => applyTheme(theme === 'dark' ? 'light' : 'dark', true));
    });
  });
  window.addEventListener('storage', event => {
    if (event.key === storageKey && (event.newValue === 'dark' || event.newValue === 'light')) {
      applyTheme(event.newValue, false);
    }
  });
})();
