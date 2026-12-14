export function downloadBlob(filename: string, blob: Blob): void {
  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.download = filename;
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    // The browser may start reading the blob after the click handler returns.
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 30_000);
  }
}

export function downloadFile(
  content: string | ArrayBuffer | Uint8Array,
  mimeType: string,
  filename: string,
): void {
  const blobPart: BlobPart =
    content instanceof Uint8Array
      ? content.slice().buffer
      : content;
  downloadBlob(filename, new Blob([blobPart], { type: mimeType }));
}
