export type SupportStatus = 'supported' | 'unsupported' | 'needs-review'

export interface SourceLine {
  id: string
  text: string
  sourceName: string
  pageNumber?: number
  pageCount?: number
  lineNumber: number
}

export interface ParsedTransaction {
  id: string
  sourceLineId: string
  originalLine: string
  sourceName: string
  pageNumber?: number
  pageCount?: number
  transactionCode?: string
  actionCode?: string
  correspondenceReferences: CorrespondenceReference[]
  postedDate?: string
  amount?: string
  status: SupportStatus
  actionCodeStatus?: SupportStatus
  warnings: string[]
  explanation?: TransactionExplanation
  actionExplanation?: TransactionExplanation
}

export interface CorrespondenceReference {
  kind: 'notice' | 'letter'
  label: string
}

export interface TransactionExplanation {
  code: string
  title: string
  summary: string
  details: string
  category?: string
  relatedCodes: string[]
  sourceNote?: string
  verificationStatus?: 'verified-source' | 'owner-provided-unverified'
}

export interface ExtractionWarning {
  sourceName: string
  pageNumber?: number
  message: string
}
