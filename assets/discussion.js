/* True Crime Case Files: automatically load the shared repository discussion on standalone pages. */
(() => {
  const section = document.querySelector('[data-tc-discussion]');
  if (!section) return;
  const container = section.querySelector('.giscus');
  const retry = section.querySelector('.tc-discussion-retry');
  const status = section.querySelector('.tc-discussion-status');
  const root = document.documentElement;
  if (window.self !== window.top || ['embed', 'present', 'tcFramed'].some(key => root.dataset[key] === 'true')) {
    section.hidden = true;
    return;
  }
  const settings = {
    repo: section.dataset.repo, 'repo-id': section.dataset.repoId,
    category: section.dataset.category, 'category-id': section.dataset.categoryId,
    mapping: 'number', term: '1', strict: section.dataset.strict,
    'reactions-enabled': '1', 'emit-metadata': '0', 'input-position': 'top',
    theme: 'dark', lang: 'en', loading: 'eager'
  };
  function load() {
    if (container.querySelector('iframe, script')) return;
    retry.hidden = true;
    status.textContent = '';
    const script = document.createElement('script');
    script.src = 'https://giscus.app/client.js';
    for (const [key, value] of Object.entries(settings)) script.setAttribute('data-' + key, value);
    script.crossOrigin = 'anonymous';
    script.async = true;
    script.onerror = () => {
      script.remove();
      status.textContent = 'Embedded comments could not load. Use the GitHub discussion link or retry.';
      retry.hidden = false;
    };
    container.append(script);
  }
  retry.addEventListener('click', load);
  load();
})();
