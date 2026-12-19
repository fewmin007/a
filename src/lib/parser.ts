import { codeLibrary } from '../data/reference'
import type { ParsedTransaction, SourceLine, TransactionExplanation } from '../types'

const codePatterns = [/\b\d{3,5}\b/g]
const transactionRowPattern = /^\s*(?<code>\d{3,4})\s+(?<postedDate>\d{8})\s+(?<amount>(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}-?)\s+(?<cycle>\d{6,8})(?:\s+[A-Z])?(?:\s+.*)?$/
const incompleteTransactionRowPattern = /^\s*(?<code>\d{3,4})\s+(?<postedDate>\d{8})\b/
const explicitTransactionCodePattern = /\b(?:TC|T\/C)\s*[-:]?\s*(\d{3,4})\b/gi
const actionLabelPattern = /\b(?:AC\s*[:>#]?\s*|ACTION\s+CODE\s*[:>#]?\s*)(\d{3})\b/gi
const actionFieldPattern = /\b(\d{3,4})\s*-\s*CD\s*>\s*(\d{3})\b/gi
const correspondenceIdentifierPattern = /\b(CP)\s*[-:#]?\s*(\d{1,4}[A-Z]?)\b|\b(LTR|LETTER)\s*[-:#]?\s*(\d{1,5}[A-Z]?)\b/gi

function findCorrespondenceReferences(line: string): ParsedTransaction['correspondenceReferences'] {
  const specificReferences = Array.from(line.matchAll(correspondenceIdentifierPattern), (match) => {
    if (match[1] && match[2]) {
      return { kind: 'notice' as const, label: `CP ${match[2].toUpperCase()}` }
    }
    const prefix = match[3]?.toUpperCase() === 'LTR' ? 'LTR' : 'Letter'
    return { kind: 'letter' as const, label: `${prefix} ${match[4]?.toUpperCase() ?? ''}`.trim() }
  })
  if (specificReferences.length > 0) return specificReferences

  const mentioned = Array.from(line.matchAll(/\b(notice|letter)\b/gi), (match) => match[1].toLowerCase())
  return [...new Set(mentioned)].map((word) => ({
    kind: word === 'notice' ? 'notice' : 'letter',
    label: word[0].toUpperCase() + word.slice(1),
  }))
}

export function segmentText(text: string, sourceName = 'Pasted text', pageNumber?: number): SourceLine[] {
  let currentSourceName = sourceName
  let currentPageNumber = pageNumber
  let currentPageCount: number | undefined
  let pageLineNumber = 0

  return text.split(/\r\n|\n|\r/).flatMap((line, index) => {
    const sourceHeading = /^\[Source: (.+)\]$/.exec(line.trim())
    if (sourceHeading) {
      currentSourceName = sourceHeading[1]
      currentPageNumber = pageNumber
      currentPageCount = undefined
      pageLineNumber = 0
      return []
    }

    const pageHeading = /^\s*(?:=+\s*PAGE\s+(\d+)(?:\s+OF\s+(\d+))?\s*=+|\[Page\s+(\d+)(?:\s+of\s+(\d+))?\])\s*$/i.exec(line)
    if (pageHeading) {
      currentPageNumber = Number(pageHeading[1] ?? pageHeading[3])
      const count = pageHeading[2] ?? pageHeading[4]
      currentPageCount = count ? Number(count) : undefined
      pageLineNumber = 0
      return []
    }

    pageLineNumber += 1
    return [{
      id: `${currentSourceName}-${currentPageNumber ?? 'text'}-${index + 1}`,
      text: line,
      sourceName: currentSourceName,
      pageNumber: currentPageNumber,
      pageCount: currentPageCount,
      lineNumber: pageLineNumber,
    }]
  })
}

export function findTransactionCode(line: string): { code?: string; ambiguous: boolean } {
  const explicit = Array.from(line.matchAll(explicitTransactionCodePattern), (match) => match[1])
  const row = transactionRowPattern.exec(line)?.groups?.code
  const action = Array.from(line.matchAll(actionFieldPattern), (match) => match[1])[0]
  const candidates = explicit.length > 0 ? explicit : [row, action].filter((code): code is string => Boolean(code))
  if (candidates.length > 0) {
    const unique = [...new Set(candidates)]
    return unique.length === 1 ? { code: unique[0], ambiguous: false } : { ambiguous: true }
  }

  const nonCorrespondenceText = line.replace(correspondenceIdentifierPattern, ' ')
  const matches = codePatterns.flatMap((pattern) =>
    Array.from(nonCorrespondenceText.matchAll(pattern), (match) => match[0]),
  )
  const unique = [...new Set(matches.map((match) => match.replace(/[ -]/g, '')))]
  if (unique.length === 0) return { ambiguous: false }
  if (unique.length > 1) return { ambiguous: true }
  return { code: unique[0], ambiguous: false }
}

function findActionCode(line: string, transactionCode?: string): string | undefined {
  const labelledMatches = Array.from(line.matchAll(actionLabelPattern), (match) => match[1])
  const fieldMatches = Array.from(line.matchAll(actionFieldPattern))
    .filter((match) => match[1] === transactionCode)
    .map((match) => match[2])
  const matches = [...labelledMatches, ...fieldMatches]
  const unique = [...new Set(matches)]
  return unique.length === 1 ? unique[0] : undefined
}

function getExplanation(codeType: 'transaction' | 'action', code: string, transactionCode?: string): TransactionExplanation | undefined {
  const entry = codeLibrary.codes.find((item) =>
    item.codeType === codeType
    && (item.code === code || item.aliases?.includes(code))
    && (codeType === 'transaction' || item.transactionCode === transactionCode)
    && item.explanationAvailable,
  )
  return entry ? {
    code: entry.code,
    title: entry.title,
    summary: entry.summary,
    details: entry.details,
    category: entry.category,
    relatedCodes: entry.relatedCodes,
    sourceNote: entry.sourceNote,
    verificationStatus: entry.verificationStatus,
  } : undefined
}

function createRecord(
  line: SourceLine,
  index: number,
  transactionCode: string | undefined,
  actionCode: string | undefined,
  fields: { postedDate?: string; amount?: string } = {},
  needsReview = false,
): ParsedTransaction {
  const explanation = transactionCode ? getExplanation('transaction', transactionCode) : undefined
  const actionExplanation = actionCode && transactionCode
    ? getExplanation('action', actionCode, transactionCode)
    : undefined
  const warnings: string[] = []
  const needsVerification = [explanation, actionExplanation].some(
    (item) => item?.verificationStatus === 'owner-provided-unverified',
  )

  if (needsReview) {
    warnings.push('This resembles a transaction row, but its columns could not be read confidently.')
  } else {
    if (transactionCode && !explanation) {
      warnings.push(`Explanation not available - no verified meaning for TC ${transactionCode} is available in the current reference library`)
    }
    if (actionCode && !actionExplanation) {
      warnings.push(`Explanation not available - no verified meaning for AC ${actionCode} is available in the current reference library`)
    }
    if (!transactionCode && actionCode) {
      warnings.push('An action code was found without a confidently identified transaction code.')
    }
  }
  if (needsVerification) {
    warnings.push('At least one code meaning comes from project-owner notes and needs verification against the official IRS reference.')
  }

  const status = needsReview || needsVerification || (!transactionCode && !actionCode)
    ? 'needs-review'
    : warnings.length > 0 ? 'unsupported' : 'supported'

  return {
    id: `transaction-${index + 1}`,
    sourceLineId: line.id,
    originalLine: line.text,
    sourceName: line.sourceName,
    pageNumber: line.pageNumber,
    pageCount: line.pageCount,
    transactionCode,
    actionCode,
    correspondenceReferences: findCorrespondenceReferences(line.text),
    postedDate: fields.postedDate,
    amount: fields.amount,
    status,
    actionCodeStatus: actionCode
      ? actionExplanation
        ? actionExplanation.verificationStatus === 'owner-provided-unverified' ? 'needs-review' : 'supported'
        : 'unsupported'
      : undefined,
    warnings,
    explanation,
    actionExplanation,
  }
}

export function parseSourceLines(lines: SourceLine[]): ParsedTransaction[] {
  const records: ParsedTransaction[] = []
  lines.forEach((line, index) => {
    if (!line.text.trim()) return

    const transactionRow = transactionRowPattern.exec(line.text)
    if (transactionRow?.groups) {
      const code = transactionRow.groups.code
      const actionCode = findActionCode(line.text, code)
      records.push(createRecord(line, index, code, actionCode, {
        postedDate: transactionRow.groups.postedDate,
        amount: transactionRow.groups.amount,
      }))
      return
    }

    const incompleteRow = incompleteTransactionRowPattern.exec(line.text)
    if (incompleteRow?.groups) {
      const code = incompleteRow.groups.code
      records.push(createRecord(line, index, code, findActionCode(line.text, code), {}, true))
      return
    }

    const explicitCodes = Array.from(line.text.matchAll(explicitTransactionCodePattern), (match) => match[1])
    const actionField = Array.from(line.text.matchAll(actionFieldPattern))[0]
    const explicitCode = explicitCodes.length === 1 ? explicitCodes[0] : undefined
    const transactionCode = explicitCode ?? actionField?.[1]
    const actionCode = findActionCode(line.text, transactionCode)

    if (explicitCodes.length > 1) {
      records.push(createRecord(line, index, undefined, actionCode, {}, true))
      return
    }

    if (transactionCode || actionCode) {
      records.push(createRecord(line, index, transactionCode, actionCode))
      return
    }

    const found = findTransactionCode(line.text)
    if (found.ambiguous) {
      records.push(createRecord(line, index, undefined, undefined, {}, true))
    } else if (found.code) {
      records.push(createRecord(line, index, found.code, undefined))
    } else if (findCorrespondenceReferences(line.text).length > 0) {
      records.push(createRecord(line, index, undefined, undefined))
    }
  })
  return records
}
