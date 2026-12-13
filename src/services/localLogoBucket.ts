export interface StoredClubLogoEntry {
  key: string;
  label: string;
  dataUrl: string;
  mimeType: string;
  sizeBytes: number;
  updatedAt: string;
}

const LOGO_BUCKET_KEY = 'bsg_club_logos_v1';
const MAX_DIMENSION_PX = 256;

function readBucketMap(): Record<string, StoredClubLogoEntry> {
  try {
    const raw = window.localStorage.getItem(LOGO_BUCKET_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, StoredClubLogoEntry>;
    }
  } catch {
    // Ignore malformed storage
  }
  return {};
}

function writeBucketMap(map: Record<string, StoredClubLogoEntry>): void {
  try {
    window.localStorage.setItem(LOGO_BUCKET_KEY, JSON.stringify(map));
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Browser localStorage quota exceeded.';
    throw new Error(`Unable to save club logo locally: ${message}`);
  }
}

/**
 * List all custom club crests currently saved in the browser's localStorage bucket.
 */
export function listStoredClubLogos(): StoredClubLogoEntry[] {
  const map = readBucketMap();
  return Object.values(map).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );
}

/**
 * Persist a Data URL logo under a clubId or custom key in localStorage.
 */
export function saveClubLogoToBucket(
  key: string,
  label: string,
  dataUrl: string,
  mimeType = 'image/png'
): StoredClubLogoEntry {
  const map = readBucketMap();
  const entry: StoredClubLogoEntry = {
    key,
    label,
    dataUrl,
    mimeType,
    sizeBytes: dataUrl.length,
    updatedAt: new Date().toISOString(),
  };
  map[key] = entry;
  writeBucketMap(map);
  return entry;
}

/**
 * Retrieve a previously uploaded club logo Data URL by key.
 */
export function getClubLogoFromBucket(key: string): StoredClubLogoEntry | null {
  const map = readBucketMap();
  return map[key] || null;
}

/**
 * Remove a single entry from the local club logo bucket.
 */
export function removeClubLogoFromBucket(key: string): void {
  const map = readBucketMap();
  delete map[key];
  writeBucketMap(map);
}

/**
 * Clear all custom uploaded club logos from localStorage.
 */
export function clearClubLogoBucket(): void {
  window.localStorage.removeItem(LOGO_BUCKET_KEY);
}

/**
 * Get total storage byte footprint used by the local club logo bucket.
 */
export function getClubLogoBucketStats(): { count: number; totalBytes: number } {
  const entries = listStoredClubLogos();
  return {
    count: entries.length,
    totalBytes: entries.reduce((sum, item) => sum + item.sizeBytes, 0),
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read image file as Data URL.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Convert a selected image File into a compact Base64 Data URL suitable for
 * localStorage persistence. SVGs and small PNG/WebP files are kept crisp;
 * large raster images are scaled down to max 256x256 while preserving transparency.
 */
export async function processClubLogoFile(file: File): Promise<{
  dataUrl: string;
  mimeType: string;
  sizeBytes: number;
}> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, SVG, or WebP).');
  }

  const rawDataUrl = await readFileAsDataUrl(file);

  // Keep SVG vectors or already-small raster images (< 90 KB) untouched
  if (file.type === 'image/svg+xml' || rawDataUrl.length < 90_000) {
    return {
      dataUrl: rawDataUrl,
      mimeType: file.type,
      sizeBytes: rawDataUrl.length,
    };
  }

  // Downscale larger raster images on an offscreen canvas to protect localStorage quota
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(
        1,
        MAX_DIMENSION_PX / Math.max(img.width || 1, img.height || 1)
      );
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({
          dataUrl: rawDataUrl,
          mimeType: file.type,
          sizeBytes: rawDataUrl.length,
        });
        return;
      }
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      const compressed = canvas.toDataURL('image/png');
      resolve({
        dataUrl: compressed,
        mimeType: 'image/png',
        sizeBytes: compressed.length,
      });
    };
    img.onerror = () => {
      resolve({
        dataUrl: rawDataUrl,
        mimeType: file.type,
        sizeBytes: rawDataUrl.length,
      });
    };
    img.src = rawDataUrl;
  });
}
