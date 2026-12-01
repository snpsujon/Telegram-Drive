import type { DragEvent, ReactNode } from "react";
import type { DriveFolder } from "@tgdrive/client/types";
import { DriveBrowserHeader } from "./DriveBrowserHeader";
import { DriveFolderNav } from "./DriveFolderNav";

export type DriveBrowserLayoutProps = {
  accountLabel: string;
  activeFolderName: string;
  embedded?: boolean;
  viewMode: "grid" | "list";
  onViewModeChange: (mode: "grid" | "list") => void;
  onUploadFiles: () => void;
  onUploadFolder: () => void;
  onRefresh: () => void;
  onClose?: () => void;
  banners?: ReactNode;
  searchMove?: ReactNode;
  folders: DriveFolder[];
  activeFolderId: number | null;
  foldersLoading: boolean;
  foldersError: string | null;
  onSelectFolder: (folderId: number | null) => void;
  onRetryFolders?: () => void;
  foldersRetryHint?: string;
  renderFolderTrailing?: (folder: DriveFolder, active: boolean) => ReactNode;
  folderNavFooter?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  overlay?: ReactNode;
  onDragOver?: (e: DragEvent) => void;
  onDrop?: (e: DragEvent) => void;
  /** Stack folder chips above files (mobile). */
  mobileLayout?: boolean;
};

/** Shared drive browser chrome (header, folder nav, main slot). Used by web and desktop. */
export function DriveBrowserLayout({
  accountLabel,
  activeFolderName,
  embedded = false,
  viewMode,
  onViewModeChange,
  onUploadFiles,
  onUploadFolder,
  onRefresh,
  onClose,
  banners,
  searchMove,
  folders,
  activeFolderId,
  foldersLoading,
  foldersError,
  onSelectFolder,
  onRetryFolders,
  foldersRetryHint,
  renderFolderTrailing,
  folderNavFooter,
  children,
  footer,
  overlay,
  onDragOver,
  onDrop,
  mobileLayout = false,
}: DriveBrowserLayoutProps) {
  return (
    <section
      className={`flex min-h-0 flex-1 flex-col overflow-hidden ${
        embedded || mobileLayout ? "" : "mt-6 rounded-xl border border-[var(--border)]"
      }`}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      {overlay}
      <DriveBrowserHeader
        accountLabel={accountLabel}
        activeFolderName={activeFolderName}
        viewMode={viewMode}
        onViewModeChange={onViewModeChange}
        onUploadFiles={onUploadFiles}
        onUploadFolder={onUploadFolder}
        onRefresh={onRefresh}
        onClose={onClose}
        hideUpload={mobileLayout}
        compact={mobileLayout}
      />
      {banners}
      {!mobileLayout && searchMove}
      <div
        className={`flex min-h-0 flex-1 bg-[var(--background)] ${
          mobileLayout ? "flex-col" : ""
        }`}
      >
        <DriveFolderNav
          folders={folders}
          activeFolderId={activeFolderId}
          loading={foldersLoading}
          error={foldersError}
          onSelectFolder={onSelectFolder}
          onRetry={onRetryFolders}
          retryHint={foldersRetryHint}
          renderFolderTrailing={renderFolderTrailing}
          footer={folderNavFooter}
          variant={mobileLayout ? "horizontal" : "sidebar"}
        />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {mobileLayout && searchMove}
          {children}
        </div>
      </div>
      {footer}
    </section>
  );
}
