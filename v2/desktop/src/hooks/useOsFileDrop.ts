import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { isTauri } from "../lib/tauri-env";

export type DroppedFileEntry = {
  path: string;
  name: string;
  stored_name: string;
  size: number;
};

type Options = {
  enabled?: boolean;
  onDropPaths: (entries: DroppedFileEntry[]) => void;
  /** Vite dev fallback when native paths are unavailable */
  onDropFiles?: (files: FileList) => void;
};

function isExternalFileDrag(e: DragEvent): boolean {
  return e.dataTransfer?.types.includes("Files") ?? false;
}

export function useOsFileDrop({
  enabled = true,
  onDropPaths,
  onDropFiles,
}: Options) {
  const [isDragging, setIsDragging] = useState(false);
  const dragDepthRef = useRef(0);
  const onDropPathsRef = useRef(onDropPaths);
  const onDropFilesRef = useRef(onDropFiles);
  onDropPathsRef.current = onDropPaths;
  onDropFilesRef.current = onDropFiles;

  const resolveAndEnqueue = useCallback(async (paths: string[]) => {
    if (!paths.length) return;
    const picked = await invoke<DroppedFileEntry[]>("resolve_drop_paths", {
      paths,
    });
    if (picked.length) onDropPathsRef.current(picked);
  }, []);

  useEffect(() => {
    if (!enabled) return;

    if (isTauri()) {
      let unlisten: (() => void) | undefined;
      let cancelled = false;

      getCurrentWebview()
        .onDragDropEvent((event) => {
          const { payload } = event;
          if (payload.type === "over" || payload.type === "enter") {
            setIsDragging(true);
          } else if (payload.type === "leave") {
            setIsDragging(false);
          } else if (payload.type === "drop") {
            setIsDragging(false);
            void resolveAndEnqueue(payload.paths);
          }
        })
        .then((fn) => {
          if (cancelled) fn();
          else unlisten = fn;
        })
        .catch(() => {});

      return () => {
        cancelled = true;
        unlisten?.();
      };
    }

    const onDragEnter = (e: DragEvent) => {
      if (!isExternalFileDrag(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setIsDragging(true);
    };

    const onDragLeave = (e: DragEvent) => {
      if (!isExternalFileDrag(e)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) setIsDragging(false);
    };

    const onDragOver = (e: DragEvent) => {
      if (!isExternalFileDrag(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    };

    const onDrop = (e: DragEvent) => {
      if (!isExternalFileDrag(e)) return;
      e.preventDefault();
      e.stopPropagation();
      dragDepthRef.current = 0;
      setIsDragging(false);

      const files = e.dataTransfer?.files;
      if (!files?.length) return;

      const paths: string[] = [];
      for (const file of Array.from(files)) {
        const path = (file as File & { path?: string }).path;
        if (path) paths.push(path);
      }

      if (paths.length > 0) {
        void resolveAndEnqueue(paths);
      } else {
        onDropFilesRef.current?.(files);
      }
    };

    document.addEventListener("dragenter", onDragEnter, true);
    document.addEventListener("dragleave", onDragLeave, true);
    document.addEventListener("dragover", onDragOver, true);
    document.addEventListener("drop", onDrop, true);

    return () => {
      document.removeEventListener("dragenter", onDragEnter, true);
      document.removeEventListener("dragleave", onDragLeave, true);
      document.removeEventListener("dragover", onDragOver, true);
      document.removeEventListener("drop", onDrop, true);
    };
  }, [enabled, resolveAndEnqueue]);

  return { isDragging };
}
