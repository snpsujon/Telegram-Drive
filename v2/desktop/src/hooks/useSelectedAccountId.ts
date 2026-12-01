import { useEffect, useState } from "react";
import { getSelectedAccountId } from "../lib/account-selection";

export function useSelectedAccountId(): string | null {
  const [id, setId] = useState(() => getSelectedAccountId());

  useEffect(() => {
    const onChange = () => setId(getSelectedAccountId());
    window.addEventListener("td-account-changed", onChange);
    return () => window.removeEventListener("td-account-changed", onChange);
  }, []);

  return id;
}
