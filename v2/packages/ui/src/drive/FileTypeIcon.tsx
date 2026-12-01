import { File, FileAudio, FileImage, FileText, FileVideo } from "lucide-react";

type Props = {
  name: string;
  iconType?: string;
  className?: string;
};

export function FileTypeIcon({ name, iconType, className = "h-8 w-8" }: Props) {
  if (iconType === "image") return <FileImage className={`${className} text-sky-400`} />;
  if (iconType === "video") return <FileVideo className={`${className} text-violet-400`} />;
  if (iconType === "audio") return <FileAudio className={`${className} text-emerald-400`} />;
  if (iconType === "pdf") return <FileText className={`${className} text-amber-400`} />;

  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (["jpg", "jpeg", "png", "gif", "webp", "bmp"].includes(ext)) {
    return <FileImage className={`${className} text-sky-400`} />;
  }
  if (["mp4", "mkv", "avi", "mov", "webm"].includes(ext)) {
    return <FileVideo className={`${className} text-violet-400`} />;
  }
  if (["mp3", "wav", "ogg", "flac", "m4a"].includes(ext)) {
    return <FileAudio className={`${className} text-emerald-400`} />;
  }
  if (
    [
      "pdf",
      "doc",
      "docx",
      "txt",
      "md",
      "json",
      "xml",
      "html",
      "htm",
      "csv",
      "log",
      "yaml",
      "yml",
      "xlsx",
      "xls",
    ].includes(ext)
  ) {
    return <FileText className={`${className} text-amber-400`} />;
  }
  return <File className={`${className} text-[var(--muted)]`} />;
}
