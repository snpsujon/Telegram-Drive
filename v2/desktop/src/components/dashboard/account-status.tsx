import { Link } from "react-router-dom";
import { HardDrive } from "lucide-react";
import type { TelegramAccount } from "@tgdrive/client/api";

export function statusDot(status: TelegramAccount["status"]) {
  const colors: Record<TelegramAccount["status"], string> = {
    pending: "bg-amber-500",
    linked: "bg-emerald-500",
    error: "bg-red-500",
  };
  return <span className={`h-2 w-2 shrink-0 rounded-full ${colors[status]}`} />;
}

type AccountRowProps = {
  account: TelegramAccount;
  active: boolean;
  onSelect: () => void;
};

export function AccountListRow({ account, active, onSelect }: AccountRowProps) {
  return (
    <>
      <button
        type="button"
        onClick={onSelect}
        className={`flex w-full min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition ${
          active
            ? "bg-[var(--accent)]/15 text-[var(--accent)] ring-1 ring-[var(--accent)]/40"
            : "hover:bg-[var(--background)]"
        }`}
      >
        <HardDrive className="h-4 w-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate font-medium">{account.label}</span>
        {statusDot(account.status)}
      </button>
      {account.status === "error" && (
        <p className="mt-1 px-3 text-xs text-red-400">
          {account.status_message ?? "Connection error"}
        </p>
      )}
      {account.status === "error" && (
        <Link
          to={`/link?accountId=${account.id}&relink=1`}
          className="mt-1 block px-3 text-xs font-medium text-[var(--accent)]"
          onClick={(e) => e.stopPropagation()}
        >
          Relink account
        </Link>
      )}
      {account.status === "pending" && (
        <Link
          to={`/link?accountId=${account.id}`}
          className="mt-1 block px-3 text-xs font-medium text-amber-400"
          onClick={(e) => e.stopPropagation()}
        >
          Finish linking
        </Link>
      )}
    </>
  );
}
