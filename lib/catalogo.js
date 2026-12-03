/* ============================================================
   CATÁLOGO — reglas puras (sirven en el servidor y en el navegador)
   · Lectura de la lista  categoria;marca;nombre;costo;estado;proveedor;ref;venta
     (venta = precio de venta fijo opcional; vacío = costo + margen)
   · Especificaciones y compatibilidad (se sacan del nombre)
   · Precios con margen
   ============================================================ */
import { sinTildes, slug } from './util';
import { AJUSTES_BASE } from './config';

import { fotoIncluida } from './fotos-incluidas';
import { galeria } from './galerias';
export const ORDEN_CATEGORIAS = ['Procesadores', 'Tarjetas de video', 'Boards', 'Memoria RAM', 'Almacenamiento', 'Fuentes', 'Refrigeración', 'Chasis', 'Portátiles', 'Monitores', 'Periféricos', 'Audio y video', 'Redes', 'Energía', 'Impresoras', 'Seguridad y hogar', 'Punto de venta'];
export const CODIGO_CAT = { 'Procesadores': 'CPU', 'Tarjetas de video': 'GPU', 'Boards': 'MB', 'Memoria RAM': 'RAM', 'Almacenamiento': 'SSD', 'Fuentes': 'PSU', 'Refrigeración': 'COOL', 'Chasis': 'CASE', 'Portátiles': 'LAPTOP', 'Monitores': 'MON', 'Periféricos': 'ACC', 'Audio y video': 'AV', 'Redes': 'NET', 'Energía': 'PWR', 'Impresoras': 'PRN', 'Seguridad y hogar': 'SEC', 'Punto de venta': 'POS' };
export const ESTADOS = ['disponible', 'transito', 'destacado', 'oculto'];

/* Textos para las páginas de categoría (SEO) */
export const INTRO_CATEGORIA = {
  'Procesadores': 'Procesadores AMD Ryzen e Intel Core para gaming y trabajo. Te decimos qué board y memoria son compatibles con cada uno.',
  'Tarjetas de video': 'Tarjetas de video NVIDIA GeForce RTX para jugar en 1080p, 1440p y 4K. Cada una con la fuente recomendada.',
  'Boards': 'Boards AM4, AM5 e Intel con el socket y el tipo de memoria claros para que no te equivoques.',
  'Memoria RAM': 'Memoria RAM DDR4 y DDR5 para PC de escritorio, en kits y módulos de varias velocidades.',
  'Almacenamiento': 'Discos sólidos SSD M.2 NVMe y SATA para que tu PC arranque y cargue juegos en segundos.',
  'Fuentes': 'Fuentes de poder certificadas 80 Plus, de 500 W a más de 1000 W, para cada tarjeta de video.',
  'Refrigeración': 'Disipadores por aire, refrigeración líquida y ventiladores para mantener tu procesador fresco.',
  'Chasis': 'Chasis gamer con buen flujo de aire, vidrio templado y ventiladores RGB o ARGB.',
  'Portátiles': 'Portátiles gamer con tarjetas RTX y equipos para estudio y trabajo, listos para usar donde estés.',
  'Monitores': 'Monitores Full HD de 100 a 144 Hz para jugar, estudiar o trabajar, además de monitores portátiles y proyectores.',
  'Periféricos': 'Mouse, teclados, combos, timones y accesorios Logitech, Genius y más para completar tu setup.',
  'Audio y video': 'Diademas gamer, parlantes, micrófonos y cámaras web para jugar, hacer stream y reuniones.',
  'Redes': 'Routers Wi-Fi 6, sistemas en malla, switches y adaptadores TP-Link y Mercusys para que tu conexión no se caiga.',
  'Energía': 'UPS, reguladores y estaciones de energía para proteger tu PC de apagones y picos de voltaje.',
  'Impresoras': 'Impresoras de tinta continua y láser Canon, Brother y HP para la casa y la oficina.',
  'Seguridad y hogar': 'Cámaras Wi-Fi Tapo, Ezviz y Dahua, cerraduras inteligentes y dispositivos para la casa conectada.',
  'Punto de venta': 'Todo para tu negocio: computadores POS, impresoras térmicas, lectores de código de barras, cajones monederos, contadoras de billetes y etiquetas.',
};

export const slugCategoria = (c) => slug(c);
export const categoriaPorSlug = (s) => ORDEN_CATEGORIAS.find((c) => slug(c) === s) || null;

/* ---------- lista de texto ---------- */
export function parseLista(texto) {
  const items = [], errores = [], usados = new Set();
  String(texto || '').split('\n').forEach((raw, i) => {
    const l = raw.trim();
    if (!l || l.startsWith('#')) return;
    const f = l.split(';').map((s) => s.trim());
    if (f.length < 5) { errores.push(`Línea ${i + 1}: faltan campos (${f.length} de 5)`); return; }
    const [categoria, marca, nombre, costoTxt, estadoTxt, proveedor = '', ref = '', ventaTxt = ''] = f;
    const costo = parseInt(costoTxt.replace(/[^\d]/g, ''), 10) || 0;
    const precioFijo = parseInt(ventaTxt.replace(/[^\d]/g, ''), 10) || 0;
    let estado = sinTildes(estadoTxt.toLowerCase());
    if (!ESTADOS.includes(estado)) { errores.push(`Línea ${i + 1}: estado «${estadoTxt}» no válido`); estado = 'disponible'; }
    // el id sale de marca + nombre: así la foto y la página se conservan aunque cambie el precio
    let id = slug(`${marca} ${nombre}`), n = 2;
    while (usados.has(id)) id = slug(`${marca} ${nombre}`) + '-' + (n++);
    usados.add(id);
    items.push({ id, categoria, marca, nombre, costo, estado, proveedor, ref, precioFijo, linea: i + 1 });
  });
  return { items, errores };
}

export const ENCABEZADO_LISTA = '# categoria;marca;nombre;costo;estado;proveedor;ref;venta';
export const comoTexto = (rows) => [ENCABEZADO_LISTA,
  ...rows.map((r) => { const f = [r.categoria, r.marca, r.nombre, r.costo, r.estado, r.proveedor || '', r.ref || ''];
    if (r.precio_fijo > 0) f.push(r.precio_fijo);
    return f.join(';'); })].join('\n');

/* ---------- compatibilidad (se calcula del nombre) ---------- */
export const REGLAS = {
  cpu(p) {
    const n = p.nombre.toUpperCase();
    let socket = null, ddr = null, w = 105, disipador = false;
    const r = n.match(/RYZEN \d (\d{4})(X3D|XT|X|G|F)?/);
    if (r) {
      const suf = r[2] || '', m = +r[1];
      socket = r[1][0] === '5' ? 'AM4' : 'AM5';
      ddr = socket === 'AM4' ? 'DDR4' : 'DDR5';
      w = suf === 'X3D' ? (m >= 9900 ? 170 : 120) : /^(7900|9950|9900)/.test(r[1]) ? 170 : suf === 'G' || suf === 'XT' || m === 5700 || /^(9600|9700)/.test(r[1]) ? 88 : 105;
      disipador = suf === 'G' || (suf === 'XT' && m < 6000);
    } else if (/ULTRA/.test(n)) {
      socket = 'LGA1851'; ddr = 'DDR5'; w = /285K|270K/.test(n) ? 250 : 160;
    } else if (/I[579]-?1[234]\d{3}/.test(n)) {
      socket = 'LGA1700';
      w = /14700|12700/.test(n) ? 200 : /14600K/.test(n) ? 180 : 120;
      disipador = !/K/.test(n.match(/1[234]\d{3}\w*/)[0]);
    }
    const nucleos = (n.match(/(\d+) NÚCLEOS/) || [])[1] || null;
    return { socket, ddr, w, disipador, nucleos };
  },
  board(p) {
    const n = p.nombre.toUpperCase();
    let socket = null;
    if (/\b[ABX](520|550|570)/.test(n)) socket = 'AM4';
    else if (/\b[ABX](620|650|840|850|870)/.test(n) || /AM5/.test(n)) socket = 'AM5';
    else if (/\b[HBZ](610|660|760|790)/.test(n)) socket = 'LGA1700';
    else if (/\b[ZB](890|860)/.test(n)) socket = 'LGA1851';
    const ddr = (n.match(/DDR[45]/) || [])[0] || (socket === 'AM4' ? 'DDR4' : 'DDR5');
    // Formato: si el nombre lo dice (ATX, Micro ATX, Mini ITX, E-ATX) se usa eso; si no, la convención
    // de los fabricantes en el chipset: B650M = Micro ATX, B650I = Mini ITX, B650 sin letra = ATX.
    // Sin chipset reconocido queda en null (el armador 3D dibuja una board genérica).
    let formato = /MINI[- ]?ITX|\bITX\b/.test(n) ? 'Mini ITX' : /MICRO[- ]?ATX|\bM-?ATX\b/.test(n) ? 'Micro ATX'
      : /\bE-?ATX\b/.test(n) ? 'E-ATX' : /\bATX\b/.test(n) ? 'ATX' : null;
    const chip = n.match(/\b[ABHXZ]\d{3}(M|I)?/);
    if (!formato && chip) formato = chip[1] === 'M' ? 'Micro ATX' : chip[1] === 'I' ? 'Mini ITX' : 'ATX';
    return { socket, ddr, wifi: /WIFI|WF|AX/.test(n), formato, chipset: chip ? chip[0] : null };
  },
  ram(p) { const n = p.nombre.toUpperCase(); return { ddr: (n.match(/DDR[45]/) || [])[0] || null, gb: +((n.match(/(\d+)\s?GB/) || [])[1] || 0) }; },
  gpu(p) {
    const n = p.nombre.toUpperCase().replace(/\s+/g, ' ');
    const m = n.match(/(\d{4}) ?(TI)?/);
    const mod = m ? m[1] + (m[2] ? 'TI' : '') : '';
    const T = { '3050': [130, 450], '5050': [130, 550], '5060': [145, 550], '4060TI': [165, 550], '5060TI': [180, 600], '5070': [250, 650], '5070TI': [300, 750], '5080': [360, 850] };
    const [w, fuente] = T[mod] || [220, 650];
    return { modelo: mod, w, fuente, vram: +((n.match(/(\d+)\s?GB/) || [])[1] || 0) };
  },
  psu(p) { const ws = (p.nombre.toUpperCase().match(/\d{3,4}/g) || []).map(Number).filter((x) => x >= 400 && x <= 1600); return { w: ws.length ? Math.max(...ws) : 0 }; },
};
export function specsDe(p) {
  const f = { 'Procesadores': REGLAS.cpu, 'Boards': REGLAS.board, 'Memoria RAM': REGLAS.ram, 'Tarjetas de video': REGLAS.gpu, 'Fuentes': REGLAS.psu }[p.categoria];
  return f ? f(p) : {};
}

/* ¿El armador puede usar este producto? Devuelve lo que falta en el nombre (vacío = todo bien) */
export function faltaParaArmador(p) {
  const s = specsDe(p);
  if (p.categoria === 'Procesadores' && !s.socket) return 'no se reconoce el modelo: escribe «Ryzen 5 7600X», «Core i5-14400F» o «Core Ultra 7 265K»';
  if (p.categoria === 'Boards' && !s.socket) return 'no se reconoce el chipset: escribe B650, B760, A520, X870… en el nombre';
  if (p.categoria === 'Memoria RAM' && !s.ddr) return 'falta el tipo de memoria: escribe DDR4 o DDR5 en el nombre';
  if (p.categoria === 'Fuentes' && !s.w) return 'falta la potencia: escribe los vatios en el nombre (ej. 750)';
  if (p.categoria === 'Tarjetas de video' && !s.modelo) return 'no se reconoce el modelo: escribe RTX 5060, RTX 5070 Ti…';
  return '';
}

export function tablaSpecs(p) {
  const s = p.s, c = p.categoria, n = p.nombre.toUpperCase(), t = [];
  if (c === 'Procesadores') { t.push(['Socket', s.socket]); t.push(['Memoria', s.ddr || 'DDR4 o DDR5 (según board)']); if (s.nucleos) t.push(['Núcleos', s.nucleos]); t.push(['Disipador', s.disipador ? 'Incluido' : 'No incluido']); t.push(['Consumo aprox.', s.w + ' W']); }
  else if (c === 'Boards') { t.push(['Socket', s.socket]); t.push(['Memoria', s.ddr]); t.push(['WiFi', s.wifi ? 'Sí' : 'No indicado']); }
  else if (c === 'Memoria RAM') { t.push(['Tipo', s.ddr]); if (s.gb) t.push(['Capacidad', s.gb + ' GB']); const v = (n.match(/(\d{4})\s?(MT|MHZ)?/) || [])[1]; if (v) t.push(['Velocidad', v + ' MT/s']); }
  else if (c === 'Tarjetas de video') { if (s.vram) t.push(['Memoria', s.vram + ' GB']); t.push(['Fuente sugerida', '≥ ' + s.fuente + ' W']); t.push(['Consumo aprox.', s.w + ' W']); }
  else if (c === 'Fuentes') { if (s.w) t.push(['Potencia', s.w + ' W']); const cert = (n.match(/BRONCE|GOLD|PLATINUM/) || [])[0]; if (cert) t.push(['Certificación', { BRONCE: '80 Plus Bronze', GOLD: '80 Plus Gold', PLATINUM: '80 Plus Platinum' }[cert]]); t.push(['Modular', /FULL MODULAR/.test(n) ? 'Full modular' : /SEMI/.test(n) ? 'Semi modular' : 'No indicado']); }
  else if (c === 'Almacenamiento') { const cap = (n.match(/\d+\s?TB|\d+\s?GB/) || [])[0]; if (cap) t.push(['Capacidad', cap]); t.push(['Tipo', /GEN4/.test(n) ? 'M.2 NVMe Gen4' : /SATA/.test(n) ? 'SATA 2.5"' : '—']); const sp = (n.match(/(\d{3,4})\s?MB/) || [])[1]; if (sp) t.push(['Lectura', sp + ' MB/s']); }
  else if (c === 'Refrigeración') { t.push(['Tipo', /VENTILADOR/.test(n) ? 'Ventiladores' : /LÍQUIDA|LIQUIDA|LC |360/.test(n) ? 'Refrigeración líquida' : 'Disipador de aire']); if (/360/.test(n)) t.push(['Radiador', '360 mm']); }
  t.push(['Estado', p.precio ? 'Disponible con el proveedor' : 'En tránsito: consulta fecha']);
  return t.filter((r) => r[1]);
}

export function lineaSpecs(p) {
  const s = p.s, c = p.categoria;
  if (c === 'Procesadores') return [s.socket, s.ddr || 'DDR4/DDR5', s.disipador ? 'con disipador' : 'sin disipador'].filter(Boolean).join(' · ');
  if (c === 'Boards') return [s.socket, s.ddr, s.wifi && 'WiFi'].filter(Boolean).join(' · ');
  if (c === 'Memoria RAM') return [s.ddr, s.gb && s.gb + ' GB'].filter(Boolean).join(' · ');
  if (c === 'Tarjetas de video') return [s.vram && s.vram + ' GB', 'fuente ≥ ' + s.fuente + ' W'].filter(Boolean).join(' · ');
  if (c === 'Fuentes') return s.w ? s.w + ' W' : '';
  return tablaSpecs(p).filter((r) => r[0] !== 'Estado').map((r) => r[1]).slice(0, 2).join(' · ');
}

/* ---------- nombres para mostrar ---------- */
export function nombreCorto(p) {
  const n = p.nombre;
  if (p.categoria === 'Tarjetas de video') { const m = n.match(/RTX \d{4}(\s?TI)?/i); if (m) return m[0].replace(/\s?TI$/i, ' Ti'); }
  if (p.categoria === 'Procesadores') { const m = n.match(/Ryzen \d \d{4}\w*|Core (i\d-\d{5}\w*|Ultra \d \d{3}\w*)/); if (m) return m[0]; }
  if (p.categoria === 'Portátiles' && n.includes('·')) return n.split('·')[0].trim();
  // hasta la referencia (primera palabra con número), máximo 5 palabras: "Mouse Gamer USB G203"
  const w = n.split(' '), k = w.findIndex((x, i) => i > 0 && /\d/.test(x));
  return w.slice(0, k > 0 && k < 5 ? k + 1 : 3).join(' ');
}
export function restoNombre(p) {
  return (p.marca + ' ' + p.nombre.replace(nombreCorto(p), '')).replace(/\s·\s/g, ' · ').replace(/\s+/g, ' ').replace(/^(\S+) · /, '$1 ').trim();
}

/* ---------- precios ---------- */
/* Escala de margen según el costo: entre más barato el producto, más % de margen.
   [hasta este costo, % de margen]; la última fila (hasta = null) aplica para el resto.
   Se guarda dentro de ajustes.margenes como "_escala" y "_ganancia_min". */
export const ESCALA_SUGERIDA = [[50000, 35], [150000, 28], [500000, 20], [1500000, 14], [4000000, 10], [null, 8]];
export const GANANCIA_MIN_SUGERIDA = 10000;
// la ganancia mínima no aplica a consumibles baratos (rollos, etiquetas…): los volvería 4 veces más caros
export const GANANCIA_MIN_DESDE = 20000;
/* Precio de mercado: lo pone el robot semanal (supabase/07-precio-mercado.sql).
   Más barato confiable − MERCADO_DESC %, sin bajar nunca de costo + MERCADO_PISO %. */
export const MERCADO_PISO = 12;
export const MERCADO_DESC = 3;
export function pisoMercado(ajustes, costo) {
  return Math.max(costo * (1 + (ajustes.mercadoPiso ?? MERCADO_PISO) / 100),
    costo >= GANANCIA_MIN_DESDE ? costo + (ajustes.gananciaMin || 0) : 0);
}

export function normalizarAjustes(a = {}) {
  const todo = a.margenes || {};
  const margenes = Object.fromEntries(Object.entries(todo).filter(([k]) => !k.startsWith('_')));
  const escala = Array.isArray(a.escala) ? a.escala : Array.isArray(todo._escala) ? todo._escala : [];
  const gananciaMin = +(a.gananciaMin ?? todo._ganancia_min ?? 0) || 0;
  // precio de mercado (robot semanal): piso de ganancia y cuánto por debajo del más barato
  const mercadoPiso = +(a.mercadoPiso ?? todo._mercado_piso ?? MERCADO_PISO) || MERCADO_PISO;
  const mercadoDesc = +(a.mercadoDesc ?? todo._mercado_desc ?? MERCADO_DESC);
  return {
    margenBase: a.margenBase ?? AJUSTES_BASE.margenBase,
    margenes, escala, gananciaMin, mercadoPiso, mercadoDesc,
    redondeo: a.redondeo ?? AJUSTES_BASE.redondeo,
    fecha: a.fecha || AJUSTES_BASE.fecha,
  };
}
// lo que se guarda en la columna margenes de Supabase (incluye la escala)
export const margenesParaGuardar = (aj) => ({
  ...aj.margenes,
  ...(aj.escala?.length ? { _escala: aj.escala } : {}),
  ...(aj.gananciaMin ? { _ganancia_min: aj.gananciaMin } : {}),
  ...(aj.mercadoPiso !== MERCADO_PISO ? { _mercado_piso: aj.mercadoPiso } : {}),
  ...(aj.mercadoDesc !== MERCADO_DESC ? { _mercado_desc: aj.mercadoDesc } : {}),
});
export function margenEscala(ajustes, costo) {
  if (!ajustes.escala?.length || !costo) return null;
  const fila = ajustes.escala.find(([hasta]) => hasta == null || costo <= hasta);
  return fila ? +fila[1] : null;
}
// prioridad: margen fijo de la categoría → escala por costo → margen base
export function margen(ajustes, cat, costo) {
  const m = ajustes.margenes[cat];
  if (!(m === undefined || m === '' || isNaN(m))) return +m;
  return margenEscala(ajustes, costo) ?? ajustes.margenBase;
}
export function calcularPrecio(ajustes, p) {
  if (p.estado === 'transito') return null;
  if (p.precioFijo > 0) return p.precioFijo;   // precio de venta puesto a mano
  if (!p.costo) return null;
  // precio de mercado del robot, solo si con el costo de HOY sigue dejando la ganancia mínima
  if (p.precioMercado > 0 && p.precioMercado >= pisoMercado(ajustes, p.costo)) return p.precioMercado;
  let v = p.costo * (1 + margen(ajustes, p.categoria, p.costo) / 100);
  if (ajustes.gananciaMin && p.costo >= GANANCIA_MIN_DESDE) v = Math.max(v, p.costo + ajustes.gananciaMin);   // nunca ganar menos de esto por unidad
  return ajustes.redondeo ? redondear(v) : Math.ceil(v / 100) * 100;
}
/* Redondeo según el tamaño del precio (igual que la vista "catalogo" en Supabase):
   menos de $10.000 → a la centena · menos de $100.000 → …900 de mil · el resto → …9.900 */
export function redondear(v) {
  if (v < 10000) return Math.ceil(v / 100) * 100;
  if (v < 100000) return Math.ceil(v / 1000) * 1000 - 100;
  return Math.ceil(v / 10000) * 10000 - 100;
}

/* ---------- armar el catálogo listo para mostrar ----------
   Devuelve productos SIN el costo del proveedor (solo lo que ve el cliente). */
export function armarCatalogo({ texto, ajustes, fotos = {} }) {
  const aj = normalizarAjustes(ajustes);
  const productos = parseLista(texto).items
    .filter((p) => p.estado !== 'oculto')
    .map((p) => {
      const s = specsDe(p);
      return { id: p.id, categoria: p.categoria, marca: p.marca, nombre: p.nombre, estado: p.estado, s, precio: calcularPrecio(aj, p), foto: fotos[p.id] || null };
    });
  return { productos, fecha: aj.fecha };
}

/* ---------- catálogo desde la vista pública de Supabase (precio ya calculado, sin costo) ---------- */
export function catalogoDesdeVista(filas, fotos = {}) {
  return filas.filter((r) => r.estado !== 'oculto').map((r) => {
    const p = { id: r.id, categoria: r.categoria, marca: r.marca, nombre: r.nombre, estado: r.estado, precio: r.precio ?? null, foto: fotos[r.id] || fotoIncluida(r.id), actualizado: r.actualizado || null };
    // otras vistas del producto (galería): solo se agrega el campo si hay más de una foto
    const extra = galeria(r.id).filter((u) => u !== p.foto);
    if (extra.length) { p.foto = p.foto || extra.shift(); if (extra.length) p.fotos = [p.foto, ...extra]; }
    p.s = specsDe(p);
    return p;
  });
}

/* ---------- destacados y sugerencias ---------- */
export function destacadosOrdenados(lista) {
  const prio = ['Tarjetas de video', 'Procesadores', 'Portátiles'];
  return lista.filter((p) => p.estado === 'destacado')
    .sort((a, b) => ((prio.indexOf(a.categoria) + 9) % 9) - ((prio.indexOf(b.categoria) + 9) % 9) || (b.precio || 0) - (a.precio || 0));
}

export function sugerencias(p, visibles) {
  const de = (cat, f, n = 3, orden = 'asc') => visibles
    .filter((x) => x.categoria === cat && x.id !== p.id && f(x))
    .sort((a, b) => orden === 'asc' ? (a.precio ?? Infinity) - (b.precio ?? Infinity) : (b.precio ?? 0) - (a.precio ?? 0))
    .slice(0, n);
  const s = p.s, out = [];
  if (p.categoria === 'Procesadores') {
    out.push(['Boards compatibles', `Socket ${s.socket}`, de('Boards', (b) => b.s.socket === s.socket)]);
    if (s.ddr) out.push(['Memoria compatible', s.ddr, de('Memoria RAM', (r) => r.s.ddr === s.ddr)]);
    if (!s.disipador) out.push(['Necesita refrigeración', 'Este procesador no trae disipador', de('Refrigeración', (r) => !/VENTILADOR/i.test(r.nombre))]);
  } else if (p.categoria === 'Boards') {
    out.push(['Procesadores compatibles', `Socket ${s.socket}`, de('Procesadores', (c) => c.s.socket === s.socket)]);
    out.push(['Memoria compatible', s.ddr, de('Memoria RAM', (r) => r.s.ddr === s.ddr)]);
  } else if (p.categoria === 'Memoria RAM') {
    out.push(['Boards compatibles', s.ddr, de('Boards', (b) => b.s.ddr === s.ddr)]);
  } else if (p.categoria === 'Tarjetas de video') {
    out.push(['Fuentes recomendadas', `${s.fuente} W o más`, de('Fuentes', (f) => f.s.w >= s.fuente)]);
  } else if (p.categoria === 'Fuentes' && s.w) {
    out.push(['Tarjetas que soporta', `Hasta ${s.w} W recomendados`, de('Tarjetas de video', (g) => g.s.fuente <= s.w && g.precio, 3, 'desc')]);
  }
  return out.filter((x) => x[2].length);
}

export const precioTxt = (p, pesosFn) => (p.precio ? pesosFn(p.precio) : 'Consultar');
