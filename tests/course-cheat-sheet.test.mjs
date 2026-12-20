import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { JSDOM } from 'jsdom'
import { describe, expect, it } from 'vitest'

const courseHtml = readFileSync(resolve(process.cwd(), 'public/course-cheat-sheet.html'), 'utf8')
const publicCodesDirectory = resolve(process.cwd(), 'public/idrsCodes')
const sourceCodesDirectory = resolve(process.cwd(), '_idrsCodes')
const duplicateScript = courseHtml.match(/<script>([\s\S]*?)<\/script>/)?.[1]

if (!duplicateScript) throw new Error('Course cheat sheet duplicate-removal script was not found.')

function createCourseHarness(pageHtml) {
  const courseDom = new JSDOM(courseHtml.replace(/<script>[\s\S]*?<\/script>/, ''), {
    runScripts: 'outside-only',
    url: 'https://course.example/',
  })
  const frames = Array.from(courseDom.window.document.querySelectorAll('iframe'))
  const pageDoms = pageHtml.map((html, index) => new JSDOM(html, {
    url: `https://codes.example/page-${index + 1}.html`,
  }))

  frames.forEach((frame, index) => {
    Object.defineProperty(frame, 'contentDocument', {
      configurable: true,
      get: () => pageDoms[index].window.document,
    })
  })

  courseDom.window.eval(duplicateScript)
  frames.forEach((frame) => frame.dispatchEvent(new courseDom.window.Event('load')))

  return {
    courseDom,
    pageDoms,
    toggle: courseDom.window.document.querySelector('#remove-duplicate-codes'),
  }
}

async function setDuplicateFilter(window, toggle, checked) {
  toggle.checked = checked
  toggle.dispatchEvent(new window.Event('change'))
  await new Promise((resolve) => window.setTimeout(resolve, 0))
}

describe('Course cheat sheet', () => {
  it('includes every deployed HTML page, preserving prior order and appending new names naturally', () => {
    const expectedOrder = [
      'gemini-code-1797709708136.html',
      'gemini-code-1797710048462.html',
      'gemini-code-1797710315416.html',
      'gemini-code-1797744504980.html',
      'gemini-code-1797744541446.html',
    ]
    const actualSources = [...courseHtml.matchAll(/src=["']\.\/idrsCodes\/([^"']+)["']/g)]
      .map((match) => match[1])
    const deployedSources = readdirSync(publicCodesDirectory)
      .filter((name) => name.endsWith('.html'))
      .sort()

    expect(actualSources).toEqual(expectedOrder)
    expect(actualSources).toEqual(deployedSources)
    expect(courseHtml.match(/href="#page-\d+"/g)).toHaveLength(expectedOrder.length)

    for (const sourceName of readdirSync(sourceCodesDirectory).filter((name) => name.endsWith('.html'))) {
      expect(readFileSync(resolve(publicCodesDirectory, sourceName)))
        .toEqual(readFileSync(resolve(sourceCodesDirectory, sourceName)))
    }
  })

  it('removes only matching earlier-page entries and restores all source content when unchecked', async () => {
    const pages = [
      '<table><tr><td>009 - leading-zero code</td></tr><tr><td>239C - letter code</td></tr><tr><td>005 - distinct code</td></tr></table>',
      `<table>
        <tr id="duplicate"><td>009 - repeated</td><td>description</td></tr>
        <tr id="letter-duplicate"><td>239C - repeated letter code</td></tr>
        <tr id="leading-zero-distinct"><td>9 - not the same code</td></tr>
        <tr id="mixed"><td>009/010 - mixed row</td><td>description 2025</td></tr>
        <tr id="date"><td>01/02/2025 - date only</td></tr>
        <tr id="description-only"><td>Reason</td><td>009 - number in description</td></tr>
        <tr id="same-page-first"><td>777 - first entry</td></tr>
        <tr id="same-page-second"><td>777 - repeated on this page</td></tr>
        <tr id="year-range"><td>2024-2025 annual period</td></tr>
      </table>`,
      '<table><tr id="later"><td>010 - later page duplicate</td></tr><tr id="unpadded-later"><td>9 - prior page exact code</td></tr></table>',
      '<table></table>',
      '<table></table>',
    ]
    const { courseDom, pageDoms, toggle } = createCourseHarness(pages)
    if (!toggle) throw new Error('Duplicate-removal checkbox was not rendered.')
    const originalContent = pageDoms.map((dom) => dom.window.document.body.innerHTML)

    await setDuplicateFilter(courseDom.window, toggle, true)

    const pageTwo = pageDoms[1].window.document
    const pageThree = pageDoms[2].window.document
    expect(pageTwo.querySelector('#duplicate')?.hidden).toBe(true)
    expect(pageTwo.querySelector('#letter-duplicate')?.hidden).toBe(true)
    expect(pageTwo.querySelector('#leading-zero-distinct')?.hidden).toBe(false)
    expect(pageTwo.querySelector('#mixed')?.hidden).toBe(false)
    expect(pageTwo.querySelector('#mixed td')?.textContent).toBe('010 - mixed row')
    expect(pageTwo.querySelector('#date')?.hidden).toBe(false)
    expect(pageTwo.querySelector('#description-only')?.hidden).toBe(false)
    expect(pageTwo.querySelector('#same-page-first')?.hidden).toBe(false)
    expect(pageTwo.querySelector('#same-page-second')?.hidden).toBe(false)
    expect(pageTwo.querySelector('#year-range')?.hidden).toBe(false)
    expect(pageThree.querySelector('#later')?.hidden).toBe(true)
    expect(pageThree.querySelector('#unpadded-later')?.hidden).toBe(true)

    await setDuplicateFilter(courseDom.window, toggle, false)

    expect(pageDoms.map((dom) => dom.window.document.body.innerHTML)).toEqual(originalContent)
    pageDoms.forEach((dom) => dom.window.close())
    courseDom.window.close()
  })
})
