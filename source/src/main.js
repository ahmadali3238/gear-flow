import { boot } from './app.js';

const mock = new URLSearchParams(location.search).has('mock');
(async () => {
  let data;
  if (mock) {
    const { createData } = await import('./data-mock.js');
    const { seed } = await import('./seed.js');
    data = createData(seed());
    window.__kc = data;
  } else {
    const cfg = window.KC_CONFIG;
    if (!cfg || !cfg.apiKey) { document.getElementById('main').innerHTML = '<section class="wrap"><p class="note">This app is not connected to its database yet.</p></section>'; return; }
    const { createData } = await import('./data-firebase.js');
    data = createData(cfg);
  }
  boot(data);
  if ('serviceWorker' in navigator && !mock) navigator.serviceWorker.register('./sw.js').catch(() => {});
})();
