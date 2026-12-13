/** Estilo y guion del informe. Va todo adentro de la página: se abre sin conexión. */
export const REPORT_STYLE = `
:root { color-scheme: light dark; --page: #f3f5f4; --card: #ffffff; --ink: #16242b; --soft: #55666d; --line: #d8dfdd; --accent: #2b6f77; --track: #e6ebea; }
@media (prefers-color-scheme: dark) { :root { --page: #0d1b24; --card: #142631; --ink: #e8e2d0; --soft: #a3afb0; --line: #2a3d48; --accent: #7cc0c4; --track: #22353f; } }
* { box-sizing: border-box; }
html { scroll-behavior: smooth; scroll-padding-top: 16px; }
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }
body { margin: 0; background: var(--page); color: var(--ink); font: 16px/1.55 system-ui, sans-serif; }
main { max-width: 1080px; margin: 0 auto; padding: 40px 20px 96px; }
h1 { font: 600 34px/1.15 Georgia, serif; margin: 0 0 8px; text-wrap: balance; }
h2 { font: 600 25px/1.2 Georgia, serif; margin: 64px 0 8px; }
h3 { font-size: 16px; margin: 0; }
#unicas h3 { margin-top: 24px; }
p { margin: 0 0 12px; max-width: 68ch; }
a { color: var(--accent); }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.soft { color: var(--soft); }
.small { font-size: 14px; }
nav ul { display: flex; flex-wrap: wrap; gap: 4px 20px; padding: 0; margin: 16px 0 0; list-style: none; font-size: 15px; }
.figures { display: flex; flex-wrap: wrap; gap: 12px 48px; margin: 24px 0 32px; }
.figures div { max-width: 24ch; }
.figures strong { display: block; font-size: 32px; line-height: 1.1; font-weight: 600; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: 16px; margin: 16px 0 32px; }
.card { background: var(--card); border-radius: 10px; padding: 16px; }
.card figure { margin: 12px 0 0; }
figcaption, .who { display: flex; align-items: center; gap: 8px; font-size: 14px; color: var(--soft); }
.swatch { flex: none; width: 10px; height: 10px; border-radius: 3px; }
.hist { display: block; width: 100%; height: auto; margin-top: 4px; }
.hist .base { stroke: var(--line); stroke-width: 1; }
.hist .start { fill: var(--ink); }
.hist g:hover rect { fill: var(--track); }
.ends { display: flex; justify-content: space-between; gap: 16px; font-size: 13px; color: var(--soft); margin-top: 4px; }
.ends span:last-child { text-align: right; }
.scroll { overflow-x: auto; }
table { border-collapse: collapse; font-size: 14px; width: 100%; }
th, td { text-align: left; padding: 6px 16px 6px 0; border-bottom: 1px solid var(--line); vertical-align: top; font-weight: 400; }
thead th { color: var(--soft); }
td.n, th.n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
details > summary { cursor: pointer; }
ul.plain { list-style: none; padding: 0; margin: 12px 0; }
ul.plain > li { padding: 10px 0; border-bottom: 1px solid var(--line); }
.seeds a { margin-right: 8px; white-space: nowrap; }
.choice { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); gap: 8px 24px; padding: 10px 0; border-top: 1px solid var(--line); align-items: center; }
@media (max-width: 640px) { .choice { grid-template-columns: 1fr; } }
.bar { display: grid; grid-template-columns: 1fr 88px; gap: 10px; align-items: center; font-size: 13px; font-variant-numeric: tabular-nums; }
.bar i { display: block; height: 8px; border-radius: 0 4px 4px 0; min-width: 1px; }
.legend { display: flex; flex-wrap: wrap; gap: 4px 20px; margin: 12px 0; }
.run { background: var(--card); border-radius: 10px; margin: 8px 0; }
.run > summary { padding: 12px 16px; display: flex; flex-wrap: wrap; gap: 2px 20px; align-items: baseline; list-style: none; }
.run > summary::-webkit-details-marker { display: none; }
.run > summary strong { font-family: Georgia, serif; font-size: 18px; }
.run[open] > summary { border-bottom: 1px solid var(--line); }
.life { padding: 8px 16px 20px; }
.year { display: grid; grid-template-columns: 56px repeat(var(--cols), minmax(0, 1fr)); gap: 4px 24px; padding: 8px 0; border-bottom: 1px solid var(--line); }
.year > span { color: var(--soft); font-size: 14px; font-variant-numeric: tabular-nums; padding-top: 2px; }
.year p { margin: 0 0 6px; font: 16px/1.45 Georgia, serif; }
.year p.quiet { font: 14px/1.45 system-ui, sans-serif; color: var(--soft); }
.year p .swatch { display: none; }
.heads { position: sticky; top: 0; background: var(--card); z-index: 1; }
@media (max-width: 640px) {
  .year { grid-template-columns: 1fr; }
  .year p .swatch { display: inline-block; margin-right: 8px; }
}
#tip { position: fixed; pointer-events: none; background: var(--ink); color: var(--page); font-size: 13px; padding: 4px 8px; border-radius: 6px; opacity: 0; z-index: 9; }
`

export const REPORT_SCRIPT = `
const tip = document.getElementById('tip');
addEventListener('pointermove', (event) => {
  const mark = event.target instanceof Element ? event.target.closest('[data-tip]') : null;
  tip.style.opacity = mark ? 1 : 0;
  if (!mark) return;
  tip.textContent = mark.dataset.tip;
  tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, event.clientX + 12)) + 'px';
  tip.style.top = Math.max(8, event.clientY - 34) + 'px';
});
function openRun() {
  const run = location.hash.startsWith('#corrida-') && document.getElementById(location.hash.slice(1));
  if (!run) return;
  run.open = true;
  run.scrollIntoView();
}
addEventListener('hashchange', openRun);
addEventListener('click', (event) => {
  const link = event.target instanceof Element ? event.target.closest('a[href^="#corrida-"]') : null;
  if (link && link.getAttribute('href') === location.hash) openRun();
});
openRun();
`
