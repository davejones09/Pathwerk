import { createElement, createPage, type Page } from '@pathwerk/core'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PageView, type RenderContext } from './render'

function pageWithVideo(): Page {
  const page = createPage('Intro')
  const video = createElement(
    'video',
    { language: 'de', orientation: 'landscape' },
    { name: 'Film' },
  )
  page.elements.push({
    ...video,
    props: { ...video.props, assetId: 'ast_000000000001', autoplay: true, muted: false },
  })
  return page
}

const context = (mode: RenderContext['mode']): RenderContext => ({
  language: 'de',
  fallbackLanguage: 'de',
  orientation: 'landscape',
  mode,
  resolveAsset: () => 'pwmedia://asset/x',
})

describe('Videos', () => {
  it('spielen in Vorschaubildchen und auf der Arbeitsfläche nie ab und sind stumm', () => {
    for (const mode of ['thumbnail', 'editor'] as const) {
      const html = renderToStaticMarkup(
        <PageView page={pageWithVideo()} context={context(mode)} />,
      ).toLowerCase()
      expect(html).toContain('<video')
      expect(html).not.toContain('autoplay')
      expect(html).toContain('muted')
    }
  })

  it('laufen im Spiel nach den Einstellungen (mit Ton)', () => {
    const html = renderToStaticMarkup(
      <PageView page={pageWithVideo()} context={context('play')} />,
    ).toLowerCase()
    expect(html).toContain('autoplay')
    expect(html).not.toContain('muted')
    // Kein „Herunterladen“ in der Abspiel-Leiste
    expect(html).toContain('controlslist="nodownload')
  })
})
