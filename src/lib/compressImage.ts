/**
 * Compresses user-uploaded photos client-side so large smartphone images
 * never hit payload size limits and upload quickly on mobile networks.
 */
export function compressImageFile(
  file: File,
  maxDimension = 1280,
  quality = 0.78,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        reject(new Error('Empty image data.'));
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(dataUrl); // fallback if browser cannot decode format
      img.onload = () => {
        const { width, height } = img;
        let targetW = width;
        let targetH = height;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            targetW = maxDimension;
            targetH = Math.round((height * maxDimension) / width);
          } else {
            targetH = maxDimension;
            targetW = Math.round((width * maxDimension) / height);
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        resolve(compressed.length < dataUrl.length ? compressed : dataUrl);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
