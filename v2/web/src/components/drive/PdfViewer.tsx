"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from "lucide-react";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import { issueStreamToken } from "@/lib/media";
import type { DriveFile } from "@/lib/types";

if (typeof window !== "undefined") {
  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjsLib.version}/legacy/build/pdf.worker.min.mjs`;
}

type Props = {
  file: DriveFile;
  accountId: string;
  folderId: number | null;
  onClose: () => void;
  onNext?: () => void;
  onPrev?: () => void;
  currentIndex?: number;
  totalItems?: number;
};

export function PdfViewer({
  file,
  accountId,
  folderId,
  onClose,
  onNext,
  onPrev,
  currentIndex,
  totalItems,
}: Props) {
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [pdf, setPdf] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.2);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pdfRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);

  useEffect(() => {
    issueStreamToken(accountId, file.id, folderId)
      .then((d) => setStreamUrl(d.stream_url))
      .catch(() => setError("Failed to initialize stream"));
  }, [accountId, file.id, folderId]);

  useEffect(() => {
    if (!streamUrl) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setPdf(null);
    setNumPages(0);

    const task = pdfjsLib.getDocument({ url: streamUrl, withCredentials: false });
    task.promise
      .then((doc) => {
        if (cancelled) {
          doc.destroy();
          return;
        }
        pdfRef.current?.destroy();
        pdfRef.current = doc;
        setPdf(doc);
        setNumPages(doc.numPages);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setError("Failed to load PDF");
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      task.destroy();
    };
  }, [streamUrl, file.id]);

  useEffect(() => {
    return () => {
      pdfRef.current?.destroy();
      pdfRef.current = null;
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-[200] flex flex-col bg-black/90 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div className="absolute right-4 top-4 z-10 flex gap-2" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={() => setScale((s) => Math.max(s - 0.2, 0.5))} className="rounded-full bg-white/10 p-2 text-white">
          <ZoomOut className="h-4 w-4" />
        </button>
        <button type="button" onClick={() => setScale((s) => Math.min(s + 0.2, 3))} className="rounded-full bg-white/10 p-2 text-white">
          <ZoomIn className="h-4 w-4" />
        </button>
        <button type="button" onClick={onClose} className="rounded-full bg-white/10 p-2 text-white">
          <X className="h-6 w-6" />
        </button>
      </div>

      <button type="button" onClick={(e) => { e.stopPropagation(); onPrev?.(); }} className="absolute left-4 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/10 p-3 text-white">
        <ChevronLeft className="h-6 w-6" />
      </button>
      <button type="button" onClick={(e) => { e.stopPropagation(); onNext?.(); }} className="absolute right-4 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/10 p-3 text-white">
        <ChevronRight className="h-6 w-6" />
      </button>

      <div className="flex-1 overflow-auto pt-16" onClick={(e) => e.stopPropagation()}>
        {loading && <p className="text-center text-white">Loading PDF…</p>}
        {error && <p className="text-center text-red-400">{error}</p>}
        {pdf && numPages > 0 && (
          <div className="mx-auto flex max-w-4xl flex-col items-center gap-4">
            {Array.from({ length: numPages }, (_, i) => (
              <PdfPage key={i + 1} pageNumber={i + 1} pdf={pdf} scale={scale} />
            ))}
          </div>
        )}
      </div>

      <p className="pointer-events-none text-center text-sm text-white/50">
        {file.name}
        {typeof currentIndex === "number" && typeof totalItems === "number" && (
          <span> · {currentIndex + 1}/{totalItems}</span>
        )}
      </p>
    </div>
  );
}

function PdfPage({
  pageNumber,
  pdf,
  scale,
}: {
  pageNumber: number;
  pdf: pdfjsLib.PDFDocumentProxy;
  scale: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [page, setPage] = useState<pdfjsLib.PDFPageProxy | null>(null);

  useEffect(() => {
    let cancelled = false;
    pdf.getPage(pageNumber).then((p) => {
      if (!cancelled) setPage(p);
    });
    return () => {
      cancelled = true;
    };
  }, [pdf, pageNumber]);

  useEffect(() => {
    if (!page || !canvasRef.current) return;
    const viewport = page.getViewport({ scale });
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.height = viewport.height;
    canvas.width = viewport.width;
    const task = page.render({ canvasContext: ctx, viewport });
    return () => task.cancel();
  }, [page, scale]);

  return (
    <canvas
      ref={canvasRef}
      className="max-w-full bg-white shadow-lg"
    />
  );
}
