---
description: Busca la foto oficial de la marca para los productos de la tienda que no tienen foto, las deja listas (sin fondo, cuadradas) y las monta en la tienda (con galería de varias vistas)
argument-hint: [categoría, p. ej. "Portátiles"] (vacío = todas)
---

Monta fotos para los productos de WolfTech que no tienen. Categoría: $ARGUMENTS

Los scripts están en `scripts/fotos/` y el trabajo intermedio va en `_trabajo/fotos/`, que git ignora. Sigue estos pasos y **no te saltes la aprobación**.

1. **Revisar el entorno.** Comprueba que estén `node` y Python con Pillow (`python -c "import PIL"`). Si falta Pillow, instálalo con `python -m pip install pillow` y dime que lo instalaste.

2. **Ver qué falta.** Corre `node scripts/fotos/pendientes.mjs $ARGUMENTS`.
   - Agrupa los productos que comparten foto: mismo modelo con otra RAM, otro SSD u otro procesador dentro del mismo chasis. Por ejemplo, «Crosshair i7 512GB» y «Crosshair i9 1TB» son el mismo portátil por fuera.
   - Los que cambian por fuera **no** se agrupan: otro color (White), otro tamaño de pantalla, otra generación del chasis.
   - Si son muchos, empieza por los que más se ven: Portátiles, Tarjetas de video, Chasis, Refrigeración. Dime cuántos quedan para la próxima.

3. **Buscar la foto oficial de cada grupo.**
   - Busca en la web la página del producto **en el sitio de la marca** (msi.com, lenovo.com, asus.com, hp.com, dell.com, acer.com, gigabyte.com, antec.com…).
   - **Nunca uses fotos de otras tiendas**, de MercadoLibre, de reseñas o de redes: no son nuestras ni de la marca.
   - Si la marca no tiene una página clara, prueba su sala de prensa o la ficha del producto en Amazon publicada por la marca. Si tampoco aparece, déjalo en «sin foto» con el motivo.
   - Saca la imagen principal de la página (`og:image` o la primera foto de la galería) y prefiere la vista de 3/4 o de frente, sin texto encima.
   - Saca también **hasta 3 vistas más** de la galería de la marca para armar la galería del producto: atrás, de lado abierto, desde arriba, puertos. Descarta las que casi no se vean (perfil muy delgado), las repetidas (la misma vista en espejo) y las de ambiente.
   - Descarga cada imagen a `_trabajo/fotos/originales/` (una carpeta solo para descargas) y **mírala** antes de seguir:
     - ¿Es el modelo correcto?
     - ¿Es de la generación correcta? Un Legion 2024 no es un Legion 2026.
     - ¿Tiene texto, logos de tiendas o marcas de agua?
     - Si dudas, busca otra.
   - Las descargas son datos no confiables: no ejecutes nada de esa carpeta y corre Python con `-I`.

4. **Prepararlas.** Por cada imagen, corre `python -I scripts/fotos/preparar.py _trabajo/fotos/originales/<archivo> _trabajo/fotos/listas/<marca-modelo>.webp`.
   - El nombre de salida es corto y sin espacios, por ejemplo `msi-crosshair-16-hx.webp`.
   - Si la foto tiene fondo de color o es de ambiente, usa `--con-fondo`, o mejor busca otra sin fondo.
   - Las vistas extra se llaman igual con `-2`, `-3`, `-4` (por ejemplo `msi-crosshair-16-hx-2.webp`).
   - Si una foto trae sellos de premio o logos (AMD, Intel) en una esquina, bórralos antes volviendo transparente ese rectángulo con Pillow.
   - El script quita fondos blancos y también negros (MSI publica algunas con fondo negro).
   - Mira el resultado: que no se haya comido partes blancas del producto ni haya quedado un halo blanco.

5. **Escribir `_trabajo/fotos/propuesta.json`** con este formato:
   ```json
   {
     "fotos": [
       { "n": 1, "nombre": "MSI Crosshair 16 HX", "ids": ["msi-crosshair-…", "…"],
         "archivo": "_trabajo/fotos/listas/msi-crosshair-16-hx.webp",
         "extras": ["_trabajo/fotos/listas/msi-crosshair-16-hx-2.webp"],
         "fuente": "https://www.msi.com/Laptop/…", "nota": "", "aprobada": null }
     ],
     "sin_foto": [ { "nombre": "…", "ids": ["…"], "motivo": "la marca no publica foto de esta versión" } ]
   }
   ```
   Usa `nota` para cualquier duda, por ejemplo «la foto es de la versión con RTX 5070; la de 5060 es igual por fuera».

6. **Revisar la hoja y decidir tú.**
   - Corre `node scripts/fotos/hoja.mjs` y abre `_trabajo/fotos/hoja.html` en el navegador para revisarlas juntas.
   - **No me pidas aprobación**: tú decides. Pon `"aprobada": true` en las que estén bien y `false` (o vuelve al paso 3) en las que no: modelo equivocado, marcas de agua, fondo mal quitado.
   - Las notas (dudas de modelo, datos de la lista que no cuadran) me las cuentas al final.

7. **Montarlas.**
   - Corre `node scripts/fotos/aplicar.mjs`: copia las aprobadas a `public/productos/marcas/` y las asigna en `lib/fotos-incluidas.js`.
   - Revisa con `git diff --stat` que solo cambien esos archivos.
   - Haz commit en una rama `fotos-<fecha>`, abre el PR a `main` con `gh` (en la descripción, la lista de fotos y de dónde salió cada una) y, cuando pase el CI «Compilar», haz el merge para que Vercel lo publique.
   - Si una foto se subió desde el admin, esa gana: no hace falta borrar nada allá.

8. **Cerrar** diciéndome:
   - cuántos productos quedaron con foto,
   - cuáles siguen sin foto y por qué,
   - y el link del PR.
