import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { charsPerSecond, DialogOverlay } from './dialog'

describe('Dialog im Spiel (Etappe 6e)', () => {
  it('zeigt Name, Portrait und Antworten; Textgeschwindigkeit 100 = sofort', () => {
    const html = renderToStaticMarkup(
      <DialogOverlay
        dialog={{
          nodeId: 'nod_000000000001' as never,
          lines: [
            {
              id: 'd1',
              name: 'Anna',
              color: '#ff0000',
              portraitAssetId: 'ast_000000000001' as never,
              voiceAssetId: null,
              text: 'Hallo!',
            },
          ],
          answers: [
            { id: 'a1', text: 'Gerne' },
            { id: 'a2', text: 'Nein' },
          ],
        }}
        resolveAsset={() => 'pwmedia://x'}
        values={{ '$set.textgeschwindigkeit': 100 }}
        voiceVolume={1}
        width={1920}
        height={1080}
        onAnswer={() => {}}
      />,
    )
    expect(html).toContain('Anna')
    expect(html).toContain('pwmedia://x')
    expect(html).toContain('Gerne')
    expect(html).toContain('Nein')
    expect(charsPerSecond(100)).toBe(Infinity)
    expect(charsPerSecond(0)).toBe(12)
  })
})
