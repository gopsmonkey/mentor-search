// Writes the site icon (public/img/favicon.svg): Em riding the rocket, the same
// drawing the laptop screen in the intro shows in its corner (lib/em-svg.js).
// Run after changing Em or the rocket: npm run build:icon
const fs = require('fs');
const path = require('path');
const { emSvg } = require('../lib/em-svg');

let svg = emSvg({ size: 64, rocket: true, pose: 'wave' })
  .replace(/ width="\d+" height="\d+"/, '')                     // scale to whatever size the browser asks for
  .replace(/viewBox="[^"]+"/, 'viewBox="-4 -22 226 226"');      // square, with Em and the rocket centred
svg = svg.replace(/ class="[^"]*"/, '');
fs.writeFileSync(path.join(__dirname, '..', 'public', 'img', 'favicon.svg'), svg + '\n');
console.log('public/img/favicon.svg', (svg.length / 1024).toFixed(1), 'KB');
