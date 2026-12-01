export function isVideoFile(name: string): boolean {
  const n = name.toLowerCase();
  return [".mp4", ".webm", ".ogg", ".mov", ".mkv", ".avi"].some((e) => n.endsWith(e));
}

export function isAudioFile(name: string): boolean {
  const n = name.toLowerCase();
  return [".mp3", ".wav", ".aac", ".flac", ".m4a", ".opus"].some((e) => n.endsWith(e));
}

export function isMediaFile(name: string): boolean {
  return isVideoFile(name) || isAudioFile(name);
}

export function isImageFile(name: string): boolean {
  const n = name.toLowerCase();
  return [".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".heic"].some((e) =>
    n.endsWith(e)
  );
}

export function isPdfFile(name: string): boolean {
  return name.toLowerCase().endsWith(".pdf");
}

const TEXT_EXTENSIONS = new Set([
  "txt",
  "md",
  "markdown",
  "json",
  "xml",
  "css",
  "scss",
  "less",
  "js",
  "mjs",
  "cjs",
  "ts",
  "tsx",
  "jsx",
  "csv",
  "log",
  "yaml",
  "yml",
  "ini",
  "env",
  "sql",
  "sh",
  "bash",
  "ps1",
  "bat",
  "py",
  "go",
  "rs",
  "java",
  "c",
  "cpp",
  "h",
  "hpp",
  "cs",
  "php",
  "rb",
  "swift",
  "kt",
  "toml",
  "properties",
  "conf",
  "cfg",
]);

export function fileExtension(name: string): string {
  const i = name.lastIndexOf(".");
  if (i < 0) return "";
  return name.slice(i + 1).toLowerCase();
}

export function isTextFile(name: string): boolean {
  return TEXT_EXTENSIONS.has(fileExtension(name));
}

export function isHtmlFile(name: string): boolean {
  const ext = fileExtension(name);
  return ext === "html" || ext === "htm";
}

export function isDocxFile(name: string): boolean {
  return fileExtension(name) === "docx";
}

export function isLegacyOfficeFile(name: string): boolean {
  const ext = fileExtension(name);
  return ["doc", "xls", "ppt", "odt", "ods", "odp", "rtf"].includes(ext);
}

export function isSpreadsheetFile(name: string): boolean {
  const ext = fileExtension(name);
  return ["xlsx", "xls", "csv"].includes(ext);
}

export type DocumentViewKind = "pdf" | "text" | "html" | "docx" | "office-unsupported";

export function getDocumentViewKind(name: string): DocumentViewKind | null {
  if (isPdfFile(name)) return "pdf";
  if (isDocxFile(name)) return "docx";
  if (isHtmlFile(name)) return "html";
  if (isTextFile(name)) return "text";
  if (isLegacyOfficeFile(name) || fileExtension(name) === "xlsx") return "office-unsupported";
  return null;
}

export function isViewableDocument(name: string): boolean {
  return getDocumentViewKind(name) != null;
}

export function isPreviewableFile(file: { name: string; icon_type?: string }): boolean {
  if (file.icon_type === "image" || file.icon_type === "video" || file.icon_type === "pdf") {
    return true;
  }
  return isImageFile(file.name) || isMediaFile(file.name) || isPdfFile(file.name);
}
