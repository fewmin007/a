# IRS Transaction Code Explainer

A static React application for extracting text from pasted text, images, and PDFs in the browser and comparing detected code-like values against a locally maintained reference library.

## Review workflow

The interpreter guides users through adding input, reviewing extracted text, and interpreting results. Input controls collapse after successful processing to keep the review view compact; users can reopen them with **Change input**. Edits are applied to a working copy, while the original extraction remains available for comparison. Interpretation can be filtered by transaction codes, action codes, or notices and letters, and combined with text search. The Code Reference search prioritizes exact code matches, accepts multiple TC/AC codes (including zero-padded codes without their leading zeroes), and identifies requested codes missing from the local library. When both pasted text and files are provided, pasted text is processed first, followed by files in selection order.

## Privacy

Document reading, extraction, OCR, parsing, and interpretation happen locally in the browser. The app does not upload or persist documents or extracted text. It has no backend, analytics, database, authentication, or remote OCR/AI integration. Initial assets and OCR language data are loaded from the deployed static site. This is not a claim of complete offline operation.

## Development

Requirements: Node.js 22 or newer.

```sh
npm install
npm run dev
```

## Test and build

```sh
npm test
npm run lint
npm run build
npm run preview
```

The production output is `dist/`.

## Standalone HTML

Run `npm run build:standalone` to generate `temp/hello.html`. It embeds the app, local reference data, PDF.js, English OCR assets, and the course cheat sheet into one file. It is large and requires a browser that permits JavaScript and Web Workers from a local HTML file. Some managed environments block these features; do not bypass device restrictions. Ask agency IT/security to approve and test it before using sensitive information.

## Cloudflare Pages

Build command: `npm run build`

Output directory: `dist`

The app uses static client-side routing and a relative Vite base. Configure a Pages SPA fallback to `index.html` if direct navigation to `/reference` is used. PDF.js and OCR assets are bundled under `public/pdf` and `public/tesseract`.

## GitHub Pages

The public repository deploys to `https://fewmin007.github.io/a/` through the workflow in `.github/workflows/deploy-pages.yml` on pushes to `main`. The workflow runs tests, lint, and the production build, then uploads `dist/` to GitHub Pages. It builds with `/a/` as the base path and copies `index.html` to `404.html` so the `/reference` route works when opened directly. Change `VITE_BASE_PATH` in the workflow if the repository name changes. PDF and OCR assets are bundled/served from this same site.

## Limits

- Maximum file size: 25 MB per file.
- OCR supports English.
- PDF native text is attempted before OCR.
- PDF text and interpretation results are separated and labelled by page number; result rows include the source file and page count when available.
- A conservative parser recognizes the observed T/C, posted-date, amount, and cycle row shape, and keeps any explicitly parsed action code associated with its transaction-code series.
- CP notice identifiers and numbered IRS letter references are shown as distinct purple chips with hover/focus tooltips and their original source line. The app does not infer a notice or letter meaning unless a verified explanation is present in the local reference library.
- The transaction reference includes all 385 unique TC values found in the project-supplied January 2022 copy of IRS Document 6209 Section 8A. This source copy may be outdated; it is not a guarantee of current procedures or a complete current IRS catalog. Its section/page is recorded with each entry, and the supplied PDF is not redistributed by the app. Codes listed without an explanation in that source remain unsupported rather than being guessed.
- Action-code coverage remains partial. IRM 21.5.1.4.8 points to Document 6209 Section 8C-9 for a complete TC 971 action-code list; that document is not the publicly accessible Publication 6209. The supplied list is now represented in the library; owner-supplied meanings, including destination-specific notes for AC 013-015 and the supplied AC 017 description, are marked needs-review until verified against current IRS authority. AC 001, 002, and 270 have IRM-cited explanations. Other codes remain unsupported rather than being guessed.

Explanations are reference assistance only. Users must verify against current official IRS guidance and procedures.
