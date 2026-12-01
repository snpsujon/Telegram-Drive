import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useFileDownload } from "../hooks/useFileDownload";
import { useFileUpload } from "../hooks/useFileUpload";
import { useActiveFolderId } from "../lib/transfer-queue-bridge";

type TransferSessionValue = ReturnType<typeof useFileDownload> & ReturnType<typeof useFileUpload>;

const TransferSessionContext = createContext<TransferSessionValue | null>(null);

type ProviderProps = {
  accountId: string | null;
  children: ReactNode;
};

export function TransferSessionProvider({ accountId, children }: ProviderProps) {
  if (!accountId) {
    return children;
  }
  return (
    <TransferSessionInner key={accountId} accountId={accountId}>
      {children}
    </TransferSessionInner>
  );
}

function TransferSessionInner({
  accountId,
  children,
}: {
  accountId: string;
  children: ReactNode;
}) {
  const folderId = useActiveFolderId();
  const download = useFileDownload(accountId);
  const upload = useFileUpload(accountId, folderId);
  const value = useMemo(
    () => ({ ...download, ...upload }),
    [download, upload]
  );
  return (
    <TransferSessionContext.Provider value={value}>
      {children}
    </TransferSessionContext.Provider>
  );
}

export function useTransferSession(): TransferSessionValue {
  const ctx = useContext(TransferSessionContext);
  if (!ctx) {
    throw new Error("useTransferSession must be used within TransferSessionProvider");
  }
  return ctx;
}
