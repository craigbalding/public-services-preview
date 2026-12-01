const root = document.querySelector('[data-explorer]');
const modules = {
  energy: () => import('./energy.mjs').then(module => module.initEnergyExplorer),
  courts: () => import('./courts.mjs?v=2').then(module => module.initCourtExplorer),
  'pub-rates': () => import('./pub-rates.mjs').then(module => module.initPubRatesExplorer),
};

if (root && modules[root.dataset.explorer]) {
  const controls = [...root.querySelectorAll('[data-explorer-enable]')];
  try {
    const init = await modules[root.dataset.explorer]();
    for (const control of controls) control.disabled = false;
    init(root);
    for (const control of controls) control.removeAttribute('data-explorer-enable');
    root.dataset.ready = 'true';
  } catch (error) {
    for (const control of controls) control.disabled = true;
    const notice = document.createElement('p');
    notice.className = 'explorer-noscript';
    notice.setAttribute('role', 'status');
    notice.textContent = 'The worked example is shown below. The interactive controls could not load; reload the page to try again.';
    root.querySelector('.explorer-header')?.after(notice);
    console.error('Interactive model could not start', error);
  }
}
