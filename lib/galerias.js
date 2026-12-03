/* ============================================================
   GALERÍAS — fotos extra de cada producto (otras vistas oficiales de la marca:
   atrás, de lado, desde arriba…). La foto principal sigue en fotos-incluidas.js
   o en la que se sube desde el admin; estas se muestran después de ella.
   En la ficha del producto salen como galería y en el catálogo la segunda
   aparece al pasar el mouse.
   Clave: id del producto. Las llena la skill /fotos (scripts/fotos/aplicar.mjs).
   ============================================================ */
export const GALERIAS = {
  "lenovo-legion-ryzen-9-9955hx3d-64gb-ddr5-2tb-ssd-rtx-5080-16gb-16-wqxga-oled-240hz": ["/productos/marcas/lenovo-legion-pro-7-2.webp","/productos/marcas/lenovo-legion-pro-7-3.webp"],
  "lenovo-legion-ryzen-9-9955hx3d-32gb-ddr5-1tb-ssd-rtx-5080-16gb-16-wqxga-oled-240hz": ["/productos/marcas/lenovo-legion-pro-7-2.webp","/productos/marcas/lenovo-legion-pro-7-3.webp"],
  "hp-omen-16-core-ultra-9-285h-16gb-ddr5-1tb-ssd-rtx-5070-6gb-16-wqxga-240hz": ["/productos/marcas/hp-omen-16-2.webp"],
  "gigabyte-gaming-a16-core-i7-13620h-16gb-ddr5-1tb-ssd-rtx-5060-8gb-16-fhd-144hz": ["/productos/marcas/gigabyte-gaming-a16-2.webp","/productos/marcas/gigabyte-gaming-a16-3.webp","/productos/marcas/gigabyte-gaming-a16-4.webp"],
  "acer-nitro-v15-core-i7-13620h-16gb-ddr4-512gb-ssd-rtx-5060-6gb-15-6-fhd-165hz": ["/productos/marcas/acer-nitro-v15-2.webp","/productos/marcas/acer-nitro-v15-3.webp"],
  "msi-raider-max-core-ultra-9-290hx-32gb-ddr5-1tb-ssd-rtx-5080-16gb-16-2k-oled-240hz": ["/productos/marcas/msi-raider-16-max-hx-2.webp","/productos/marcas/msi-raider-16-max-hx-3.webp"],
  "msi-crosshair-core-i9-14900hx-16gb-ddr5-1tb-ssd-rtx-5070-8gb-16-qhd-240hz": ["/productos/marcas/msi-crosshair-16-hx-2.webp","/productos/marcas/msi-crosshair-16-hx-3.webp","/productos/marcas/msi-crosshair-16-hx-4.webp"],
  "msi-crosshair-core-i9-14900hx-16gb-ddr5-512gb-ssd-rtx-5070-8gb-16-qhd-240hz": ["/productos/marcas/msi-crosshair-16-hx-2.webp","/productos/marcas/msi-crosshair-16-hx-3.webp","/productos/marcas/msi-crosshair-16-hx-4.webp"],
  "msi-crosshair-core-i7-14650hx-16gb-ddr5-1tb-ssd-rtx-5070-8gb-16-qhd-240hz": ["/productos/marcas/msi-crosshair-16-hx-2.webp","/productos/marcas/msi-crosshair-16-hx-3.webp","/productos/marcas/msi-crosshair-16-hx-4.webp"],
  "msi-crosshair-core-i7-14650hx-16gb-ddr5-512gb-ssd-rtx-5070-8gb-16-qhd-240hz": ["/productos/marcas/msi-crosshair-16-hx-2.webp","/productos/marcas/msi-crosshair-16-hx-3.webp","/productos/marcas/msi-crosshair-16-hx-4.webp"],
  "msi-cyborg-core-7-240h-16gb-ddr5-1tb-ssd-rtx-5060-8gb-15-6-fhd-144hz": ["/productos/marcas/msi-cyborg-15-2.webp","/productos/marcas/msi-cyborg-15-3.webp","/productos/marcas/msi-cyborg-15-4.webp"],
  "msi-cyborg-core-7-240h-16gb-ddr5-512gb-ssd-rtx-5060-8gb-15-6-fhd-144hz": ["/productos/marcas/msi-cyborg-15-2.webp","/productos/marcas/msi-cyborg-15-3.webp","/productos/marcas/msi-cyborg-15-4.webp"],
};

export const galeria = (id) => GALERIAS[id] || [];
