import type { ExtractionWarning } from '../types'
import { getStandaloneAssets } from './standaloneAssets'

export interface ExtractedSource {
  name: string
  text: string
  warnings: ExtractionWarning[]
}

export interface ExtractionProgress {
  label: string
  completed: number
  total: number
}

export interface ExtractionOptions {
  signal?: AbortSignal
  onProgress?: (progress: ExtractionProgress) => void
  allowPdfOcr?: boolean
}

const MAX_FILE_BYTES = 25 * 1024 * 1024

export function validateFile(file: File): string[] {
  const errors: string[] = []
  const valid = file.type === 'application/pdf'
    || file.type.startsWith('image/png')
    || file.type.startsWith('image/jpeg')
    || file.type.startsWith('image/webp')
  if (!valid) errors.push(`${file.name}: unsupported file type`)
  if (file.size > MAX_FILE_BYTES) errors.push(`${file.name}: exceeds the 25 MB limit`)
  if (file.size === 0) errors.push(`${file.name}: file is empty`)
  return errors
}

function throwIfCancelled(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException('Processing cancelled', 'AbortError')
}

function meaningfulPdfText(text: string): boolean {
  const content = text.split(/\r?\n/)
    .filter((line) => !/^\s*(?:\[Page\s+\d+(?:\s+of\s+\d+)?\]|=+\s*PAGE\s+\d+(?:\s+OF\s+\d+)?\s*=+)\s*$/i.test(line))
    .join('\n')
  const lettersAndDigits = content.replace(/[^a-zA-Z0-9]/g, '').length
  const printableLines = content.split(/\r?\n/).filter((line) => line.trim().length > 2).length
  return lettersAndDigits >= 20 && printableLines >= 1
}

export async function extractPdf(file: File, options: ExtractionOptions = {}): Promise<ExtractedSource> {
  throwIfCancelled(options.signal)
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = getStandaloneAssets()?.pdfWorkerUrl
    ?? `${import.meta.env.BASE_URL}pdf/pdf.worker.min.mjs`
  const data = new Uint8Array(await file.arrayBuffer())
  const loadingTask = pdfjs.getDocument({ data })
  const document = await loadingTask.promise
  const nativeLines: string[] = []
  const warnings: ExtractionWarning[] = []

  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    throwIfCancelled(options.signal)
    options.onProgress?.({ label: `${file.name} page ${pageNumber}`, completed: pageNumber - 1, total: document.numPages })
    const page = await document.getPage(pageNumber)
    const content = await page.getTextContent()
    const pageText = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
    const pageHeading = `========== PAGE ${pageNumber} OF ${document.numPages} ==========`
    nativeLines.push(pageText ? `${pageHeading}\n${pageText}` : pageHeading)
    page.cleanup()
  }

  const nativeText = nativeLines.join('\n')
  if (meaningfulPdfText(nativeText)) {
    options.onProgress?.({ label: `${file.name} extracted`, completed: document.numPages, total: document.numPages })
    await loadingTask.destroy()
    return { name: file.name, text: nativeText, warnings }
  }

  warnings.push({
    sourceName: file.name,
    message: 'Native text extraction was insufficient. OCR may be needed.',
  })
  await loadingTask.destroy()

  if (!options.allowPdfOcr) return { name: file.name, text: nativeText, warnings }

  return extractPdfWithOcr(file, options)
}

async function extractPdfWithOcr(file: File, options: ExtractionOptions): Promise<ExtractedSource> {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = getStandaloneAssets()?.pdfWorkerUrl
    ?? `${import.meta.env.BASE_URL}pdf/pdf.worker.min.mjs`
  const data = new Uint8Array(await file.arrayBuffer())
  const loadingTask = pdfjs.getDocument({ data })
  const document = await loadingTask.promise
  const ocrLines: string[] = []
  const worker = await createLocalOcrWorker()

  try {
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      throwIfCancelled(options.signal)
      options.onProgress?.({ label: `${file.name} OCR page ${pageNumber}`, completed: pageNumber - 1, total: document.numPages })
      const page = await document.getPage(pageNumber)
      const viewport = page.getViewport({ scale: 1.5 })
      const canvas = globalThis.document.createElement('canvas')
      const context = canvas.getContext('2d')
      canvas.width = viewport.width
      canvas.height = viewport.height
      if (!context) throw new Error(`Could not create a canvas for ${file.name} page ${pageNumber}`)
      await page.render({ canvas, canvasContext: context, viewport }).promise
      const result = await worker.recognize(canvas)
      ocrLines.push(`========== PAGE ${pageNumber} OF ${document.numPages} ==========\n${result.data.text.trim()}`)
      canvas.width = 0
      canvas.height = 0
      page.cleanup()
    }
  } finally {
    await worker.terminate()
    await loadingTask.destroy()
  }

  options.onProgress?.({ label: `${file.name} OCR complete`, completed: document.numPages, total: document.numPages })
  return {
    name: file.name,
    text: ocrLines.join('\n'),
    warnings: [{ sourceName: file.name, message: 'OCR completed. Recognition can be imperfect; review the extracted text before interpretation.' }],
  }
}

async function createLocalOcrWorker() {
  const base = import.meta.env.BASE_URL
  const standaloneAssets = getStandaloneAssets()
  try {
    const { createWorker } = await import('tesseract.js')
    const language = standaloneAssets
      ? [{
          code: 'eng',
          data: base64ToBytes(standaloneAssets.englishTrainedDataGzipBase64),
        }]
      : 'eng'
    return await createWorker(language, undefined, {
      workerPath: standaloneAssets?.tesseractWorkerUrl ?? `${base}tesseract/worker.min.js`,
      corePath: standaloneAssets?.tesseractCoreUrl ?? `${base}tesseract/tesseract-core-lstm.wasm.js`,
      langPath: standaloneAssets ? 'data:,' : `${base}tesseract/lang/`,
      gzip: true,
      ...(standaloneAssets ? { cacheMethod: 'none' } : {}),
    })
  } catch {
    throw new Error('Could not start local English OCR. Check that the app’s OCR assets loaded, then reload and try again.')
  }
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes
}

export async function extractImage(file: File, options: ExtractionOptions = {}): Promise<ExtractedSource> {
  throwIfCancelled(options.signal)
  options.onProgress?.({ label: `${file.name} starting OCR`, completed: 0, total: 1 })
  const worker = await createLocalOcrWorker()
  try {
    let result
    try {
      result = await worker.recognize(file)
    } catch {
      throw new Error(`OCR could not read ${file.name}. Try a clearer image or paste corrected text.`)
    }
    throwIfCancelled(options.signal)
    options.onProgress?.({ label: `${file.name} OCR complete`, completed: 1, total: 1 })
    return {
      name: file.name,
      text: result.data.text,
      warnings: [{ sourceName: file.name, message: 'OCR completed. Recognition can be imperfect; review and correct the extracted text before interpretation.' }],
    }
  } finally {
    await worker.terminate()
  }
}
