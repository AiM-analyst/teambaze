/** Pure upload validation for club branding assets. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export const IMAGE_TYPES = {
  "image/png": { extension: "png", signature: [0x89, 0x50, 0x4e, 0x47] },
  "image/jpeg": { extension: "jpg", signature: [0xff, 0xd8, 0xff] },
  "image/webp": { extension: "webp", signature: [0x52, 0x49, 0x46, 0x46] },
} as const;

export type ImageContentType = keyof typeof IMAGE_TYPES;
export type BrandingPurpose = "logo" | "variant" | "cover" | "favicon";

export function validateImage(file: {
  type: string;
  size: number;
  bytes: Uint8Array;
}): { ok: true; contentType: ImageContentType; extension: string } | { ok: false; message: string } {
  if (!(file.type in IMAGE_TYPES)) {
    return { ok: false, message: "Use a PNG, JPEG or WebP image." };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { ok: false, message: "Images must be 5 MB or smaller." };
  }
  const spec = IMAGE_TYPES[file.type as ImageContentType];
  if (!spec.signature.every((byte, i) => file.bytes[i] === byte)) {
    return { ok: false, message: "The file does not match its declared image type." };
  }
  return { ok: true, contentType: file.type as ImageContentType, extension: spec.extension };
}

export function brandingObjectKey(
  clubId: string,
  purpose: BrandingPurpose,
  assetId: string,
  extension: string,
): string {
  return `clubs/${clubId}/branding/${purpose}/${assetId}.${extension}`;
}
