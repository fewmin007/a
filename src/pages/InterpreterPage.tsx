import { useMemo, useRef, useState } from 'react'
import { ArrowRight, Check, Clipboard, FileSearch, FileText, Image as ImageIcon, LoaderCircle, Trash2, Upload, X } from 'lucide-react'
import { extractImage, extractPdf, validateFile, type ExtractedSource, type ExtractionProgress } from '../lib/extraction'
import { parseSourceLines, segmentText } from '../lib/parser'
import type { CorrespondenceReference, ExtractionWarning, ParsedTransaction, TransactionExplanation } from '../types'

function getCorrespondenceExplanation(
  reference: CorrespondenceReference,
  item: ParsedTransaction,
): TransactionExplanation | undefined {
  if (reference.label === 'CP 53E' && item.transactionCode === '971' && item.actionCode === '804') {
    return item.actionExplanation
  }
  return undefined
}

type ResultFilter = 'all' | 'transaction' | 'action' | 'correspondence'

function CodeTooltip({
  label,
  explanation,
  sourceLine,
  tooltipId,
  kind = 'code',
}: {
  label: string
  explanation?: TransactionExplanation
  sourceLine: string
  tooltipId: string
  kind?: 'code' | 'correspondence'
}) {
  return (
    <span className="code-tooltip-wrap">
      <button className={`code-tooltip-trigger${kind === 'correspondence' ? ' correspondence-tooltip-trigger' : ''}`} type="button" aria-describedby={tooltipId}>
        {label}
      </button>
      <span className="code-tooltip" role="tooltip" id={tooltipId}>
        <strong>{explanation ? `${label}: ${explanation.title}` : kind === 'correspondence' ? `Notice/letter reference: ${label}` : `${label}: Explanation not available`}</strong>
        <p>{explanation?.summary ?? (kind === 'correspondence'
          ? 'This appears to be an IRS notice or letter reference. No verified explanation is available in the current reference library.'
          : `No verified explanation is available for ${label}.`)}</p>
        {explanation?.verificationStatus === 'owner-provided-unverified' && (
          <p className="unverified-note">{explanation.sourceNote}</p>
        )}
        <span className="tooltip-source-label">Source line</span>
        <pre className="tooltip-source-line">{sourceLine}</pre>
      </span>
    </span>
  )
}

export function InterpreterPage() {
  const [pastedText, setPastedText] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [inputExpanded, setInputExpanded] = useState(true)
  const [fileErrors, setFileErrors] = useState<string[]>([])
  const [rawText, setRawText] = useState('')
  const [workingText, setWorkingText] = useState('')
  const [editing, setEditing] = useState(false)
  const [warnings, setWarnings] = useState<ExtractionWarning[]>([])
  const [results, setResults] = useState<ParsedTransaction[]>([])
  const [sourceExpanded, setSourceExpanded] = useState(false)
  const [progress, setProgress] = useState<ExtractionProgress | null>(null)
  const [processing, setProcessing] = useState(false)
  const [search, setSearch] = useState('')
  const [resultFilter, setResultFilter] = useState<ResultFilter>('all')
  const abortRef = useRef<AbortController | null>(null)

  const filteredResults = useMemo(() => {
    const query = search.trim().toLowerCase()
    return results.filter((item) =>
      (resultFilter === 'all'
        || (resultFilter === 'transaction' && Boolean(item.transactionCode))
        || (resultFilter === 'action' && Boolean(item.actionCode))
        || (resultFilter === 'correspondence' && item.correspondenceReferences.length > 0))
      && (!query
        || item.originalLine.toLowerCase().includes(query)
        || item.transactionCode?.toLowerCase().includes(query)
        || item.actionCode?.toLowerCase().includes(query)
        || item.correspondenceReferences.some((reference) => reference.label.toLowerCase().includes(query))
        || item.explanation?.title.toLowerCase().includes(query)
        || item.explanation?.summary.toLowerCase().includes(query)
        || item.actionExplanation?.title.toLowerCase().includes(query)
        || item.actionExplanation?.summary.toLowerCase().includes(query))
    )
  }, [results, search, resultFilter])

  const resultCounts = useMemo(() => ({
    supported: results.filter((item) => item.status === 'supported').length,
    unsupported: results.filter((item) => item.status === 'unsupported').length,
    needsReview: results.filter((item) => item.status === 'needs-review').length,
    transaction: results.filter((item) => Boolean(item.transactionCode)).length,
    action: results.filter((item) => Boolean(item.actionCode)).length,
    correspondence: results.filter((item) => item.correspondenceReferences.length > 0).length,
  }), [results])

  const inputSummary = [
    pastedText.trim() ? 'Pasted text' : '',
    files.length ? `${files.length} ${files.length === 1 ? 'file' : 'files'}` : '',
  ].filter(Boolean).join(' + ')

  function addFiles(selected: FileList | File[]) {
    const next = Array.from(selected)
    const accepted: File[] = []
    const errors: string[] = []
    next.forEach((file) => {
      const fileErrors = validateFile(file)
      if (fileErrors.length) errors.push(...fileErrors)
      else accepted.push(file)
    })
    setFiles((current) => [...current, ...accepted])
    setFileErrors(errors)
  }

  async function process() {
    if (!pastedText.trim() && files.length === 0) {
      setFileErrors(['Add pasted text or at least one file before processing.'])
      return
    }
    setProcessing(true)
    setFileErrors([])
    setWarnings([])
    setResults([])
    setResultFilter('all')
    setRawText('')
    setWorkingText('')
    setEditing(false)
    setSourceExpanded(false)
    abortRef.current = new AbortController()
    const sources: ExtractedSource[] = []
    if (pastedText.trim()) sources.push({ name: 'Pasted text', text: pastedText, warnings: [] })

    try {
      for (const file of files) {
        if (file.type === 'application/pdf') {
          sources.push(await extractPdf(file, {
            signal: abortRef.current.signal,
            allowPdfOcr: true,
            onProgress: setProgress,
          }))
        } else {
          sources.push(await extractImage(file, {
            signal: abortRef.current.signal,
            onProgress: setProgress,
          }))
        }
      }
      const combined = sources.map((source) => {
        const prefix = sources.length > 1 || source.name !== 'Pasted text'
          ? `[Source: ${source.name}]`
          : ''
        return [prefix, source.text].filter(Boolean).join('\n')
      }).join('\n')
      setRawText(combined)
      setWorkingText(combined)
      setWarnings(sources.flatMap((source) => source.warnings))
      setSourceExpanded(true)
      setInputExpanded(false)
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        setFileErrors(['Processing was cancelled.'])
      } else {
        setFileErrors([error instanceof Error
          ? error.message
          : 'Could not process the selected input. Reload the page and try again, or use another format.'])
      }
    } finally {
      setProcessing(false)
      setProgress(null)
    }
  }

  function interpret() {
    const sourceLines = segmentText(workingText)
    setResults(parseSourceLines(sourceLines))
    setResultFilter('all')
    setSourceExpanded(false)
  }

  function clearAll() {
    if ((rawText || pastedText || files.length > 0) && !window.confirm('Clear all pasted text, files, and results?')) return
    abortRef.current?.abort()
    setPastedText('')
    setFiles([])
    setFileErrors([])
    setRawText('')
    setWorkingText('')
    setEditing(false)
    setInputExpanded(true)
    setSourceExpanded(false)
    setWarnings([])
    setResults([])
    setResultFilter('all')
    setSearch('')
  }

  async function copyText(text: string) {
    await navigator.clipboard.writeText(text)
  }

  function copyResults() {
    const text = results.map((item) => {
      const codeLines = [
        item.transactionCode ? `TC ${item.transactionCode}` : 'TC: Needs review',
        ...(item.actionCode ? [`AC ${item.actionCode}`] : []),
        ...item.correspondenceReferences.map((reference) => reference.label),
      ]
      const explanations = [
        ...(item.explanation ? [`TC ${item.transactionCode}: ${item.explanation.title}\n${item.explanation.summary}`] : []),
        ...(item.actionExplanation ? [`AC ${item.actionCode}: ${item.actionExplanation.title}\n${item.actionExplanation.summary}`] : []),
        ...item.correspondenceReferences.map((reference) => {
          const explanation = getCorrespondenceExplanation(reference, item)
          return explanation
            ? `${reference.label}: ${explanation.title}\n${explanation.summary}`
            : `${reference.label}: No verified explanation is available in the current reference library.`
        }),
        ...item.warnings,
      ]
      return [
        `${item.sourceName}${item.pageNumber ? `, page ${item.pageNumber}${item.pageCount ? ` of ${item.pageCount}` : ''}` : ''}`,
        item.originalLine,
        ...codeLines,
        ...explanations,
      ].join('\n')
    }).join('\n\n')
    void copyText(text)
  }

  return (
    <div className="workspace">
      <div className="workspace-heading">
        <div>
          <p className="eyebrow">IDRS TRANSACTION REFERENCE</p>
          <h1>Review an account screen</h1>
          <p className="workspace-intro">Add source material, check the extracted text, then review matched codes in order.</p>
        </div>
        <span className="privacy-chip"><span aria-hidden="true" /> Local processing</span>
      </div>

      <ol className="workflow-steps" aria-label="Review workflow">
        <li className={rawText ? 'complete' : 'current'}>
          <span className="workflow-number">{rawText ? <Check aria-hidden="true" /> : '1'}</span>
          <span><strong>Add source</strong><small>Paste text or choose files</small></span>
        </li>
        <li className={results.length ? 'complete' : rawText ? 'current' : ''}>
          <span className="workflow-number">{results.length ? <Check aria-hidden="true" /> : '2'}</span>
          <span><strong>Review text</strong><small>Correct extraction if needed</small></span>
        </li>
        <li className={results.length ? 'complete' : rawText ? 'current' : ''}>
          <span className="workflow-number">{results.length ? <Check aria-hidden="true" /> : '3'}</span>
          <span><strong>Interpret</strong><small>Compare codes and source lines</small></span>
        </li>
      </ol>

      <section className="input-panel" aria-labelledby="input-heading">
        {inputExpanded ? (
          <>
            <div className="section-heading">
              <span className="step-marker">01</span>
              <div>
                <h2 id="input-heading">Add account-screen content</h2>
                <p>Use pasted text, one or more files, or both.</p>
              </div>
              <span className="privacy-note"><strong>Local processing</strong> · files and text are not uploaded or saved by this app</span>
            </div>
            <div className="input-options">
              <div className="paste-input">
                <label htmlFor="pasted-text">Paste screen text</label>
                <textarea
                  id="pasted-text"
                  value={pastedText}
                  onChange={(event) => setPastedText(event.target.value)}
                  placeholder="Paste screen text here..."
                  disabled={processing}
                  rows={4}
                />
              </div>

              <div
                className="dropzone"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault()
                  if (!processing) addFiles(event.dataTransfer.files)
                }}
              >
                <Upload aria-hidden="true" />
                <label htmlFor="file-input">
                  <strong>Choose files</strong> or drag and drop
                </label>
                <span>PDF, PNG, JPG, JPEG, or WebP · up to 25 MB each</span>
                <input
                  id="file-input"
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,image/*,application/pdf"
                  multiple
                  onChange={(event) => event.target.files && addFiles(event.target.files)}
                  disabled={processing}
                />
              </div>
            </div>
            <p className="processing-order">If you provide both, pasted text is processed first, followed by files in the order selected.</p>

            {files.length > 0 && (
              <ul className="file-list" aria-label="Selected files">
                {files.map((file, index) => (
                  <li key={`${file.name}-${file.size}-${index}`}>
                    {file.type === 'application/pdf' ? <FileText aria-hidden="true" /> : <ImageIcon aria-hidden="true" />}
                    <span><strong>{file.name}</strong><small>{(file.size / 1024 / 1024).toFixed(2)} MB</small></span>
                    <button type="button" aria-label={`Remove ${file.name}`} onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}>
                      <X aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {fileErrors.map((error) => <p className="error" role="alert" key={error}>{error}</p>)}

            {processing && progress && (
              <div className="progress" role="status">
                <LoaderCircle className="spin" aria-hidden="true" />
                <span>{progress.label} ({progress.completed}/{progress.total})</span>
              </div>
            )}

            <div className="actions">
              <button className="primary" type="button" onClick={process} disabled={processing}>
                <FileSearch aria-hidden="true" />
                {processing ? 'Processing...' : 'Process'}
              </button>
              {processing && <button type="button" onClick={() => abortRef.current?.abort()}>Cancel</button>}
              <button type="button" onClick={clearAll}><Trash2 aria-hidden="true" /> Clear all</button>
            </div>
          </>
        ) : (
          <div className="section-heading compact-input-heading">
            <span className="step-marker">01</span>
            <div className="compact-input-copy">
              <h2 id="input-heading">Input ready</h2>
              <p>{inputSummary}</p>
            </div>
            <div className="panel-actions">
              <button type="button" onClick={() => setInputExpanded(true)}>Change input</button>
              <button type="button" onClick={clearAll} aria-label="Clear all" title="Clear all">
                <Trash2 aria-hidden="true" />
                <span className="clear-all-label">Clear all</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {(rawText || warnings.length > 0) && (
        <section className="review-workspace">
          <section className={`raw-panel${sourceExpanded ? ' expanded' : ''}`} aria-labelledby="raw-heading">
            <div className="panel-heading">
              <div className="panel-title">
                <span className="step-marker">02</span>
                <div>
                  <h2 id="raw-heading">Review extracted text</h2>
                  <p>{workingText === rawText ? 'Check the source before interpreting.' : 'Working copy edited · original extraction is preserved below.'}</p>
                </div>
              </div>
              <div className="panel-actions">
                <button type="button" onClick={() => setSourceExpanded((value) => !value)} aria-expanded={sourceExpanded}>
                  {sourceExpanded ? 'Collapse' : 'Expand'}
                </button>
                <button type="button" onClick={() => void copyText(workingText)}><Clipboard aria-hidden="true" /> Copy text</button>
              </div>
            </div>
            {warnings.map((warning, index) => (
              <p className="warning" key={`${warning.sourceName}-${index}`}>{warning.sourceName}: {warning.message}</p>
            ))}
            {sourceExpanded && (
              <>
                <div className="working-text-heading">
                  <strong>{editing ? 'Editable working copy' : 'Working text'}</strong>
                  <div className="panel-actions">
                    <button type="button" onClick={() => {
                      setEditing((value) => !value)
                      setSourceExpanded(true)
                    }}>{editing ? 'Done editing' : 'Edit text'}</button>
                  </div>
                </div>
                {editing ? (
                  <textarea
                    className="raw-editor"
                    value={workingText}
                    onChange={(event) => {
                      setWorkingText(event.target.value)
                      setResults([])
                    }}
                    aria-label="Working copy of extracted text"
                  />
                ) : (
                  <pre className="raw-preview" tabIndex={0}>{workingText || 'No text extracted.'}</pre>
                )}
                <details className="original-extraction">
                  <summary>View original extraction</summary>
                  <pre>{rawText || 'No text extracted.'}</pre>
                </details>
                <div className="interpret-cta">
                  <div>
                    <strong>Next step: identify transaction codes</strong>
                    <p>Match this reviewed text with explanations in the local reference library.</p>
                  </div>
                  <button className="primary" type="button" onClick={interpret} disabled={!workingText}>
                    <FileSearch aria-hidden="true" />
                    Interpret reviewed text
                    <ArrowRight aria-hidden="true" />
                  </button>
                </div>
              </>
            )}
          </section>

          <section className="results-panel" aria-labelledby="results-heading">
            <div className="panel-heading">
              <div className="panel-title">
                <span className="step-marker">03</span>
                <div>
                  <h2 id="results-heading">Interpretation</h2>
                  <p>Results stay in source order. Hover over or focus a code for its explanation.</p>
                </div>
              </div>
              {results.length > 0 && <button type="button" onClick={copyResults}><Clipboard aria-hidden="true" /> Copy results</button>}
            </div>
            {results.length > 0 && (
              <div className="result-summary" aria-label="Interpretation summary">
                <strong>{results.length} {results.length === 1 ? 'line' : 'lines'} reviewed</strong>
                <span className="summary-supported">{resultCounts.supported} supported</span>
                <span className="summary-review">{resultCounts.needsReview} needs review</span>
                <span className="summary-unsupported">{resultCounts.unsupported} not yet supported</span>
              </div>
            )}
            {results.length > 0 && (
              <div className="result-controls">
                <div className="result-filters" role="group" aria-label="Filter results by type">
                  {([
                    ['all', 'All', results.length],
                    ['transaction', 'Transaction codes', resultCounts.transaction],
                    ['action', 'Action codes', resultCounts.action],
                    ['correspondence', 'Notices & letters', resultCounts.correspondence],
                  ] as const).map(([value, label, count]) => (
                    <button
                      type="button"
                      key={value}
                      className={resultFilter === value ? 'active' : ''}
                      aria-pressed={resultFilter === value}
                      onClick={() => setResultFilter(value)}
                      disabled={count === 0}
                    >
                      {label}<span>{count}</span>
                    </button>
                  ))}
                </div>
                <label className="search-label">
                  Search results
                  <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Code or source text" />
                </label>
              </div>
            )}
            {results.length === 0 ? (
              <div className="empty-state">
                <FileSearch aria-hidden="true" />
                <p><strong>Ready for step 3</strong><br />Review the text above, then select “Interpret reviewed text.”</p>
              </div>
            ) : filteredResults.length === 0 ? (
              <p className="empty">No results match the selected type and search.</p>
            ) : (
              <div className="result-list">
                {filteredResults.map((item) => (
                  <article className={`result-code-row ${item.status}`} key={item.id}>
                    <span className="status-badge">{item.status === 'supported' ? 'Supported' : item.status === 'unsupported' ? 'Not yet supported' : 'Needs review'}</span>
                    <div className="result-codes">
                      {item.transactionCode ? (
                        <CodeTooltip
                          label={`TC ${item.transactionCode}`}
                          explanation={item.explanation}
                          sourceLine={item.originalLine}
                          tooltipId={`${item.id}-tc-tooltip`}
                        />
                      ) : (
                        <span className="unidentified-code">No confidently identified code</span>
                      )}
                      {item.actionCode && (
                        <CodeTooltip
                          label={`AC ${item.actionCode}`}
                          explanation={item.actionExplanation}
                          sourceLine={item.originalLine}
                          tooltipId={`${item.id}-ac-tooltip`}
                        />
                      )}
                      {item.correspondenceReferences.map((reference, referenceIndex) => (
                        <CodeTooltip
                          key={`${item.id}-correspondence-${referenceIndex}`}
                          label={reference.label}
                          explanation={getCorrespondenceExplanation(reference, item)}
                          kind="correspondence"
                          sourceLine={item.originalLine}
                          tooltipId={`${item.id}-correspondence-${referenceIndex}-tooltip`}
                        />
                      ))}
                    </div>
                    <pre className="result-source-line" aria-label="Original transaction source line">{item.originalLine}</pre>
                    <div className="result-provenance">
                      <small>{item.sourceName}</small>
                      {item.pageNumber && (
                        <span className="page-badge">
                          Page {item.pageNumber}{item.pageCount ? ` of ${item.pageCount}` : ''}
                        </span>
                      )}
                    </div>
                    {item.warnings.length > 0 && (
                      <p className="result-warning">{item.warnings.join(' ')}</p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </section>
      )}
    </div>
  )
}
