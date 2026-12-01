import { useEffect, useState } from "react";

import { ChevronLeft, ChevronRight, X } from "lucide-react";

import { fetchPreviewObjectUrl } from "@tgdrive/client/media";

import type { DriveFile } from "@tgdrive/client/types";

import { isMobileUi } from "../../lib/platform";

import { PinchZoomImage } from "./PinchZoomImage";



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



export function PreviewModal({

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

      className={`fixed inset-0 z-[250] flex flex-col bg-black/95 ${

        mobile ? "pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]" : "items-center justify-center p-4"

      }`}

      onClick={onClose}

    >

      <div

        className={`relative flex min-h-0 flex-1 flex-col ${mobile ? "w-full px-2" : "max-h-full max-w-5xl"}`}

        onClick={(e) => e.stopPropagation()}

      >

        <div

          className={`flex shrink-0 items-center justify-between gap-2 ${

            mobile ? "px-2 py-3" : "absolute -top-12 right-0"

          }`}

        >

          <div className="min-w-0 flex-1 truncate text-sm text-white/80">{file.name}</div>

          <div className="flex shrink-0 items-center gap-2">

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

              className="touch-target rounded-full bg-white/10 p-2 text-white/80 hover:bg-white/20"

              aria-label="Close preview"

            >

              <X className="h-6 w-6" />

            </button>

          </div>

        </div>



        <div className="relative flex min-h-0 flex-1 items-center justify-center">

          {onPrev && (

            <button

              type="button"

              onClick={onPrev}

              className={`touch-target absolute z-10 text-white/70 hover:text-white ${

                mobile ? "left-1 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-2" : "-left-14 top-1/2 -translate-y-1/2"

              }`}

              aria-label="Previous"

            >

              <ChevronLeft className="h-8 w-8" />

            </button>

          )}

          {onNext && (

            <button

              type="button"

              onClick={onNext}

              className={`touch-target absolute z-10 text-white/70 hover:text-white ${

                mobile ? "right-1 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-2" : "-right-14 top-1/2 -translate-y-1/2"

              }`}

              aria-label="Next"

            >

              <ChevronRight className="h-8 w-8" />

            </button>

          )}



          {loading && <p className="text-white">Loading preview…</p>}

          {error && <p className="px-4 text-center text-red-400">{error}</p>}

          {src &&

            (mobile ? (

              <PinchZoomImage src={src} alt={file.name} />

            ) : (

              <img

                src={src}

                alt={file.name}

                className="max-h-[85vh] max-w-full rounded-lg object-contain"

              />

            ))}

        </div>



        <p className="shrink-0 py-2 text-center text-sm text-white/70">

          {typeof currentIndex === "number" && typeof totalItems === "number" && (

            <span>

              {currentIndex + 1}/{totalItems}

              {mobile && " · Pinch to zoom"}

            </span>

          )}

        </p>

      </div>

    </div>

  );

}


