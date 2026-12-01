"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Folder, HardDrive, Plus, Trash2 } from "lucide-react";
import { DriveBrowserLayout } from "@tgdrive/ui/drive";
import { applyUploadNames } from "@/lib/apply-upload-names";
import { confirmDanger } from "@/lib/confirm-alert";
import {
  createDriveFolder,
  deleteDriveFile,
  deleteDriveFolder,
  listFiles,
  listFolders,
} from "@/lib/api";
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
import { DriveSearchMove } from "./DriveSearchMove";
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
  const [searchResults, setSearchResults] = useState<DriveFile[] | null>(null);
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [deletingFolderId, setDeletingFolderId] = useState<number | null>(null);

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

  async function handleDeleteFolder(folder: DriveFolder) {
    if (folder.id == null) return;
    const ok = await confirmDanger({
      title: `Delete "${folder.name}"?`,
      html:
        "This removes the <strong>Telegram channel</strong> and all files inside it.<br><br>This cannot be undone.",
      confirmText: "Delete folder",
    });
    if (!ok) return;
    setDeletingFolderId(folder.id);
    setActionError(null);
    try {
      await deleteDriveFolder(accountId, folder.id);
      if (activeFolderId === folder.id) {
        setActiveFolderId(null);
      }
      await loadFolders();
      await loadFiles();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed to delete folder");
    } finally {
      setDeletingFolderId(null);
    }
  }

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
    const ok = await confirmDanger({
      title: `Delete "${file.name}"?`,
      text: "This file will be removed from Telegram.",
      confirmText: "Delete file",
    });
    if (!ok) return;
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

  const displayFiles = searchResults ?? files;

  const folderNavFooter = (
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
  );

  return (
    <>
      <DriveBrowserLayout
        embedded={embedded}
        accountLabel={accountLabel}
        activeFolderName={activeFolderName}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        onUploadFiles={handleManualUpload}
        onUploadFolder={handleFolderUpload}
        onRefresh={() => {
          loadFolders();
          loadFiles();
        }}
        onClose={onClose}
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        banners={
          actionError ? (
            <p className="border-b border-[var(--border)] bg-red-500/10 px-4 py-2 text-sm text-red-400">
              {actionError}
            </p>
          ) : null
        }
        searchMove={
          <DriveSearchMove
            accountId={accountId}
            activeFolderId={activeFolderId}
            folders={folders}
            selectedIds={selectedFileIds}
            files={displayFiles}
            onSearchResults={setSearchResults}
            onMoved={() => {
              setSearchResults(null);
              loadFiles();
            }}
          />
        }
        folders={folders}
        activeFolderId={activeFolderId}
        foldersLoading={foldersLoading}
        foldersError={foldersError}
        onSelectFolder={setActiveFolderId}
        renderFolderTrailing={(folder, _active) =>
          folder.id !== null ? (
            <button
              type="button"
              title="Delete folder"
              disabled={deletingFolderId === folder.id}
              onClick={() => void handleDeleteFolder(folder)}
              className="rounded p-1.5 text-[var(--muted)] opacity-0 transition hover:bg-red-500/15 hover:text-red-400 group-hover:opacity-100 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          ) : null
        }
        folderNavFooter={folderNavFooter}
        footer={
          <>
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
          </>
        }
      >
        <FileExplorer
          files={displayFiles}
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
      </DriveBrowserLayout>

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
