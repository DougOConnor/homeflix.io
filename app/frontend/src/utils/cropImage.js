const OUTPUT_SIZE = 800;

export const loadImage = (src) => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => reject(new Error('Could not read that image'));
  image.src = src;
});

// Draws the chosen square (in source pixels) to a JPEG blob. Shrinking it here
// also keeps large phone photos under the server's upload limit.
export const cropToBlob = async (src, area) => {
  const image = await loadImage(src);
  const size = Math.max(1, Math.min(OUTPUT_SIZE, Math.round(area.width)));
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  // JPEG has no transparency, so back transparent PNGs with the card colour
  ctx.fillStyle = '#1d1d2a';
  ctx.fillRect(0, 0, size, size);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, size, size);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not crop that image'))),
      'image/jpeg',
      0.88
    );
  });
};
