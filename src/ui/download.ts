/** Offers a text as a file. It is created in the browser, nothing is uploaded. */
export function downloadText(fileName: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  // The browser needs a moment to start the download.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** "Demo Small" becomes "demo-small". */
export const toFileName = (name: string): string =>
  name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'plan2config';
