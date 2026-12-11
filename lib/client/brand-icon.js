import { createElement } from 'react';
import { brandIconUrl } from "./generated-brand-icon.js";
/** The same artwork as the chart header, at the size requested by the host. */
export function KlineBrandIcon({ size = 20, className }) {
    return createElement('img', { src: brandIconUrl, alt: '', 'aria-hidden': true, draggable: false,
        width: size, height: size, className, style: { display: 'block', flex: 'none' } });
}
