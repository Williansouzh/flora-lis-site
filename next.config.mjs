/** @type {import('next').NextConfig} */
const nextConfig = {
  // Gera um servidor mínimo e autossuficiente para a imagem Docker.
  output: 'standalone',
  images: {
    // Otimização ON (AVIF/WebP + srcset responsivo). Requer `sharp` em runtime.
    // As imagens são servidas na mesma origem (/images/* e uploads em /uploads/*),
    // então não há necessidade de remotePatterns.
    // Breakpoints alinhados ao layout (container máx. 1280, grids 2/3/4 colunas).
    deviceSizes: [375, 640, 768, 1024, 1280, 1536],
    // Tamanhos para thumbnails/cards (carrinho 80px, stories 256px, etc.).
    imageSizes: [64, 96, 128, 160, 256, 320],
    formats: ['image/avif', 'image/webp'],
  },
}

export default nextConfig
