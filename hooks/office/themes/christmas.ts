import { sample } from '../timing'
import { greenhouse, greenhouseArt } from './greenhouse'
import type { OfficeTheme } from './greenhouse'

const snow = '<pattern id="sf" width="138" height="36" patternUnits="userSpaceOnUse" class="ln" stroke="#fff">' +
  '<path stroke-width="1.5" d="M4 7h0M17 28h0M38 14h0M49 33h0M67 3h0M79 23h0M90 11h0M111 30h0M122 5h0M135 19h0"/>' +
  '<path d="M26 19h0M63 12h0M101 5h0"/></pattern>'
const bow = '<path id="xb" fill="#e34" d="M-4-2l3 1h2l3-1v4L1 1l2 3-3-2-3 2 2-3-3 1z"/>'
const bulbs = '<g class="ln xl" stroke-width="3"><path stroke="#f54" d="M8 4h0M56 10h0"/>' +
  '<path stroke="#9f9" d="M24 8h0M72 8h0"/><path stroke="#fe8" d="M40 10h0M88 4h0"/></g>'
const wreath = '<circle cx="68" cy="33" r="5" fill="none" stroke="#5a7" stroke-width="3"/>' +
  '<path class="ln" stroke="#fe9" stroke-width="1.5" d="M63 33h0M73 33h0M68 38h0"/><use href="#xb" x="68" y="28"/>'

// The star and gold lights are painted again above the night tint.
const gold = '<g id="xg"><path class="xl ln" stroke-width="4" stroke="#ffa" d="M30 131h0M20 141h0M38 149h0M17 158h0M32 156h0"/>' +
  '<path fill="#fd6" d="M29 103l2 5h6l-5 4 2 6-5-4-5 4 2-6-5-4h6z"/></g>'
const treeShadow = '<ellipse cx="29" cy="173" rx="23" ry="6" class="shw"/>'
const tree = '<path fill="#633" d="M26 155h6v16h-6z"/>' +
  '<path fill="#153f37" d="M29 130l-20 33q8 4 13 1 7 6 14 0 6 3 13-1z"/>' +
  '<path fill="#165747" d="M29 119l-16 31q6 3 10 1 6 5 12 0 5 2 10-1z"/>' +
  '<path fill="#28755a" d="M29 110l-12 26q4 3 7 1 5 4 10 0 3 2 7-1z"/>' +
  '<path class="ln" stroke="#fc6" d="M22 126q3 6 16 6M17 143q13 0 20-8M16 151q9 8 26 6"/>' +
  '<path class="ln" stroke-width="4" stroke="#f54" d="M30 122h0M24 133h0M34 144h0M21 149h0M26 161h0M42 160h0"/><use href="#xg"/>'
const gifts = '<path fill="#c34" d="M11 164h12v11H11zM31 167h15v9H31z"/>' +
  '<path fill="#fd9" d="M16 164h2v11h-2zM37 167h3v9h-3zM11 166h12v2H11zM31 169h15v2H31z"/>' +
  '<use href="#xb" x="17" y="163"/><use href="#xb" x="38" y="166"/>'

// The 36-unit pattern wraps exactly once per loop. Set both underlying styles
// and explicit keyframe endpoints so a remount starts at the current phase.
const css = (now: number): string => {
  const fall = Math.floor(now) % 9000, glow = Math.floor(now) % 5000
  const opacity = sample([[0, 1], [2500, .65], [5000, 1]], glow, 'ease')[0]
  return '@keyframes xf{0%{translate:0}to{translate:0 36px}}' +
    `.xf{translate:0 ${fall / 250}px;animation:xf 9s linear -${fall}ms infinite}` +
    '@keyframes xl{0%,to{opacity:1}50%{opacity:.65}}' +
    `.xl{opacity:${opacity};animation:xl 5s -${glow}ms infinite}` +
    '@media(prefers-reduced-motion:reduce){.xl,.xf{animation:none}}'
}

export const christmas: OfficeTheme = {
  id: 'christmas',
  name: '크리스마스',
  description: '눈 내리는 온실에 트리와 선물, 삼색 전구를 더한 겨울 풍경',
  ...greenhouseArt({
    landscape: {
      hills: ['#f2fcff', '#b4d2de', '#85abbc', '#6c94a4'],
      fir: '#275358', shrubs: '#cfe9f6', shade: '.58',
      branches: '<path fill="#eff" d="M0-24l4 10-4-3-4 3zM0-14l5 7-5-3-5 3z"/>',
    },
    defs: snow + bow + gold,
    weather: '<g clip-path="url(#skyClip)"><path class="xf" fill="url(#sf)" d="M5-48H379V64H5z"/></g>',
    roof: '<path fill="#eff" d="M48 17q23-8 54 0 12-4 30 0M177 17q17-6 38 0 29-8 53 0M286 17q28-7 50 0Z"/>',
    strandId: 'xs', bulbs, daytimeLights: true, door: wreath, pot: '<use href="#xb" y="-5"/>',
    floor: '',
    cornerUnder: '<g transform="translate(346.7 36.3) scale(.7)">' + treeShadow + '</g>',
    corner: '<g transform="translate(346.7 36.3) scale(.7)">' + tree + gifts + '</g>',
  }),
  css,
  nightLights: greenhouse.nightLights + '<g transform="translate(346.7 36.3) scale(.7)"><circle cx="29" cy="111" r="21" fill="url(#sunHalo)"/>' +
    '<ellipse cx="29" cy="150" rx="26" ry="38" fill="url(#gh)"/><use href="#xg"/></g>',
}
