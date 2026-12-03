/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  images: {
    // Las fotos se sirven tal cual, sin el optimizador de Vercel: el plan gratis
    // se quedó sin cupo (respondía 402 «Payment required» y no cargaba ninguna foto nueva).
    // No hace falta: las fotos ya van en WebP de máximo 900 px (scripts/fotos/preparar.py
    // y reducirImagen() del admin), unos 10–60 KB cada una.
    unoptimized: true,
    // fotos subidas desde el admin (Supabase Storage)
    remotePatterns: [{ protocol: 'https', hostname: 'dprucbhidjusmxrmhcqw.supabase.co', pathname: '/storage/v1/object/public/**' }],
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [360, 480, 640, 828, 1080, 1440, 1920],
    imageSizes: [160, 240, 320],
    // cada foto tiene un nombre único (id + fecha), así que nunca cambia: se guarda en caché un año
    minimumCacheTTL: 31536000,
  },
  async redirects() {
    return [
      // la tienda vieja usaba /index.html
      { source: '/index.html', destination: '/', permanent: true },
    ];
  },
};

export default nextConfig;
