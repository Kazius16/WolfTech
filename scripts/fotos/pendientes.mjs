/* ============================================================
   FOTOS PENDIENTES (skill /fotos, paso 1)
   Lista los productos visibles de la tienda que no tienen foto:
   ni subida desde el admin (tabla "fotos") ni incluida en el repo
   (lib/fotos-incluidas.js). Solo lee datos públicos, sin llaves.
   Uso: node scripts/fotos/pendientes.mjs [categoría]
   Escribe _trabajo/fotos/pendientes.json y muestra un resumen.
   ============================================================ */
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';

// la URL y la llave PÚBLICA (publishable) salen de lib/config.js, sin importarlo
const raiz = new URL('../../', import.meta.url);
const config = readFileSync(new URL('lib/config.js', raiz), 'utf8');
const SUPABASE_URL = config.match(/SUPABASE_URL = [^']*'([^']+)'/)[1];
const SUPABASE_KEY = config.match(/SUPABASE_KEY = [^']*'(sb_publishable_[^']+)'/)[1];
const h = { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` };

async function leer(ruta) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${ruta}`, { headers: h });
  if (!r.ok) { console.error('Supabase respondió', r.status, await r.text()); process.exit(1); }
  return r.json();
}

const categoria = process.argv[2] || null;
const [productos, fotos] = await Promise.all([
  leer('catalogo?select=id,categoria,marca,nombre,estado&order=orden&limit=10000'),
  leer('fotos?select=producto_id&limit=10000'),
]);
const incluidas = new Set([...readFileSync(new URL('lib/fotos-incluidas.js', raiz), 'utf8').matchAll(/^\s*"([^"]+)":/gm)].map((m) => m[1]));
const conFoto = new Set(fotos.map((f) => f.producto_id));

const pendientes = productos.filter((p) => p.estado !== 'oculto' && !conFoto.has(p.id) && !incluidas.has(p.id)
  && (!categoria || p.categoria.toLowerCase() === categoria.toLowerCase()));

mkdirSync(new URL('_trabajo/fotos/', raiz), { recursive: true });
writeFileSync(new URL('_trabajo/fotos/pendientes.json', raiz), JSON.stringify(pendientes, null, 1) + '\n');

const porCat = {};
pendientes.forEach((p) => { (porCat[p.categoria] ||= []).push(p); });
console.log(`${pendientes.length} productos visibles sin foto${categoria ? ' en ' + categoria : ''} (de ${productos.length} en la tienda)\n`);
for (const [c, lista] of Object.entries(porCat)) {
  console.log(`${c} (${lista.length})`);
  lista.forEach((p) => console.log(`  ${p.id}  ·  ${p.marca} ${p.nombre}`));
}
console.log('\nGuardado en _trabajo/fotos/pendientes.json');
