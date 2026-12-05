/**
 * 从专辑封面提取 3 个主色调，用于 Apple Music 风格的动态流体光晕背景
 */
export async function extractPaletteFromCover(
  coverUrl: string
): Promise<[string, string, string]> {
  const fallback: [string, string, string] = ['#FA243C', '#5E5CE6', '#BF5AF2'];
  if (!coverUrl) return fallback;

  // 外部域名走本地代理，避免 Canvas tainted
  const safeSrc =
    coverUrl.startsWith('http://') || coverUrl.startsWith('https://')
      ? `/api/proxy/image?url=${encodeURIComponent(coverUrl)}`
      : coverUrl;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const size = 24;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(fallback);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        // 采样三个区域（左上、中心、右下）并提升饱和度
        const pickRegion = (x0: number, y0: number, x1: number, y1: number) => {
          let r = 0, g = 0, b = 0, count = 0;
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const i = (y * size + x) * 4;
              const pr = data[i], pg = data[i + 1], pb = data[i + 2];
              const lum = 0.299 * pr + 0.587 * pg + 0.114 * pb;
              if (lum > 20 && lum < 235) {
                r += pr;
                g += pg;
                b += pb;
                count++;
              }
            }
          }
          if (!count) return '#FA243C';
          r = Math.round(r / count);
          g = Math.round(g / count);
          b = Math.round(b / count);
          return `rgb(${r}, ${g}, ${b})`;
        };

        resolve([
          pickRegion(0, 0, 12, 12),
          pickRegion(6, 6, 18, 18),
          pickRegion(12, 12, 24, 24),
        ]);
      } catch {
        resolve(fallback);
      }
    };
    img.onerror = () => resolve(fallback);
    img.src = safeSrc;
  });
}
