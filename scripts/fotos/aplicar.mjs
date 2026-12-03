/* ============================================================
   APLICAR FOTOS APROBADAS (skill /fotos, paso 5)
   Lee _trabajo/fotos/propuesta.json y, por cada foto con "aprobada": true:
     · la copia a public/productos/marcas/<archivo>.webp
     · la asigna a sus productos en lib/fotos-incluidas.js
     · si trae "extras" (otras vistas), las copia también y las pone en lib/galerias.js
   Las que no estén aprobadas no se tocan. Una foto subida desde el admin
   siempre gana sobre estas (ver lib/fotos-incluidas.js).
   Uso: node scripts/fotos/aplicar.mjs
   ============================================================ */
import { readFileSync, writeFileSync, copyFileSync, mkdirSync, existsSync } from 'node:fs';
import { basename } from 'node:path';

const raiz = new URL('../../', import.meta.url);
const P = JSON.parse(readFileSync(new URL('_trabajo/fotos/propuesta.json', raiz), 'utf8'));
const ARCHIVO = new URL('lib/fotos-incluidas.js', raiz);
const GALERIAS = new URL('lib/galerias.js', raiz);
let js = readFileSync(ARCHIVO, 'utf8');
let gal = readFileSync(GALERIAS, 'utf8');

const aprobadas = P.fotos.filter((f) => f.aprobada === true);
if (!aprobadas.length) { console.log('No hay fotos con "aprobada": true en la propuesta. Nada que hacer.'); process.exit(0); }

mkdirSync(new URL('public/productos/marcas/', raiz), { recursive: true });
const nuevas = [], galerias = [];
// copia un archivo de _trabajo/ a public/productos/marcas/ y devuelve su ruta pública
const copiar = (archivo, n) => {
  const origen = new URL(archivo, raiz);
  if (!existsSync(origen)) { console.error(`Falta el archivo ${archivo} (foto ${n})`); process.exit(1); }
  const nombre = basename(archivo);
  copyFileSync(origen, new URL('public/productos/marcas/' + nombre, raiz));
  return '/productos/marcas/' + nombre;
};
for (const f of aprobadas) {
  const ruta = copiar(f.archivo, f.n);
  f.ids.forEach((id) => nuevas.push([id, ruta]));
  const extras = (f.extras || []).map((a) => copiar(a, f.n));
  if (extras.length) f.ids.forEach((id) => galerias.push([id, extras]));
}

// si el producto ya tenía una foto incluida, se reemplaza; si no, se agrega al final del objeto
let agregadas = 0, cambiadas = 0;
for (const [id, ruta] of nuevas) {
  const re = new RegExp(`^(\\s*"${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}":\\s*)"[^"]*"`, 'm');
  if (re.test(js)) { js = js.replace(re, `$1"${ruta}"`); cambiadas++; continue; }
  // cierre del objeto FOTOS_INCLUIDAS: la última entrada necesita coma antes de agregar
  js = js.replace(/("[^"]*"\s*:\s*"[^"]*")(\s*\n)(};\s*\n\s*export const fotoIncluida)/, `$1,$2  "${id}": "${ruta}"\n$3`);
  agregadas++;
}
writeFileSync(ARCHIVO, js);

// galerías: una línea por producto; si ya tenía, se reemplaza
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
for (const [id, extras] of galerias) {
  const linea = `  "${id}": ${JSON.stringify(extras)},`;
  const re = new RegExp(`^\\s*"${esc(id)}":.*$`, 'm');
  gal = re.test(gal) ? gal.replace(re, linea) : gal.replace(/(export const GALERIAS = \{\n)/, `$1${linea}\n`);
}
writeFileSync(GALERIAS, gal);
console.log(`${aprobadas.length} fotos copiadas a public/productos/marcas/ · ${agregadas} productos nuevos y ${cambiadas} reemplazados en lib/fotos-incluidas.js · ${galerias.length} galerías en lib/galerias.js`);
