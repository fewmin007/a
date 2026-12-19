import { describe, expect, it } from 'vitest'
import { codeLibrary, librarySchema } from './reference'

describe('verified code library', () => {
  it('requires an identifiable source citation on every included code', () => {
    expect(codeLibrary.codes.length).toBeGreaterThan(0)
    expect(codeLibrary.codes.every((entry) => entry.sources.length > 0)).toBe(true)
  })

  it('includes all unique transaction codes from the supplied Section 8A copy with concise summaries', () => {
    const transactions = codeLibrary.codes.filter((entry) => entry.codeType === 'transaction')
    expect(transactions).toHaveLength(385)
    expect(transactions.every((entry) => entry.summary.length <= 160)).toBe(true)
    expect(transactions.every((entry) => entry.sources.some((source) =>
      source.section?.startsWith('Section 8A-') && source.transcribedOn,
    ))).toBe(true)
    expect(transactions.filter((entry) => !entry.explanationAvailable)).toHaveLength(13)
    expect(transactions.some((entry) => entry.code === '696')).toBe(false)
  })

  it('distinguishes official action-code meanings from owner-supplied notes', () => {
    const actions = codeLibrary.codes.filter((entry) => entry.codeType === 'action')
    const suppliedCodes = [
      '001', '002', '003', '010', '011', '013', '014', '015', '017', '030', '035',
      '037', '043', '063', '071', '112', '262', '270', '501', '504', '505', '506',
      '522', '111', '121', '123', '124', '129', '122', '128', '140',
    ]
    expect(actions).toHaveLength(46)
    expect(actions.filter((entry) => entry.verificationStatus === 'owner-provided-unverified')).toHaveLength(31)
    expect(suppliedCodes.every((code) => actions.some((entry) => entry.code === code))).toBe(true)
    expect(['176', '199', '218', '805', '807', '003', '011', '030', '035', '037', '043', '063', '071', '112', '111', '121', '122', '123', '124', '128', '129', '140', '501', '504', '505', '506', '522'].every((code) =>
      actions.some((entry) => entry.code === code && entry.verificationStatus === 'owner-provided-unverified'),
    )).toBe(true)
    expect(['001', '002', '270'].every((code) =>
      actions.some((entry) => entry.code === code && entry.verificationStatus === 'verified-source'),
    )).toBe(true)
  })

  it('allows the same numeric value in separate transaction and action namespaces', () => {
    const entry = codeLibrary.codes.find((item) => item.codeType === 'transaction')
    const actionEntry = codeLibrary.codes.find((item) => item.codeType === 'action')
    if (!entry || !actionEntry) throw new Error('Expected transaction and action reference entries')
    expect(() => librarySchema.parse({
      schemaVersion: 1,
      libraryVersion: 'test',
      lastUpdated: '2026-12-19',
      codes: [entry, { ...actionEntry, code: entry.code }],
    })).not.toThrow()
  })

  it('rejects duplicate codes within the same namespace', () => {
    const entry = codeLibrary.codes[0]
    expect(() => librarySchema.parse({
      schemaVersion: 1,
      libraryVersion: 'test',
      lastUpdated: '2026-12-19',
      codes: [entry, entry],
    })).toThrow(/Duplicate/)
  })

  it('keeps action codes distinct by their parent transaction code', () => {
    const entry = codeLibrary.codes.find((item) => item.codeType === 'action')
    if (!entry) throw new Error('Expected an action-code reference entry')
    expect(() => librarySchema.parse({
      schemaVersion: 1,
      libraryVersion: 'test',
      lastUpdated: '2026-12-19',
      codes: [entry, { ...entry, transactionCode: '150' }],
    })).not.toThrow()
  })

  it('requires URL or section provenance and a verification or transcription date', () => {
    const entry = codeLibrary.codes[0]
    expect(() => librarySchema.parse({
      schemaVersion: 1,
      libraryVersion: 'test',
      lastUpdated: '2026-12-19',
      codes: [{
        ...entry,
        sources: [{ title: 'Unlocated source' }],
      }],
    })).toThrow(/URL or document section/)
  })
})
