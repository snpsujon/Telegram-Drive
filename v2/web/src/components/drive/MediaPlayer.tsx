"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { issueStreamToken } from "@/lib/media";
import type { DriveFile } from "@/lib/types";
import { isAudioFile, isVideoFile } from "@/lib/file-types";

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

export function MediaPlayer({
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
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setStreamUrl(null);
    setError(null);
    issueStreamToken(accountId, file.id, folderId)
      .then((data) => {
        if (!cancelled) setStreamUrl(data.stream_url);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Stream failed");
      });
    return () => {
      cancelled = true;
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
      } else if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onNext, onPrev]);

  const isVideo = isVideoFile(file.name);
  const isAudio = isAudioFile(file.name);

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/90 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="relative flex w-full max-w-6xl flex-col items-center"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onPrev}
          className="absolute left-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/10 p-2 text-white/70 hover:bg-white/20"
        >
          <ChevronLeft className="h-6 w-6" />
        </button>
        <button
          type="button"
          onClick={onNext}
          className="absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/10 p-2 text-white/70 hover:bg-white/20"
        >
          <ChevronRight className="h-6 w-6" />
        </button>
        <button
          type="button"
          onClick={onClose}
          className="absolute -top-12 right-0 rounded-full bg-white/10 p-2 text-white/70 hover:bg-white/20"
        >
          <X className="h-6 w-6" />
        </button>

        <div className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl bg-black shadow-2xl ring-1 ring-white/10">
          {error ? (
            <p className="text-red-400">{error}</p>
          ) : !streamUrl ? (
            <div className="flex flex-col items-center gap-3 text-white">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-[var(--accent)] border-t-transparent" />
              <p>Preparing stream…</p>
            </div>
          ) : isVideo ? (
            <video src={streamUrl} controls autoPlay className="h-full w-full object-contain" />
          ) : isAudio ? (
            <div className="flex w-full flex-col items-center justify-center gap-8 p-8">
              <audio src={streamUrl} controls autoPlay className="w-full max-w-md" />
            </div>
          ) : (
            <p className="text-white">Unsupported media type</p>
          )}
        </div>

        <div className="mt-4 text-center">
          <h3 className="text-lg font-medium text-white">{file.name}</h3>
          {typeof currentIndex === "number" && typeof totalItems === "number" && (
            <p className="text-sm text-white/50">
              {currentIndex + 1} / {totalItems}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
