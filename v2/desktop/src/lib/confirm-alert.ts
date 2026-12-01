export type ConfirmDangerOptions = {
  title: string;
  text?: string;
  confirmText?: string;
  cancelText?: string;
};

/** Native delete confirmation (no extra deps in desktop). */
export async function confirmDanger(opts: ConfirmDangerOptions): Promise<boolean> {
  const lines = [opts.title];
  if (opts.text) lines.push("", opts.text);
  return window.confirm(lines.join("\n"));
}
