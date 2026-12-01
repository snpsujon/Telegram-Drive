"use client";

import Swal from "sweetalert2";
import "sweetalert2/dist/sweetalert2.min.css";

export type ConfirmDangerOptions = {
  title: string;
  text?: string;
  html?: string;
  confirmText?: string;
  cancelText?: string;
};

/** Styled delete/danger confirmation (replaces window.confirm). */
export async function confirmDanger(opts: ConfirmDangerOptions): Promise<boolean> {
  const result = await Swal.fire({
    title: opts.title,
    text: opts.text,
    html: opts.html,
    icon: "warning",
    showCancelButton: true,
    buttonsStyling: true,
    confirmButtonText: opts.confirmText ?? "Delete",
    cancelButtonText: opts.cancelText ?? "Cancel",
    reverseButtons: true,
    focusCancel: true,
    background: "var(--card)",
    color: "var(--foreground)",
    confirmButtonColor: "#dc2626",
    cancelButtonColor: "#3d4f63",
    customClass: {
      popup: "vaultgram-swal",
      title: "vaultgram-swal-title",
      htmlContainer: "vaultgram-swal-text",
      confirmButton: "vaultgram-swal-btn-confirm",
      cancelButton: "vaultgram-swal-btn-cancel",
    },
  });
  return result.isConfirmed === true;
}
