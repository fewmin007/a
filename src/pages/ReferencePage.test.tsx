import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { ReferencePage } from './ReferencePage'

describe('Code Reference', () => {
  it('shows concise explanations and keeps supporting details collapsed until requested', async () => {
    render(<ReferencePage />)
    expect(screen.getByText(/385 unique codes from the project-supplied January 2022/)).toBeInTheDocument()
    expect(screen.getByText('TC 971')).toBeInTheDocument()
    expect(screen.getByText('TC 971 / AC 262')).toBeInTheDocument()
    expect(screen.getByText(/TC 971 identifies cross-references/)).toBeInTheDocument()
    const tc971Article = screen.getByText('TC 971').closest('article')
    if (!tc971Article) throw new Error('TC 971 reference article was not rendered')
    const detailsToggle = tc971Article?.querySelector('summary')
    if (!detailsToggle) throw new Error('TC 971 details control was not rendered')
    expect(detailsToggle.closest('details')).not.toHaveAttribute('open')
    await userEvent.setup().click(detailsToggle)
    expect(screen.getAllByRole('link', { name: /IRM 21.5.1.4.8/ })[0]).toHaveAttribute('href', 'https://www.irs.gov/irm/part21/irm_21-005-001r')
  })

  it('provides an accessible search field', async () => {
    render(<ReferencePage />)
    const user = userEvent.setup()
    await user.type(screen.getByRole('textbox', { name: 'Search' }), '262')
    expect(screen.getByRole('textbox', { name: 'Search' })).toHaveValue('262')
    expect(screen.getByText('Failure-to-pay penalty reached its maximum')).toBeInTheDocument()
  })

  it('prioritizes exact code matches and supports multiple codes in one search', async () => {
    render(<ReferencePage />)
    const user = userEvent.setup()
    const search = screen.getByRole('textbox', { name: 'Search' })

    await user.type(search, '150')
    expect(screen.getByText('TC 150')).toBeInTheDocument()
    expect(screen.getAllByRole('article')).toHaveLength(1)

    await user.clear(search)
    await user.type(search, '150 806')
    expect(screen.getByText('TC 150')).toBeInTheDocument()
    expect(screen.getByText('TC 806')).toBeInTheDocument()
    expect(screen.getAllByRole('article')).toHaveLength(2)
  })

  it('supports exact transaction/action code pairs in reference search', async () => {
    render(<ReferencePage />)
    const user = userEvent.setup()
    await user.type(screen.getByRole('textbox', { name: 'Search' }), 'TC 971 AC 001')

    expect(screen.getAllByRole('article')).toHaveLength(1)
    expect(screen.getByText('TC 971 / AC 001')).toBeInTheDocument()
  })

  it('accepts short zero-padded codes and reports individual codes missing from the library', async () => {
    render(<ReferencePage />)
    const user = userEvent.setup()
    await user.type(screen.getByRole('textbox', { name: 'Search' }), '150,200,12,243')

    expect(screen.getByText('TC 150')).toBeInTheDocument()
    expect(screen.getByText('TC 200')).toBeInTheDocument()
    expect(screen.getByText('TC 012')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('243')
    expect(screen.getAllByRole('article').length).toBeGreaterThanOrEqual(3)
  })

  it('labels project-owner action-code notes as unverified', async () => {
    render(<ReferencePage />)
    const user = userEvent.setup()
    await user.type(screen.getByRole('textbox', { name: 'Search' }), '805')
    expect(screen.getByText('Owner-provided note - needs verification')).toBeInTheDocument()
  })
})
