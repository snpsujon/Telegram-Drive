/** Browser folder upload: preserve relative path in stored filename. */
export function uploadDisplayName(file: File): string {
  const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
  if (!rel) return file.name;
  return rel.replace(/\\/g, "/");
}

export function uploadStoredFilename(file: File): string {
  const rel = uploadDisplayName(file);
  if (!rel.includes("/")) return rel;
  return rel.replace(/\//g, "__");
}

export function storedNameFromDisplay(name: string): string {
  if (!name.includes("/")) return name;
  return name.replace(/\//g, "__");
}
