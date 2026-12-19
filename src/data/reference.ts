import { z } from 'zod'
import referenceJson from './reference.json'

const sourceSchema = z.object({
  title: z.string().min(1),
  url: z.string().url().optional(),
  section: z.string().optional(),
  verifiedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  transcribedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
}).superRefine((source, context) => {
  if (!source.url && !source.section) {
    context.addIssue({ code: 'custom', message: 'A source must include a URL or document section' })
  }
  if (!source.verifiedOn && !source.transcribedOn) {
    context.addIssue({ code: 'custom', message: 'A source must include a verification or transcription date' })
  }
})

export const codeEntrySchema = z.object({
  codeType: z.enum(['transaction', 'action']).default('transaction'),
  code: z.string().min(1),
  transactionCode: z.string().min(1).optional(),
  title: z.string().min(1),
  summary: z.string().min(1),
  details: z.string().min(1),
  explanationAvailable: z.boolean().default(true),
  verificationStatus: z.enum(['verified-source', 'owner-provided-unverified']).default('verified-source'),
  category: z.string().optional(),
  relatedCodes: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  displayColor: z.enum(['neutral', 'blue', 'green', 'amber', 'red']).default('neutral'),
  sourceNote: z.string().optional(),
  aliases: z.array(z.string()).optional(),
  sources: z.array(sourceSchema).default([]),
})

export const librarySchema = z.object({
  schemaVersion: z.literal(1),
  libraryVersion: z.string().min(1),
  lastUpdated: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  codes: z.array(codeEntrySchema),
}).superRefine((library, context) => {
  const codes = new Set<string>()
  library.codes.forEach((entry, index) => {
    if (entry.codeType === 'action' && !entry.transactionCode) {
      context.addIssue({ code: 'custom', message: `Action code ${entry.code} must identify its transaction code`, path: ['codes', index, 'transactionCode'] })
    }
    const key = `${entry.codeType}:${entry.transactionCode ?? ''}:${entry.code}`
    if (codes.has(key)) {
      context.addIssue({ code: 'custom', message: `Duplicate ${entry.codeType} code: ${entry.code}`, path: ['codes', index, 'code'] })
    }
    codes.add(key)
  })
})

export type CodeEntry = z.infer<typeof codeEntrySchema>
export type CodeLibrary = z.infer<typeof librarySchema>

export const codeLibrary: CodeLibrary = librarySchema.parse(referenceJson)
