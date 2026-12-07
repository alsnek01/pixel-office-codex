import { POSES } from './sheet-layout'

/** Generic geometric test art; no user artwork belongs in the repository. */
export const syntheticVector = (color = '#88aacc', detail = 0): string =>
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 288 4608">' + POSES.map((pose, row) =>
    `<g id="${pose}" transform="translate(0 ${row * 384})">` +
    `<g id="body"><rect x="90" y="210" width="108" height="158" rx="20" fill="${color}"/>` +
    Array.from({ length: detail }, (_, i) => `<path d="M${80 + (i * 7 % 130)} ${220 + (i * 13 % 100)}q${i % 17 + 1} ${i % 11 + 1} ${i % 19 + 2} ${i % 23 + 3}l2 3z" fill="#${(0x100000 + (i * 7919 + row * 29) % 0xefffff).toString(16)}"/>`).join('') + '</g>' +
    '<g id="head"><circle cx="144" cy="150" r="65" fill="#edc8a5"/></g>' +
    '<g id="eyes-open"><circle cx="120" cy="145" r="7"/><circle cx="168" cy="145" r="7"/></g>' +
    '<g id="eyes-closed" display="none"><path d="M110 145q10-12 20 0m28 0q10-12 20 0" fill="none" stroke="black" stroke-width="4"/></g>' +
    '<g id="mouth"><path d="M134 180q10 6 20 0" fill="none" stroke="black" stroke-width="3"/></g>' +
    '<g id="mouth-open" display="none"><ellipse cx="144" cy="182" rx="9" ry="7" fill="#944"/></g>' +
    '<g id="mouth-smile" display="none"><path d="M130 178q14 24 28 0z" fill="#a55"/></g>' +
    '<g id="cheeks"><ellipse cx="112" cy="168" rx="12" ry="6" fill="pink"/><ellipse cx="176" cy="168" rx="12" ry="6" fill="pink"/></g>' +
    (pose === 'kF' || pose === 'kS' ? '<g id="arm-l"><path d="M94 228l20-25" stroke="#edc8a5" stroke-width="15"/></g><g id="arm-r"><path d="M194 228l-20-25" stroke="#edc8a5" stroke-width="15"/></g>' : '') +
    '</g>').join('') + '</svg>'
