import { useMemo, useState } from 'react'
import { codeLibrary } from '../data/reference'

type ReferenceCodeSearchTerm =
  | { kind: 'transaction'; code: string }
  | { kind: 'action'; code: string; transactionCode?: string }
  | { kind: 'either'; code: string }

function codesMatch(referenceCode: string, searchCode: string) {
  const normalize = (code: string) => code.replace(/^0+(?=\d)/, '')
  return normalize(referenceCode) === normalize(searchCode)
}

function matchesCodeTerm(entry: typeof codeLibrary.codes[number], term: ReferenceCodeSearchTerm) {
  if (term.kind === 'transaction') {
    return entry.codeType === 'transaction' && codesMatch(entry.code, term.code)
  }
  if (term.kind === 'action') {
    return entry.codeType === 'action'
      && codesMatch(entry.code, term.code)
      && (!term.transactionCode
        || (entry.transactionCode !== undefined && codesMatch(entry.transactionCode, term.transactionCode)))
  }
  return codesMatch(entry.code, term.code)
}

function describeCodeTerm(term: ReferenceCodeSearchTerm) {
  if (term.kind === 'transaction') return `TC ${term.code}`
  if (term.kind === 'action') {
    return term.transactionCode ? `TC ${term.transactionCode} / AC ${term.code}` : `AC ${term.code}`
  }
  return term.code
}

function parseCodeSearchTerms(query: string): ReferenceCodeSearchTerm[] | undefined {
  const terms: ReferenceCodeSearchTerm[] = []
  let remainder = query
    .replace(/\bTC\s*(\d{1,5})\s*AC\s*(\d{1,3})\b/gi, (_match, transactionCode: string, code: string) => {
      terms.push({ kind: 'action', code, transactionCode })
      return ' '
    })
    .replace(/\bTC\s*(\d{1,5})\b/gi, (_match, code: string) => {
      terms.push({ kind: 'transaction', code })
      return ' '
    })
    .replace(/\bAC\s*(\d{1,3})\b/gi, (_match, code: string) => {
      terms.push({ kind: 'action', code })
      return ' '
    })
    .replace(/\b\d{1,5}\b/g, (code) => {
      terms.push({ kind: 'either', code })
      return ' '
    })

  if (!terms.length || /[^\s,;|/]+/.test(remainder)) return undefined
  return terms
}

export function ReferencePage() {
  const [search, setSearch] = useState('')
  const transactionCodeCount = codeLibrary.codes.filter((entry) => entry.codeType === 'transaction').length
  const { filtered, missingCodes } = useMemo(() => {
    const query = search.trim().toLowerCase()
    const codeTerms = parseCodeSearchTerms(query)
    if (codeTerms) {
      const matches: typeof codeLibrary.codes = []
      const missing: string[] = []
      for (const term of codeTerms) {
        const termMatches = codeLibrary.codes.filter((entry) => matchesCodeTerm(entry, term))
        if (termMatches.length === 0) missing.push(describeCodeTerm(term))
        matches.push(...termMatches)
      }
      const uniqueMatches = [...new Map(matches.map((entry) => [
        `${entry.codeType}-${entry.transactionCode ?? ''}-${entry.code}`,
        entry,
      ])).values()]
      return { filtered: uniqueMatches, missingCodes: missing }
    }

    return {
      filtered: codeLibrary.codes.filter((entry) =>
        !query
        || (entry.codeType === 'action'
          ? `tc ${entry.transactionCode} ac ${entry.code}`
          : `tc ${entry.code}`).includes(query)
        || entry.code.toLowerCase().includes(query)
        || entry.title.toLowerCase().includes(query)
        || entry.category?.toLowerCase().includes(query)
        || entry.details.toLowerCase().includes(query)
        || entry.tags.some((tag) => tag.toLowerCase().includes(query))
      ),
      missingCodes: [],
    }
  }, [search])

  return (
    <section className="reference-page">
      <div className="reference-heading">
        <div>
          <h1>Code Reference</h1>
          <p>Library version {codeLibrary.libraryVersion} - last updated {codeLibrary.lastUpdated}</p>
        </div>
        <label>
          Search
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Code, title, or category" />
        </label>
      </div>
      <p className="warning">
        Transaction-code coverage includes {transactionCodeCount} unique codes from the project-supplied January 2022 Document 6209 Section 8A copy; later revisions may differ. Action-code coverage is partial. Verify current IRS procedures.
      </p>
      {missingCodes.length > 0 && (
        <p className="empty" role="status">
          No exact local reference match for: {missingCodes.join(', ')}. Any matching entries are still shown below.
        </p>
      )}
      {codeLibrary.codes.length === 0 ? (
        <div className="empty-reference">
          <h2>Reference library pending verification</h2>
          <p>No IRS code meanings are included yet. Entries must be supplied or verified by the project owner before use.</p>
        </div>
      ) : (
        <div className="reference-list">
          {filtered.map((entry) => (
            <article key={`${entry.codeType}-${entry.transactionCode ?? ''}-${entry.code}`}>
              <code>{entry.codeType === 'action' ? `TC ${entry.transactionCode} / AC ${entry.code}` : `TC ${entry.code}`}</code>
              <h2>{entry.title}</h2>
              {entry.verificationStatus === 'owner-provided-unverified' && <span className="verification-badge">Owner-provided note - needs verification</span>}
              {entry.category && <span className="category">{entry.category}</span>}
              <p><strong>{!entry.explanationAvailable ? 'Meaning unavailable in source:' : entry.verificationStatus === 'owner-provided-unverified' ? 'Owner note:' : 'Explanation:'}</strong> {entry.summary}</p>
              <details>
                <summary>More details and source</summary>
                <p>{entry.details}</p>
                {entry.relatedCodes.length > 0 && <p><strong>Related codes:</strong> {entry.relatedCodes.join(', ')}</p>}
                {entry.sourceNote && <p className="source-note">{entry.sourceNote}</p>}
                {entry.sources.map((source) => (
                  <p key={`${source.title}-${source.section}`}>
                    <strong>Source:</strong>{' '}
                    {source.url
                      ? <a href={source.url} target="_blank" rel="noreferrer">{source.title}</a>
                      : source.title}
                    {source.section && ` - ${source.section}`}
                    {source.verifiedOn && ` (verified ${source.verifiedOn})`}
                    {source.transcribedOn && ` (transcribed ${source.transcribedOn})`}
                  </p>
                ))}
              </details>
            </article>
          ))}
          {filtered.length === 0 && <p className="empty">No reference entries match the search.</p>}
        </div>
      )}
    </section>
  )
}
