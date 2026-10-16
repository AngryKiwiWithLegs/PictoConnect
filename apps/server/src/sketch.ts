// AI sketch recognition: rasterizes the SVG packages/core/sketch.ts builds from stroke
// points into a PNG, because Agnes's vision endpoint rejects SVG outright
// (confirmed live: it returns "cannot identify image file" for an
// image/svg+xml data URI) but accepts JPEG/PNG the same as a snap photo.
import { Resvg } from '@resvg/resvg-js';

export function rasterizeSketchSvg(svg: string): string {
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: 512 }, background: '#ffffff' }).render().asPng();
  return png.toString('base64');
}
