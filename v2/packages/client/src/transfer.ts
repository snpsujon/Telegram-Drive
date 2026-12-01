import { getApiUrl } from "./api-url";
import { getAccessToken } from "./auth";

export type TransferEvent = {
  id: string;
  percent: number;
  kind: "upload" | "download";
  status?: "done" | "error";
  error?: string;
};

export function newTransferId(): string {
  return crypto.randomUUID();
}

/** Subscribe to SSE transfer progress (supports JWT via fetch). */
export async function subscribeTransferEvents(
  accountId: string,
  transferId: string,
  onEvent: (ev: TransferEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  const token = getAccessToken();
  const url = `${getApiUrl()}/tg-accounts/${accountId}/transfers/events?transfer_id=${encodeURIComponent(transferId)}`;
  const res = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    signal,
  });
  if (!res.ok) {
    throw new Error(res.statusText || "Failed to open progress stream");
  }

  const reader = res.body?.getReader();
  if (!reader) return;

  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let idx: number;
    while ((idx = buffer.indexOf("\n\n")) >= 0) {
      const block = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      parseSSEBlock(block, onEvent);
    }
  }
}

function parseSSEBlock(block: string, onEvent: (ev: TransferEvent) => void) {
  let eventName = "message";
  let data = "";
  for (const line of block.split("\n")) {
    if (line.startsWith("event:")) eventName = line.slice(6).trim();
    if (line.startsWith("data:")) data += line.slice(5).trim();
  }
  if (eventName === "progress" && data) {
    try {
      onEvent(JSON.parse(data) as TransferEvent);
    } catch {
      /* ignore */
    }
  }
}
