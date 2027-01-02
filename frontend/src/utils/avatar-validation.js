const MAX_AVATAR_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function avatarFileValidationError(file) {
  if (!ALLOWED_AVATAR_TYPES.has(file?.type)) return "Choose a JPEG, PNG, or WebP image.";
  if (file.size > MAX_AVATAR_FILE_SIZE_BYTES) return "That image is too large. Choose an image no larger than 5 MB.";
  return "";
}
