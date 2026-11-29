/** Trigger a browser download of a UTF-8 text file (e.g. .ics). */
export function downloadTextFile(
  filename: string,
  contents: string,
  mimeType = 'text/plain;charset=utf-8',
): void {
  const blob = new Blob([contents], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.rel = 'noopener'
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}
