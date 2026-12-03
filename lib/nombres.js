/* ============================================================
   NOMBRES DE PRODUCTOS NUEVOS
   Marca y nombre limpios a partir del texto del proveedor (PDF o lista pegada).
   Sin dependencias: se puede probar con node.
   ============================================================ */
/* nombre limpio para productos nuevos (se puede corregir en la lista) */
export const MARCAS = ['ANTEC', 'ASUS', 'MSI', 'GIGABYTE', 'AORUS', 'CORSAIR', 'PATRIOT', 'KLEVV', 'CRUCIAL', 'INTEL', 'AMD', 'THERMALTAKE', 'THERMALRIGHT', 'PNY', 'ZOTAC', 'LEXAR', 'GSKILL', 'G.SKILL', 'KINGSTON', 'SAMSUNG', 'SKYNIX', 'WD', 'SEAGATE', 'COOLER MASTER', 'NZXT', 'LIAN LI', 'DEEPCOOL', 'REDRAGON', 'LOGITECH', 'HYPERX', 'RAZER', 'ACER', 'LENOVO', 'HP', 'DELL', 'XPG', 'ADATA', 'TEAMGROUP', 'EVGA', 'SAPPHIRE', 'XFX', 'POWERCOLOR', 'PALIT', 'GAINWARD', 'INNO3D'];
const SIGLAS = new Set(['RGB', 'ARGB', 'RTX', 'GTX', 'RX', 'OC', 'AM4', 'AM5', 'SSD', 'GB', 'TB', 'DDR4', 'DDR5', 'TUF', 'ROG', 'MAG', 'PRO', 'LP', 'ICE', 'XMP', 'EXPO', 'NE', 'WF', 'AX', 'FHD', 'QHD', 'SATA', 'GT', 'LC', 'PNY', 'MSI', 'ATX', 'ITX', 'NVME', 'USB', 'RGB/ARGB']);
export function nombreNuevo(raw) {
  let u = raw.toUpperCase().replace(/\bRXT\b/, 'RTX').replace(/_/g, ' ');
  const marca = MARCAS.find((m) => new RegExp('\\b' + m.replace('.', '\\.') + '\\b').test(u)) || (/RYZEN/.test(u) ? 'AMD' : '');
  u = u.replace(/^(CHASIS|FUENTE DE PODER|FUENTE|BOARD|SOLIDO|REFRIGERACION|SSD M\.2|RAM)\s+/, '');
  if (marca) u = u.replace(new RegExp('\\b' + marca.replace('.', '\\.') + '\\b'), '');
  const minus = { EN: 'en', SIN: 'sin', CAJA: 'caja', BLISTER: 'blíster', NUEVO: 'nuevo', CORE: 'núcleos', NUCLEOS: 'núcleos', FAN: 'fan', WIFI: 'WiFi', GHZ: 'GHz', MHZ: 'MHz', NATIVO: 'nativo', BLINDADA: 'blindada', AIRE: 'aire' };
  const nombre = u.split(/\s+/).filter(Boolean).map((t) => minus[t] || (SIGLAS.has(t) || /\d/.test(t) ? t : t[0] + t.slice(1).toLowerCase())).join(' ').replace(/^- /, '');
  const bonita = !marca ? 'Otra' : marca === 'GSKILL' || marca === 'G.SKILL' ? 'G.Skill' : marca.length <= 4 ? marca : marca[0] + marca.slice(1).toLowerCase();
  return { marca: bonita === 'Aorus' ? 'Gigabyte' : bonita, nombre: nombre.trim() };
}

/* Encuentra la marca dentro de un texto escrito a mano y la separa del nombre,
   respetando cómo lo escribió la persona. «Lenovo LOQ 15» → { marca: 'Lenovo', nombre: 'LOQ 15' } */
export function marcaDe(texto) {
  const u = texto.toUpperCase();
  const m = MARCAS.find((x) => new RegExp('(^|[^A-Z0-9])' + x.replace('.', '\\.') + '([^A-Z0-9]|$)').test(u));
  if (!m) return { marca: '', nombre: texto };
  const re = new RegExp('(^|\\s)(' + m.replace('.', '\\.') + ')(?=\\s|$)', 'i');
  const escrita = (texto.match(re) || [])[2] || m;
  const nombre = texto.replace(re, ' ').replace(/\s+/g, ' ').trim();
  // la marca como la escribió la persona («Lenovo»); si vino toda en minúscula, con mayúscula inicial
  const marca = escrita === escrita.toLowerCase() ? escrita[0].toUpperCase() + escrita.slice(1) : escrita;
  return { marca, nombre };
}
