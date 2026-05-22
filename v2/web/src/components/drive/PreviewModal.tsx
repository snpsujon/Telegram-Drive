"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { fetchPreviewObjectUrl } from "@/lib/media";
import type { DriveFile } from "@/lib/types";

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

export function PreviewModal({
  file,
  accountId,
  folderId,
  onClose,
  onNext,
  onPrev,
  currentIndex,
  totalItems,
}: Props) {
  const [src, setSrc] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setSrc(null);

    fetchPreviewObjectUrl(accountId, file.id, folderId)
      .then((url) => {
        if (cancelled) {
          if (url) URL.revokeObjectURL(url);
          return;
        }
        if (!url) {
          setError("Preview not available");
          setLoading(false);
          return;
        }
        objectUrl = url;
        setSrc(url);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setError("Failed to load preview");
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [accountId, file.id, folderId]);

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
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/90 p-4"
      onClick={onClose}
    >
      <div className="relative max-h-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={onPrev} className="absolute -left-14 top-1/2 -translate-y-1/2 text-white/70 hover:text-white">
          <ChevronLeft className="h-8 w-8" />
        </button>
        <button type="button" onClick={onNext} className="absolute -right-14 top-1/2 -translate-y-1/2 text-white/70 hover:text-white">
          <ChevronRight className="h-8 w-8" />
        </button>
        <button type="button" onClick={onClose} className="absolute -top-12 right-0 text-white/70 hover:text-white">
          <X className="h-6 w-6" />
        </button>

        {loading && <p className="text-white">Loading preview…</p>}
        {error && <p className="text-red-400">{error}</p>}
        {src && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={file.name} className="max-h-[85vh] max-w-full rounded-lg object-contain" />
        )}
        <p className="mt-3 text-center text-sm text-white/70">
          {file.name}
          {typeof currentIndex === "number" && typeof totalItems === "number" && (
            <span> · {currentIndex + 1}/{totalItems}</span>
          )}
        </p>
      </div>
    </div>
  );
}
