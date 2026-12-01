/** Matches API maxUploadBytes (500 MiB). */
export const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;

export function maxUploadLabel(): string {
  return "500 MB";
}

export function isOverUploadLimit(size: number): boolean {
  return size > MAX_UPLOAD_BYTES;
}
