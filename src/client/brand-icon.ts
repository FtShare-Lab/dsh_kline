import { createElement as h } from 'react'

/** Unframed small-size version of the brand mark for controls that already have a border. */
export function KlineBrandIcon({ size = 20, className }: { size?: number; className?: string }) {
  // The host sets color-scheme. The presentation attributes are fallbacks for older renderers.
  return h('svg', { xmlns: 'http://www.w3.org/2000/svg', viewBox: '2 2 20 20', width: size, height: size,
    'aria-hidden': true, focusable: false, className, style: { display: 'block', flex: 'none' },
    strokeLinecap: 'round', strokeLinejoin: 'round' },
    h('g', { color: '#0077ad', style: { color: 'light-dark(#0077ad, #65c9ff)' }, fill: 'currentColor' },
      h('path', { d: 'M5.5 12v7.5M10 10v10M14.5 11.5v7M19 8.5v9.5', stroke: 'currentColor', strokeWidth: 1.05 }),
      h('rect', { x: 4, y: 14, width: 3, height: 3.5, rx: .45 }),
      h('rect', { x: 8.5, y: 12, width: 3, height: 5.5, rx: .45 }),
      h('rect', { x: 13, y: 13, width: 3, height: 3, rx: .45 }),
      h('rect', { x: 17.5, y: 10.5, width: 3, height: 5, rx: .45 })),
    h('path', { d: 'm4.5 10 5-3 4.5 1.5 5.5-4', fill: 'none', color: '#c25108',
      style: { color: 'light-dark(#c25108, #ffac6b)' }, stroke: 'currentColor', strokeWidth: 1.8 }))
}
