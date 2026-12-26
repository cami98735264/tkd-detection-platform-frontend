export const IMAGE_ACCEPT = ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp";
const MAX_BYTES = 5 * 1024 * 1024;

/** Quick check before uploading; the server validates the actual content. */
export function imageFileError(file: File): string | null {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    return "La imagen debe ser JPG, PNG o WebP";
  }
  return file.size > MAX_BYTES ? "La imagen supera 5 MB" : null;
}
