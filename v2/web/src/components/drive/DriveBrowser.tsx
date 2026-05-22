"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Folder,
  FolderUp,
  HardDrive,
  LayoutGrid,
  List,
  Plus,
  RefreshCw,
  Upload,
  X,
} from "lucide-react";
import { applyUploadNames } from "@/lib/apply-upload-names";
import { createDriveFolder, deleteDriveFile, listFiles, listFolders } from "@/lib/api";
import type { DriveFile, DriveFolder } from "@/lib/types";
import { useFileDownload } from "@/hooks/useFileDownload";
import { useFileUpload } from "@/hooks/useFileUpload";
import { DownloadQueue } from "./DownloadQueue";
import { FileExplorer } from "./FileExplorer";
import { MediaPlayer } from "./MediaPlayer";
import { DocumentViewer } from "./DocumentViewer";
import { PdfViewer } from "./PdfViewer";
import { PreviewModal } from "./PreviewModal";
import { UploadQueue } from "./UploadQueue";
import {
  getDocumentViewKind,
  isImageFile,
  isMediaFile,
  isPdfFile,
} from "@/lib/file-types";

type Props = {
  accountId: string;
  accountLabel: string;
  onClose: () => void;
  /** Full-width layout inside dashboard (no outer margin). */
  embedded?: boolean;
};

export function DriveBrowser({
  accountId,
  accountLabel,
  onClose,
  embedded = false,
}: Props) {
  const [folders, setFolders] = useState<DriveFolder[]>([]);
  const [activeFolderId, setActiveFolderId] = useState<number | null>(null);
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [foldersLoading, setFoldersLoading] = useState(true);
  const [filesLoading, setFilesLoading] = useState(false);
  const [foldersError, setFoldersError] = useState<string | null>(null);
  const [filesError, setFilesError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [actionError, setActionError] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<DriveFile | null>(null);
  const [mediaFile, setMediaFile] = useState<DriveFile | null>(null);
  const [pdfFile, setPdfFile] = useState<DriveFile | null>(null);
  const [documentFile, setDocumentFile] = useState<DriveFile | null>(null);
  const [previewIndex, setPreviewIndex] = useState(-1);

  const {
    uploadQueue,
    handleManualUpload,
    handleFolderUpload,
    enqueueFiles,
    cancelAll: cancelUploads,
    clearFinished: clearUploadFinished,
  } = useFileUpload(accountId, activeFolderId);

  const {
    downloadQueue,
    queueDownload,
    queueBulkDownload,
    cancelAll: cancelDownloads,
    clearFinished: clearDownloadFinished,
  } = useFileDownload(accountId);

  const [selectedFileIds, setSelectedFileIds] = useState<Set<number>>(new Set());
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [creatingFolder, setCreatingFolder] = useState(false);

  const loadFolders = useCallback(async () => {
    setFoldersLoading(true);
    setFoldersError(null);
    try {
      const list = await listFolders(accountId);
      setFolders(list);
      if (list.length > 0 && list[0].id === null) {
        setActiveFolderId(null);
      }
    } catch (e) {
      setFoldersError(e instanceof Error ? e.message : "Failed to load folders");
    } finally {
      setFoldersLoading(false);
    }
  }, [accountId]);

  const loadFiles = useCallback(
    async (mergeUploadNames = false) => {
      setFilesLoading(true);
      setFilesError(null);
      try {
        const list = await listFiles(accountId, activeFolderId);
        setFiles(mergeUploadNames ? applyUploadNames(list, uploadQueue) : list);
      } catch (e) {
        setFilesError(e instanceof Error ? e.message : "Failed to load files");
      } finally {
        setFilesLoading(false);
      }
    },
    [accountId, activeFolderId, uploadQueue]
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
  }, [activeFolderId, accountId]);

  const successCountRef = useRef(0);
  useEffect(() => {
    const n = uploadQueue.filter((i) => i.status === "success").length;
    if (n > successCountRef.current) {
      loadFiles(true);
    }
    successCountRef.current = n;
  }, [uploadQueue, loadFiles]);

  const handleDownload = (file: DriveFile) => {
    setActionError(null);
    queueDownload(file.id, file.name, activeFolderId);
  };

  const toggleFileSelect = (fileId: number) => {
    setSelectedFileIds((prev) => {
      const next = new Set(prev);
      if (next.has(fileId)) next.delete(fileId);
      else next.add(fileId);
      return next;
    });
  };

  const handleDownloadSelected = () => {
    const selected = files.filter((f) => selectedFileIds.has(f.id));
    if (selected.length === 0) return;
    setActionError(null);
    queueBulkDownload(selected, activeFolderId);
    setSelectedFileIds(new Set());
  };

  const handleDownloadAll = () => {
    if (files.length === 0) return;
    setActionError(null);
    queueBulkDownload(files, activeFolderId);
  };

  async function handleCreateFolder() {
    const name = newFolderName.trim();
    if (!name) return;
    setCreatingFolder(true);
    setActionError(null);
    try {
      const folder = await createDriveFolder(accountId, name);
      await loadFolders();
      setActiveFolderId(folder.id);
      setNewFolderName("");
      setShowNewFolder(false);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed to create folder");
    } finally {
      setCreatingFolder(false);
    }
  }

  const handleDelete = async (file: DriveFile) => {
    if (!confirm(`Delete "${file.name}" from Telegram?`)) return;
    setActionError(null);
    try {
      await deleteDriveFile(accountId, file.id, activeFolderId);
      setFiles((prev) => prev.filter((f) => f.id !== file.id));
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Delete failed");
    }
  };

  const openFile = (file: DriveFile) => {
    const idx = files.findIndex((f) => f.id === file.id);
    setPreviewIndex(idx);
    const docKind = getDocumentViewKind(file.name);
    if (isPdfFile(file.name)) {
      setPdfFile(file);
      setDocumentFile(null);
      setPreviewFile(null);
      setMediaFile(null);
    } else if (docKind && docKind !== "pdf") {
      setDocumentFile(file);
      setPdfFile(null);
      setPreviewFile(null);
      setMediaFile(null);
    } else if (isMediaFile(file.name)) {
      setMediaFile(file);
      setPreviewFile(null);
      setPdfFile(null);
      setDocumentFile(null);
    } else if (isImageFile(file.name)) {
      setPreviewFile(file);
      setMediaFile(null);
      setPdfFile(null);
      setDocumentFile(null);
    } else {
      handleDownload(file);
    }
  };

  const stepPreview = (delta: number) => {
    if (files.length === 0 || previewIndex < 0) return;
    const next = (previewIndex + delta + files.length) % files.length;
    openFile(files[next]);
  };

  const activePreview = previewFile ?? mediaFile ?? pdfFile ?? documentFile;
  const previewIdx =
    activePreview != null ? files.findIndex((f) => f.id === activePreview.id) : -1;

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files.length) {
      enqueueFiles(e.dataTransfer.files);
    }
  };

  const activeFolderName =
    folders.find((f) => f.id === activeFolderId)?.name ?? "Saved Messages";

  return (
    <>
      <section
        className={`flex min-h-0 flex-1 flex-col overflow-hidden ${
          embedded ? "" : "mt-6 rounded-xl border border-[var(--border)]"
        }`}
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
      >
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--card)] px-4 py-3">
          <div>
            <p className="text-xs text-[var(--muted)]">Browsing</p>
            <p className="font-semibold">
              {accountLabel} · {activeFolderName}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleManualUpload}
              className="flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-sm font-semibold text-white hover:opacity-90"
            >
              <Upload className="h-4 w-4" />
              Upload files
            </button>
            <button
              type="button"
              onClick={handleFolderUpload}
              className="flex items-center gap-1 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm hover:bg-[var(--card)]"
              title="Upload all files from a folder on your computer"
            >
              <FolderUp className="h-4 w-4" />
              Upload folder
            </button>
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`rounded p-2 ${viewMode === "grid" ? "bg-[var(--accent)]/20 text-[var(--accent)]" : "text-[var(--muted)]"}`}
              title="Grid view"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`rounded p-2 ${viewMode === "list" ? "bg-[var(--accent)]/20 text-[var(--accent)]" : "text-[var(--muted)]"}`}
              title="List view"
            >
              <List className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                loadFolders();
                loadFiles();
              }}
              className="rounded p-2 text-[var(--muted)] hover:bg-[var(--background)]"
              title="Refresh"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-2 text-[var(--muted)] hover:bg-[var(--background)]"
              title="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {actionError && (
          <p className="border-b border-[var(--border)] bg-red-500/10 px-4 py-2 text-sm text-red-400">
            {actionError}
          </p>
        )}

        <div className="flex min-h-0 flex-1 bg-[var(--background)]">
          <aside className="w-56 shrink-0 border-r border-[var(--border)] p-2">
            {foldersLoading ? (
              <p className="p-3 text-xs text-[var(--muted)]">Loading folders…</p>
            ) : foldersError ? (
              <p className="p-3 text-xs text-red-400">{foldersError}</p>
            ) : (
              <nav className="space-y-1">
                {folders.map((folder) => {
                  const id = folder.id;
                  const active = activeFolderId === id;
                  const Icon = id === null ? HardDrive : Folder;
                  return (
                    <button
                      key={id ?? "saved"}
                      type="button"
                      onClick={() => setActiveFolderId(id)}
                      className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition ${
                        active
                          ? "bg-[var(--accent)]/15 text-[var(--accent)]"
                          : "text-[var(--foreground)] hover:bg-[var(--card)]"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{folder.name}</span>
                    </button>
                  );
                })}
              </nav>
            )}
            <div className="mt-2 border-t border-[var(--border)] pt-2">
              {showNewFolder ? (
                <div className="space-y-2 px-1">
                  <input
                    type="text"
                    autoFocus
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleCreateFolder();
                      if (e.key === "Escape") {
                        setShowNewFolder(false);
                        setNewFolderName("");
                      }
                    }}
                    placeholder="Folder name"
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2 py-1.5 text-sm"
                  />
                  <div className="flex gap-1">
                    <button
                      type="button"
                      disabled={creatingFolder || !newFolderName.trim()}
                      onClick={handleCreateFolder}
                      className="flex-1 rounded-lg bg-[var(--accent)] py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      {creatingFolder ? "Creating…" : "Create"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowNewFolder(false);
                        setNewFolderName("");
                      }}
                      className="rounded-lg border border-[var(--border)] px-2 py-1.5 text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowNewFolder(true)}
                  className="flex w-full items-center gap-2 rounded-lg border border-dashed border-[var(--border)] px-3 py-2 text-sm text-[var(--muted)] hover:border-[var(--accent)]/50 hover:text-[var(--foreground)]"
                >
                  <Plus className="h-4 w-4" />
                  Create folder
                </button>
              )}
            </div>
          </aside>

          <div className="flex min-h-0 flex-1 flex-col">
            <FileExplorer
              files={files}
              loading={filesLoading}
              error={filesError}
              viewMode={viewMode}
              accountId={accountId}
              folderId={activeFolderId}
              selectedIds={selectedFileIds}
              onToggleSelect={toggleFileSelect}
              onSelectAll={() => setSelectedFileIds(new Set(files.map((f) => f.id)))}
              onClearSelection={() => setSelectedFileIds(new Set())}
              onDownloadSelected={handleDownloadSelected}
              onDownloadAll={handleDownloadAll}
              onOpen={openFile}
              onDownload={handleDownload}
              onDelete={handleDelete}
            />
          </div>
        </div>
      </section>

      <UploadQueue
        items={uploadQueue}
        onClearFinished={clearUploadFinished}
        onCancelAll={cancelUploads}
      />
      <DownloadQueue
        items={downloadQueue}
        onClearFinished={clearDownloadFinished}
        onCancelAll={cancelDownloads}
      />

      {previewFile && (
        <PreviewModal
          file={previewFile}
          accountId={accountId}
          folderId={activeFolderId}
          onClose={() => setPreviewFile(null)}
          onNext={() => stepPreview(1)}
          onPrev={() => stepPreview(-1)}
          currentIndex={previewIdx >= 0 ? previewIdx : undefined}
          totalItems={files.length}
        />
      )}
      {mediaFile && (
        <MediaPlayer
          file={mediaFile}
          accountId={accountId}
          folderId={activeFolderId}
          onClose={() => setMediaFile(null)}
          onNext={() => stepPreview(1)}
          onPrev={() => stepPreview(-1)}
          currentIndex={previewIdx >= 0 ? previewIdx : undefined}
          totalItems={files.length}
        />
      )}
      {pdfFile && (
        <PdfViewer
          file={pdfFile}
          accountId={accountId}
          folderId={activeFolderId}
          onClose={() => setPdfFile(null)}
          onNext={() => stepPreview(1)}
          onPrev={() => stepPreview(-1)}
          currentIndex={previewIdx >= 0 ? previewIdx : undefined}
          totalItems={files.length}
        />
      )}
      {documentFile && (
        <DocumentViewer
          file={documentFile}
          accountId={accountId}
          folderId={activeFolderId}
          onClose={() => setDocumentFile(null)}
          onDownload={() => handleDownload(documentFile)}
          onNext={() => stepPreview(1)}
          onPrev={() => stepPreview(-1)}
          currentIndex={previewIdx >= 0 ? previewIdx : undefined}
          totalItems={files.length}
        />
      )}
    </>
  );
}
