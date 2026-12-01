import { useEffect, useState } from "react";

import { ChevronLeft, ChevronRight, ExternalLink, X } from "lucide-react";

import { issueStreamToken } from "@tgdrive/client/media";

import type { DriveFile } from "@tgdrive/client/types";

import { isAudioFile, isVideoFile } from "../../lib/file-types";

import { openMediaInExternalApp } from "../../lib/open-media-external";

import { isMobileUi } from "../../lib/platform";



type Props = {

  file: DriveFile;

  accountId: string;

  folderId: number | null;

  onClose: () => void;

  onDownload?: () => void;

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

  onDownload,

  onNext,

  onPrev,

  currentIndex,

  totalItems,

}: Props) {

  const mobile = isMobileUi();

  const [streamUrl, setStreamUrl] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);

  const [playbackFailed, setPlaybackFailed] = useState(false);

  const [openingExternal, setOpeningExternal] = useState(false);



  useEffect(() => {

    let cancelled = false;

    setStreamUrl(null);

    setError(null);

    setPlaybackFailed(false);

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

      } else if (e.key === "Escape") onClose();

    };

    window.addEventListener("keydown", onKey);

    return () => window.removeEventListener("keydown", onKey);

  }, [onClose, onNext, onPrev]);



  const isVideo = isVideoFile(file.name) || file.icon_type === "video";

  const isAudio = isAudioFile(file.name) || file.icon_type === "audio";

  const showExternal =

    Boolean(error) || playbackFailed || (mobile && isVideo && !streamUrl);



  async function handleOpenExternal() {

    setOpeningExternal(true);

    try {

      await openMediaInExternalApp(accountId, file.id, folderId);

    } catch (e) {

      setError(e instanceof Error ? e.message : "Could not open externally");

    } finally {

      setOpeningExternal(false);

    }

  }



  return (

    <div

      className={`fixed inset-0 z-[250] flex flex-col bg-black/95 backdrop-blur-md ${

        mobile

          ? "pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"

          : "items-center justify-center p-4"

      }`}

      onClick={onClose}

    >

      <div

        className="relative flex min-h-0 w-full max-w-6xl flex-1 flex-col items-center self-center px-2"

        onClick={(e) => e.stopPropagation()}

      >

        {onPrev && (

          <button

            type="button"

            onClick={onPrev}

            className="touch-target absolute left-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/10 p-2 text-white/70 hover:bg-white/20"

            aria-label="Previous"

          >

            <ChevronLeft className="h-6 w-6" />

          </button>

        )}

        {onNext && (

          <button

            type="button"

            onClick={onNext}

            className="touch-target absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/10 p-2 text-white/70 hover:bg-white/20"

            aria-label="Next"

          >

            <ChevronRight className="h-6 w-6" />

          </button>

        )}



        <div

          className={`flex w-full shrink-0 items-center justify-end gap-2 ${

            mobile ? "px-2 py-3" : "absolute -top-12 right-0"

          }`}

        >

          {onDownload && (

            <button

              type="button"

              onClick={onDownload}

              className="touch-target rounded-lg bg-white/10 px-3 py-1.5 text-sm text-white hover:bg-white/20"

            >

              Download

            </button>

          )}

          <button

            type="button"

            onClick={onClose}

            className="touch-target rounded-full bg-white/10 p-2 text-white/70 hover:bg-white/20"

            aria-label="Close"

          >

            <X className="h-6 w-6" />

          </button>

        </div>



        <div

          className={`flex w-full flex-1 items-center justify-center overflow-hidden rounded-xl bg-black shadow-2xl ring-1 ring-white/10 ${

            mobile ? "aspect-video max-h-[60vh]" : "aspect-video"

          }`}

        >

          {showExternal ? (

            <div className="flex flex-col items-center gap-4 px-6 text-center">

              <p className="text-sm text-red-300">

                {error ?? "Inline playback is not available on this device."}

              </p>

              <button

                type="button"

                onClick={() => void handleOpenExternal()}

                disabled={openingExternal}

                className="touch-target inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"

              >

                <ExternalLink className="h-4 w-4" />

                {openingExternal ? "Opening…" : "Open in external app"}

              </button>

            </div>

          ) : !streamUrl ? (

            <div className="flex flex-col items-center gap-3 text-white">

              <div className="h-10 w-10 animate-spin rounded-full border-4 border-[var(--accent)] border-t-transparent" />

              <p>Preparing stream…</p>

            </div>

          ) : isVideo ? (

            <video

              src={streamUrl}

              controls

              autoPlay

              playsInline

              className="h-full w-full object-contain"

              onError={() => setPlaybackFailed(true)}

            />

          ) : isAudio ? (

            <div className="flex w-full flex-col items-center justify-center gap-8 p-8">

              <audio

                src={streamUrl}

                controls

                autoPlay

                className="w-full max-w-md"

                onError={() => setPlaybackFailed(true)}

              />

            </div>

          ) : (

            <p className="text-white">Unsupported media type</p>

          )}

        </div>



        {!showExternal && streamUrl && isVideo && mobile && (

          <button

            type="button"

            onClick={() => void handleOpenExternal()}

            className="mt-3 touch-target inline-flex items-center gap-1.5 text-sm text-white/60 hover:text-white"

          >

            <ExternalLink className="h-4 w-4" />

            Open in external app

          </button>

        )}



        <div className="mt-4 shrink-0 text-center">

          <h3 className="truncate px-4 text-lg font-medium text-white">{file.name}</h3>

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


