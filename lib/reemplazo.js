/* ============================================================
   REEMPLAZAR UNA CATEGORÍA COMPLETA (panel del admin)
   Ej.: quitar todos los portátiles y montar una lista nueva pegada a mano.
   Funciones puras (sin Supabase ni DOM): se pueden probar con node.
   ============================================================ */
import { parseLista } from './catalogo';
import { marcaDe } from './nombres';
import { pesos } from './util';

// palabras que sobran al principio del nombre
const PREFIJOS = /^(computador port[aá]til|port[aá]til(es)?|laptop|notebook)\s+/i;
const limpiar = (v) => v.replace(/;/g, ',').replace(/\s+/g, ' ').trim();

/* Lee la lista pegada. Cada línea puede ser:
   «Marca; Nombre; Precio» · «Nombre; Precio» · «Nombre Precio» · solo «Nombre» (= Consultar).
   También sirven columnas copiadas de Excel (separadas por tabulador).
   Devuelve { nuevos: [{ marca, nombre, valor }], malas: [textos de error o aviso] } */
export function leerLineas(texto) {
  const nuevos = [], malas = [];
  String(texto || '').split('\n').forEach((raw, i) => {
    const l = raw.trim(); if (!l || l.startsWith('#')) return;   // las líneas con # son notas
    const partes = l.split(/\t|;/).map((s) => s.trim()).filter(Boolean);
    let precioTxt = '';
    // el precio va de último: en su propia columna o pegado al final («… 3.299.000», «$3'299.000», «3299000»)
    if (partes.length > 1 && /^\$?\s*[\d.,' ]+$/.test(partes[partes.length - 1])) precioTxt = partes.pop();
    else {
      const m = partes[partes.length - 1].match(/^(.*?)\s+\$?\s*(\d{1,3}(?:[.,' ]\d{3})+|\d{6,})$/);
      if (m) { partes[partes.length - 1] = m[1]; precioTxt = m[2]; }
    }
    const valor = parseInt(precioTxt.replace(/\D/g, ''), 10) || 0;
    let marca = '', nombre = '';
    if (partes.length >= 2) { marca = partes[0]; nombre = partes.slice(1).join(' '); }
    else ({ marca, nombre } = marcaDe((partes[0] || '').replace(PREFIJOS, '')));
    nombre = limpiar(nombre.replace(PREFIJOS, '')); marca = limpiar(marca);
    if (!nombre) { malas.push({ error: true, t: `Línea ${i + 1}: no entendimos «${l}»` }); return; }
    if (!marca) { malas.push({ error: true, t: `Línea ${i + 1}: no reconocimos la marca de «${nombre}». Escríbela así: Marca; Nombre; Precio` }); return; }
    if (valor && valor < 100000) malas.push({ error: false, t: `Línea ${i + 1}: ${pesos(valor)} parece muy bajo, revisa que no le falten ceros` });
    nuevos.push({ marca, nombre, valor });
  });
  return { nuevos, malas };
}

/* Arma la lista nueva completa y el resumen de lo que pasa.
   · lista: texto actual del catálogo (categoria;marca;nombre;costo;estado;proveedor;ref;venta)
   · borrar: true = los de la categoría se borran; false = se ocultan
   · venta: true = el precio pegado es precio de venta fijo; false = costo del proveedor
   · precio(p): calcula el precio al público (calcularPrecio con los ajustes actuales)
   Si un producto nuevo ya existía con el mismo nombre, se actualiza en su sitio
   (así conserva su foto y su página). */
export function planearReemplazo({ lista, texto, categoria, borrar, venta, proveedor, precio }) {
  const prov = limpiar(proveedor || '') || 'Otro';
  const { nuevos, malas } = leerLineas(texto);
  const actual = parseLista(lista).items, lineas = String(lista).split('\n');
  const porId = new Map(actual.map((p) => [p.id, p]));
  // la marca se escribe igual que en el resto del catálogo («dell» o «DELL» → «Dell» si ya existe así)
  const marcas = new Map(actual.map((p) => [p.marca.toUpperCase(), p.marca]));
  const vistos = new Set();
  const filas = [];
  nuevos.forEach((n) => {
    n.marca = marcas.get(n.marca.toUpperCase()) || n.marca;
    const id = parseLista(`x;${n.marca};${n.nombre};0;oculto`).items[0].id;
    if (vistos.has(id)) { malas.push({ error: false, t: `«${n.marca} ${n.nombre}» está repetido: se monta una sola vez` }); return; }
    vistos.add(id);
    const costo = venta ? 0 : n.valor, precioFijo = venta ? n.valor : 0;
    const estado = n.valor ? 'disponible' : 'transito';
    filas.push({ ...n, id, costo, precioFijo, estado, categoria, proveedor: prov, ya: porId.get(id) || null,
      precio: precio ? precio({ categoria, costo, precioFijo, estado }) : null });
  });
  const reusados = new Set(filas.filter((n) => n.ya).map((n) => n.ya.id));
  // los que salen: todos los de la categoría que no vuelven en la lista nueva
  const salen = actual.filter((p) => p.categoria === categoria && !reusados.has(p.id) && (borrar || p.estado !== 'oculto'));
  salen.forEach((p) => {
    if (borrar) lineas[p.linea - 1] = null;
    else { const x = lineas[p.linea - 1].split(';'); x[4] = 'oculto'; lineas[p.linea - 1] = x.join(';'); }
  });
  const linea = (n) => [n.categoria, n.marca, n.nombre, n.costo, n.estado, n.proveedor, n.ya?.ref || '', ...(n.precioFijo ? [n.precioFijo] : [])].join(';');
  filas.forEach((n) => { if (n.ya) lineas[n.ya.linea - 1] = linea(n); });
  const nuevoTexto = [...lineas.filter((l) => l !== null), ...filas.filter((n) => !n.ya).map(linea)].join('\n');
  return { categoria, borrar, venta, filas, salen, malas, texto: nuevoTexto };
}
