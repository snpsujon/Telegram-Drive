"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Download, X } from "lucide-react";
import mammoth from "mammoth";
import { fetchStreamBlob } from "@/lib/media";
import {
  fileExtension,
  getDocumentViewKind,
  type DocumentViewKind,
} from "@/lib/file-types";
import type { DriveFile } from "@/lib/types";

type Props = {
  file: DriveFile;
  accountId: string;
  folderId: number | null;
  onClose: () => void;
  onNext?: () => void;
  onPrev?: () => void;
  onDownload?: () => void;
  currentIndex?: number;
  totalItems?: number;
};

export function DocumentViewer({
  file,
  accountId,
  folderId,
  onClose,
  onNext,
  onPrev,
  onDownload,
  currentIndex,
  totalItems,
}: Props) {
  const kind = getDocumentViewKind(file.name) ?? "text";
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [htmlContent, setHtmlContent] = useState<string | null>(null);
  const [iframeUrl, setIframeUrl] = useState<string | null>(null);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      setTextContent(null);
      setHtmlContent(null);
      setIframeUrl(null);

      if (kind === "office-unsupported") {
        setLoading(false);
        return;
      }

      try {
        const blob = await fetchStreamBlob(accountId, file.id, folderId);
        if (cancelled) return;

        if (kind === "text") {
          const text = await decodeTextBlob(blob);
          setTextContent(text);
        } else if (kind === "html") {
          objectUrl = URL.createObjectURL(blob);
          setIframeUrl(objectUrl);
        } else if (kind === "docx") {
          const buf = await blob.arrayBuffer();
          const result = await mammoth.convertToHtml({ arrayBuffer: buf });
          setHtmlContent(result.value);
        }
        setLoading(false);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Failed to load document");
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [accountId, file.id, folderId, kind, file.name]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        onNext?.();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        onPrev?.();
      } else if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onNext, onPrev]);

  return (
    <div
      className="fixed inset-0 z-[200] flex flex-col bg-black/90 backdrop-blur-md"
      onClick={onClose}
    >
      <ViewerChrome
        file={file}
        kind={kind}
        onClose={onClose}
        onNext={onNext}
        onPrev={onPrev}
        onDownload={onDownload}
        currentIndex={currentIndex}
        totalItems={totalItems}
      />

      <div
        className="mx-auto flex w-full max-w-5xl flex-1 flex-col overflow-hidden px-4 pb-4 pt-2"
        onClick={(e) => e.stopPropagation()}
      >
        {loading && (
          <p className="py-12 text-center text-white/80">Loading document…</p>
        )}
        {error && (
          <p className="py-12 text-center text-red-400">{error}</p>
        )}
        {!loading && !error && kind === "office-unsupported" && (
          <UnsupportedOffice
            file={file}
            onDownload={onDownload}
          />
        )}
        {!loading && !error && textContent != null && (
          <pre className="flex-1 overflow-auto rounded-lg bg-[var(--card)] p-4 font-mono text-sm leading-relaxed text-[var(--foreground)] whitespace-pre-wrap break-words">
            {textContent}
          </pre>
        )}
        {!loading && !error && htmlContent != null && (
          <article
            className="document-html flex-1 overflow-auto rounded-lg bg-white p-6 text-gray-900 prose prose-sm max-w-none"
            dangerouslySetInnerHTML={{ __html: htmlContent }}
          />
        )}
        {!loading && !error && iframeUrl && (
          <iframe
            title={file.name}
            src={iframeUrl}
            sandbox="allow-same-origin"
            className="min-h-0 flex-1 rounded-lg border border-white/10 bg-white"
          />
        )}
      </div>
    </div>
  );
}

function ViewerChrome({
  file,
  kind,
  onClose,
  onNext,
  onPrev,
  onDownload,
  currentIndex,
  totalItems,
}: {
  file: DriveFile;
  kind: DocumentViewKind;
  onClose: () => void;
  onNext?: () => void;
  onPrev?: () => void;
  onDownload?: () => void;
  currentIndex?: number;
  totalItems?: number;
}) {
  const label =
    kind === "docx"
      ? "Word"
      : kind === "html"
        ? "HTML"
        : kind === "text"
          ? fileExtension(file.name).toUpperCase() || "Text"
          : "Document";

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onPrev?.();
        }}
        className="absolute left-4 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/10 p-3 text-white hover:bg-white/20"
      >
        <ChevronLeft className="h-6 w-6" />
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onNext?.();
        }}
        className="absolute right-4 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/10 p-3 text-white hover:bg-white/20"
      >
        <ChevronRight className="h-6 w-6" />
      </button>
      <div
        className="flex shrink-0 items-center justify-between gap-3 px-4 py-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-white">{file.name}</p>
          <p className="text-xs text-white/50">
            {label}
            {typeof currentIndex === "number" && typeof totalItems === "number" && (
              <span>
                {" "}
                · {currentIndex + 1}/{totalItems}
              </span>
            )}
          </p>
        </div>
        <div className="flex gap-2">
          {onDownload && (
            <button
              type="button"
              onClick={onDownload}
              className="flex items-center gap-1 rounded-lg bg-white/10 px-3 py-2 text-sm text-white hover:bg-white/20"
            >
              <Download className="h-4 w-4" />
              Download
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-white/10 p-2 text-white hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>
    </>
  );
}

function UnsupportedOffice({
  file,
  onDownload,
}: {
  file: DriveFile;
  onDownload?: () => void;
}) {
  const ext = fileExtension(file.name);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 rounded-lg border border-white/10 bg-[var(--card)] p-8 text-center">
      <p className="text-lg font-medium text-white">Preview not available</p>
      <p className="max-w-md text-sm text-white/60">
        <strong>.{ext}</strong> files cannot be previewed in the browser. Download the file
        and open it in Microsoft Office, LibreOffice, or another compatible app.
      </p>
      {onDownload && (
        <button
          type="button"
          onClick={onDownload}
          className="flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white"
        >
          <Download className="h-4 w-4" />
          Download file
        </button>
      )}
    </div>
  );
}

async function decodeTextBlob(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  const utf8 = new TextDecoder("utf-8", { fatal: false }).decode(buf);
  if (!utf8.includes("\uFFFD") || blob.size < 512) {
    return utf8;
  }
  return new TextDecoder("latin1").decode(buf);
}
