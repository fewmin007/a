# IRS Transaction Code Explainer --- Agent Development Guide

> **Purpose:** This file is the product specification and implementation
> contract for an AI coding agent (GitHub Copilot, Copilot agent mode,
> or another repository-aware coding agent). Read it before changing
> code. Implement the application end to end, not just a mock-up.

## 1. Product goal

Build a lightweight, browser-based application that helps IRS Customer
Service Representatives (CSRs) understand IRS account-screen transaction
information. A user provides an IRS screen as pasted text, one or more
images, or a PDF. The application extracts or accepts the text,
preserves the original content and sequence, identifies supported
transaction codes using a locally maintained reference library, and
presents concise, plain-language explanations alongside the original
screen data.

The application is an **explanatory reference aid only**. It must not
claim to make official IRS determinations, give taxpayer-specific
advice, or replace official IRS procedures and source material.

### Primary user experience

1.  The user opens the deployed website in a supported browser; no local
    installation or administrator permissions are required.
2.  The user can:
    -   paste text directly;
    -   select or drag and drop one or more image files; or
    -   select or drag and drop one or more PDF files.
3.  The user reviews the selected files and clicks **Process**.
4.  The app extracts text locally in the browser. For PDFs, it first
    attempts native text extraction; if the PDF is scanned or has
    insufficient extractable text, it can use browser-based OCR on
    rendered pages.
5.  The app displays the extracted raw text in a clearly labelled area,
    preserving line order and formatting as closely as practical.
6.  The app parses transaction-like lines and displays a corresponding
    explanation for each recognized supported code, in the same order as
    the source.
7.  The user can compare an explanation with its source line. Selecting
    a result should highlight or scroll to the corresponding raw-text
    line where feasible.
8.  Unknown or ambiguous codes are clearly marked as **Not yet
    supported** or **Needs review**. The app must never guess an
    explanation.
9.  The user can correct extracted text before running interpretation,
    clear all content, and copy raw text or results.
10. A separate **Code Reference** page lists the codes currently
    included in the local reference library.

## 2. Non-negotiable requirements

### Privacy and local processing

-   All document reading, text extraction, OCR, parsing, and
    interpretation must happen in the user's browser.
-   Do not upload files, extracted text, transaction details, or OCR
    output to Cloudflare, a server, a telemetry service, an AI model, or
    any third party.
-   Cloudflare Pages is for serving static application assets only.
-   Do not add backend APIs, Cloudflare Workers, D1, R2, remote
    databases, authentication services, analytics, session replay,
    advertising, or external AI integrations.
-   Do not persist uploaded documents or extracted taxpayer information
    by default. Keep working data in memory and clear it when the user
    selects **Clear all** or leaves/resets the session.
-   Do not use localStorage or IndexedDB for taxpayer content. If a
    future feature proposes persistence, it requires a separate explicit
    privacy review and must be opt-in; it is out of scope for the
    initial release.
-   Do not log file contents, OCR text, transaction values, or personal
    information to the console.
-   Avoid third-party CDN runtime dependencies. Bundle application code
    and required libraries locally. OCR language data must be available
    as locally served static assets, not fetched from an unrelated
    third-party host at runtime.
-   Make the privacy behaviour visible in the UI: state that processing
    occurs locally in the browser and that files are not uploaded or
    saved by the application. Do not make claims that cannot be
    verified.

### Accuracy and interpretation

-   The local code reference library is the sole source of code
    meanings.
-   Never invent, infer, or hallucinate an IRS code meaning.
-   For an unrecognized code, show **Explanation not available --- this
    code is not in the current reference library**.
-   For ambiguous extraction or parsing, show **Needs review** and
    preserve the original text.
-   Keep the original code and source line visible next to the
    explanation.
-   Do not silently normalize, rewrite, omit, reorder, or merge source
    text.
-   Keep source text separate from parsed/normalized data. The raw text
    is the evidence; parsed data is a derived view.
-   Do not treat illustrative sample codes or placeholder records as
    genuine IRS definitions. Only add real code meanings when the
    project owner supplies or verifies the authoritative description.
-   Include a short disclaimer that explanations are reference
    assistance and users must verify against current official IRS
    guidance and procedures.

### Performance and reliability

-   Keep the application small and avoid unnecessary dependencies.
-   Do not load OCR assets or start OCR workers until OCR is required.
-   Prefer PDF native text extraction before OCR.
-   Process OCR pages sequentially or in small configurable batches to
    limit memory use.
-   Terminate OCR workers and release temporary canvases, object URLs,
    and image resources when finished or cancelled.
-   Show progress, allow cancellation where practical, and handle
    unsupported files, corrupt PDFs, empty extraction, OCR failures, and
    oversized input gracefully.
-   Avoid rendering thousands of DOM nodes at once. Consider list
    virtualization only if real usage demonstrates a need.
-   Never block the main UI thread with heavy OCR or parsing work; use
    Web Workers where supported and practical.

## 3. Technology stack

Use this stack unless a concrete compatibility or maintenance issue
requires a documented alternative:

  -----------------------------------------------------------------------
  Area                                Preferred technology
  ----------------------------------- -----------------------------------
  UI                                  React

  Language                            TypeScript, strict mode

  Build tooling                       Vite

  Styling                             Tailwind CSS

  PDF text extraction/rendering       PDF.js (`pdfjs-dist`)

  Browser OCR                         Tesseract.js

  Background processing               Web Workers

  Drag-and-drop                       Native browser file input and
                                      drag/drop first; `react-dropzone`
                                      only if it materially simplifies
                                      accessible behaviour

  Icons                               Lucide (`lucide-react`)

  Runtime data validation             Zod

  Code reference data                 Static JSON files bundled/served
                                      with the app

  Unit/component tests                Vitest and React Testing Library

  Browser/end-to-end tests            Playwright

  Hosting                             Cloudflare Pages (static
                                      deployment)

  Source control                      GitHub
  -----------------------------------------------------------------------

### Stack constraints

-   Do not introduce Next.js, a server runtime, a database, or a
    backend.
-   Do not require a paid package, API key, subscription, or hosted AI
    model.
-   Prefer native browser APIs over extra dependencies when the result
    is accessible and maintainable.
-   Pin and audit dependency versions. Keep the dependency list lean.
-   Configure PDF.js worker and Tesseract worker/core/language assets so
    they are served from the same deployed application origin. Do not
    rely on a third-party CDN at runtime.
-   Verify the licenses and redistribution requirements of all
    dependencies and OCR language data before bundling them.
-   The production build must be deployable as static files to
    Cloudflare Pages.

## 4. Functional requirements

### 4.1 Input and file handling

Support: - pasted plain text; - multiple PNG, JPG/JPEG, and other image
formats only where browser support and the selected OCR library are
verified; - one or more PDFs, including multi-page PDFs.

Requirements: - Provide a labelled text area for pasted text. - Provide
a file picker and drag-and-drop zone. - Show selected file names, types,
and sizes, with an option to remove individual files. - Validate file
type and size before processing. Set conservative, documented limits and
make them configurable. - Preserve the user-selected file order. For
multi-file input, preserve each file's page order. - Do not
automatically upload or persist files. - Provide clear error messages
and avoid silently skipping failed files. - If both pasted text and
files are supplied, define and communicate the processing order; do not
silently discard either source.

### 4.2 PDF and image extraction

PDF handling: 1. Attempt text extraction using PDF.js. 2. Determine
whether the extracted text is meaningfully populated. Do not rely only
on a non-zero character count; use a simple, documented heuristic and
let the user choose OCR when extraction appears incomplete. 3. If
scanned or text extraction is insufficient, render pages to a canvas and
perform OCR with Tesseract.js. 4. Process pages in order and label
output with file name and page number. 5. Release page canvases and
temporary resources after each page.

Image handling: - Run OCR locally in the browser. - Preserve file order
and provide a source label for each image. - Do not claim pixel-perfect
layout reconstruction. Preserve line breaks and reading order as
accurately as the OCR output permits. - If the source is low quality or
uncertain, warn the user and allow text correction.

OCR: - Initially support English unless the project owner explicitly
requires other languages. - Load OCR resources lazily. - Show progress
such as file/page progress, not fabricated precision. - Support
cancellation and clean worker shutdown. - Avoid retaining
full-resolution intermediate images longer than necessary.

### 4.3 Raw text review

-   Display extracted or pasted text in a readable, selectable, copyable
    raw-text panel.
-   Preserve the raw extraction result as received, including line
    breaks and sequence.
-   Do not replace the raw text with parsed or formatted text.
-   Allow the user to edit a working copy before interpretation.
-   Clearly distinguish original extraction from user-edited working
    text.
-   Include copy and clear controls.
-   If extraction has warnings, show them next to the relevant
    file/page.

### 4.4 Transaction parsing and explanation

Build a deterministic parser that: - processes source lines in their
original order; - identifies transaction-like records using
configurable, documented patterns; - extracts only fields supported by
the supplied sample format and verified rules; - preserves the exact
source line for every parsed record; - identifies transaction code,
dates, amounts, and other fields only when the pattern is sufficiently
reliable; - marks uncertain records as **Needs review** rather than
forcing a parse; - supports multiple occurrences of the same code; -
supports relationships such as same posting date or a possible reversal
only when the relevant rule is explicitly defined and verified.

Do not assume all IRS screens share one layout. Make parsing rules
modular and specific to known screen formats. The two sample screen
images supplied by the project owner must be inspected before finalizing
parsing patterns. Do not invent screen columns, code positions, date
formats, or transaction semantics.

For each parsed line, show: - original source line; - recognized
transaction code, if confidently identified; - short title; -
plain-language summary; - category, if defined; - related-code
information, if defined; - status: supported, unsupported, or needs
review.

### 4.5 Visual presentation

-   Keep raw source text and interpreted output visually distinct.
-   Maintain source order in the results.
-   Use restrained, consistent colour categories defined by the local
    data, not arbitrary colours inferred from code names.
-   Highlight matching posting dates only when the date field is
    confidently parsed.
-   Group or link related transactions only when an explicit rule
    supports the relationship.
-   Make source-to-explanation navigation work in both directions where
    practical.
-   Provide expandable details so the main view remains compact.
-   Use accessible colour contrast; never communicate status by colour
    alone.
-   Support keyboard navigation, visible focus, semantic headings, and
    screen-reader labels.
-   Ensure responsive layouts for typical desktop CSR screens and
    smaller screens.

### 4.6 Code Reference page

Create a dedicated page that: - lists all code entries in the local
reference library; - supports searching/filtering by code, title, or
category; - shows the short and detailed explanation; - shows related
codes only when defined; - clearly identifies the reference library
version or last-updated metadata; - does not imply that the local list
is complete or authoritative unless the project owner supplies that
assurance.

### 4.7 Controls

Include: - Process / Interpret; - Cancel processing where feasible; -
Clear all; - remove individual files; - copy raw text; - copy
interpreted results; - edit extracted text; - search/filter results; -
navigation to Code Reference.

Confirm destructive clearing if there is a realistic risk of accidental
loss, but do not make the workflow cumbersome.

## 5. Code reference data model

Use a versioned static JSON file, validated with Zod. Suggested shape:

``` json
{
  "schemaVersion": 1,
  "libraryVersion": "0.1.0",
  "lastUpdated": "YYYY-MM-DD",
  "codes": [
    {
      "code": "PLACEHOLDER",
      "title": "Placeholder — replace with verified definition",
      "summary": "Illustrative placeholder only; not an IRS code explanation.",
      "details": "Replace this record with a project-owner-verified description before production use.",
      "category": "unverified",
      "relatedCodes": [],
      "tags": [],
      "displayColor": "neutral",
      "sourceNote": "Not verified; do not present as an actual IRS definition."
    }
  ]
}
```

Rules: - Do not populate fake IRS definitions. - The initial 5--7
entries must be supplied or verified by the project owner. - Keep
display metadata separate from parsing logic. - Support aliases or
alternate code representations only when verified. - Validate duplicate
codes, missing required fields, invalid categories, and malformed
records at startup or in tests. - Unknown codes must remain visible in
results.

## 6. Parsing and matching design

Implement separate stages:

1.  **Input acquisition:** collect pasted text and extracted file text.
2.  **Source segmentation:** retain file/page/line provenance.
3.  **Line parsing:** parse known screen layouts with explicit patterns.
4.  **Code matching:** exact match against the validated local reference
    library.
5.  **Relationship analysis:** apply only documented rules, such as
    confidently matching posting dates.
6.  **Presentation model:** create display records without mutating raw
    text.

Recommended TypeScript concepts:

``` ts
type SupportStatus = "supported" | "unsupported" | "needs-review";

interface SourceLine {
  id: string;
  text: string;
  sourceName: string;
  pageNumber?: number;
  lineNumber: number;
}

interface ParsedTransaction {
  id: string;
  sourceLineId: string;
  originalLine: string;
  transactionCode?: string;
  postedDate?: string;
  amount?: string;
  status: SupportStatus;
  warnings: string[];
}

interface TransactionExplanation {
  code: string;
  title: string;
  summary: string;
  details: string;
  category?: string;
  relatedCodes: string[];
}
```

These are starting interfaces, not permission to infer fields that the
sample screen does not support. Adapt them after inspecting the supplied
sample images.

## 7. Security and privacy checklist

Before release, verify:

-   [ ] No file contents or extracted text are sent over the network.
-   [ ] No external AI or OCR API is called.
-   [ ] No analytics, tracking, or session-replay scripts are present.
-   [ ] No taxpayer content is written to localStorage, IndexedDB,
    cookies, or application logs.
-   [ ] OCR and PDF assets are served locally from the deployed
    application.
-   [ ] Clear all releases references to file data, text, canvases,
    workers, and object URLs.
-   [ ] Error messages do not expose sensitive content.
-   [ ] Dependencies are reviewed and kept current.
-   [ ] A network inspection confirms that processing does not transmit
    document contents.
-   [ ] The privacy notice accurately describes actual behaviour.

Do not claim that a browser application is "completely offline" merely
because processing is local. The initial site and static OCR assets
still need to be loaded. If offline-after-first-load support is later
required, treat it as a separately tested feature and carefully consider
caching and shared-device privacy.

## 8. Testing and acceptance criteria

Create automated tests for parsing, code matching, data validation, and
UI behaviour. Add realistic test fixtures that contain synthetic data
only. Never commit real taxpayer data or unredacted IRS records.

### Minimum acceptance criteria

1.  The app builds and runs locally using documented commands.
2.  The production build deploys to Cloudflare Pages as a static site.
3.  Pasted text can be processed without a file.
4.  Multiple image files can be selected and OCR-processed locally in
    order.
5.  A text-based PDF is extracted using PDF.js.
6.  A scanned PDF can be OCR-processed locally, page by page.
7.  Extracted text is displayed in a raw-text panel without parser
    modifications.
8.  The user can edit extracted text and then interpret the edited copy.
9.  Supported codes display only their verified local-library
    explanation.
10. Unknown codes are visibly marked unsupported and are not guessed.
11. Source line order and source references are preserved.
12. Related-date highlighting appears only for confidently parsed dates.
13. OCR failures and ambiguous parsing are clearly reported.
14. Clear all removes current working content from the UI and releases
    temporary resources.
15. No document content is transmitted to any server.
16. The app remains responsive during OCR and handles
    cancellation/failure safely.
17. The Code Reference page lists and searches the local library.
18. Keyboard access and reasonable contrast are verified.
19. Tests cover normal, malformed, empty, and ambiguous input.
20. No real taxpayer information is included in source control,
    fixtures, screenshots, or test output.

## 9. Deployment requirements

-   Configure Vite for a static build.
-   Add Cloudflare Pages deployment instructions.
-   Ensure correct SPA fallback/routing configuration if client-side
    routes are used.
-   Ensure PDF.js worker and Tesseract assets resolve correctly after
    deployment under the actual Pages base path.
-   Do not add server-side functions.
-   Document the exact build command and output directory.
-   Test the deployed build, not only the local development server.
-   Keep all required runtime assets in the repository/build output,
    subject to their licenses and reasonable size.

## 10. Development workflow for the coding agent

Follow this sequence. Do not skip directly to a polished UI before
validating extraction and parsing.

### Phase 1 --- Inspect and plan

1.  Inspect the repository and any supplied sample IRS screen
    images/PDFs.
2.  Identify the actual screen layout, columns, line structure, code
    placement, and date formats from those samples.
3.  Write down uncertainties; do not guess.
4.  Propose a short implementation plan and note any assumptions.
5.  If sample images are not yet present, build the modular foundation
    but leave screen-specific parsing rules clearly marked as pending.

### Phase 2 --- Foundation

1.  Set up React, TypeScript, Vite, and Tailwind.
2.  Configure linting, formatting, and tests.
3.  Create the application shell, accessible navigation, upload area,
    raw-text panel, results panel, and Code Reference page.
4.  Add a synthetic placeholder library with clear warnings that entries
    are not actual IRS definitions.

### Phase 3 --- Extraction

1.  Implement pasted text.
2.  Implement PDF.js native text extraction.
3.  Implement image OCR with Tesseract.js.
4.  Implement scanned-PDF OCR fallback.
5.  Add progress, cancellation, errors, and resource cleanup.
6.  Verify all processing stays in the browser.

### Phase 4 --- Parsing and interpretation

1.  Implement source-line preservation.
2.  Build parsers for the supplied sample screen format(s).
3.  Add deterministic exact code matching.
4.  Add unsupported and needs-review states.
5.  Add verified relationship/date highlighting rules.
6.  Keep parsing and reference data independent of UI components.

### Phase 5 --- Quality and deployment

1.  Add automated unit, component, and end-to-end tests.
2.  Test with synthetic fixtures modelled on the supplied screen
    layouts.
3.  Measure bundle size and OCR memory behaviour.
4.  Verify privacy through browser network inspection.
5.  Build and deploy to Cloudflare Pages.
6.  Test the deployed site and document maintenance instructions.

## 11. Expected repository documentation

Create and maintain: - `README.md` --- setup, development, testing,
build, deployment, privacy, and usage. - `AGENTS.md` --- this agent
instruction file. - `.github/copilot-instructions.md` --- a concise
pointer to `AGENTS.md` and the non-negotiable rules, if GitHub Copilot
is used. - `docs/ARCHITECTURE.md` --- modules, data flow, worker
lifecycle, and privacy boundaries. - `docs/ADDING-TRANSACTION-CODES.md`
--- how to add a verified code and tests. - `docs/TESTING.md` --- test
strategy and commands.

## 12. Agent operating rules

-   Work incrementally and keep the project runnable after each phase.
-   Before adding a dependency, explain why native browser functionality
    or an existing dependency is insufficient.
-   Do not add paid services, external APIs, AI calls, backend services,
    or remote databases.
-   Do not invent IRS code meanings or transaction semantics.
-   Do not hardcode assumptions about screen layout until sample screens
    have been inspected.
-   Use synthetic test data and redact any accidental sensitive content
    immediately; do not commit it.
-   Add tests for every parser rule and every code-library entry.
-   Keep TypeScript strict and avoid `any` unless justified and
    documented.
-   Handle errors explicitly; never silently discard user input.
-   Update documentation when behaviour, commands, or architecture
    changes.
-   At the end of each phase, report files changed, tests run, results,
    known limitations, and next steps.
-   If a requirement conflicts with privacy or static-only hosting, stop
    and explain the conflict rather than quietly weakening the
    requirement.

## 13. Definition of done

The project is complete when the acceptance criteria in Section 8 pass,
the application is deployed as a static Cloudflare Pages site, the
README and maintenance documentation are accurate, the supplied sample
screen layouts are handled by tested parsing rules, and the initial code
explanations have been supplied or verified by the project owner.

**Do not represent the application as production-ready for actual IRS
work until its code definitions, parsing behaviour, privacy controls,
and operational use have been reviewed and approved by the appropriate
project owner and agency processes.**
