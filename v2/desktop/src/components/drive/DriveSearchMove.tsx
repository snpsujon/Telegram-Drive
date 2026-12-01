import { useState } from "react";
import { ChevronDown, FolderInput, Link2, Search } from "lucide-react";
import {
  createShareLink,
  moveDriveFiles,
  searchDriveFiles,
} from "@tgdrive/client/api";
import type { DriveFile, DriveFolder } from "@tgdrive/client/types";

type Props = {
  accountId: string;
  activeFolderId: number | null;
  folders: DriveFolder[];
  selectedIds: Set<number>;
  files: DriveFile[];
  onSearchResults: (files: DriveFile[] | null) => void;
  onMoved: () => void;
  onError?: (message: string) => void;
  /** Collapsible toolbar for mobile drive header. */
  mobile?: boolean;
};

export function DriveSearchMove({
  accountId,
  activeFolderId,
  folders,
  selectedIds,
  files,
  onSearchResults,
  onMoved,
  onError,
  mobile = false,
}: Props) {
  const [q, setQ] = useState("");
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const [moveTarget, setMoveTarget] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    const term = q.trim();
    if (!term) {
      onSearchResults(null);
      return;
    }
    setBusy(true);
    try {
      onSearchResults(await searchDriveFiles(accountId, term));
    } catch (err) {
      onError?.(err instanceof Error ? err.message : "Search failed");
    } finally {
      setBusy(false);
    }
  }

  async function moveSelected() {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    const target = moveTarget === "" ? null : parseInt(moveTarget, 10);
    setBusy(true);
    try {
      await moveDriveFiles(accountId, {
        message_ids: ids,
        source_folder_id: activeFolderId,
        target_folder_id: target,
      });
      onMoved();
      setMoveTarget("");
    } catch (err) {
      onError?.(err instanceof Error ? err.message : "Move failed");
    } finally {
      setBusy(false);
    }
  }

  async function shareFirstSelected() {
    const id = [...selectedIds][0];
    const file = files.find((f) => f.id === id);
    if (!file) return;
    setBusy(true);
    setShareMsg(null);
    try {
      const { url } = await createShareLink(accountId, file.id, {
        folder_id: activeFolderId,
        file_name: file.name,
        expires_hours: 168,
      });
      setShareMsg(url);
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        /* ignore */
      }
    } catch (err) {
      setShareMsg(err instanceof Error ? err.message : "Share failed");
    } finally {
      setBusy(false);
    }
  }

  if (mobile) {
    return (
      <div className="shrink-0 border-b border-[var(--border)] bg-[var(--card)]">
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          className="touch-target flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm"
          aria-expanded={expanded}
        >
          <span className="flex items-center gap-2 text-[var(--muted)]">
            <Search className="h-4 w-4" />
            Search &amp; move
          </span>
          <ChevronDown
            className={`h-5 w-5 transition ${expanded ? "rotate-180" : ""}`}
            aria-hidden
          />
        </button>
        {expanded && (
          <div className="space-y-2 border-t border-[var(--border)] px-3 py-3">
            <form onSubmit={search} className="flex items-center gap-2">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search this account…"
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
              />
              <button
                type="submit"
                disabled={busy}
                className="touch-target shrink-0 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50"
              >
                Go
              </button>
            </form>
            {q && (
              <button
                type="button"
                className="text-xs text-[var(--muted)]"
                onClick={() => {
                  setQ("");
                  onSearchResults(null);
                }}
              >
                Clear search
              </button>
            )}
            {selectedIds.size > 0 && (
              <div className="flex flex-col gap-2 pt-1">
                <select
                  value={moveTarget}
                  onChange={(e) => setMoveTarget(e.target.value)}
                  className="min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm"
                >
                  <option value="">Move selected to…</option>
                  {folders.map((f) => (
                    <option key={String(f.id)} value={f.id === null ? "" : String(f.id)}>
                      {f.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={busy || !moveTarget}
                  onClick={moveSelected}
                  className="touch-target flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[var(--border)] text-sm disabled:opacity-50"
                >
                  <FolderInput className="h-4 w-4" />
                  Move ({selectedIds.size})
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={shareFirstSelected}
                  className="touch-target flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[var(--border)] text-sm"
                >
                  <Link2 className="h-4 w-4" />
                  Share link
                </button>
              </div>
            )}
            {shareMsg && (
              <p className="truncate text-xs text-emerald-400" title={shareMsg}>
                {shareMsg.startsWith("http") ? "Link copied" : shareMsg}
              </p>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border)] px-3 py-2">
      <form onSubmit={search} className="flex min-w-[200px] flex-1 items-center gap-1">
        <Search className="h-4 w-4 shrink-0 text-[var(--muted)]" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search this account…"
          className="min-w-0 flex-1 bg-transparent text-sm outline-none"
        />
        <button type="submit" disabled={busy} className="text-xs text-[var(--accent)]">
          Go
        </button>
        {q && (
          <button
            type="button"
            className="text-xs text-[var(--muted)]"
            onClick={() => {
              setQ("");
              onSearchResults(null);
            }}
          >
            Clear
          </button>
        )}
      </form>
      {selectedIds.size > 0 && (
        <>
          <select
            value={moveTarget}
            onChange={(e) => setMoveTarget(e.target.value)}
            className="rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1 text-xs"
          >
            <option value="">Move to…</option>
            {folders.map((f) => (
              <option key={String(f.id)} value={f.id === null ? "" : String(f.id)}>
                {f.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy || !moveTarget}
            onClick={moveSelected}
            className="flex items-center gap-1 rounded border border-[var(--border)] px-2 py-1 text-xs hover:bg-[var(--card)] disabled:opacity-50"
          >
            <FolderInput className="h-3.5 w-3.5" />
            Move ({selectedIds.size})
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={shareFirstSelected}
            className="flex items-center gap-1 rounded border border-[var(--border)] px-2 py-1 text-xs hover:bg-[var(--card)]"
          >
            <Link2 className="h-3.5 w-3.5" />
            Share link
          </button>
        </>
      )}
      {shareMsg && (
        <span className="max-w-xs truncate text-xs text-emerald-400" title={shareMsg}>
          {shareMsg.startsWith("http") ? "Link copied" : shareMsg}
        </span>
      )}
    </div>
  );
}
