/* ============================================================
   HOJA PARA APROBAR FOTOS (skill /fotos, paso 4)
   Lee _trabajo/fotos/propuesta.json y arma _trabajo/fotos/hoja.html:
   cada foto numerada, sobre el mismo fondo oscuro de la tienda,
   con los productos que la usarían y de dónde salió.
   Uso: node scripts/fotos/hoja.mjs
   ============================================================ */
import { readFileSync, writeFileSync } from 'node:fs';

const raiz = new URL('../../', import.meta.url);
const P = JSON.parse(readFileSync(new URL('_trabajo/fotos/propuesta.json', raiz), 'utf8'));
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const dominio = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u || ''; } };
// la hoja está en _trabajo/fotos/: las rutas de la propuesta son desde la raíz del proyecto
const rel = (a) => a.replace(/^_trabajo\/fotos\//, '');

const tarjetas = P.fotos.map((f) => `
  <article class="${f.aprobada === false ? 'no' : f.aprobada === true ? 'si' : ''}">
    <div class="foto"><b>${f.n}</b><img src="${esc(rel(f.archivo))}" alt=""></div>
    <h2>${esc(f.nombre)}</h2>
    <p>${f.ids.length} producto${f.ids.length > 1 ? 's' : ''} · <a href="${esc(f.fuente)}">${esc(dominio(f.fuente))}</a></p>
    ${(f.extras || []).length ? `<div class="extras">${f.extras.map((a) => `<img src="${esc(rel(a))}" alt="">`).join('')}</div>` : ''}
    ${f.nota ? `<p class="nota">${esc(f.nota)}</p>` : ''}
    <ul>${f.ids.map((id) => `<li>${esc(id)}</li>`).join('')}</ul>
  </article>`).join('');

const sin = (P.sin_foto || []).map((s) => `<li><b>${esc(s.nombre || s.ids.join(', '))}</b> — ${esc(s.motivo)}</li>`).join('');

writeFileSync(new URL('_trabajo/fotos/hoja.html', raiz), `<!doctype html>
<html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Fotos para aprobar</title>
<style>
  body{margin:0;background:#000;color:#fff;font:15px/1.4 Inter,system-ui,sans-serif;padding:24px 16px 60px}
  h1{font-weight:300;font-size:34px;letter-spacing:-.03em;margin:0 0 6px}
  .lead{color:#8f8f8f;margin:0 0 24px;max-width:720px}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:18px}
  article{border:1px solid #232323;padding:12px}
  article.si{border-color:#2E8CFF}
  article.no{opacity:.35}
  .foto{position:relative;aspect-ratio:1;background:#0b0b0b}
  .foto img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;padding:8%;box-sizing:border-box}
  .foto b{position:absolute;left:10px;top:8px;font:500 22px/1 ui-monospace,monospace;color:#2E8CFF;z-index:1}
  h2{font-size:15px;font-weight:500;margin:10px 0 4px}
  p{margin:0;color:#8f8f8f;font-size:13px}
  a{color:#cfcfcf}
  .nota{color:#e0b44c;margin-top:4px}
  .extras{display:flex;gap:6px;margin-top:8px}
  .extras img{width:56px;height:56px;object-fit:contain;background:#0b0b0b;padding:4px}
  ul{margin:6px 0 0;padding:0;list-style:none;font:11px/1.5 ui-monospace,monospace;color:#5a5a5a;word-break:break-all}
  .sin{margin-top:36px;color:#8f8f8f}
  .sin h2{color:#fff;font-size:18px}
</style>
<h1>Fotos para aprobar (${P.fotos.length})</h1>
<p class="lead">Se ven igual que en la tienda: sobre el fondo oscuro, con el mismo margen. Dime los números que NO van (o cuál cambiar) y el resto se aprueba.</p>
<div class="grid">${tarjetas}</div>
${sin ? `<section class="sin"><h2>Sin foto por ahora</h2><ul>${sin}</ul></section>` : ''}
</html>
`);
console.log('Hoja lista: _trabajo/fotos/hoja.html');
