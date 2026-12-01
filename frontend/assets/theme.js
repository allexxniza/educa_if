(() => {
  const saved = localStorage.getItem('educaif-theme');
  const theme = saved === 'dark' || saved === 'light' ? saved : 'light';
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
})();
