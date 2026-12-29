import './app.css';
import { App } from './ui/app';
import { installTooltips } from './ui/dom';
import { loadSettings, settings } from './core/settings';
import { preloadArt } from './ui/render/artLoader';

loadSettings();
document.documentElement.style.setProperty('--font-scale', String(settings().fontScale));
installTooltips();
const root = document.getElementById('app')!;
const app = new App(root);

/** Wait for the painted artwork before the first screen, so nothing is drawn with stand-ins. */
function boot(): void {
  const splash = document.createElement('div');
  splash.className = 'boot';
  splash.innerHTML = '<div class="boot-title">Chronicles of Aether</div><div class="boot-text">Loading the artwork…</div><div class="boot-bar"><div></div></div>';
  document.body.appendChild(splash);
  const bar = splash.querySelector<HTMLElement>('.boot-bar > div')!;
  const text = splash.querySelector<HTMLElement>('.boot-text')!;
  preloadArt((done, total) => { bar.style.width = `${Math.round((done / total) * 100)}%`; }).then((ok) => {
    if (ok) { splash.remove(); app.showMenu(); return; }
    text.textContent = 'Some artwork could not be loaded. Check your connection and try again.';
    const retry = document.createElement('button');
    retry.className = 'btn'; retry.textContent = 'Try again';
    retry.onclick = () => { splash.remove(); boot(); };
    splash.appendChild(retry);
  });
}
boot();
// Exposed for debugging in the browser console.
(window as any).aether = app;
window.addEventListener('beforeunload', (e) => {
  if (app.state) { e.preventDefault(); e.returnValue = ''; }
});
