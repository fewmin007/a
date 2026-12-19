import { describe, expect, it } from 'vitest'
import { findTransactionCode, parseSourceLines, segmentText } from './parser'

describe('transaction parser', () => {
  it('preserves source line order and provenance', () => {
    const lines = segmentText('Header\nTEST 123\nFooter', 'Synthetic screen')
    expect(lines).toHaveLength(3)
    expect(lines[1].text).toBe('TEST 123')
    expect(lines[1].sourceName).toBe('Synthetic screen')
  })

  it('keeps extracted PDF page numbers and totals as line provenance', () => {
    const lines = segmentText(
      '[Source: sample.pdf]\n========== PAGE 1 OF 2 ==========\nTC 150\n========== PAGE 2 OF 2 ==========\nTC 806',
    )
    const results = parseSourceLines(lines)

    expect(results).toMatchObject([
      { transactionCode: '150', sourceName: 'sample.pdf', pageNumber: 1, pageCount: 2 },
      { transactionCode: '806', sourceName: 'sample.pdf', pageNumber: 2, pageCount: 2 },
    ])
    expect(lines.map((line) => line.text)).toEqual(['TC 150', 'TC 806'])
  })

  it('does not invent codes or explanations', () => {
    const result = parseSourceLines(segmentText('Unknown code 99999'))
    expect(result).toHaveLength(1)
    expect(result[0].status).toBe('unsupported')
    expect(result[0].transactionCode).toBe('99999')
  })

  it('marks multiple possible codes as needs review', () => {
    expect(findTransactionCode('Codes 123 and 456')).toEqual({ ambiguous: true })
  })

  it('recognizes CP and letter references without misclassifying them as transaction codes', () => {
    const [notice] = parseSourceLines(segmentText('CP 53E was issued'))
    const [letter] = parseSourceLines(segmentText('Letter 12C mailed'))
    const [genericNotice] = parseSourceLines(segmentText('Notice mailed'))

    expect(notice).toMatchObject({
      transactionCode: undefined,
      correspondenceReferences: [{ kind: 'notice', label: 'CP 53E' }],
      status: 'needs-review',
    })
    expect(letter.correspondenceReferences).toEqual([{ kind: 'letter', label: 'Letter 12C' }])
    expect(genericNotice.correspondenceReferences).toEqual([{ kind: 'notice', label: 'Notice' }])
  })

  it('handles empty text without inventing records', () => {
    expect(parseSourceLines(segmentText('  \n\n'))).toEqual([])
  })

  it('extracts exact source text', () => {
    const result = parseSourceLines(segmentText('  ABC 123  ', 'Synthetic'))
    expect(result[0].originalLine).toBe('  ABC 123  ')
  })

  it('recognizes transaction rows in the supplied T/C table layout without reading amount digits as codes', () => {
    const line = '660 04072025 10,000.00- 20251504 82219-498-95190-5'
    const [result] = parseSourceLines(segmentText(line, 'Synthetic screen'))
    expect(result).toMatchObject({
      transactionCode: '660',
      postedDate: '04072025',
      amount: '10,000.00-',
      status: 'supported',
      originalLine: line,
    })
  })

  it('does not apply the transaction-row rule to values with a malformed column layout', () => {
    const [result] = parseSourceLines(segmentText('660 04072025 amount 20251504'))
    expect(result).toMatchObject({ status: 'needs-review', transactionCode: '660' })
  })

  it('extracts and reports a 971 action code separately from the transaction code', () => {
    const [result] = parseSourceLines(segmentText('971 05042026 0.00 20261505 D 09277 971-CD>804'))
    expect(result).toMatchObject({
      transactionCode: '971',
      actionCode: '804',
      status: 'supported',
      actionCodeStatus: 'supported',
    })
    expect(result.actionExplanation?.title).toBe('CP53E direct-deposit notice indicator')
  })

  it('uses verified TC 971 action-code sources and flags owner-supplied notes for review', () => {
    const [submissionProcessing] = parseSourceLines(segmentText('TC 971 AC 120'))
    const [bfsReceipt] = parseSourceLines(segmentText('TC 971 AC 696'))
    const [compliantModule] = parseSourceLines(segmentText('TC 971 AC 995'))
    const [ownerNote] = parseSourceLines(segmentText('TC 971 AC 805'))

    expect(submissionProcessing).toMatchObject({
      status: 'supported',
      actionCodeStatus: 'supported',
      actionExplanation: { title: 'Amended return processing/routing indicator' },
    })
    expect(bfsReceipt.actionExplanation?.summary).toContain('does not confirm payment to the taxpayer')
    expect(compliantModule.actionExplanation?.summary).toContain('no net penalty assessments')
    expect(ownerNote).toMatchObject({
      status: 'needs-review',
      actionCodeStatus: 'needs-review',
      actionExplanation: { verificationStatus: 'owner-provided-unverified' },
    })
    expect(ownerNote.warnings[0]).toContain('needs verification')
  })

  it('recognizes the supplied TC 971 action-code list without treating unverified meanings as supported', () => {
    const [tc150CrossReference] = parseSourceLines(segmentText('TC 971 AC 001'))
    const [amendedReturnReprocessing] = parseSourceLines(segmentText('TC 971 AC 002'))
    const [returnedClaim] = parseSourceLines(segmentText('TC 971 AC 270'))
    const [ownerSuppliedCode] = parseSourceLines(segmentText('TC 971 AC 011'))
    const [destinationSpecificCode] = parseSourceLines(segmentText('TC 971 AC 013'))
    const [tppCode] = parseSourceLines(segmentText('TC 971 AC 124'))
    const [aqcCode] = parseSourceLines(segmentText('TC 971 AC 128'))

    expect(tc150CrossReference).toMatchObject({
      status: 'supported',
      actionCode: '001',
      actionExplanation: { verificationStatus: 'verified-source' },
    })
    expect(amendedReturnReprocessing.status).toBe('supported')
    expect(returnedClaim.status).toBe('supported')
    expect(ownerSuppliedCode).toMatchObject({
      status: 'needs-review',
      actionCodeStatus: 'needs-review',
      actionExplanation: { verificationStatus: 'owner-provided-unverified' },
    })
    expect(destinationSpecificCode.status).toBe('needs-review')
    expect(destinationSpecificCode.actionExplanation?.summary).toContain('forwarded to Exam')
    expect(tppCode.actionExplanation?.category).toContain('TPP')
    expect(aqcCode.actionExplanation?.category).toContain('AQC')
  })

  it('extracts explicitly labelled transaction and action codes on a text line', () => {
    const [result] = parseSourceLines(segmentText('TC 971 AC 262'))
    expect(result).toMatchObject({ transactionCode: '971', actionCode: '262' })
    expect(result.status).toBe('supported')
    expect(result.actionExplanation?.title).toBe('Failure-to-pay penalty reached its maximum')
  })

  it('associates explicitly labelled action codes with other transaction-code series without borrowing TC 971 meanings', () => {
    const [result] = parseSourceLines(segmentText('TC 150 AC 262'))
    expect(result).toMatchObject({
      transactionCode: '150',
      actionCode: '262',
      status: 'unsupported',
      actionCodeStatus: 'unsupported',
    })
    expect(result.actionExplanation).toBeUndefined()
  })

  it('explains Section 8A interest and penalty codes while leaving codes outside the source unsupported', () => {
    const [ftfPenalty] = parseSourceLines(segmentText('TC 166'))
    const [interestAssessment] = parseSourceLines(segmentText('TC 196'))
    const [interestAbatement] = parseSourceLines(segmentText('TC 197'))
    const [unsupported] = parseSourceLines(segmentText('TC 696'))
    const [listedWithoutMeaning] = parseSourceLines(segmentText('TC 463'))
    expect(ftfPenalty).toMatchObject({
      transactionCode: '166',
      status: 'supported',
      explanation: { title: 'Failure-to-file penalty assessment' },
    })
    expect(interestAssessment).toMatchObject({
      transactionCode: '196',
      status: 'supported',
      explanation: { title: 'Interest assessment' },
    })
    expect(interestAbatement).toMatchObject({
      transactionCode: '197',
      status: 'supported',
      explanation: { title: 'Interest abatement' },
    })
    expect(unsupported).toMatchObject({ transactionCode: '696', status: 'unsupported' })
    expect(listedWithoutMeaning).toMatchObject({ transactionCode: '463', status: 'unsupported' })
    expect(listedWithoutMeaning.explanation).toBeUndefined()
  })

  it('reads transaction-specific action fields in the same T/C row', () => {
    const [result] = parseSourceLines(segmentText('123 05042026 0.00 20261505 123-CD>456'))
    expect(result).toMatchObject({ transactionCode: '123', actionCode: '456' })
  })
})
