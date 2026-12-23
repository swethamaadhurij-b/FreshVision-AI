export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_FILE_SIZE_BYTES = 8 * 1024 * 1024; // 8 MB

export interface PreparedImage {
  fileName: string;
  mimeType: string;
  base64Data: string;
  previewDataUrl: string;
  thumbnailData: string;
}

export function validateImageFile(file: File): string | null {
  const mime = file.type.toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const validExt = ['jpg', 'jpeg', 'png', 'webp'].includes(ext);

  if (!ALLOWED_IMAGE_TYPES.includes(mime) && !validExt) {
    return `"${file.name}" is not a supported image format. Use JPG, JPEG, PNG, or WebP.`;
  }
  if (file.size === 0) {
    return `"${file.name}" appears to be empty.`;
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return `"${file.name}" exceeds the 8 MB upload limit.`;
  }
  return null;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = src;
  });
}

async function createScaledDataUrl(
  src: string,
  maxDimension: number,
  quality: number
): Promise<string> {
  const img = await loadImageElement(src);
  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height, 1));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable.');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Failed to read "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

export async function prepareFileForAnalysis(file: File): Promise<PreparedImage> {
  const error = validateImageFile(file);
  if (error) throw new Error(error);

  const rawDataUrl = await readFileAsDataUrl(file);
  // Resize analysis payload to max 1024px JPEG for fast, crisp vision inference
  const analysisDataUrl = await createScaledDataUrl(rawDataUrl, 1024, 0.88);
  const thumbnailData = await createScaledDataUrl(rawDataUrl, 280, 0.72);
  const base64Data = analysisDataUrl.split(',')[1] ?? '';

  return {
    fileName: file.name,
    mimeType: 'image/jpeg',
    base64Data,
    previewDataUrl: rawDataUrl,
    thumbnailData,
  };
}

export async function prepareSampleForAnalysis(
  url: string,
  fileName: string
): Promise<PreparedImage> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not load sample image "${fileName}".`);
  }
  const blob = await response.blob();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to decode sample image.'));
    reader.readAsDataURL(blob);
  });
  const analysisDataUrl = await createScaledDataUrl(dataUrl, 1024, 0.88);
  const base64Data = analysisDataUrl.split(',')[1] ?? '';

  return {
    fileName,
    mimeType: 'image/jpeg',
    base64Data,
    previewDataUrl: url,
    thumbnailData: url,
  };
}
