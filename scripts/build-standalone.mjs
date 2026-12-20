import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const temporaryRoot = await mkdtemp(path.join(tmpdir(), 'idrs-standalone-'))
const outputDirectory = path.join(temporaryRoot, 'dist')
const outputFile = path.join(projectRoot, 'temp', 'hello.html')

function toBase64(buffer) {
  return buffer.toString('base64')
}

async function readBase64(filePath) {
  return toBase64(await readFile(filePath))
}

try {
  process.env.VITE_BASE_PATH = './'
  await build({
    configFile: path.join(projectRoot, 'vite.config.ts'),
    base: './',
    build: {
      outDir: outputDirectory,
      emptyOutDir: true,
      cssCodeSplit: false,
      rolldownOptions: {
        output: {
          codeSplitting: false,
        },
      },
    },
  })

  const generatedAssets = await readdir(path.join(outputDirectory, 'assets'))
  const javascriptFiles = generatedAssets.filter((file) => file.endsWith('.js'))
  const stylesheetFiles = generatedAssets.filter((file) => file.endsWith('.css'))
  if (javascriptFiles.length !== 1 || stylesheetFiles.length !== 1) {
    throw new Error('The standalone build must produce exactly one JavaScript bundle and one stylesheet.')
  }

  const [javascript, stylesheet, favicon] = await Promise.all([
    readFile(path.join(outputDirectory, 'assets', javascriptFiles[0]), 'utf8'),
    readFile(path.join(outputDirectory, 'assets', stylesheetFiles[0]), 'utf8'),
    readFile(path.join(outputDirectory, 'favicon.svg')),
  ])
  if (/<\/script/i.test(javascript) || /<\/style/i.test(stylesheet)) {
    throw new Error('The bundled app contains an unsafe inline closing tag and cannot be packaged.')
  }

  const coursePath = path.join(projectRoot, 'public', 'course-cheat-sheet.html')
  const courseHtml = await readFile(coursePath, 'utf8')
  const pageNames = [...courseHtml.matchAll(/src=["']\.\/idrsCodes\/([^"']+)["']/g)]
    .map((match) => match[1])
  if (pageNames.length === 0) {
    throw new Error('No embedded course pages were found in the course cheat sheet.')
  }

  const sourcePages = Object.fromEntries(await Promise.all(
    [...new Set(pageNames)].map(async (name) => [
      name,
      await readBase64(path.join(projectRoot, 'public', 'idrsCodes', name)),
    ]),
  ))

  const tesseractWorker = await readFile(
    path.join(projectRoot, 'public', 'tesseract', 'worker.min.js'),
    'utf8',
  )
  // Embedded language objects must initialize from their code, not their data bytes.
  const languageCodeConversion = 'a.map((function(t){return"string"==typeof t?t:t.data})).join("+")'
  if (!tesseractWorker.includes(languageCodeConversion)) {
    throw new Error('The Tesseract worker language-data adapter changed; review the standalone packaging patch.')
  }
  const standaloneTesseractWorker = tesseractWorker.replace(
    languageCodeConversion,
    'a.map((function(t){return"string"==typeof t?t:t.code})).join("+")',
  )

  const payload = {
    pdfWorker: await readBase64(path.join(projectRoot, 'public', 'pdf', 'pdf.worker.min.mjs')),
    tesseractWorker: toBase64(Buffer.from(standaloneTesseractWorker, 'utf8')),
    tesseractCore: await readBase64(path.join(projectRoot, 'public', 'tesseract', 'tesseract-core-lstm.wasm.js')),
    englishTrainedData: await readBase64(path.join(projectRoot, 'public', 'tesseract', 'lang', 'eng.traineddata.gz')),
    courseHtml: toBase64(Buffer.from(courseHtml, 'utf8')),
    sourcePages,
  }

  const bootstrap = `
    (() => {
      const payload = JSON.parse(document.getElementById('offline-payload').textContent);
      const bytes = (encoded) => {
        const binary = atob(encoded);
        const data = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index += 1) data[index] = binary.charCodeAt(index);
        return data;
      };
      const makeUrl = (encoded, type, suffix = '') =>
        URL.createObjectURL(new Blob([bytes(encoded)], { type })) + suffix;
      const escapeAttribute = (value) => value
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      let course = new TextDecoder().decode(bytes(payload.courseHtml));
      course = course.replace(/src=["']\\.\\/idrsCodes\\/([^"']+)["']/g, (match, name) => {
        const encodedPage = payload.sourcePages[name];
        if (!encodedPage) throw new Error('A course source page is missing from this standalone file.');
        return 'srcdoc="' + escapeAttribute(new TextDecoder().decode(bytes(encodedPage))) + '"';
      });
      course = course.replace(/href=["']\\.\\/["']/g, 'href="' + escapeAttribute(location.href.split('#')[0] + '#/') + '"');
      window.__IDRS_STANDALONE_ASSETS__ = {
        pdfWorkerUrl: makeUrl(payload.pdfWorker, 'text/javascript'),
        tesseractWorkerUrl: makeUrl(payload.tesseractWorker, 'text/javascript'),
        tesseractCoreUrl: makeUrl(payload.tesseractCore, 'text/javascript', '#core.js'),
        englishTrainedDataGzipBase64: payload.englishTrainedData,
        courseUrl: URL.createObjectURL(new Blob([course], { type: 'text/html;charset=utf-8' })),
      };
    })();
  `

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="description" content="A standalone browser-only IRS transaction code reference aid.">
    <link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,${toBase64(favicon)}">
    <title>IRS Transaction Code Explainer - Standalone</title>
    <style>${stylesheet}</style>
  </head>
  <body>
    <div id="root"></div>
    <noscript>This standalone application needs JavaScript and browser workers. If your device blocks local HTML scripts or workers, contact your agency IT/security team. Do not bypass device policy.</noscript>
    <script id="offline-payload" type="application/json">${JSON.stringify(payload)}</script>
    <script>${bootstrap}</script>
    <script type="module">${javascript}</script>
  </body>
</html>
`

  await mkdir(path.dirname(outputFile), { recursive: true })
  await writeFile(outputFile, html)
  console.log(`Created ${path.relative(projectRoot, outputFile)} (${(Buffer.byteLength(html) / 1024 / 1024).toFixed(1)} MiB).`)
} finally {
  await rm(temporaryRoot, { recursive: true, force: true })
}
