import { useCallback, useEffect, useRef, useState } from "react";
import {
  ApiRequestError,
  deleteDriveFile,
  listFiles,
  listFolders,
  moveDriveFiles,
} from "@tgdrive/client/api";
import type { DriveFile, DriveFolder } from "@tgdrive/client/types";
import { DriveBrowserLayout } from "@tgdrive/ui/drive";
import {
  isImageFile,
  isMediaFile,
  isPdfFile,
  isPreviewableFile,
} from "../../lib/file-types";
import { FileExplorer } from "./FileExplorer";
import { MediaPlayer } from "./MediaPlayer";
import { PdfViewer } from "./PdfViewer";
import { applyUploadNames } from "../../lib/apply-upload-names";
import { confirmDanger } from "../../lib/confirm-alert";
import { isRateLimitMessage, rateLimitWaitSeconds } from "../../lib/rate-limit";
import type { UploadQueueItem } from "../../lib/queue-types";
import { DriveSearchMove } from "./DriveSearchMove";
import { useTransferSession } from "../../contexts/TransferSessionContext";
import { publishActiveFolderId } from "../../lib/transfer-queue-bridge";
import {
  consumeShareIntentNotice,
  subscribeShareIntentNotice,
} from "../../lib/share-intent-bridge";
import { useOsFileDrop } from "../../hooks/useOsFileDrop";
import { TransfersPanel } from "../transfer/TransfersPanel";
import { MobileTransfersStrip } from "../transfer/MobileTransfersStrip";
import { DragDropOverlay } from "./DragDropOverlay";
import { PreviewModal } from "./PreviewModal";
import { MobileUploadFab } from "./MobileUploadFab";
import { MobileFileActionSheet } from "./MobileFileActionSheet";
import { MobileMoveSheet } from "./MobileMoveSheet";
import { MobileSelectionBar } from "./MobileSelectionBar";
import { isMobileUi } from "../../lib/platform";

type Props = {
  accountId: string;
  accountLabel: string;
};

export function DriveBrowser({ accountId, accountLabel }: Props) {
  const mobile = isMobileUi();
  const [folders, setFolders] = useState<DriveFolder[]>([]);
  const [activeFolderId, setActiveFolderId] = useState<number | null>(null);
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [foldersLoading, setFoldersLoading] = useState(true);
  const [filesLoading, setFilesLoading] = useState(false);
  const [foldersError, setFoldersError] = useState<string | null>(null);
  const [filesError, setFilesError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [toast, setToast] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<DriveFile | null>(null);
  const [mediaFile, setMediaFile] = useState<DriveFile | null>(null);
  const [pdfFile, setPdfFile] = useState<DriveFile | null>(null);
  const [previewIndex, setPreviewIndex] = useState(-1);
  const [selectedFileIds, setSelectedFileIds] = useState<Set<number>>(new Set());
  const [searchResults, setSearchResults] = useState<DriveFile[] | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMenuFile, setActionMenuFile] = useState<DriveFile | null>(null);
  const [moveSheetOpen, setMoveSheetOpen] = useState(false);
  const [moveMessageIds, setMoveMessageIds] = useState<number[]>([]);
  const [moveBusy, setMoveBusy] = useState(false);
  const {
    downloadQueue,
    queueFileDownload,
    queueBulkDownload,
    cancelAll,
    clearFinished,
    uploadQueue,
    uploadPaused,
    isOnline,
    deferredCount,
    restoredNotice,
    clearRestoredNotice,
    queueNotice,
    clearQueueNotice,
    sizeWarning,
    clearSizeWarning,
    handleManualUpload,
    handleFolderUpload,
    enqueueFiles,
    enqueuePaths,
    cancelAll: cancelUploads,
    clearFinished: clearUploadFinished,
  } = useTransferSession();

  useEffect(() => {
    publishActiveFolderId(activeFolderId);
    return () => publishActiveFolderId(null);
  }, [activeFolderId]);
  const { isDragging: isOsDropActive } = useOsFileDrop({
    enabled: !mobile,
    onDropPaths: enqueuePaths,
    onDropFiles: enqueueFiles,
  });
  const uploadSuccessCountRef = useRef(0);
  const uploadQueueRef = useRef<UploadQueueItem[]>(uploadQueue);
  uploadQueueRef.current = uploadQueue;

  useEffect(() => {
    if (!restoredNotice) return;
    setToast(restoredNotice);
    clearRestoredNotice();
  }, [restoredNotice, clearRestoredNotice]);

  useEffect(() => {
    if (!queueNotice) return;
    setToast(queueNotice);
    clearQueueNotice();
  }, [queueNotice, clearQueueNotice]);
  const retryTimersRef = useRef<{ folders?: ReturnType<typeof setTimeout>; files?: ReturnType<typeof setTimeout> }>({});

  const loadFolders = useCallback(async () => {
    if (retryTimersRef.current.folders) {
      clearTimeout(retryTimersRef.current.folders);
      retryTimersRef.current.folders = undefined;
    }
    setFoldersLoading(true);
    setFoldersError(null);
    try {
      const list = await listFolders(accountId);
      setFolders(list);
      setActiveFolderId((prev) => {
        if (prev !== null && list.some((f) => f.id === prev)) return prev;
        return list[0]?.id ?? null;
      });
    } catch (e) {
      const msg =
        e instanceof ApiRequestError
          ? e.message
          : e instanceof Error
            ? e.message
            : "Failed to load folders";
      setFoldersError(msg);
      const waitSec = rateLimitWaitSeconds(e);
      if (waitSec) {
        retryTimersRef.current.folders = setTimeout(() => {
          retryTimersRef.current.folders = undefined;
          loadFolders();
        }, (waitSec + 1) * 1000);
      }
    } finally {
      setFoldersLoading(false);
    }
  }, [accountId]);

  const loadFiles = useCallback(
    async (mergeUploadNames = false) => {
      if (retryTimersRef.current.files) {
        clearTimeout(retryTimersRef.current.files);
        retryTimersRef.current.files = undefined;
      }
      setFilesLoading(true);
      setFilesError(null);
      try {
        const list = await listFiles(accountId, activeFolderId);
        setFiles(
          mergeUploadNames
            ? applyUploadNames(list, uploadQueueRef.current)
            : list
        );
      } catch (e) {
        const msg =
          e instanceof ApiRequestError
            ? e.message
            : e instanceof Error
              ? e.message
              : "Failed to load files";
        setFilesError(msg);
        const waitSec = rateLimitWaitSeconds(e);
        if (waitSec) {
          retryTimersRef.current.files = setTimeout(() => {
            retryTimersRef.current.files = undefined;
            loadFiles(mergeUploadNames);
          }, (waitSec + 1) * 1000);
        }
      } finally {
        setFilesLoading(false);
      }
    },
    [accountId, activeFolderId]
  );

  useEffect(() => {
    loadFolders();
  }, [loadFolders]);

  useEffect(() => {
    if (!foldersLoading && !foldersError) {
      loadFiles();
    }
  }, [loadFiles, foldersLoading, foldersError]);

  useEffect(() => {
    setSelectedFileIds(new Set());
    setSearchResults(null);
  }, [activeFolderId, accountId]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const showShareNotice = () => {
      const msg = consumeShareIntentNotice();
      if (msg) setToast(msg);
    };
    showShareNotice();
    return subscribeShareIntentNotice(showShareNotice);
  }, []);

  useEffect(() => {
    if (!sizeWarning) return;
    const t = window.setTimeout(() => clearSizeWarning(), 6000);
    return () => window.clearTimeout(t);
  }, [sizeWarning, clearSizeWarning]);

  const uploadSuccessCount = uploadQueue.filter((i) => i.status === "success").length;

  useEffect(() => {
    if (uploadSuccessCount > uploadSuccessCountRef.current) {
      loadFiles(true);
    }
    uploadSuccessCountRef.current = uploadSuccessCount;
  }, [uploadSuccessCount, loadFiles]);

  useEffect(() => {
    return () => {
      if (retryTimersRef.current.folders) clearTimeout(retryTimersRef.current.folders);
      if (retryTimersRef.current.files) clearTimeout(retryTimersRef.current.files);
    };
  }, []);

  const displayFiles = searchResults ?? files;

  function toggleFileSelect(fileId: number) {
    setSelectedFileIds((prev) => {
      const next = new Set(prev);
      if (next.has(fileId)) next.delete(fileId);
      else next.add(fileId);
      return next;
    });
  }

  function handleDownloadSelected() {
    const selected = displayFiles.filter((f) => selectedFileIds.has(f.id));
    if (selected.length === 0) return;
    setActionError(null);
    queueBulkDownload(selected, activeFolderId);
    setSelectedFileIds(new Set());
  }

  function handleDownloadAll() {
    if (displayFiles.length === 0) return;
    setActionError(null);
    queueBulkDownload(displayFiles, activeFolderId);
  }

  function openMoveSheet(messageIds: number[]) {
    if (messageIds.length === 0) return;
    setMoveMessageIds(messageIds);
    setMoveSheetOpen(true);
    setActionMenuFile(null);
  }

  async function handleMoveConfirm(targetFolderId: number | null) {
    if (moveMessageIds.length === 0) return;
    setMoveBusy(true);
    setActionError(null);
    try {
      await moveDriveFiles(accountId, {
        message_ids: moveMessageIds,
        source_folder_id: activeFolderId,
        target_folder_id: targetFolderId,
      });
      setMoveSheetOpen(false);
      setMoveMessageIds([]);
      setSearchResults(null);
      setSelectedFileIds(new Set());
      await loadFiles();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Move failed");
    } finally {
      setMoveBusy(false);
    }
  }

  async function handleDelete(file: DriveFile) {
    const ok = await confirmDanger({
      title: `Delete "${file.name}"?`,
      text: "This file will be removed from Telegram.",
      confirmText: "OK",
    });
    if (!ok) return;
    setActionError(null);
    try {
      await deleteDriveFile(accountId, file.id, activeFolderId);
      setFiles((prev) => prev.filter((f) => f.id !== file.id));
      setSearchResults((prev) => prev?.filter((f) => f.id !== file.id) ?? null);
      setSelectedFileIds((prev) => {
        const next = new Set(prev);
        next.delete(file.id);
        return next;
      });
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Delete failed");
    }
  }

  function openFile(file: DriveFile) {
    const idx = displayFiles.findIndex((f) => f.id === file.id);
    setPreviewIndex(idx);

    if (isPdfFile(file.name) || file.icon_type === "pdf") {
      setPdfFile(file);
      setPreviewFile(null);
      setMediaFile(null);
    } else if (isMediaFile(file.name) || file.icon_type === "video" || file.icon_type === "audio") {
      setMediaFile(file);
      setPreviewFile(null);
      setPdfFile(null);
    } else if (isImageFile(file.name) || file.icon_type === "image") {
      setPreviewFile(file);
      setMediaFile(null);
      setPdfFile(null);
    } else {
      queueFileDownload(file, activeFolderId);
      if (mobile) setToast(`Downloading ${file.name}…`);
    }
  }

  function handleDownload(file: DriveFile) {
    queueFileDownload(file, activeFolderId);
  }

  function closePreviews() {
    setPreviewFile(null);
    setMediaFile(null);
    setPdfFile(null);
    setPreviewIndex(-1);
  }

  function stepPreview(delta: number) {
    if (displayFiles.length === 0 || previewIndex < 0) return;
    const next = (previewIndex + delta + displayFiles.length) % displayFiles.length;
    const candidate = displayFiles[next];
    if (isPreviewableFile(candidate)) {
      openFile(candidate);
    } else {
      setPreviewIndex(next);
      queueFileDownload(candidate, activeFolderId);
      if (mobile) setToast(`Downloading ${candidate.name}…`);
    }
  }

  const activePreview = previewFile ?? mediaFile ?? pdfFile;
  const previewIdx =
    activePreview != null ? displayFiles.findIndex((f) => f.id === activePreview.id) : -1;
  const previewNav = {
    currentIndex: previewIdx >= 0 ? previewIdx : undefined,
    totalItems: displayFiles.length,
    onNext: () => stepPreview(1),
    onPrev: () => stepPreview(-1),
  };

  function refresh() {
    loadFolders();
    loadFiles();
  }

  async function handlePullRefresh() {
    await Promise.all([loadFolders(), loadFiles()]);
  }

  const activeFolderName =
    folders.find((f) => f.id === activeFolderId)?.name ?? "Saved Messages";

  const banners = (
    <>
      {toast && (
        <p className="border-b border-[var(--accent)]/30 bg-[var(--accent)]/10 px-4 py-2 text-sm text-[var(--accent)]">
          {toast}
        </p>
      )}
      {sizeWarning && (
        <p className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-sm text-amber-300">
          {sizeWarning}
        </p>
      )}
      {actionError && (
        <p className="border-b border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-400">
          {actionError}
        </p>
      )}
    </>
  );

  return (
    <>
      <DriveBrowserLayout
        accountLabel={accountLabel}
        activeFolderName={activeFolderName}
        mobileLayout={mobile}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        onUploadFiles={handleManualUpload}
        onUploadFolder={handleFolderUpload}
        onRefresh={refresh}
        overlay={
          mobile ? undefined : (
            <DragDropOverlay visible={isOsDropActive} folderName={activeFolderName} />
          )
        }
        banners={banners}
        searchMove={
          <>
            {mobile && selectedFileIds.size > 0 && (
              <MobileSelectionBar
                count={selectedFileIds.size}
                onMove={() => openMoveSheet([...selectedFileIds])}
                onDownload={handleDownloadSelected}
                onClear={() => setSelectedFileIds(new Set())}
              />
            )}
            <DriveSearchMove
              mobile={mobile}
              accountId={accountId}
              activeFolderId={activeFolderId}
              folders={folders}
              selectedIds={selectedFileIds}
              files={displayFiles}
              onSearchResults={setSearchResults}
              onMoved={() => {
                setSearchResults(null);
                setSelectedFileIds(new Set());
                loadFiles();
              }}
              onError={setActionError}
            />
          </>
        }
        folders={folders}
        activeFolderId={activeFolderId}
        foldersLoading={foldersLoading}
        foldersError={foldersError}
        onSelectFolder={setActiveFolderId}
        onRetryFolders={() => loadFolders()}
        foldersRetryHint={
          foldersError && isRateLimitMessage(foldersError)
            ? "Retrying automatically…"
            : undefined
        }
        footer={
          mobile ? (
            <MobileTransfersStrip />
          ) : (
            <TransfersPanel
              downloads={downloadQueue}
              uploads={uploadQueue}
              uploadPaused={uploadPaused}
              isOnline={isOnline}
              deferredUploadCount={deferredCount}
              onClearFinishedDownloads={clearFinished}
              onClearFinishedUploads={clearUploadFinished}
              onCancelAllDownloads={cancelAll}
              onCancelAllUploads={cancelUploads}
            />
          )
        }
      >
        <FileExplorer
          files={displayFiles}
          loading={filesLoading}
          error={filesError}
          viewMode={viewMode}
          accountId={accountId}
          folderId={activeFolderId}
          readOnly={false}
          hideBulkToolbar={mobile}
          compact={mobile}
          onPullRefresh={mobile ? handlePullRefresh : undefined}
          selectedIds={selectedFileIds}
          onToggleSelect={toggleFileSelect}
          onSelectAll={() => setSelectedFileIds(new Set(displayFiles.map((f) => f.id)))}
          onClearSelection={() => setSelectedFileIds(new Set())}
          onDownloadSelected={mobile ? undefined : handleDownloadSelected}
          onDownloadAll={mobile || searchResults ? undefined : handleDownloadAll}
          onFileMenu={mobile ? (file) => setActionMenuFile(file) : undefined}
          onLongPressSelect={mobile ? toggleFileSelect : undefined}
          onOpen={openFile}
          onDownload={handleDownload}
          onDelete={mobile ? undefined : handleDelete}
          onRetry={filesError ? () => loadFiles() : undefined}
          retryHint={
            filesError && isRateLimitMessage(filesError)
              ? "Retrying automatically when the wait ends…"
              : undefined
          }
        />
      </DriveBrowserLayout>

      {previewFile && (
        <PreviewModal
          file={previewFile}
          accountId={accountId}
          folderId={activeFolderId}
          onClose={closePreviews}
          onDownload={() => handleDownload(previewFile)}
          {...previewNav}
        />
      )}
      {mediaFile && (
        <MediaPlayer
          file={mediaFile}
          accountId={accountId}
          folderId={activeFolderId}
          onClose={closePreviews}
          onDownload={() => handleDownload(mediaFile)}
          {...previewNav}
        />
      )}
      {pdfFile && (
        <PdfViewer
          file={pdfFile}
          accountId={accountId}
          folderId={activeFolderId}
          onClose={closePreviews}
          onDownload={() => handleDownload(pdfFile)}
          {...previewNav}
        />
      )}

      {mobile && (
        <MobileUploadFab
          onClick={handleManualUpload}
          disabled={uploadPaused}
        />
      )}

      {mobile && (
        <>
          <MobileFileActionSheet
            file={actionMenuFile}
            onClose={() => setActionMenuFile(null)}
            onOpen={openFile}
            onDownload={(file) => {
              handleDownload(file);
              setToast(`Downloading ${file.name}…`);
            }}
            onMove={(file) => openMoveSheet([file.id])}
            onDelete={handleDelete}
          />
          <MobileMoveSheet
            open={moveSheetOpen}
            title={
              moveMessageIds.length > 1
                ? `Move ${moveMessageIds.length} files`
                : "Move file"
            }
            folders={folders}
            busy={moveBusy}
            onClose={() => {
              setMoveSheetOpen(false);
              setMoveMessageIds([]);
            }}
            onConfirm={handleMoveConfirm}
          />
        </>
      )}
    </>
  );
}
