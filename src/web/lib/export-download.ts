/**
 * Mengunduh blob di peramban dengan nama berkas yang diberikan pemanggil.
 */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Mengubah teks bebas menjadi potongan nama berkas yang aman:
 * huruf kecil, angka, dan tanda hubung.
 */
export function slugifyExportPart(raw: string): string {
  return (
    raw
      .trim()
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "ekspor"
  );
}
