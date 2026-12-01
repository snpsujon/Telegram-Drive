import { useEffect, useRef, useState } from "react";

import { ChevronLeft, ChevronRight, ExternalLink, X, ZoomIn, ZoomOut } from "lucide-react";

import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";

import { issueStreamToken } from "@tgdrive/client/media";

import type { DriveFile } from "@tgdrive/client/types";

import { openMediaInExternalApp } from "../../lib/open-media-external";

import { isMobileUi } from "../../lib/platform";



if (typeof window !== "undefined") {

  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjsLib.version}/legacy/build/pdf.worker.min.mjs`;

}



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



export function PdfViewer({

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

  const [pdf, setPdf] = useState<pdfjsLib.PDFDocumentProxy | null>(null);

  const [numPages, setNumPages] = useState(0);

  const [scale, setScale] = useState(mobile ? 1 : 1.2);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState<string | null>(null);

  const [openingExternal, setOpeningExternal] = useState(false);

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



  const showExternalFallback = Boolean(error) && !pdf;



  return (

    <div

      className={`fixed inset-0 z-[250] flex flex-col bg-black/95 backdrop-blur-md ${

        mobile

          ? "pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"

          : "p-4"

      }`}

      onClick={onClose}

    >

      <div

        className={`absolute z-10 flex gap-2 ${mobile ? "right-3 top-[max(0.75rem,env(safe-area-inset-top))]" : "right-4 top-4"}`}

        onClick={(e) => e.stopPropagation()}

      >

        {!showExternalFallback && (

          <>

            <button

              type="button"

              onClick={() => setScale((s) => Math.max(s - 0.2, 0.5))}

              className="touch-target rounded-full bg-white/10 p-2 text-white"

              aria-label="Zoom out"

            >

              <ZoomOut className="h-4 w-4" />

            </button>

            <button

              type="button"

              onClick={() => setScale((s) => Math.min(s + 0.2, 3))}

              className="touch-target rounded-full bg-white/10 p-2 text-white"

              aria-label="Zoom in"

            >

              <ZoomIn className="h-4 w-4" />

            </button>

          </>

        )}

        {onDownload && (

          <button

            type="button"

            onClick={onDownload}

            className="touch-target rounded-full bg-white/10 px-3 py-2 text-sm text-white"

          >

            Download

          </button>

        )}

        <button

          type="button"

          onClick={onClose}

          className="touch-target rounded-full bg-white/10 p-2 text-white"

          aria-label="Close"

        >

          <X className="h-6 w-6" />

        </button>

      </div>



      {onPrev && (

        <button

          type="button"

          onClick={(e) => {

            e.stopPropagation();

            onPrev();

          }}

          className="touch-target absolute left-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/10 p-3 text-white"

          aria-label="Previous"

        >

          <ChevronLeft className="h-6 w-6" />

        </button>

      )}

      {onNext && (

        <button

          type="button"

          onClick={(e) => {

            e.stopPropagation();

            onNext();

          }}

          className="touch-target absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/10 p-3 text-white"

          aria-label="Next"

        >

          <ChevronRight className="h-6 w-6" />

        </button>

      )}



      <div

        className={`flex-1 overflow-auto ${mobile ? "pt-14" : "pt-16"}`}

        onClick={(e) => e.stopPropagation()}

      >

        {loading && !showExternalFallback && (

          <p className="text-center text-white">Loading PDF…</p>

        )}

        {showExternalFallback && (

          <div className="flex flex-col items-center justify-center gap-4 px-6 py-16 text-center">

            <p className="text-sm text-red-300">{error}</p>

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

        )}

        {pdf && numPages > 0 && (

          <div className="mx-auto flex max-w-4xl flex-col items-center gap-4 px-2 pb-4">

            {Array.from({ length: numPages }, (_, i) => (

              <PdfPage key={i + 1} pageNumber={i + 1} pdf={pdf} scale={scale} />

            ))}

          </div>

        )}

      </div>



      <div className="flex shrink-0 items-center justify-center gap-3 px-4 py-2">

        {pdf && mobile && (

          <button

            type="button"

            onClick={() => void handleOpenExternal()}

            className="touch-target inline-flex items-center gap-1.5 text-xs text-white/60 hover:text-white"

          >

            <ExternalLink className="h-3.5 w-3.5" />

            Open in external app

          </button>

        )}

        <p className="pointer-events-none truncate text-center text-sm text-white/50">

          {file.name}

          {typeof currentIndex === "number" && typeof totalItems === "number" && (

            <span>

              {" "}

              · {currentIndex + 1}/{totalItems}

            </span>

          )}

        </p>

      </div>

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



  return <canvas ref={canvasRef} className="max-w-full bg-white shadow-lg" />;

}


