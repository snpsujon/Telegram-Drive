import { useCallback, useEffect, useState } from "react";
import {
  listTelegramAccounts,
  type TelegramAccount,
  type TelegramAccountsMeta,
} from "@tgdrive/client/api";

type Options = {
  initialMeta?: TelegramAccountsMeta | null;
  onAccountsChange?: (data: TelegramAccountsMeta) => void;
};

export function useTelegramAccounts({ initialMeta, onAccountsChange }: Options = {}) {
  const [accounts, setAccounts] = useState<TelegramAccount[]>([]);
  const [plan, setPlan] = useState("free");
  const [limit, setLimit] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const applyMeta = useCallback((data: TelegramAccountsMeta) => {
    setAccounts(data.accounts);
    setPlan(data.plan);
    setLimit(data.account_limit);
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listTelegramAccounts();
      applyMeta(data);
      onAccountsChange?.(data);
      return data;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load accounts");
      return null;
    } finally {
      setLoading(false);
    }
  }, [applyMeta, onAccountsChange]);

  useEffect(() => {
    if (initialMeta) {
      applyMeta(initialMeta);
      setLoading(false);
      return;
    }
    void reload();
  }, [initialMeta, applyMeta, reload]);

  const atLimit = accounts.length >= limit;

  return {
    accounts,
    plan,
    limit,
    loading,
    error,
    atLimit,
    reload,
    applyMeta,
  };
}
