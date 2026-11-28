export function downloadFile(content: string | ArrayBuffer, mimeType: string, filename: string) {
  const downloadUrl = URL.createObjectURL(new Blob([content], { type: mimeType }));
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
