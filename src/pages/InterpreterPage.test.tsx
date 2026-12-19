import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { InterpreterPage } from './InterpreterPage'

describe('Interpreter page', () => {
  it('shows compact code chips with an accessible explanation and source-line tooltip', async () => {
    const user = userEvent.setup()
    render(<InterpreterPage />)

    await user.type(screen.getByRole('textbox', { name: 'Paste screen text' }), 'TC 806')
    await user.click(screen.getByRole('button', { name: 'Process' }))
    await user.click(await screen.findByRole('button', { name: 'Interpret reviewed text' }))

    const interpretation = screen.getByRole('region', { name: 'Interpretation' })
    const codeButton = within(interpretation).getByRole('button', { name: 'TC 806' })
    expect(within(interpretation).getByLabelText('Original transaction source line')).toHaveTextContent('TC 806')
    const tooltipId = codeButton.getAttribute('aria-describedby')
    expect(tooltipId).toBeTruthy()

    const tooltip = document.getElementById(tooltipId ?? '')
    expect(tooltip).toHaveAttribute('role', 'tooltip')
    expect(tooltip).toHaveTextContent('Withholding and excess FICA credit')
    expect(tooltip).toHaveTextContent('TC 806')
  })

  it('shows CP references in a distinct color with a source-line tooltip', async () => {
    const user = userEvent.setup()
    render(<InterpreterPage />)

    await user.type(screen.getByRole('textbox', { name: 'Paste screen text' }), 'TC 971 AC 804 CP53E')
    await user.click(screen.getByRole('button', { name: 'Process' }))
    await user.click(await screen.findByRole('button', { name: 'Interpret reviewed text' }))

    const noticeButton = screen.getByRole('button', { name: 'CP 53E' })
    expect(noticeButton).toHaveClass('correspondence-tooltip-trigger')
    const tooltip = document.getElementById(noticeButton.getAttribute('aria-describedby') ?? '')
    expect(tooltip).toHaveTextContent('CP 53E: CP53E direct-deposit notice indicator')
    expect(tooltip).toHaveTextContent('certain rejected direct deposits')
    expect(tooltip).toHaveTextContent('TC 971 AC 804 CP53E')
  })

  it('labels results with their PDF page number and total pages', async () => {
    const user = userEvent.setup()
    render(<InterpreterPage />)

    fireEvent.change(screen.getByRole('textbox', { name: 'Paste screen text' }), {
      target: { value: '[Source: sample.pdf]\n========== PAGE 1 OF 2 ==========\nTC 150\n========== PAGE 2 OF 2 ==========\nTC 806' },
    })
    await user.click(screen.getByRole('button', { name: 'Process' }))
    await user.click(await screen.findByRole('button', { name: 'Interpret reviewed text' }))

    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument()
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument()
  })

  it('collapses input controls after processing and lets the user reopen them', async () => {
    const user = userEvent.setup()
    render(<InterpreterPage />)

    await user.type(screen.getByRole('textbox', { name: 'Paste screen text' }), 'TC 150')
    await user.click(screen.getByRole('button', { name: 'Process' }))

    expect(screen.getByRole('button', { name: 'Change input' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Paste screen text' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Change input' }))
    expect(screen.getByRole('textbox', { name: 'Paste screen text' })).toBeInTheDocument()
  })

  it('filters interpretation rows by transaction code, action code, or correspondence', async () => {
    const user = userEvent.setup()
    render(<InterpreterPage />)

    await user.type(
      screen.getByRole('textbox', { name: 'Paste screen text' }),
      'TC 806\nTC 971 AC 001 CP 53E\nCP 53E',
    )
    await user.click(screen.getByRole('button', { name: 'Process' }))
    await user.click(await screen.findByRole('button', { name: 'Interpret reviewed text' }))

    const interpretation = screen.getByRole('region', { name: 'Interpretation' })
    const filters = within(interpretation).getByRole('group', { name: 'Filter results by type' })
    expect(within(filters).getByRole('button', { name: /^All\s*3$/ })).toBeInTheDocument()
    expect(within(filters).getByRole('button', { name: /^Transaction codes\s*2$/ })).toBeInTheDocument()
    expect(within(filters).getByRole('button', { name: /^Action codes\s*1$/ })).toBeInTheDocument()
    expect(within(filters).getByRole('button', { name: /^Notices & letters\s*2$/ })).toBeInTheDocument()

    await user.click(within(filters).getByRole('button', { name: /^Notices & letters\s*2$/ }))
    expect(within(interpretation).getAllByRole('article')).toHaveLength(2)
    expect(within(interpretation).queryByRole('button', { name: 'TC 806' })).not.toBeInTheDocument()

    await user.click(within(filters).getByRole('button', { name: /^Action codes\s*1$/ }))
    expect(within(interpretation).getAllByRole('article')).toHaveLength(1)
    expect(within(interpretation).getByRole('button', { name: 'AC 001' })).toBeInTheDocument()
  })

  it('interprets the edited working copy after editing is finished', async () => {
    const user = userEvent.setup()
    render(<InterpreterPage />)

    await user.type(screen.getByRole('textbox', { name: 'Paste screen text' }), 'TC 806')
    await user.click(screen.getByRole('button', { name: 'Process' }))
    await user.click(await screen.findByRole('button', { name: 'Edit text' }))
    const editor = screen.getByRole('textbox', { name: 'Working copy of extracted text' })
    await user.clear(editor)
    await user.type(editor, 'TC 150')
    await user.click(screen.getByRole('button', { name: 'Done editing' }))
    await user.click(screen.getByRole('button', { name: 'Interpret reviewed text' }))

    const interpretation = screen.getByRole('region', { name: 'Interpretation' })
    expect(within(interpretation).getByRole('button', { name: 'TC 150' })).toBeInTheDocument()
    expect(within(interpretation).queryByRole('button', { name: 'TC 806' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Expand' }))
    await user.click(screen.getByText('View original extraction'))
    expect(screen.getByText('TC 806', { exact: true })).toBeInTheDocument()
  })
})
