/** Native Vite transforms this isolated module; re-execution must preserve the actual app document. */
export function standaloneProbeSource(value) {
  return `document.documentElement.dataset.standaloneHmr = ${JSON.stringify(value)};\nif (import.meta.hot) { import.meta.hot.accept(); }\n`;
}
