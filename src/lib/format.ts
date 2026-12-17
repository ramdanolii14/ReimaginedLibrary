export function formatBytes(value: string | number | bigint): string {
  const bytes = Number(value);

  if (!Number.isFinite(bytes) || bytes < 0) return "Unknown size";
  if (bytes === 0) return "0 bytes";

  const units = ["bytes", "KB", "MB", "GB", "TB", "PB"];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const amount = bytes / 1024 ** exponent;
  const digits = exponent === 0 ? 0 : amount >= 100 ? 0 : amount >= 10 ? 1 : 2;

  return `${amount.toFixed(digits)} ${units[exponent]}`;
}

export function formatDate(value: Date | string): string {
  return new Intl.DateTimeFormat("en", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function getExtension(filename: string): string {
  const extension = filename.split(".").pop();
  return !extension || extension === filename ? "FILE" : extension.slice(0, 8).toUpperCase();
}
