/* ============================================================
   PANEL DEL ADMINISTRADOR (lógica)
   Se monta sobre el HTML de components/AdminPanel.jsx.
   Todo se guarda en Supabase; al guardar, la tienda se actualiza
   para todos los clientes (vía /api/revalidar).
   ============================================================ */
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL } from './config';
import { fotoIncluida } from './fotos-incluidas';
import { ORDEN_CATEGORIAS, CODIGO_CAT, parseLista, comoTexto, specsDe, normalizarAjustes, margen, calcularPrecio, faltaParaArmador, lineaSpecs, margenesParaGuardar, ESCALA_SUGERIDA, GANANCIA_MIN_SUGERIDA, nombreCorto } from './catalogo';
import { pesos, sinTildes } from './util';
import LECTORES from './lectores';
import { montarPedidos } from './pedidos';
import { nombreNuevo } from './nombres';
import { planearReemplazo } from './reemplazo';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ahora = () => new Date().toISOString();

let sb = null;
export const cliente = () => (sb ||= createClient(SUPABASE_URL, SUPABASE_KEY));

/* ---------- datos en Supabase ---------- */
const DATOS = {
  lista: '', ajustes: normalizarAjustes(), fotos: {}, mercado: {},
  async iniciar() {
    const c = cliente();
    const [p, a, f] = await Promise.all([
      c.from('productos').select('*').order('orden'),
      c.from('ajustes').select('*').eq('id', 1).maybeSingle(),
      c.from('fotos').select('producto_id,url'),
    ]);
    if (p.error) throw p.error;
    this.lista = comoTexto(p.data);
    // la columna precio_fijo existe solo después de correr supabase/04-precio-fijo.sql
    this.conFijo = p.data.length ? 'precio_fijo' in p.data[0] : false;
    // precio que puso el robot semanal (columna de supabase/07-precio-mercado.sql)
    this.mercado = Object.fromEntries(p.data.filter((r) => r.precio_mercado > 0 || r.mercado_ref)
      .map((r) => [r.id, { precio: r.precio_mercado || 0, ref: r.mercado_ref || '', fecha: r.mercado_fecha || '' }]));
    const x = a.data || {};
    this.ajustes = normalizarAjustes({ margenBase: x.margen_base != null ? +x.margen_base : undefined, margenes: x.margenes || {}, redondeo: x.redondeo ?? undefined, fecha: x.fecha_lista || null });
    this.fotos = Object.fromEntries((f.data || []).map((r) => [r.producto_id, r.url]));
  },
  async guardarLista(t) {
    const c = cliente(), { items } = parseLista(t);
    const rows = items.map((p, i) => ({ id: p.id, orden: i, categoria: p.categoria, marca: p.marca, nombre: p.nombre, costo: p.costo, estado: p.estado, proveedor: p.proveedor, ref: p.ref, actualizado: ahora(),
      ...(this.conFijo ? { precio_fijo: p.precioFijo || null } : {}) }));
    if (!this.conFijo && items.some((p) => p.precioFijo)) throw new Error('Para usar precio de venta fijo primero corre supabase/04-precio-fijo.sql en Supabase');
    const up = await c.from('productos').upsert(rows);
    if (up.error) throw new Error('No se pudo guardar: ' + up.error.message);
    const quedan = new Set(rows.map((r) => r.id));
    const borrar = parseLista(this.lista).items.map((p) => p.id).filter((id) => !quedan.has(id));
    if (borrar.length) { const d = await c.from('productos').delete().in('id', borrar); if (d.error) throw new Error('No se pudo borrar: ' + d.error.message); }
    this.lista = t;
  },
  async guardarAjustes(a) {
    const row = { id: 1, actualizado: ahora() };
    if (a.margenBase != null) row.margen_base = a.margenBase;
    if (a.margenes || a.escala || a.gananciaMin != null || a.mercadoPiso != null) row.margenes = margenesParaGuardar(normalizarAjustes({ ...this.ajustes, ...a }));
    if (a.redondeo != null) row.redondeo = a.redondeo;
    if (a.fecha) row.fecha_lista = a.fecha;
    const r = await cliente().from('ajustes').upsert(row);
    if (r.error) throw new Error('No se pudieron guardar los ajustes: ' + r.error.message);
    this.ajustes = normalizarAjustes({ ...this.ajustes, ...a });
  },
  async guardarFoto(id, dataUrl) {
    const c = cliente(), blob = await (await fetch(dataUrl)).blob();
    const ruta = `${id}-${Date.now()}.${blob.type === 'image/webp' ? 'webp' : 'png'}`;
    const up = await c.storage.from('fotos').upload(ruta, blob, { contentType: blob.type, upsert: true, cacheControl: '31536000' });
    if (up.error) throw new Error('No se pudo subir la foto: ' + up.error.message);
    const url = c.storage.from('fotos').getPublicUrl(ruta).data.publicUrl;
    const r = await c.from('fotos').upsert({ producto_id: id, url, actualizado: ahora() });
    if (r.error) throw new Error('No se pudo guardar la foto: ' + r.error.message);
    this.fotos[id] = url;
  },
  // cuando un producto cambia de nombre su id cambia: la foto pasa al id nuevo
  async moverFoto(viejo, nuevo, url) {
    const c = cliente();
    const r = await c.from('fotos').upsert({ producto_id: nuevo, url, actualizado: ahora() });
    if (r.error) throw new Error('No se pudo mover la foto: ' + r.error.message);
    if (this.fotos[viejo]) await c.from('fotos').delete().eq('producto_id', viejo);
    delete this.fotos[viejo];
    this.fotos[nuevo] = url;
  },
  async quitarFoto(id) {
    const r = await cliente().from('fotos').delete().eq('producto_id', id);
    if (r.error) throw new Error(r.error.message);
    delete this.fotos[id];
  },
  async esAdmin() {
    const c = cliente(); const { data } = await c.auth.getSession();
    if (!data.session) return false;
    const r = await c.rpc('es_admin'); return !!r.data;
  },
  async entrar(email, pass) {
    const c = cliente();
    const r = await c.auth.signInWithPassword({ email, password: pass });
    if (r.error) throw new Error('Correo o contraseña incorrectos');
    const a = await c.rpc('es_admin');
    if (!a.data) { await c.auth.signOut(); throw new Error('Esta cuenta no tiene permiso de administrador'); }
  },
  async salir() { await cliente().auth.signOut(); },
  // avisa al servidor que hay cambios, para que la tienda se actualice ya
  async publicar() {
    const { data } = await cliente().auth.getSession();
    if (!data.session) return;
    try { await fetch('/api/revalidar', { method: 'POST', headers: { Authorization: 'Bearer ' + data.session.access_token } }); } catch { /* se actualiza sola en unos minutos */ }
  },
};

/* ---------- PDF (pdf.js se carga solo cuando se necesita) ---------- */
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.2.108/build/';
let pdfLib = null;
// import() por fuera del empaquetador: el archivo viene del CDN
const importar = new Function('u', 'return import(u)');
async function cargarPdfJs() {
  if (pdfLib) return pdfLib;
  pdfLib = await importar(PDFJS + 'pdf.min.mjs');
  pdfLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
  return pdfLib;
}
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const fechaLarga = (d, m, a) => `${d} de ${MESES[m - 1]} de ${a}`;
async function leerPdf(file) {
  const lib = await cargarPdfJs();
  const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const paginas = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const tc = await (await doc.getPage(i)).getTextContent();
    paginas.push({ items: tc.items.filter((t) => t.str && t.str.trim()).map((t) => ({ s: t.str, x: t.transform[4], y: t.transform[5], w: t.width })) });
  }
  const texto = paginas.flatMap((p) => p.items.map((i) => i.s)).join(' ');
  const prov = Object.keys(LECTORES).find((k) => typeof LECTORES[k] === 'function' && LECTORES[k].reconoce && LECTORES[k].reconoce(texto));
  if (!prov) throw new Error(`No reconocimos «${file.name}». Por ahora la página lee las listas de J&L y PYPHS.`);
  const fecha = texto.match(/(\d{2})\/(\d{2})\/(\d{4})/) || [];
  return { prov, filas: LECTORES[prov](paginas), archivo: file.name, fecha: fecha[0] ? fechaLarga(+fecha[1], +fecha[2], +fecha[3]) : null, orden: fecha[0] ? +fecha[3] * 10000 + +fecha[2] * 100 + +fecha[1] : 0 };
}

function reducirImagen(file, max = 900) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      let out = c.toDataURL('image/webp', 0.86);
      if (!out.startsWith('data:image/webp')) out = c.toDataURL('image/png');
      res(out);
    };
    img.onerror = () => rej(new Error('No se pudo leer la imagen'));
    img.src = url;
  });
}

/* ============================================================
   MONTAJE: conecta el HTML del panel con la lógica.
   Devuelve una función para desmontar.
   ============================================================ */
export function montarAdmin(root, { toast }) {
  const $ = (s) => root.querySelector(s);
  const $$ = (s) => [...root.querySelectorAll(s)];
  const off = [];
  const on = (el, ev, fn) => { el.addEventListener(ev, fn); off.push(() => el.removeEventListener(ev, fn)); };

  let TODOS = [], VISIBLES = [], IMPORT = null;
  const PEDIDOS = montarPedidos(root, { toast, cliente, productos: () => TODOS });
  off.push(() => PEDIDOS.desmontar());
  const precio = (p) => calcularPrecio(DATOS.ajustes, p);
  function cargar() {
    TODOS = parseLista(DATOS.lista).items.map((p) => {
      p.mercado = DATOS.mercado[p.id] || null; p.precioMercado = p.mercado?.precio || 0;
      p.s = specsDe(p); p.precio = precio(p); return p;
    });
    VISIBLES = TODOS.filter((p) => p.estado !== 'oculto');
  }

  /* ---------- sesión ---------- */
  async function abrir() {
    const ok = await DATOS.esAdmin().catch(() => false);
    root.classList.toggle('is-locked', !ok);
    $('#login').hidden = ok; $('#logout').hidden = !ok;
    if (!ok) return;
    try { await DATOS.iniciar(); } catch (err) { toast('No se pudo cargar el catálogo: ' + err.message); return; }
    cargar(); pintarAdmin();
  }
  on($('#login'), 'submit', async (e) => {
    e.preventDefault();
    const f = e.target, b = f.querySelector('button'); b.disabled = true; $('#loginErr').textContent = '';
    try { await DATOS.entrar(f.email.value.trim(), f.pass.value); f.reset(); await abrir(); }
    catch (err) { $('#loginErr').textContent = err.message; }
    b.disabled = false;
  });
  on($('#logout'), 'click', async () => { await DATOS.salir(); abrir(); });

  async function tras(cambio) {   // guarda, recalcula y publica
    await cambio();
    cargar();
    DATOS.publicar();
  }

  /* ---------- pintar todo ---------- */
  function pintarAdmin() {
    const aj = DATOS.ajustes;
    const cats = ORDEN_CATEGORIAS.filter((c) => TODOS.some((p) => p.categoria === c));
    $('#margins').innerHTML = `<label>Base (todas)<input type="number" min="0" max="80" step="0.5" data-m="__base" value="${aj.margenBase}">%</label>`
      + cats.map((c) => `<label>${esc(c)}<input type="number" min="0" max="80" step="0.5" data-m="${esc(c)}" placeholder="${aj.margenBase}" value="${aj.margenes[c] ?? ''}">%</label>`).join('');
    $('#round').checked = aj.redondeo;
    pintarEscala(); pintarMercado();
    $('#adminList').value = DATOS.lista;
    statsAdmin(); pintarFotos(); pintarAgregar(); pintarReemplazo(); pintarEditar();
    PEDIDOS.pintar();
  }

  /* ---------- agregar producto a mano ---------- */
  function pintarAgregar() {
    const f = $('#addp');
    if (!f.categoria.options.length) f.categoria.innerHTML = ORDEN_CATEGORIAS.map((c) => `<option>${esc(c)}</option>`).join('');
    $('#dlMarcas').innerHTML = [...new Set(TODOS.map((p) => p.marca))].sort().map((m) => `<option value="${esc(m)}">`).join('');
    previaAgregar();
  }
  function previaAgregar() {
    const f = $('#addp'), costo = parseInt((f.costo.value || '').replace(/[^\d]/g, ''), 10) || 0;
    if (!f.nombre.value.trim()) { $('#addpPrev').textContent = ''; return; }
    const v = costo && f.estado.value !== 'transito' ? precio({ costo, estado: f.estado.value, categoria: f.categoria.value }) : null;
    const borrador = { categoria: f.categoria.value, nombre: f.nombre.value.trim() };
    const falta = faltaParaArmador(borrador);
    const lee = falta ? '' : lineaSpecs({ ...borrador, s: specsDe(borrador), precio: 1 });
    $('#addpPrev').textContent = `Así se verá: ${f.marca.value.trim() || 'Marca'} ${f.nombre.value.trim()} — ${v ? pesos(v) + ' al público (margen ' + margen(DATOS.ajustes, f.categoria.value, costo) + '%)' : 'Consultar'}`
      + (falta ? `. Ojo, para el armador ${falta}.` : lee ? `. El armador lo lee como: ${lee}.` : '');
  }
  on($('#addp'), 'input', previaAgregar);
  on($('#addp'), 'submit', async (e) => {
    e.preventDefault();
    const f = e.target, limpiar = (v) => v.replace(/;/g, ',').trim();
    const fila = { categoria: f.categoria.value, marca: limpiar(f.marca.value), nombre: limpiar(f.nombre.value),
      costo: parseInt((f.costo.value || '').replace(/[^\d]/g, ''), 10) || 0, estado: f.estado.value, proveedor: limpiar(f.proveedor.value) || 'Otro' };
    if (!fila.marca || !fila.nombre) { toast('Falta la marca o el nombre'); return; }
    if (!fila.costo && fila.estado !== 'oculto') fila.estado = 'transito';
    const texto = DATOS.lista.replace(/\s+$/, '') + '\n' + [fila.categoria, fila.marca, fila.nombre, fila.costo, fila.estado, fila.proveedor, ''].join(';');
    const boton = f.querySelector('[type=submit]'); boton.disabled = true;
    try { await tras(() => DATOS.guardarLista(texto)); }
    catch (err) { toast(err.message); boton.disabled = false; return; }
    const nuevo = parseLista(texto).items.pop();
    if (f.foto.files[0]) {
      try { await DATOS.guardarFoto(nuevo.id, await reducirImagen(f.foto.files[0])); DATOS.publicar(); }
      catch { toast('El producto quedó, pero la foto no se pudo subir'); }
    }
    boton.disabled = false;
    f.reset(); pintarAdmin();
    toast(`Agregado: ${fila.marca} ${fila.nombre}`);
  });

  /* ---------- reemplazar una categoría completa ----------
     Ej.: quitar todos los portátiles y montar una lista nueva pegada a mano.
     La lectura de la lista y el plan están en lib/reemplazo.js; aquí solo la pantalla. */
  function planReemplazo() {
    const f = $('#repl');
    return planearReemplazo({ lista: DATOS.lista, texto: f.lista.value, categoria: f.categoria.value,
      borrar: f.viejos.value === 'borrar', venta: f.tipo.value === 'venta', proveedor: f.proveedor.value, precio });
  }
  let tRepl = 0;
  function previaReemplazo() {
    const f = $('#repl'), P = planReemplazo(), boton = $('#replOk');
    const li = (t) => `<li>${t}</li>`;
    const nuevos = P.filas.map((n) => li(`${esc(n.marca)} ${esc(n.nombre)} <span class="mono">${n.precio ? pesos(n.precio) + ' al público' + (P.venta ? '' : ` (costo ${pesos(n.costo)})`) : 'Consultar'}${n.ya ? ' · ya estaba, se actualiza' : ''}</span>`)).join('');
    const salen = P.salen.slice(0, 40).map((p) => li(`${esc(p.marca)} ${esc(p.nombre)}`)).join('') + (P.salen.length > 40 ? li(`y ${P.salen.length - 40} más`) : '');
    const sinFijo = P.venta && !DATOS.conFijo;
    $('#replPrev').innerHTML = !f.lista.value.trim() && !P.salen.length ? '' : `
      ${P.malas.length ? `<ul class="repl__malas">${P.malas.map((m) => li(esc(m.t))).join('')}</ul>` : ''}
      ${sinFijo ? '<p class="repl__malas">Para pegar precios de venta primero corre supabase/04-precio-fijo.sql en Supabase.</p>' : ''}
      <div class="repl__cols">
        <section><h3>${P.borrar ? 'Se borran' : 'Se ocultan'} (${P.salen.length})</h3><ul>${salen || li('—')}</ul></section>
        <section><h3>Entran (${P.filas.length})</h3><ul>${nuevos || li('Pega la lista arriba')}</ul></section>
      </div>`;
    const errores = P.malas.filter((m) => m.error).length;
    boton.disabled = !P.filas.length || errores > 0 || sinFijo;
    boton.dataset.seguro = '';
    boton.textContent = P.filas.length ? `Reemplazar ${P.categoria.toLowerCase()} (${P.salen.length} salen, ${P.filas.length} entran)` : 'Reemplazar';
  }
  function pintarReemplazo() {
    const f = $('#repl');
    if (!f.categoria.options.length) { f.categoria.innerHTML = ORDEN_CATEGORIAS.map((c) => `<option>${esc(c)}</option>`).join(''); f.categoria.value = 'Portátiles'; }
    previaReemplazo();
  }
  on($('#repl'), 'input', () => { clearTimeout(tRepl); tRepl = setTimeout(previaReemplazo, 250); });
  on($('#repl'), 'change', previaReemplazo);
  on($('#repl'), 'submit', async (e) => {
    e.preventDefault();
    const b = $('#replOk'), P = planReemplazo();
    if (!P.filas.length) return;
    if (!b.dataset.seguro) { b.dataset.seguro = '1'; b.textContent = `¿Seguro? Toca otra vez: ${P.salen.length} ${P.borrar ? 'se borran' : 'se ocultan'} y entran ${P.filas.length}`; return; }
    b.disabled = true;
    try {
      await tras(() => DATOS.guardarLista(P.texto));
      if (P.borrar) for (const p of P.salen) if (DATOS.fotos[p.id]) await DATOS.quitarFoto(p.id).catch(() => {});
      $('#repl').lista.value = '';
      pintarAdmin();
      toast(`${P.categoria}: ${P.salen.length} ${P.borrar ? 'borrados' : 'ocultos'}, ${P.filas.length} nuevos publicados. Súbeles foto abajo.`);
    } catch (err) { toast(err.message); b.disabled = false; b.dataset.seguro = ''; }
  });

  /* ---------- editar un producto ---------- */
  const ESTADO_TXT = { disponible: 'Disponible', destacado: 'Destacado', transito: 'En tránsito', oculto: 'Oculto' };
  let EDIT = null;   // producto que se está editando
  const fotoDe = (id) => DATOS.fotos[id] || fotoIncluida(id);
  function pintarEditar() {
    const f = $('#edp');
    if (!f.categoria.options.length) f.categoria.innerHTML = ORDEN_CATEGORIAS.map((c) => `<option>${esc(c)}</option>`).join('');
    const palabras = sinTildes($('#edQ').value.toLowerCase()).split(/\s+/).filter(Boolean), est = $('#edF').value;
    // aviso con acceso directo a los ocultos (si no se está viendo ya ese filtro)
    const nOcultos = TODOS.filter((p) => p.estado === 'oculto').length;
    $('#edOcultos').hidden = !nOcultos;
    $('#edOcultos').innerHTML = est === 'oculto'
      ? `Viendo los ${nOcultos} ocultos. Toca «Mostrar» para que vuelva a la tienda. <button class="btn btn--ghost btn--sm" type="button" data-ver="todos">Ver todos</button>`
      : `Hay ${nOcultos} producto${nOcultos === 1 ? '' : 's'} oculto${nOcultos === 1 ? '' : 's'} (no salen en la tienda). <button class="btn btn--ghost btn--sm" type="button" data-ver="oculto">Ver ocultos</button>`;
    const lista = TODOS.filter((p) => (est === 'todos' || p.estado === est)
      && palabras.every((w) => sinTildes(`${p.marca} ${p.nombre} ${p.categoria} ${p.proveedor} ${p.ref}`.toLowerCase()).includes(w)));
    if (!palabras.length && est === 'todos') { $('#edList').innerHTML = `<li style="display:block;color:#777">Escribe para buscar entre ${TODOS.length} productos.</li>`; return; }
    $('#edList').innerHTML = lista.slice(0, 60).map((p) => {
      const img = fotoDe(p.id);
      const cls = [EDIT && EDIT.id === p.id ? 'is-on' : '', p.estado === 'oculto' ? 'is-oculto' : ''].filter(Boolean).join(' ');
      return `<li${cls ? ` class="${cls}"` : ''}>
        <div class="photos__th">${img ? `<img src="${esc(img)}" alt="">` : esc(CODIGO_CAT[p.categoria] || '')}</div>
        <p class="photos__n"><small>${esc(p.categoria)} · ${esc(p.marca)} · ${esc(ESTADO_TXT[p.estado] || p.estado)}${p.proveedor ? ' · ' + esc(p.proveedor) : ''}</small>${esc(p.nombre)}
          <small class="mono">${p.precio ? `costo ${p.costo ? pesos(p.costo) : '—'} → venta ${pesos(p.precio)}${p.precioFijo ? ' (fijo)' : p.precioMercado && p.precio === p.precioMercado ? ' (mercado)' : ''}${avisoMargen(p)}` : 'Consultar'}</small></p>
        <div class="photos__act">
          <button class="btn btn--ghost btn--sm" type="button" data-edit="${esc(p.id)}">Editar</button>
          ${p.estado === 'oculto' ? `<button class="btn btn--solid btn--sm" type="button" data-mostrar="${esc(p.id)}">Mostrar</button>` : `<button class="btn btn--ghost btn--sm" type="button" data-ocultar="${esc(p.id)}">Ocultar</button>`}
          <button class="btn btn--ghost btn--sm edp__del" type="button" data-borrar="${esc(p.id)}">Borrar</button>
        </div>
      </li>`;
    }).join('') + (lista.length > 60 ? `<li style="display:block;color:#777">Y ${lista.length - 60} más: escribe algo más específico.</li>` : '')
      || '<li style="display:block;color:#777">Ningún producto coincide.</li>';
  }
  // ganancia real cuando el precio es fijo (avisa si queda muy baja o en pérdida)
  function avisoMargen(p) {
    if (!p.precioFijo || !p.costo) return '';
    const g = ((p.precioFijo - p.costo) / p.costo) * 100;
    return g < 0 ? ` · ⚠ PÉRDIDA ${g.toFixed(1)}%` : g < 5 ? ` · ⚠ gana solo ${g.toFixed(1)}%` : ` · gana ${g.toFixed(1)}%`;
  }
  function abrirEditar(id) {
    const p = TODOS.find((x) => x.id === id); if (!p) return;
    EDIT = p;
    const f = $('#edp'); f.hidden = false; f.reset();
    f.categoria.value = ORDEN_CATEGORIAS.includes(p.categoria) ? p.categoria : ORDEN_CATEGORIAS[0];
    f.marca.value = p.marca; f.nombre.value = p.nombre; f.costo.value = p.costo || '';
    f.estado.value = p.estado; f.proveedor.value = p.proveedor || ''; f.ref.value = p.ref || ''; f.venta.value = p.precioFijo || '';
    f.venta.disabled = !DATOS.conFijo; $('#edpFijoNota').hidden = DATOS.conFijo;
    $('#edpT').textContent = `Editando: ${p.marca} ${p.nombre}`;
    $('#edpDel').textContent = 'Borrar producto'; $('#edpDel').dataset.seguro = '';
    previaEditar(); pintarEditar();
    f.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function cerrarEditar() { EDIT = null; $('#edp').hidden = true; pintarEditar(); }
  function filaEditada() {
    const f = $('#edp'), limpiar = (v) => v.replace(/;/g, ',').replace(/\s+/g, ' ').trim();
    const fila = { categoria: f.categoria.value, marca: limpiar(f.marca.value), nombre: limpiar(f.nombre.value),
      costo: parseInt((f.costo.value || '').replace(/[^\d]/g, ''), 10) || 0, estado: f.estado.value, proveedor: limpiar(f.proveedor.value), ref: limpiar(f.ref.value),
      precioFijo: parseInt((f.venta.value || '').replace(/[^\d]/g, ''), 10) || 0, precioMercado: EDIT?.precioMercado || 0 };
    if (!fila.costo && !fila.precioFijo && (fila.estado === 'disponible' || fila.estado === 'destacado')) fila.estado = 'transito';
    return fila;
  }
  function previaEditar() {
    if (!EDIT) return;
    const n = filaEditada(), v = precio(n), avisos = [];
    const sugerido = precio({ ...n, precioFijo: 0 });
    if (n.precioFijo && n.costo) { const g = ((n.precioFijo - n.costo) / n.costo) * 100; avisos.push(g < 0 ? `con ese precio PIERDES ${pesos(n.costo - n.precioFijo)}` : `con ese precio ganas ${pesos(n.precioFijo - n.costo)} (${g.toFixed(1)}%); con el margen normal sería ${sugerido ? pesos(sugerido) : '—'}`); }
    if (n.precioFijo) avisos.push('el precio fijo NO se actualiza solo cuando el proveedor cambia el costo');
    const m = EDIT.mercado;
    if (m?.ref) avisos.push(m.precio ? `el robot lo dejó en ${pesos(m.precio)} por el mercado (${m.ref}, ${fechaCorta(m.fecha)})${n.precioFijo ? '; tu precio fijo manda sobre ese' : ''}`
      : `el robot no pudo competir con ${m.ref} (${fechaCorta(m.fecha)}) sin bajar del piso: queda con el margen normal`);
    if (n.marca !== EDIT.marca || n.nombre !== EDIT.nombre) avisos.push('Cambia el nombre: la dirección de su página también cambia (la foto se pasa sola)');
    if (n.categoria !== EDIT.categoria) avisos.push(`pasa de ${EDIT.categoria} a ${n.categoria} (margen ${margen(DATOS.ajustes, n.categoria, n.costo)}%)`);
    const falta = n.estado !== 'oculto' ? faltaParaArmador(n) : '';
    if (falta) avisos.push('para el armador ' + falta);
    $('#edpPrev').textContent = `Así queda: ${n.marca} ${n.nombre} — ${v ? pesos(v) + ' al público' : 'Consultar'}`
      + (EDIT.precio && v && v !== EDIT.precio ? ` (antes ${pesos(EDIT.precio)})` : '') + (avisos.length ? '. Ojo: ' + avisos.join('; ') + '.' : '');
  }
  async function guardarEditar(borrar = false) {
    const viejo = EDIT, lineas = DATOS.lista.split('\n'), n = filaEditada();
    if (!borrar && (!n.marca || !n.nombre)) { toast('Falta la marca o el nombre'); return; }
    if (borrar) lineas.splice(viejo.linea - 1, 1);
    else lineas[viejo.linea - 1] = [n.categoria, n.marca, n.nombre, n.costo, n.estado, n.proveedor, n.ref, ...(n.precioFijo ? [n.precioFijo] : [])].join(';');
    const texto = lineas.join('\n');
    const f = $('#edp'), botones = [...f.querySelectorAll('button')]; botones.forEach((b) => { b.disabled = true; });
    try {
      await tras(() => DATOS.guardarLista(texto));
      if (!borrar) {
        const nuevo = parseLista(texto).items.find((p) => p.linea === viejo.linea);
        const foto = fotoDe(viejo.id);
        if (nuevo && nuevo.id !== viejo.id && foto) await DATOS.moverFoto(viejo.id, nuevo.id, foto);
        if (nuevo && f.foto.files[0]) await DATOS.guardarFoto(nuevo.id, await reducirImagen(f.foto.files[0]));
      } else if (DATOS.fotos[viejo.id]) await DATOS.quitarFoto(viejo.id);
      DATOS.publicar();
      toast(borrar ? `Borrado: ${viejo.marca} ${viejo.nombre}` : `Guardado: ${n.marca} ${n.nombre}`);
      EDIT = null; f.hidden = true; pintarAdmin();
    } catch (err) { toast(err.message); }
    botones.forEach((b) => { b.disabled = false; });
  }
  on($('#edQ'), 'input', pintarEditar);
  on($('#edF'), 'change', pintarEditar);
  // acciones rápidas desde la lista, sin abrir el formulario
  async function cambiarLinea(p, fn, msg) {
    const lineas = DATOS.lista.split('\n');
    const nueva = fn(lineas[p.linea - 1].split(';'));
    if (nueva) lineas[p.linea - 1] = nueva.join(';'); else lineas.splice(p.linea - 1, 1);
    try {
      await tras(() => DATOS.guardarLista(lineas.join('\n')));
      if (!nueva && DATOS.fotos[p.id]) await DATOS.quitarFoto(p.id);
      if (EDIT && EDIT.id === p.id) { EDIT = null; $('#edp').hidden = true; }
      pintarAdmin(); toast(msg);
    } catch (err) { toast(err.message); }
  }
  on($('#edList'), 'click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const id = b.dataset.edit || b.dataset.borrar || b.dataset.ocultar || b.dataset.mostrar;
    const p = TODOS.find((x) => x.id === id); if (!p) return;
    if (b.dataset.edit) abrirEditar(id);
    else if (b.dataset.ocultar) cambiarLinea(p, (f) => { f[4] = 'oculto'; return f; }, `Oculto: ${p.marca} ${p.nombre}`);
    else if (b.dataset.mostrar) cambiarLinea(p, (f) => { f[4] = +f[3] || +f[7] ? 'disponible' : 'transito'; return f; }, `Otra vez en la tienda: ${p.marca} ${p.nombre}`);
    else if (b.dataset.borrar) {
      if (!b.dataset.seguro) { b.dataset.seguro = '1'; b.textContent = '¿Seguro?'; setTimeout(() => { if (b.isConnected) { b.dataset.seguro = ''; b.textContent = 'Borrar'; } }, 4000); return; }
      b.disabled = true; cambiarLinea(p, () => null, `Borrado: ${p.marca} ${p.nombre}`);
    }
  });
  // «Ver ocultos» / «Ver todos»: cambia el filtro y muestra la lista
  on($('#edOcultos'), 'click', (e) => {
    const b = e.target.closest('button[data-ver]'); if (!b) return;
    $('#edF').value = b.dataset.ver; $('#edQ').value = '';
    pintarEditar(); $('#edQ').scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  on($('#edp'), 'input', previaEditar);
  on($('#edp'), 'submit', (e) => { e.preventDefault(); guardarEditar(false); });
  on($('#edpNo'), 'click', cerrarEditar);
  on($('#edpDel'), 'click', (e) => {
    const b = e.currentTarget;
    if (!b.dataset.seguro) { b.dataset.seguro = '1'; b.textContent = '¿Seguro? Toca otra vez para borrar'; return; }
    guardarEditar(true);
  });

  /* ---------- fotos ---------- */
  function pintarFotos() {
    // contador en la pestaña «Fotos»
    const sinFoto = VISIBLES.filter((p) => !(DATOS.fotos[p.id] || fotoIncluida(p.id))).length;
    if ($('#nSinFoto')) $('#nSinFoto').textContent = sinFoto ? ` ${sinFoto} sin foto` : '';
    const q = sinTildes($('#phQ').value.toLowerCase()), f = $('#phF').value;
    const lista = VISIBLES.filter((p) => sinTildes(`${p.marca} ${p.nombre} ${p.categoria}`.toLowerCase()).includes(q))
      .filter((p) => f === 'todos' || (f === 'con') === !!(DATOS.fotos[p.id] || fotoIncluida(p.id)));
    $('#photos').innerHTML = lista.slice(0, 120).map((p) => {
      const img = DATOS.fotos[p.id] || fotoIncluida(p.id);
      return `<li>
        <div class="photos__th">${img ? `<img src="${esc(img)}" alt="">` : esc(CODIGO_CAT[p.categoria] || '')}</div>
        <p class="photos__n"><small>${esc(p.categoria)} · ${esc(p.marca)}</small>${esc(p.nombre)}</p>
        <div class="photos__act">
          <label class="btn btn--${img ? 'ghost' : 'solid'} btn--sm">${img ? 'Cambiar foto' : 'Subir foto'}<input type="file" accept="image/*" data-photo="${p.id}"></label>
          ${img ? `<button class="btn btn--ghost btn--sm" data-unphoto="${p.id}">Quitar</button>` : ''}
        </div>
      </li>`;
    }).join('') || '<li style="display:block;color:#777">Ningún producto coincide.</li>';
    $('#phUse').textContent = `${Object.keys(DATOS.fotos).length} fotos guardadas en la tienda.`;
  }
  on($('#photos'), 'change', async (e) => {
    const inp = e.target.closest('[data-photo]'); if (!inp || !inp.files[0]) return;
    try { toast('Subiendo foto…'); await DATOS.guardarFoto(inp.dataset.photo, await reducirImagen(inp.files[0])); DATOS.publicar(); pintarFotos(); toast('Foto guardada'); }
    catch (err) { toast(err.message); }
  });
  on($('#photos'), 'click', async (e) => {
    const b = e.target.closest('[data-unphoto]'); if (!b) return;
    try { await DATOS.quitarFoto(b.dataset.unphoto); DATOS.publicar(); pintarFotos(); toast('Foto quitada'); }
    catch (err) { toast(err.message); }
  });
  on($('#phQ'), 'input', pintarFotos);
  on($('#phF'), 'change', pintarFotos);

  /* ---------- lista y márgenes ---------- */
  function statsAdmin() {
    const { items, errores } = parseLista($('#adminList').value);
    const n = (e) => items.filter((p) => p.estado === e).length;
    $('#aStats').innerHTML = `<span><b>${items.length}</b> productos</span><span><b>${n('disponible')}</b> disponibles</span><span><b>${n('destacado')}</b> destacados</span><span><b>${n('transito')}</b> en tránsito</span><span><b>${n('oculto')}</b> ocultos</span>`;
    const revisar = items.filter((p) => p.estado !== 'oculto').map((p) => [p, faltaParaArmador(p)]).filter(([, f]) => f);
    $('#aErr').innerHTML = errores.map((e) => `<li>${esc(e)}</li>`).join('')
      + revisar.map(([p, f]) => `<li>Línea ${p.linea} · ${esc(p.marca)} ${esc(p.nombre)}: el armador no lo puede usar, ${esc(f)}.</li>`).join('');
    return { items, errores };
  }
  let tStats = 0;
  on($('#adminList'), 'input', () => { clearTimeout(tStats); tStats = setTimeout(statsAdmin, 300); });
  on($('#aDiff'), 'click', () => {
    const nuevo = parseLista($('#adminList').value).items, viejo = parseLista(DATOS.lista).items;
    const V = new Map(viejo.map((p) => [p.id, p])), N = new Map(nuevo.map((p) => [p.id, p]));
    const nuevos = nuevo.filter((p) => !V.has(p.id)), idos = viejo.filter((p) => !N.has(p.id));
    const cambios = nuevo.filter((p) => V.has(p.id) && V.get(p.id).costo !== p.costo);
    const li = (p) => `<li>${esc(p.marca)} ${esc(p.nombre)} <span class="mono">${p.costo ? pesos(p.costo) : 'consultar'}</span></li>`;
    $('#dNewT').textContent = `Nuevos (${nuevos.length})`; $('#dNew').innerHTML = nuevos.map(li).join('') || '<li>—</li>';
    $('#dGoneT').textContent = `Ya no están (${idos.length})`; $('#dGone').innerHTML = idos.map(li).join('') || '<li>—</li>';
    $('#dPriceT').textContent = `Cambian de precio (${cambios.length})`;
    $('#dPrice').innerHTML = cambios.map((p) => { const a = V.get(p.id).costo, b = p.costo, pct = a ? (((b - a) / a) * 100).toFixed(1) : '—'; return `<li>${esc(p.marca)} ${esc(p.nombre)}<br><span class="mono">${a ? pesos(a) : 'consultar'} → ${b ? pesos(b) : 'consultar'} (${pct > 0 ? '+' : ''}${pct}%)</span></li>`; }).join('') || '<li>—</li>';
    $('#aDiffOut').hidden = false;
  });
  /* ---------- precio de mercado (robot semanal) ---------- */
  const fechaCorta = (f) => f ? new Date(f).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }) : '';
  const ACCION_TXT = { sube: 'subió', baja: 'bajó', igual: 'igual', no_compite: 'no compite', revisar: 'revisar (¿otro producto?)' };
  async function pintarMercado() {
    $('#merDesc').value = DATOS.ajustes.mercadoDesc; $('#merPiso').value = DATOS.ajustes.mercadoPiso;
    const r = await cliente().from('cambios_precio').select('*').order('fecha', { ascending: false }).limit(60).then((x) => x, () => ({ data: null }));
    const filas = (r.data || []).filter((c) => !String(c.accion).startsWith('omitido'));
    const nombre = (id) => { const p = TODOS.find((x) => x.id === id); return p ? `${p.marca} ${p.nombre}` : id; };
    $('#merT').textContent = r.data ? `Últimos cambios del robot (${filas.length})` : 'Últimos cambios del robot (corre supabase/07-precio-mercado.sql)';
    $('#merLista').innerHTML = filas.map((c) => `<li><span>${esc(nombre(c.producto_id))}<small>${esc(fechaCorta(c.fecha))} · ${esc(c.ref || '')}</small></span>
      <span class="mono ${c.accion === 'sube' ? 'up' : ''}">${c.antes ? pesos(c.antes) : '—'} → ${c.despues ? pesos(c.despues) : '—'} · ${esc(ACCION_TXT[c.accion] || c.accion)}</span></li>`).join('')
      || '<li><span>Todavía no hay cambios. El robot corre los domingos.</span></li>';
  }
  const leerMercado = () => ({ mercadoDesc: Math.max(0, parseFloat($('#merDesc').value) || 0), mercadoPiso: Math.max(5, parseFloat($('#merPiso').value) || 12) });

  /* ---------- escala de margen por costo ---------- */
  function pintarEscala(escala = DATOS.ajustes.escala, min = DATOS.ajustes.gananciaMin) {
    $('#escOn').checked = escala.length > 0;
    $('#escala').hidden = !escala.length;
    const filas = escala.length ? escala : ESCALA_SUGERIDA;
    $('#escRows').innerHTML = filas.map(([hasta, m], i) => `<tr>
      <td>${i === filas.length - 1 ? 'Más de ' + pesos(filas[i - 1]?.[0] || 0) : `<input inputmode="numeric" data-eh="${i}" value="${hasta}"> <small>${pesos(hasta)}</small>`}</td>
      <td><input type="number" min="0" max="80" step="0.5" data-em="${i}" value="${m}">%</td>
      <td class="mono" data-ej="${i}"></td></tr>`).join('');
    $('#escMin').value = (escala.length ? min : GANANCIA_MIN_SUGERIDA) || '';
    ejemplosEscala();
  }
  function leerEscala() {
    if (!$('#escOn').checked) return { escala: [], gananciaMin: parseInt(($('#escMin').value || '').replace(/\D/g, ''), 10) || 0 };
    const filas = $$('[data-em]').map((i) => {
      const k = +i.dataset.em, h = root.querySelector(`[data-eh="${k}"]`);
      return [h ? parseInt(h.value.replace(/\D/g, ''), 10) || 0 : null, parseFloat(i.value) || 0];
    });
    return { escala: filas, gananciaMin: parseInt(($('#escMin').value || '').replace(/\D/g, ''), 10) || 0 };
  }
  // muestra un ejemplo real de cada franja: costo → precio
  function ejemplosEscala() {
    const { escala, gananciaMin } = leerEscala(), aj = { ...DATOS.ajustes, escala, gananciaMin };
    $$('[data-ej]').forEach((td) => {
      if (!escala.length) { td.textContent = ''; return; }
      const k = +td.dataset.ej, hasta = escala[k]?.[0], desde = k ? escala[k - 1][0] : 0;
      const ej = TODOS.filter((p) => p.costo > desde && (hasta == null || p.costo <= hasta) && p.estado !== 'oculto' && !p.precioFijo
        && aj.margenes[p.categoria] === undefined).sort((a, b) => a.costo - b.costo)[0];
      td.textContent = ej ? `ej. ${ej.marca} ${nombreCorto(ej)}: ${pesos(ej.costo)} → ${pesos(calcularPrecio(aj, ej))}` : '';
    });
    const conCat = Object.keys(DATOS.ajustes.margenes).filter((c) => DATOS.ajustes.margenes[c] !== '' && DATOS.ajustes.margenes[c] != null);
    $('#escNota').textContent = escala.length && conCat.length
      ? `Ojo: estas categorías tienen margen propio arriba y NO usan la escala: ${conCat.join(', ')}. Bórrales el número si quieres que la usen.` : '';
  }
  on($('#escOn'), 'change', () => { $('#escala').hidden = !$('#escOn').checked; ejemplosEscala(); });
  on($('#escala'), 'input', ejemplosEscala);
  on($('#escReset'), 'click', () => { pintarEscala(ESCALA_SUGERIDA, GANANCIA_MIN_SUGERIDA); $('#escOn').checked = true; $('#escala').hidden = false; ejemplosEscala(); });

  on($('#aSave'), 'click', async (e) => {
    const { errores } = statsAdmin();
    if (errores.length) { toast(`Corrige ${errores.length} línea(s) antes de guardar`); return; }
    const margenes = {}; let base = DATOS.ajustes.margenBase;
    $$('[data-m]').forEach((i) => { if (i.dataset.m === '__base') base = parseFloat(i.value) || 0; else if (i.value !== '') margenes[i.dataset.m] = parseFloat(i.value); });
    e.target.disabled = true;
    try {
      await tras(async () => {
        await DATOS.guardarAjustes({ margenBase: base, margenes, redondeo: $('#round').checked, ...leerEscala(), ...leerMercado() });
        await DATOS.guardarLista($('#adminList').value);   // al guardar a mano no se toca la fecha de la lista
      });
      pintarFotos(); toast('Catálogo guardado y publicado');
    } catch (err) { toast(err.message); }
    e.target.disabled = false;
  });
  on($('#aCopy'), 'click', async () => { try { await navigator.clipboard.writeText($('#adminList').value); toast('Lista copiada'); } catch { toast('Selecciona el texto y cópialo a mano'); } });

  /* ---------- subir PDF del proveedor ---------- */
  function planImport(lecturas) {
    const actual = parseLista(DATOS.lista).items;
    const plan = { lecturas, cambios: [], nuevos: [], idos: [], aTransito: [], aDisponible: [], iguales: 0 };
    lecturas.forEach(({ prov, filas }) => {
      const mios = actual.filter((p) => p.proveedor === prov && p.ref);
      const porRef = new Map(mios.map((p) => [p.ref.toUpperCase(), p]));
      const vistos = new Set();
      filas.forEach((f) => {
        const p = porRef.get(f.ref.toUpperCase());
        if (!p) { plan.nuevos.push({ ...f, ...nombreNuevo(f.nombre), publicar: false }); return; }
        vistos.add(p.id);
        if (p.costo === f.costo) { plan.iguales++; return; }
        if (f.costo === 0) plan.aTransito.push({ p, f });
        else if (p.costo === 0) plan.aDisponible.push({ p, f });
        else plan.cambios.push({ p, f });
      });
      mios.filter((p) => !vistos.has(p.id) && p.estado !== 'oculto').forEach((p) => plan.idos.push(p));
    });
    return plan;
  }
  function pintarImport() {
    const o = $('#impOut'), P = IMPORT;
    if (!P) { o.innerHTML = ''; return; }
    const pct = (a, b) => { const v = ((b - a) / a) * 100; return (v > 0 ? '+' : '') + v.toFixed(1) + '%'; };
    const sube = P.cambios.filter((c) => c.f.costo > c.p.costo).length;
    o.innerHTML = `<div class="imp">
      <div class="imp__head"><h3>${P.lecturas.map((l) => esc(l.prov) + (l.fecha ? ' (' + esc(l.fecha) + ')' : '')).join(' + ')}</h3><span class="mono">${P.lecturas.map((l) => esc(l.archivo)).join(', ')}</span></div>
      <div class="imp__sum">
        <span><b>${P.lecturas.reduce((a, l) => a + l.filas.length, 0)}</b> productos leídos</span>
        <span><b>${P.iguales}</b> sin cambios</span>
        <span><b>${P.cambios.length}</b> cambian de precio (${sube} suben)</span>
        <span><b>${P.nuevos.length}</b> nuevos</span>
        <span><b>${P.idos.length}</b> ya no aparecen</span>
        <span><b>${P.aTransito.length + P.aDisponible.length}</b> cambian de estado</span>
      </div>
      ${P.cambios.length ? `<details open><summary>Cambian de precio (${P.cambios.length})</summary><ul>${P.cambios.map(({ p, f }) => `<li><span>${esc(p.marca)} ${esc(p.nombre)}${p.precioFijo ? ` <b class="up">· tiene precio fijo ${pesos(p.precioFijo)}${p.precioFijo <= f.costo ? ': ¡quedaría en pérdida!' : ', revísalo'}</b>` : ''}</span><span class="mono ${f.costo > p.costo ? 'up' : ''}">${pesos(p.costo)} → ${pesos(f.costo)} (${pct(p.costo, f.costo)})</span></li>`).join('')}</ul></details>` : ''}
      ${P.nuevos.length ? `<details open><summary>Nuevos (${P.nuevos.length}) · marca los que quieres publicar</summary>
        <ul><li><label><input type="checkbox" id="impAll"> Seleccionar todos</label><span></span></li>${P.nuevos.map((n, i) => `<li><label><input type="checkbox" data-pub="${i}" ${n.publicar ? 'checked' : ''}> <span>${esc(n.categoria || 'Sin categoría')} · ${esc(n.marca)} ${esc(n.nombre)}</span></label><span class="mono">${n.costo ? pesos(n.costo) : 'consultar'}</span></li>`).join('')}</ul></details>` : ''}
      ${P.idos.length ? `<details><summary>Ya no aparecen en la lista (${P.idos.length}) · se ocultan</summary><ul>${P.idos.map((p) => `<li><span>${esc(p.marca)} ${esc(p.nombre)}</span><span class="mono">${esc(p.proveedor)}</span></li>`).join('')}</ul></details>` : ''}
      ${P.aTransito.length ? `<details><summary>Pasan a tránsito (${P.aTransito.length})</summary><ul>${P.aTransito.map(({ p }) => `<li><span>${esc(p.marca)} ${esc(p.nombre)}</span><span class="mono">consultar</span></li>`).join('')}</ul></details>` : ''}
      ${P.aDisponible.length ? `<details><summary>Vuelven a estar disponibles (${P.aDisponible.length})</summary><ul>${P.aDisponible.map(({ p, f }) => `<li><span>${esc(p.marca)} ${esc(p.nombre)}</span><span class="mono">${pesos(f.costo)}</span></li>`).join('')}</ul></details>` : ''}
      <div class="imp__btns"><button class="btn btn--solid btn--sm" id="impOk">Aplicar cambios</button><button class="btn btn--ghost btn--sm" id="impNo">Cancelar</button></div>
    </div>`;
  }
  async function aplicarImport() {
    const P = IMPORT, lineas = DATOS.lista.split('\n');
    const cambiar = (p, fn) => { const f = lineas[p.linea - 1].split(';'); fn(f); lineas[p.linea - 1] = f.join(';'); };
    P.cambios.forEach(({ p, f }) => cambiar(p, (x) => { x[3] = f.costo; }));
    P.aTransito.forEach(({ p }) => cambiar(p, (x) => { x[3] = 0; if (x[4] !== 'oculto') x[4] = 'transito'; }));
    P.aDisponible.forEach(({ p, f }) => cambiar(p, (x) => { x[3] = f.costo; if (x[4] === 'transito') x[4] = 'disponible'; }));
    P.idos.forEach((p) => cambiar(p, (x) => { x[4] = 'oculto'; }));
    P.nuevos.forEach((n) => lineas.push([n.categoria || 'Periféricos', n.marca, n.nombre, n.costo, n.publicar ? (n.costo ? 'disponible' : 'transito') : 'oculto', n.prov || n.proveedor, n.ref].join(';')));
    const nuevoTexto = lineas.join('\n').replace(/\n{3,}/g, '\n\n');
    const fecha = [...P.lecturas].sort((a, b) => b.orden - a.orden).map((l) => l.fecha).filter(Boolean)[0];
    try {
      await tras(async () => {
        await DATOS.guardarLista(nuevoTexto);
        if (fecha) await DATOS.guardarAjustes({ fecha });
      });
    } catch (err) { toast(err.message); return; }
    const pub = P.nuevos.filter((n) => n.publicar).length;
    IMPORT = null; pintarImport(); pintarAdmin();
    toast(`Lista actualizada: ${P.cambios.length} precios, ${pub} productos nuevos publicados`);
  }
  async function procesarArchivos(files) {
    const o = $('#impOut');
    o.innerHTML = '<p class="imp__msg">Leyendo el PDF…</p>';
    try {
      const lecturas = [];
      for (const f of files) lecturas.push(await leerPdf(f));
      IMPORT = planImport(lecturas);
      pintarImport();
    } catch (err) {
      console.warn(err);
      o.innerHTML = `<p class="imp__msg">${esc(err.message && err.message.startsWith('No reconocimos') ? err.message : 'No se pudo leer el PDF. Revisa que sea la lista original del proveedor (no una foto ni un escaneo).')}</p>`;
    }
  }
  on($('#pdfIn'), 'change', (e) => { if (e.target.files.length) procesarArchivos([...e.target.files]); e.target.value = ''; });
  const drop = $('#drop');
  ['dragenter', 'dragover'].forEach((ev) => on(drop, ev, (e) => { e.preventDefault(); drop.classList.add('is-over'); }));
  ['dragleave', 'drop'].forEach((ev) => on(drop, ev, (e) => { e.preventDefault(); drop.classList.remove('is-over'); }));
  on(drop, 'drop', (e) => { const fs = [...e.dataTransfer.files].filter((f) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)); if (fs.length) procesarArchivos(fs); });
  on($('#impOut'), 'change', (e) => {
    if (!IMPORT) return;
    if (e.target.id === 'impAll') { IMPORT.nuevos.forEach((n) => { n.publicar = e.target.checked; }); $$('[data-pub]').forEach((c) => { c.checked = e.target.checked; }); return; }
    const c = e.target.closest('[data-pub]'); if (c) IMPORT.nuevos[+c.dataset.pub].publicar = c.checked;
  });
  on($('#impOut'), 'click', (e) => {
    if (e.target.id === 'impOk') aplicarImport();
    if (e.target.id === 'impNo') { IMPORT = null; pintarImport(); }
  });

  abrir();
  return () => off.forEach((f) => f());
}
