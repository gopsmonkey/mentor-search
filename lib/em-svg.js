// Em, the MentorshipMatch mascot, as flat 2D art (SVG).
//
// One drawing used everywhere Em is 2D: the Em button, page heroes, the
// dashboard, celebrations, and (as an image) Em on the laptop screen in the
// home intro. The 3D Em in the intro is a separate Blender model.
//
// Fills are attributes, not CSS, so the same markup also works as a standalone
// image (data: URL on a canvas). CSS in style.css only animates it: the eyes
// follow the pointer, the lids blink, and the arms move between poses.
//
//   emSvg({ size, cls, pose, rocket, title })
//   pose: 'idle' | 'wave' | 'point' | 'cheer' | 'think'
//   rocket: true draws Em riding the rocket (wider picture)

const C = {
  line: '#1B2A55',     // outline
  white: '#F7F9FE', shade: '#D8E0F0', shine: '#FFFFFF',
  visor: '#14214A', visorShine: '#27407E',
  eye: '#5FF2D6', blush: '#FF9FB2',
  blue: '#2C6CB0', blueHi: '#5E97DA', teal: '#34C3A8', tealHi: '#7BE6CF', tealDark: '#1F9C85',
  feet: '#1B2A55',
  // the rocket matches the 3D one (tools/blender/em_rig.py): white hull, blue nose, teal band and fins, steel nozzle
  hull: '#F7F9FE', hullShade: '#D8E0F0', nose: '#2C6CB0', noseShade: '#1F4F86', fin: '#34C3A8', finShade: '#1F9C85',
  band: '#34C3A8', steel: '#5A616E', window: '#122A5C', windowGlow: '#3FD9C2', flame1: '#FFB23E', flame2: '#FFE07A',
};

// arm angles per pose (degrees, SVG rotate is clockwise): [left, right]
const ARMS = { idle: [22, -22], wave: [22, -136], point: [22, -34], cheer: [134, -134], think: [22, -120] };

let n = 0;
function emSvg(opts = {}) {
  const { size = 56, cls = '', pose = 'idle', rocket = false, title = '' } = opts;
  const id = 'em' + (++n).toString(36) + Math.random().toString(36).slice(2, 6);
  const [aL, aR] = ARMS[pose] || ARMS.idle;
  const happy = pose === 'cheer';
  const L = C.line, W = 2.4;
  const vb = rocket ? '0 -16 220 166' : '0 0 120 132';
  const h = rocket ? Math.round(size * 166 / 220) : Math.round(size * 132 / 120);
  const label = title ? ` role="img" aria-label="${title.replace(/"/g, '&quot;')}"` : ' aria-hidden="true"';

  const body = `
  <g class="em-bob">
    <g class="em-sprouts">
      <path d="M46 26 Q41 16 35 11" fill="none" stroke="${L}" stroke-width="${W + 3.4}" stroke-linecap="round"/>
      <path d="M46 26 Q41 16 35 11" fill="none" stroke="${C.blue}" stroke-width="3.4" stroke-linecap="round"/>
      <path d="M74 26 Q79 16 85 11" fill="none" stroke="${L}" stroke-width="${W + 3.4}" stroke-linecap="round"/>
      <path d="M74 26 Q79 16 85 11" fill="none" stroke="${C.teal}" stroke-width="3.4" stroke-linecap="round"/>
      <path class="em-sprout em-a" d="M34 12 C22 12 18 2 24 -1 C31 -2 38 5 34 12 Z" transform="translate(0 4)" fill="${C.blue}" stroke="${L}" stroke-width="${W}" stroke-linejoin="round"/>
      <path d="M26 5 C27 2 30 2 32 4" transform="translate(0 4)" fill="none" stroke="${C.blueHi}" stroke-width="2" stroke-linecap="round"/>
      <path class="em-sprout em-b" d="M86 12 C98 12 102 2 96 -1 C89 -2 82 5 86 12 Z" transform="translate(0 4)" fill="${C.teal}" stroke="${L}" stroke-width="${W}" stroke-linejoin="round"/>
      <path d="M94 5 C93 2 90 2 88 4" transform="translate(0 4)" fill="none" stroke="${C.tealHi}" stroke-width="2" stroke-linecap="round"/>
    </g>
    <ellipse cx="50" cy="126" rx="8.5" ry="5" fill="${C.feet}"/>
    <ellipse cx="70" cy="126" rx="8.5" ry="5" fill="${C.feet}"/>
    <path d="M36 108 C36 94 47 89 60 89 C73 89 84 94 84 108 C84 121 74 127 60 127 C46 127 36 121 36 108 Z" fill="${C.white}" stroke="${L}" stroke-width="${W}"/>
    <path d="M70 92 C79 95 84 101 84 108 C84 118 78 124 70 126 C76 119 77 106 70 92 Z" fill="${C.shade}"/>
    <g class="em-arm em-arm-l" transform="rotate(${aL} 35 99)">
      <path d="M35 99 L35 121" stroke="${L}" stroke-width="${11 + W}" stroke-linecap="round"/>
      <path d="M35 99 L35 121" stroke="${C.white}" stroke-width="11" stroke-linecap="round"/>
    </g>
    <g class="em-arm em-arm-r" transform="rotate(${aR} 85 99)">
      <path d="M85 99 L85 121" stroke="${L}" stroke-width="${11 + W}" stroke-linecap="round"/>
      <path d="M85 99 L85 121" stroke="${C.white}" stroke-width="11" stroke-linecap="round"/>
      <path class="em-finger" d="M85 123 L85 130" stroke="${L}" stroke-width="${5 + W}" stroke-linecap="round" opacity="${pose === 'point' ? 1 : 0}"/>
      <path class="em-finger" d="M85 123 L85 130" stroke="${C.white}" stroke-width="5" stroke-linecap="round" opacity="${pose === 'point' ? 1 : 0}"/>
    </g>
    <path d="M16 60 C16 36 36 20 60 20 C84 20 104 36 104 60 C104 84 84 98 60 98 C36 98 16 84 16 60 Z" fill="${C.white}" stroke="${L}" stroke-width="${W}"/>
    <path d="M86 30 C98 38 104 49 104 60 C104 80 88 96 64 98 C84 88 96 64 86 30 Z" fill="${C.shade}"/>
    <ellipse cx="34" cy="34" rx="8" ry="4.5" transform="rotate(-32 34 34)" fill="${C.shine}"/>
    <ellipse cx="25" cy="72" rx="6" ry="3.6" fill="${C.blush}" opacity=".6"/>
    <ellipse cx="95" cy="72" rx="6" ry="3.6" fill="${C.blush}" opacity=".6"/>
    <path d="M28 61 C28 45 42 38 60 38 C78 38 92 45 92 61 C92 76 78 84 60 84 C42 84 28 76 28 61 Z" fill="${C.visor}" stroke="${L}" stroke-width="1.6"/>
    <path d="M35 54 C38 46 47 42 58 42" fill="none" stroke="${C.visorShine}" stroke-width="3.2" stroke-linecap="round"/>
    <circle cx="84" cy="50" r="1.8" fill="#fff" opacity=".7"/>
    <g class="em-face" display="${happy ? 'none' : 'inline'}">
      <g class="em-eye" data-cx="48" data-cy="60">
        <g class="em-pupil"><rect x="42" y="50" width="12" height="19" rx="6" fill="${C.eye}"/><circle cx="46" cy="55" r="2.2" fill="#fff"/></g>
        <rect class="em-lid" x="36" y="46" width="24" height="27" fill="${C.visor}" transform="scale(1 0)"/>
      </g>
      <g class="em-eye" data-cx="72" data-cy="60">
        <g class="em-pupil"><rect x="66" y="50" width="12" height="19" rx="6" fill="${C.eye}"/><circle cx="70" cy="55" r="2.2" fill="#fff"/></g>
        <rect class="em-lid" x="60" y="46" width="24" height="27" fill="${C.visor}" transform="scale(1 0)"/>
      </g>
      <path class="em-mouth" d="M55 75 Q60 79 65 75" fill="none" stroke="${C.eye}" stroke-width="2.4" stroke-linecap="round"/>
    </g>
    <g class="em-happy" display="${happy ? 'inline' : 'none'}">
      <path d="M41 62 Q48 52 55 62" fill="none" stroke="${C.eye}" stroke-width="3.6" stroke-linecap="round"/>
      <path d="M65 62 Q72 52 79 62" fill="none" stroke="${C.eye}" stroke-width="3.6" stroke-linecap="round"/>
      <path d="M52 70 Q60 70 68 70 Q66 80 60 80 Q54 80 52 70 Z" fill="${C.eye}"/>
    </g>
    <path d="M33 92 Q60 105 87 92 L88 100 Q60 114 32 100 Z" fill="${C.teal}" stroke="${L}" stroke-width="${W}" stroke-linejoin="round"/>
    <path d="M33 97 Q60 110 87 97 L88 100 Q60 114 32 100 Z" fill="${C.tealDark}"/>
    <path class="em-scarf-tail" d="M76 102 L88 118 L80 120 L71 105 Z" fill="${C.teal}" stroke="${L}" stroke-width="${W}" stroke-linejoin="round"/>
    <circle cx="60" cy="106" r="7.4" fill="${C.blue}" stroke="${L}" stroke-width="${W}"/>
    <path d="M56.6 109 V103 L60 106.4 L63.4 103 V109" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
  </g>`;

  if (!rocket) {
    return `<svg class="em em--${pose}${cls ? ' ' + cls : ''}" xmlns="http://www.w3.org/2000/svg" width="${size}" height="${h}" viewBox="${vb}"${label} focusable="false">${body}</svg>`;
  }
  // Em riding the rocket: rocket along the bottom (nose to the right), Em sits on it
  return `<svg class="em em-rocket em--${pose}${cls ? ' ' + cls : ''}" xmlns="http://www.w3.org/2000/svg" width="${size}" height="${h}" viewBox="${vb}"${label} focusable="false">
  <g class="em-flame">
    <path d="M38 112 C22 100 6 106 0 112 C6 118 22 124 38 112 Z" fill="${C.flame1}"/>
    <path d="M38 112 C27 106 16 109 12 112 C16 115 27 118 38 112 Z" fill="${C.flame2}"/>
  </g>
  <path d="M41 103 L33 100 L33 124 L41 121 Z" fill="${C.steel}" stroke="${L}" stroke-width="${W}" stroke-linejoin="round"/>
  <path d="M52 98 L34 84 L40 108 Z" fill="${C.fin}" stroke="${L}" stroke-width="${W}" stroke-linejoin="round"/>
  <path d="M52 126 L34 140 L40 116 Z" fill="${C.fin}" stroke="${L}" stroke-width="${W}" stroke-linejoin="round"/>
  <path d="M40 100 C40 96 44 94 48 94 L160 94 C186 94 206 104 214 112 C206 120 186 130 160 130 L48 130 C44 130 40 128 40 124 Z" fill="${C.hull}" stroke="${L}" stroke-width="${W}" stroke-linejoin="round"/>
  <path d="M48 120 L160 120 C182 120 200 116 210 112 C204 120 186 130 160 130 L48 130 C44 130 40 128 40 124 Z" fill="${C.hullShade}"/>
  <path d="M176 96 C196 100 208 106 214 112 C208 118 196 124 176 128 C182 118 182 106 176 96 Z" fill="${C.nose}" stroke="${L}" stroke-width="${W}" stroke-linejoin="round"/>
  <path d="M180 120 C194 118 206 115 213 112 C207 118 196 124 177 128 Z" fill="${C.noseShade}"/>
  <rect x="58" y="94" width="11" height="36" fill="${C.band}" stroke="${L}" stroke-width="${W}"/>
  <circle cx="150" cy="112" r="10" fill="#8C93A0" stroke="${L}" stroke-width="${W}"/>
  <circle cx="150" cy="112" r="6.6" fill="${C.window}"/>
  <circle cx="150" cy="112" r="6.6" fill="none" stroke="${C.windowGlow}" stroke-width="1.6" opacity=".75"/>
  <circle cx="147.6" cy="109.6" r="2.2" fill="#fff" opacity=".8"/>
  <g transform="translate(66 -14) scale(.9)">${body}</g>
  </svg>`;
}

module.exports = { emSvg, EM_COLORS: C };
