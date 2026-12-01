export type SharedPickedFile = {
  path: string;
  name: string;
  stored_name: string;
  size: number;
};

export type ShareEnqueueHandler = (files: SharedPickedFile[]) => void;

let enqueueHandler: ShareEnqueueHandler | null = null;
let pendingFiles: SharedPickedFile[] | null = null;
let pendingNotice: string | null = null;
const noticeListeners = new Set<() => void>();

export function registerShareEnqueue(handler: ShareEnqueueHandler | null) {
  enqueueHandler = handler;
  if (handler && pendingFiles?.length) {
    handler(pendingFiles);
    pendingFiles = null;
    pendingNotice = null;
  }
}

export function enqueueSharedFiles(files: SharedPickedFile[]) {
  if (files.length === 0) return;
  if (enqueueHandler) {
    enqueueHandler(files);
    return;
  }
  pendingFiles = files;
}

export function setShareIntentNotice(message: string | null) {
  pendingNotice = message;
  noticeListeners.forEach((fn) => fn());
}

export function subscribeShareIntentNotice(listener: () => void): () => void {
  noticeListeners.add(listener);
  return () => noticeListeners.delete(listener);
}

export function consumeShareIntentNotice(): string | null {
  const msg = pendingNotice;
  pendingNotice = null;
  return msg;
}
