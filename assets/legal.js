(() => {
  const page = document.body;
  const themeButton = document.getElementById('themeToggle');
  const icon = themeButton.querySelector('i');
  function setTheme(dark) {
    page.dataset.theme = dark ? 'dark' : 'light';
    icon.className = dark ? 'fas fa-sun' : 'fas fa-moon';
    themeButton.setAttribute('aria-pressed', String(dark));
  }
  try { setTheme(localStorage.getItem('theme') === 'dark'); } catch { setTheme(false); }
  themeButton.addEventListener('click', () => {
    setTheme(page.dataset.theme !== 'dark');
    try { localStorage.setItem('theme', page.dataset.theme); } catch { /* The current page still reflects the choice. */ }
  });

  const buttons = [...page.querySelectorAll('[data-select-lang]')];
  const sections = [...page.querySelectorAll('[data-lang]')];
  function selectLanguage(lang) {
    for (const button of buttons) {
      const selected = button.dataset.selectLang === lang;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    }
    for (const section of sections) section.classList.toggle('active', section.dataset.lang === lang);
  }
  for (const button of buttons) button.addEventListener('click', () => selectLanguage(button.dataset.selectLang));
  if (buttons.length) selectLanguage('en');
  page.classList.add('has-policy-controls');
})();
