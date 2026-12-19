# Architecture

The application is a static React/Vite site.

- `src/pages/InterpreterPage.tsx`: input acquisition and UI state.
- `src/lib/extraction.ts`: local PDF.js and Tesseract.js extraction.
- `src/lib/parser.ts`: source segmentation, transaction-row parsing, and separate TC/AC matching.
- `src/data/reference.ts`: Zod validation for the static code library.
- `src/data/reference.json`: sole source of verified code meanings.

Pasted text is combined after selected files in this order: pasted text first, then files in selected order. PDF pages and image OCR results retain file/page labels. PDF native text is attempted first; insufficient native text can be followed by OCR only when enabled by processing.

The parser recognizes the observed transaction-table row shape only when a three- or four-digit T/C is followed by an eight-digit posted date, a decimal amount, and a cycle value. It can separately match the action code associated with TC 971, including `971-CD>804` and explicit `TC 971 AC 804` text. It preserves those fields as displayed and does not infer a code meaning. Malformed rows are marked for review.

OCR workers are created lazily and terminated after an image or PDF OCR job. PDF canvases are resized to zero after use. Working text and files remain in React memory only. Clear all aborts processing and removes UI state.

Reference entries distinguish transaction and action code namespaces. Each verified entry cites the public IRS source and section. An unsupported code stays visible and has no inferred explanation.
