# Adding Transaction Codes

Only add entries supplied or verified by the project owner from current authoritative IRS guidance.

1. Update `src/data/reference.json`.
2. Set `codeType` to `transaction` or `action`; action entries must also set `transactionCode` so an AC is not confused across transaction-code series.
3. Use a concise verified `title`, `summary`, and `details`.
4. Add at least one current, official IRS `sources` entry with title, URL, section, and verification date.
5. Add only verified `relatedCodes`, `aliases`, category, tags, and display metadata.
6. Add unit tests proving exact matching and unsupported behavior.
7. Rebuild and verify the Code Reference page.

Never infer a code meaning from an example or add placeholder records that could be mistaken for an actual IRS definition.
