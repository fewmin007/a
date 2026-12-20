export interface StandaloneAssets {
  pdfWorkerUrl: string
  tesseractWorkerUrl: string
  tesseractCoreUrl: string
  englishTrainedDataGzipBase64: string
  courseUrl: string
}

declare global {
  interface Window {
    __IDRS_STANDALONE_ASSETS__?: StandaloneAssets
  }
}

export function getStandaloneAssets(): StandaloneAssets | undefined {
  return typeof window === 'undefined' ? undefined : window.__IDRS_STANDALONE_ASSETS__
}
