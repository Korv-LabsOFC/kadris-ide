import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import ImageViewer from '../src/renderer/src/components/ImageViewer'

describe('ImageViewer transparency background', () => {
  it('preserves the checkerboard gradients over the fallback color', () => {
    const html = renderToStaticMarkup(
      <ImageViewer dataUrl="data:image/png;base64," fileName="transparent.png" />,
    )
    const canvasStyle = Array.from(html.matchAll(/style="([^"]*)"/g))
      .map(match => match[1] ?? '')
      .find(style => style.includes('overflow:auto'))

    if (!canvasStyle) {
      throw new Error('ImageViewer canvas style was not rendered')
    }

    expect(canvasStyle).toMatch(/background-image:linear-gradient/)
    expect(canvasStyle).toContain('background-color:#14161c')
    expect(canvasStyle).toMatch(/background-size:16px 16px/)
    expect(canvasStyle).not.toMatch(/(?:^|;)background:/)
  })
})
