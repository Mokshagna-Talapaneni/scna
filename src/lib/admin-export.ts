"use client";
export async function downloadAdminExport(endpoint: string, filters: Record<string, string>, format: "csv" | "txt" = "csv") {
  const params = new URLSearchParams({ ...filters, export: format });
  const response = await fetch(`${endpoint}?${params}`, { cache: "no-store" });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.error || "Unable to export. Try again.");
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url; link.download = `study-export.${format}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
