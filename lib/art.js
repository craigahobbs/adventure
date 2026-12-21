// Licensed under the MIT License
// https://github.com/craigahobbs/adventure/blob/main/LICENSE

// The artwork - an SVG scene for each room, drawn from the game's view (what's there, and what has happened), and a picture
// of each thing the player can carry. The scenes' animations (snow, flames, moths, the river) are style.css's, by class.

import {THINGS} from './world.js';


// Round a coordinate, for shorter markup
const fx = (value) => Math.round(value * 10) / 10;


// A seeded random number generator (mulberry32) - the same stars and snow each time
function random(seed) {
    let state = seed;
    return () => {
        state = (state + 0x6D2B79F5) | 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}


// The numbers 0 through count - 1
const range = (count) => [...Array(count).keys()];


// A scene's unique IDs, for its gradients and masks (two scenes are on the page as one replaces the other)
function references(uid) {
    const id = (name) => `${uid}-${name}`;
    return {id, 'url': (name) => `url(#${id(name)})`};
}


// A linear gradient - top to bottom, or left to right
function linear(ref, name, stops, horizontal = false) {
    const end = horizontal ? 'x2="1" y2="0"' : 'x2="0" y2="1"';
    const stopMarkup = stops.map(([offset, color, opacity = 1]) =>
        `<stop offset="${offset}" stop-color="${color}" stop-opacity="${opacity}"/>`);
    return `<linearGradient id="${ref.id(name)}" x1="0" y1="0" ${end}>${stopMarkup.join('')}</linearGradient>`;
}


// A radial glow - a color fading out from the center
function radial(ref, name, color, opacity = 1) {
    return `<radialGradient id="${ref.id(name)}"><stop offset="0" stop-color="${color}" stop-opacity="${opacity}"/>` +
        `<stop offset="0.4" stop-color="${color}" stop-opacity="${fx(opacity * 0.45)}"/>` +
        `<stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;
}


// Twinkling stars
function stars(rand, count, top, bottom) {
    return range(count).map(() => {
        const size = fx(0.8 + rand() * 1.8);
        return `<circle class="twinkle" cx="${fx(rand() * 1600)}" cy="${fx(top + rand() * (bottom - top))}" r="${size}" ` +
            `fill="#fff" style="animation-delay:-${fx(rand() * 5)}s"/>`;
    }).join('');
}


// Falling snow
function snow(rand, count) {
    return `<g class="snowfall">${range(count).map(() => {
        const size = fx(1.5 + rand() * 3);
        return `<circle class="snow" cx="${fx(rand() * 1700 - 50)}" cy="-10" r="${size}" fill="#fff" opacity="${fx(0.5 + rand() * 0.5)}" ` +
            `style="animation-duration:${fx(7 + rand() * 8)}s;animation-delay:-${fx(rand() * 15)}s"/>`;
    }).join('')}</g>`;
}


// Floating motes - dust, flour, or spores
function motes(rand, count, box, color) {
    const [left, top, width, height] = box;
    return range(count).map(() => `<circle class="mote" cx="${fx(left + rand() * width)}" cy="${fx(top + rand() * height)}" ` +
        `r="${fx(1 + rand() * 2.5)}" fill="${color}"` +
        ` style="animation-duration:${fx(6 + rand() * 8)}s;animation-delay:-${fx(rand() * 14)}s"/>`)
        .join('');
}


// Embers, rising from a fire
function embers(rand, count, cx, cy, spread) {
    return range(count).map(() => `<circle class="ember" cx="${fx(cx + (rand() - 0.5) * spread)}" cy="${fx(cy - rand() * 80)}" ` +
        `r="${fx(1.5 + rand() * 3)}" fill="${rand() < 0.5 ? '#ffd27a' : '#ff8a3d'}" ` +
        `style="animation-duration:${fx(2 + rand() * 3)}s;animation-delay:-${fx(rand() * 5)}s"/>`).join('');
}


// A flame's shape - from its base (cx, base), width wide and height tall
function flamePath(cx, base, width, height) {
    return `M${fx(cx)} ${fx(base)} C${fx(cx - width)} ${fx(base - 2)} ${fx(cx - width * 0.8)} ${fx(base - height * 0.55)} ` +
        `${fx(cx)} ${fx(base - height)} C${fx(cx + width * 0.8)} ${fx(base - height * 0.55)} ${fx(cx + width)} ${fx(base - 2)} ` +
        `${fx(cx)} ${fx(base)}Z`;
}


// A flickering flame - its layers, from the outside in
function flame(cx, base, width, height, colors = ['#ff6a1f', '#ffb347', '#fff1c1']) {
    return colors.map((color, ix) => `<path class="flicker" d="${flamePath(cx, base, width * (1 - ix * 0.3), height * (1 - ix * 0.25))}" ` +
        `fill="${color}" style="animation-delay:-${fx(ix * 0.37)}s"/>`).join('');
}


// A gear's outline - its teeth around its rim
function gearPoints(cx, cy, radius, teeth) {
    const points = [];
    const step = (Math.PI * 2) / teeth;
    for (let ix = 0; ix < teeth; ix++) {
        for (const [offset, distance] of [[-0.3, radius * 0.8], [-0.17, radius], [0.17, radius], [0.3, radius * 0.8]]) {
            const angle = (ix + offset) * step;
            points.push(`${fx(cx + Math.cos(angle) * distance)},${fx(cy + Math.sin(angle) * distance)}`);
        }
    }
    return points.join(' ');
}


// A gear, with its hub
function gear(cx, cy, radius, teeth, color, extra = '') {
    return `<g ${extra}><polygon points="${gearPoints(cx, cy, radius, teeth)}" fill="${color}" stroke="#2a1d0c" stroke-width="2"/>` +
        `<circle cx="${cx}" cy="${cy}" r="${fx(radius * 0.55)}" fill="none" stroke="#2a1d0c" stroke-width="3" opacity="0.5"/>` +
        `<circle cx="${cx}" cy="${cy}" r="${fx(radius * 0.18)}" fill="#2a1d0c"/></g>`;
}


// A jagged edge of rock - from left to right along y, out by depth (down for a ceiling, up for a floor)
function rockEdge(rand, top, depth, floor) {
    const points = [];
    for (let px = 0; px <= 1600; px += 80) {
        points.push(`${px},${fx(top + (floor ? -1 : 1) * depth * (0.4 + rand() * 0.6))}`);
    }
    const edge = floor ? '1600,900 0,900' : '1600,0 0,0';
    return `${points.join(' ')} ${edge}`;
}


// A cave's ceiling and floor
function cave(rand, ceiling, floor, colors) {
    const [back, rock, edge] = colors;
    return `<rect width="1600" height="900" fill="${back}"/>` +
        `<polygon points="${rockEdge(rand, 0, ceiling, false)}" fill="${rock}"/>` +
        `<polygon points="${rockEdge(rand, ceiling * 0.6, ceiling * 0.4, false)}" fill="${edge}" opacity="0.5"/>` +
        `<polygon points="${rockEdge(rand, 900, 900 - floor, true)}" fill="${rock}"/>`;
}


// A hanging root
function root(rand, px, length) {
    const sway = fx((rand() - 0.5) * 60);
    return `<path d="M${px} 0 C${fx(px + sway)} ${fx(length * 0.4)} ${fx(px - sway)} ${fx(length * 0.7)} ${fx(px + sway / 2)} ${length}" ` +
        `fill="none" stroke="#3a2617" stroke-width="${fx(3 + rand() * 5)}" stroke-linecap="round"/>`;
}


// A house in the square - its walls, roof, snow, chimney, and windows (lit once the Heartfire is home)
function house(left, width, height, roof, color, lit, index) {
    const base = 640;
    const top = base - height;
    const right = left + width;
    const middle = left + width / 2;
    const windows = [left + width * 0.28, left + width * 0.72].map((px, ix) => {
        const delay = fx(1.2 + index * 0.45 + ix * 0.25);
        const glass = lit ? `class="window-wake" fill="#ffcf6b" style="animation-delay:${delay}s"` : 'fill="#121830"';
        return `<rect x="${fx(px - 16)}" y="${fx(top + height * 0.35)}" width="32" height="36" rx="3" ${glass}/>` +
            `<path d="M${fx(px)} ${fx(top + height * 0.35)} v36 M${fx(px - 16)} ${fx(top + height * 0.35 + 18)} h32" stroke="#0b0f1e"` +
            ` stroke-width="3"/>`;
    }).join('');
    const smoke = lit ? `<g class="smoke" style="animation-delay:${fx(index * 0.7)}s">` +
        `<circle cx="${fx(right - 30)}" cy="${fx(top - roof - 50)}" ` +
        `r="14" fill="#c9d1e6" opacity="0.4"/><circle cx="${fx(right - 22)}" cy="${fx(top - roof - 80)}" r="18" fill="#c9d1e6" ` +
        'opacity="0.25"/></g>' : '';
    return `${smoke}<rect x="${fx(right - 42)}" y="${fx(top - roof - 30)}" width="24" height="60" fill="#3a3f57"/>` +
        `<rect x="${left}" y="${top}" width="${width}" height="${height}" fill="${color}"/>` +
        `<polygon points="${left - 14},${top} ${middle},${top - roof} ${right + 14},${top}" fill="#2a2440"/>` +
        `<polyline points="${left - 14},${top} ${middle},${top - roof} ${right + 14},${top}" fill="none" stroke="#e4ecf8"` +
        ' stroke-width="9" stroke-linejoin="round"/>' +
        `${windows}<rect x="${fx(middle - 15)}" y="${fx(base - 52)}" width="30" height="52" fill="#1d1528"/>`;
}


// The things the player can carry - drawn in a 100 by 100 box
const ITEMS = {
    'lantern': (flags) => {
        const heart = flags.heartfire === true;
        const lit = flags.lanternLit === true;
        const glowColor = heart ? '#ffd23f' : '#ffb347';
        const colors = heart ? ['#ffb000', '#ffe066', '#fffbe0'] : ['#ff6a1f', '#ffb347', '#fff1c1'];
        return `${lit ? `<circle class="glow" cx="50" cy="56" r="${heart ? 50 : 40}" fill="${glowColor}" opacity="0.3"/>` : ''}` +
            '<path d="M37 22 a13 13 0 0 1 26 0" fill="none" stroke="#8a6a35" stroke-width="4"/>' +
            '<path d="M30 24 h40 l-7 11 h-26z" fill="#c9a227" stroke="#6b5220" stroke-width="2"/>' +
            `<rect x="33" y="35" width="34" height="40" rx="3" fill="${lit ? '#ffe7a8' : '#30405a'}" opacity="${lit ? 0.55 : 0.8}"/>` +
            `${lit ? flame(50, 70, 10, heart ? 34 : 26, colors) : ''}` +
            '<path d="M33 35 v40 M67 35 v40 M50 35 v6" stroke="#8a6a35" stroke-width="3"/>' +
            '<path d="M28 75 h44 l-5 10 h-34z" fill="#b08d2f" stroke="#6b5220" stroke-width="2"/>';
    },
    'tinderbox': () => '<rect x="18" y="42" width="64" height="38" rx="4" fill="#7a4b2a" stroke="#3d2413" stroke-width="3"/>' +
        '<path d="M14 42 l8 -12 h56 l8 12z" fill="#94603a" stroke="#3d2413" stroke-width="3"/>' +
        '<polygon points="34,50 46,47 50,58 38,64" fill="#8d9bab" stroke="#4a5563" stroke-width="2"/>' +
        '<path d="M56 56 a10 8 0 1 1 18 0 h-4 a6 4 0 1 0 -10 0z" fill="#566170"/>',
    'flute': () => '<g transform="rotate(-30 50 50)"><rect x="6" y="44" width="88" height="12" rx="6" fill="#a8743f" stroke="#5c3b1c" ' +
        'stroke-width="2"/><rect x="6" y="44" width="10" height="12" rx="4" fill="#5c3b1c"/>' +
        `${[34, 46, 58, 70, 82].map((px) => `<circle cx="${px}" cy="50" r="2.6" fill="#3a2410"/>`).join('')}</g>`,
    'bell': () => '<rect x="45" y="8" width="10" height="26" rx="4" fill="#6b4423" stroke="#3a2410" stroke-width="2"/>' +
        '<path d="M50 30 C32 30 30 46 29 62 C28 72 20 76 18 80 H82 C80 76 72 72 71 62 C70 46 68 30 50 30Z" fill="#d7dde6" ' +
        'stroke="#7d8899" stroke-width="2"/><path d="M38 40 C36 52 35 64 32 74" stroke="#fff" stroke-width="4" opacity="0.6" ' +
        'fill="none"/><circle cx="50" cy="86" r="6" fill="#9aa5b5"/>',
    'paddle': () => '<g transform="rotate(35 50 50)"><rect x="47" y="-6" width="6" height="74" rx="3" fill="#9c6b3c" stroke="#5c3b1c" ' +
        'stroke-width="1.5"/><path d="M50 62 C40 66 38 84 42 104 H58 C62 84 60 66 50 62Z" fill="#b07a45" stroke="#5c3b1c" ' +
        'stroke-width="2"/><rect x="46" y="-8" width="8" height="10" rx="3" fill="#5c3b1c"/></g>',
    'sapphire': () => '<circle class="glow" cx="50" cy="50" r="40" fill="#4f8cff" opacity="0.25"/>' +
        '<polygon points="50,14 78,32 78,66 50,86 22,66 22,32" fill="#1f4fbf" stroke="#0c2466" stroke-width="2"/>' +
        '<polygon points="50,14 78,32 50,48 22,32" fill="#4f8cff"/><polygon points="50,48 78,66 50,86" fill="#163b94"/>' +
        '<path class="twinkle" d="M50 30 V66 M34 39 L66 57 M66 39 L34 57" stroke="#e6f0ff" stroke-width="2.5" stroke-linecap="round" ' +
        'opacity="0.85"/>',
    'gear': () => gear(50, 50, 40, 10, '#c9a227'),
    'hourglass': () => '<rect x="22" y="10" width="56" height="10" rx="3" fill="#d4a72c" stroke="#7a5a14" stroke-width="2"/>' +
        '<rect x="22" y="80" width="56" height="10" rx="3" fill="#d4a72c" stroke="#7a5a14" stroke-width="2"/>' +
        '<path d="M30 20 C30 40 46 44 46 50 C46 56 30 60 30 80 H70 C70 60 54 56 54 50 C54 44 70 40 70 20Z" fill="#dff3ff" ' +
        'opacity="0.55" stroke="#9fb7c9" stroke-width="2"/><path d="M36 28 H64 C60 38 52 42 50 47 C48 42 40 38 36 28Z" fill="#e8c26a"/>' +
        '<path d="M50 50 V76" stroke="#e8c26a" stroke-width="2"/><path d="M36 80 C40 70 60 70 64 80Z" fill="#e8c26a"/>' +
        '<path d="M24 20 V80 M76 20 V80" stroke="#b58a1e" stroke-width="4"/>'
};


/**
 * Draw a thing the player can carry - for the inventory
 *
 * @param {string} id - The thing's ID
 * @param {Object} flags - The game's flags (the lantern is drawn lit, or with the Heartfire)
 * @returns {string} The SVG markup
 */
export function item(id, flags) {
    return `<svg viewBox="0 0 100 100" aria-hidden="true">${ITEMS[id](flags)}</svg>`;
}


// Where each thing the player can carry is drawn in its first room - [room, x, y, size]
const HOMES = {
    'lantern': ['cottage', 1000, 478, 1.8],
    'tinderbox': ['cottage', 1290, 560, 0.9],
    'flute': ['chapel', 800, 492, 1.2],
    'bell': ['belfry', 1060, 590, 1.1],
    'paddle': ['cellar', 1040, 520, 3.4],
    'sapphire': ['crystals', 720, 650, 0.9],
    'gear': ['crystals', 900, 660, 0.9],
    'hourglass': ['library', 940, 470, 1.1]
};


// Where things the player drops are drawn
const FLOOR = [[800, 660], [660, 650], [940, 655], [540, 670], [1060, 670], [730, 690], [870, 690], [600, 700]];


// The things the player can carry that are here
function things(view) {
    let slot = 0;
    return view.things.filter((id) => THINGS[id].portable).map((id) => {
        const [home, homeX, homeY, homeSize] = HOMES[id];
        let [px, py, size] = [homeX, homeY, homeSize];
        if (home !== view.room) {
            [px, py] = FLOOR[slot % FLOOR.length];
            size = 0.9;
            slot += 1;
        }
        return `<g class="thing" data-thing="${id}"><g transform="translate(${fx(px - 50 * size)} ${fx(py - 50 * size)}) scale(${size})">` +
            `${ITEMS[id](view.flags)}</g></g>`;
    }).join('');
}


// The crystal wall's columns - [x, top]
const COLUMNS = [[560, 330], [620, 230], [680, 170], [740, 120], [800, 100], [860, 130], [920, 180], [980, 250], [1040, 340]];


// The library's books' colors
const BOOKS = ['#7a2a2a', '#2a4a7a', '#2a6a4a', '#7a6a2a', '#5a2a6a'];


// The scenes - each draws its room from the view
const SCENES = {
    'square': (view, ref) => {
        const rand = random(11);
        const lit = view.flags.hearthLit === true;
        const fire = lit ? `<circle cx="800" cy="610" r="520" fill="${ref.url('fire')}" class="glow"/>` +
            `${flame(800, 690, 90, 150)}${embers(rand, 24, 800, 600, 160)}`
            : '<path d="M720 690 q40 -26 80 -6 q40 -20 80 6z" fill="#3a3a44"/>';
        return `<defs>${linear(ref, 'sky', [['0', '#060b1f'], ['0.6', '#18244d'], ['1', '#3a4d80']])}` +
            `${radial(ref, 'moon', '#e8ecff', 0.5)}${radial(ref, 'fire', '#ffa63d', 0.7)}` +
            `${linear(ref, 'snow', [['0', '#c9d4e8'], ['1', '#7d8fb3']])}` +
            `${linear(ref, 'stone', [['0', '#6b7390'], ['1', '#434a66']])}</defs>` +
            `<rect width="1600" height="900" fill="${ref.url('sky')}"/>${stars(rand, 80, 0, 380)}` +
            `<circle cx="1010" cy="140" r="190" fill="${ref.url('moon')}"/><circle cx="1010" cy="140" r="46" fill="#f4f1de"/>` +
            '<circle cx="996" cy="128" r="9" fill="#dcd8c0"/><circle cx="1022" cy="152" r="6" fill="#dcd8c0"/>' +
            '<path d="M0 470 C180 400 360 430 520 395 C700 355 860 420 1040 385 C1220 350 1400 410 1600 375 V900 H0Z" fill="#26345f"/>' +
            '<path d="M0 470 C180 400 360 430 520 395 C700 355 860 420 1040 385 C1220 350 1400 410 1600 375" fill="none" ' +
            'stroke="#a9b8dc" stroke-width="10" opacity="0.4"/>' +
            // The mill, up the lane to the north
            '<rect x="940" y="345" width="76" height="70" fill="#3b3550"/><polygon points="930,345 978,305 1026,345" fill="#2a2440"/>' +
            '<circle cx="1036" cy="392" r="30" fill="none" stroke="#2a2440" stroke-width="7"/>' +
            `${house(70, 230, 150, 80, '#4d4062', lit, 0)}${house(330, 170, 190, 70, '#574a6b', lit, 1)}` +
            `${house(1430, 200, 160, 70, '#4d4062', lit, 4)}` +
            // The chapel, to the east
            '<rect x="1110" y="420" width="290" height="220" fill="#5a5370"/><polygon points="1096,420 1255,330 1414,420"' +
            ' fill="#2a2440"/>' +
            '<polyline points="1096,420 1255,330 1414,420" fill="none" stroke="#e4ecf8" stroke-width="9"/>' +
            '<rect x="1200" y="190" width="110" height="200" fill="#625a7a"/><polygon points="1190,190 1255,70 1320,190" fill="#2a2440"/>' +
            '<path d="M1235 300 v-40 a20 20 0 0 1 40 0 v40z" fill="#141a30"/><path d="M1225 640 v-90 a30 30 0 0 1 60 0 v90z"' +
            ' fill="#1d1528"/>' +
            `<path d="M1150 560 v-60 a22 22 0 0 1 44 0 v60z" ${lit ? 'class="window-wake" fill="#ffcf6b" style="animation-delay:3s"' :
                'fill="#141a30"'}/>` +
            `<path d="M1316 560 v-60 a22 22 0 0 1 44 0 v60z" ${lit ? 'class="window-wake" fill="#ffcf6b" style="animation-delay:3.3s"' :
                'fill="#141a30"'}/>` +
            `<path d="M0 640 C300 612 500 650 800 632 C1100 614 1300 650 1600 622 V900 H0Z" fill="${ref.url('snow')}"/>` +
            `${range(9).map((ix) => `<ellipse cx="${300 + ix * 52}" cy="${fx(700 + (ix % 2) * 14 + ix * 2)}" ` +
                'rx="9" ry="5" fill="#8c9bbd"/>')
                .join('')}` +
            // The great hearth
            `<rect x="590" y="690" width="420" height="34" rx="6" fill="${ref.url('stone')}"/>` +
            '<polygon points="752,470 848,470 836,330 764,330" fill="#555c78"/><rect x="752" y="318" width="96" height="18"' +
            ' fill="#6b7390"/>' +
            '<polyline points="752,318 848,318" stroke="#e4ecf8" stroke-width="8"/>' +
            `<path d="M640 690 V500 Q640 470 670 470 H930 Q960 470 960 500 V690 H905 V600 A105 105 0 0 0 695 600 V690Z" ` +
            `fill="${ref.url('stone')}" stroke="#343a55" stroke-width="3"/>` +
            '<path d="M695 690 V600 A105 105 0 0 1 905 600 V690Z" fill="#0c0e18"/>' +
            '<path d="M640 540 H695 M905 540 H960 M640 620 H695 M905 620 H960 M700 470 V500 M800 470 V495 M900 470 V500" ' +
            'stroke="#343a55" stroke-width="3"/>' +
            '<polyline points="636,472 964,472" stroke="#e4ecf8" stroke-width="10" stroke-linecap="round"/>' +
            '<circle cx="800" cy="520" r="18" fill="none" stroke="#c9a227" stroke-width="4"/>' +
            `${range(8).map((ix) => `<path d="M800 520 l${fx(Math.cos(ix * Math.PI / 4) * 30)} ${fx(Math.sin(ix * Math.PI / 4) * 30)}" ` +
                'stroke="#c9a227" stroke-width="3"/>').join('')}` +
            `<g data-part="hearth">${fire}</g>` +
            // Martha, the elder
            '<g transform="translate(500 500)">' +
            '<path d="M0 220 C-6 150 -10 90 10 40 C20 10 50 0 64 10 C82 24 84 60 88 100 C92 150 96 190 104 220Z" fill="#4a3b5c"/>' +
            '<path d="M24 36 C30 14 60 12 66 34 C70 52 60 70 44 70 C30 70 20 56 24 36Z" fill="#1a1424"/>' +
            '<ellipse cx="46" cy="50" rx="13" ry="16" fill="#e2c6b0"/><path d="M38 47 h5 M50 47 h5" stroke="#5a4038" stroke-width="2"/>' +
            '<path d="M10 90 C40 110 70 110 92 92 L96 120 C70 140 30 136 6 118Z" fill="#7a5a86"/>' +
            `<path d="M-10 40 L-24 222" stroke="#6b4a2e" stroke-width="6" stroke-linecap="round"/>${lit ?
                '<path d="M88 100 C92 150 96 190 104 220" stroke="#ffb347" stroke-width="4" fill="none" opacity="0.6"/>' : ''}</g>` +
            `${snow(rand, 70)}`;
    },

    'cottage': (view, ref) => {
        const rand = random(12);
        const open = view.flags.chestOpen === true;
        const lid = open ? '<path d="M1230 560 L1250 470 H1490 L1470 560Z" fill="#6e4426" stroke="#3d2413" stroke-width="4"/>' +
            '<rect x="1240" y="560" width="230" height="28" fill="#1c120b"/>'
            : '<path d="M1230 590 C1230 540 1470 540 1470 590Z" fill="#7d4f2c" stroke="#3d2413" stroke-width="4"/>';
        return `<defs>${linear(ref, 'wall', [['0', '#3d2c20'], ['1', '#241911']])}` +
            `${linear(ref, 'night', [['0', '#0b1430'], ['1', '#2b3d6e']])}` +
            `${linear(ref, 'beam', [['0', '#cfe0ff', 0.16], ['1', '#cfe0ff', 0]])}</defs>` +
            `<rect width="1600" height="900" fill="${ref.url('wall')}"/>` +
            `${range(17).map((ix) => `<path d="M${ix * 100} 0 V720" stroke="#1d140d" stroke-width="3"/>`).join('')}` +
            '<rect y="40" width="1600" height="44" fill="#1b120b"/><rect x="160" width="40" height="720" fill="#20160e"/>' +
            '<rect x="1400" width="40" height="720" fill="#20160e"/>' +
            // The window
            `<rect x="680" y="150" width="240" height="240" fill="${ref.url('night')}"/><g clip-path="url(#${ref.id('pane')})">` +
            `${stars(rand, 14, 150, 390).replaceAll('cx="', 'data-x="')}</g>` +
            `<clipPath id="${ref.id('pane')}"><rect x="680" y="150" width="240" height="240"/></clipPath>` +
            `<g clip-path="url(#${ref.id('pane')})">${range(14).map(() => `<circle class="twinkle" cx="${fx(690 + rand() * 220)}" ` +
                `cy="${fx(160 + rand() * 150)}" r="1.6" fill="#fff" style="animation-delay:-${fx(rand() * 4)}s"/>`).join('')}` +
            `${range(16).map(() => `<circle class="snow-slow" cx="${fx(680 + rand() * 240)}" cy="140" ` +
                `r="${fx(2 + rand() * 2)}" fill="#fff" ` +
                `style="animation-delay:-${fx(rand() * 8)}s"/>`).join('')}` +
            '<path d="M680 350 C760 330 840 360 920 340 V390 H680Z" fill="#c9d4e8"/></g>' +
            '<path d="M800 150 V390 M680 270 H920" stroke="#3d2c20" stroke-width="12"/>' +
            '<rect x="670" y="140" width="260" height="260" fill="none" stroke="#5a4030" stroke-width="16"/>' +
            '<path d="M680 150 l40 0 l-40 40z M920 390 l-40 0 l40 -40z" fill="#e8f0ff" opacity="0.5"/>' +
            `<polygon points="680,390 920,390 1180,900 520,900" fill="${ref.url('beam')}"/>` +
            '<rect y="720" width="1600" height="180" fill="#2c1e14"/>' +
            `${range(8).map((ix) => `<path d="M0 ${740 + ix * 24} H1600" stroke="#1d140d" stroke-width="2"/>`).join('')}` +
            // The bed
            '<rect x="120" y="540" width="40" height="190" fill="#4a3020"/><rect x="140" y="600" width="400" height="100"' +
            ' fill="#5c3b25"/>' +
            '<path d="M180 560 C260 540 420 545 540 570 V640 H180Z" fill="#3e5a8a"/>' +
            `${range(4).map((ix) => `<rect x="${236 + ix * 74}" y="${584 - ix * 2}" width="36" height="36" fill="#b04a3a" opacity="0.7"/>`)
                .join('')}` +
            '<ellipse cx="190" cy="570" rx="46" ry="26" fill="#e8e0d0"/>' +
            // The workbench, and its tools
            '<rect x="860" y="540" width="400" height="30" fill="#7d5434"/><rect x="880" y="570" width="24" height="150" fill="#5c3b25"/>' +
            '<rect x="1216" y="570" width="24" height="150" fill="#5c3b25"/><rect x="880" y="660" width="360" height="14"' +
            ' fill="#4a3020"/>' +
            '<path d="M1100 420 l20 70 M1110 420 h30" stroke="#8d9bab" stroke-width="8" stroke-linecap="round"/>' +
            '<path d="M1180 430 l-10 70 M1170 430 l20 0" stroke="#8d9bab" stroke-width="6" stroke-linecap="round"/>' +
            // The chest
            `<g data-part="chest"><rect x="1230" y="588" width="240" height="132" rx="6" fill="#7d4f2c" stroke="#3d2413"` +
            ` stroke-width="4"/>` +
            '<path d="M1290 588 V720 M1410 588 V720" stroke="#4b5563" stroke-width="10"/>' +
            `<rect x="1338" y="610" width="24" height="30" rx="4" fill="#c9a227"/>${lid}</g>` +
            `${motes(rand, 24, [600, 400, 500, 450], '#dfe9ff')}`;
    },

    'chapel': (view, ref) => {
        const rand = random(13);
        const window = (cx, colors) => `<path d="M${cx - 55} 460 V230 A55 55 0 0 1 ${cx + 55} 230 V460Z" fill="#0e1430"/>` +
            `${colors.map((color, ix) => `<rect x="${cx - 50 + (ix % 2) * 50}" y="${200 + Math.floor(ix / 2) * 65}" ` +
                `width="50" height="65" fill="${color}" opacity="0.55"/>`).join('')}` +
            `<path d="M${cx - 55} 460 V230 A55 55 0 0 1 ${cx + 55} 230 V460Z" fill="none" stroke="#2a2a3c" stroke-width="10"/>` +
            `<path d="M${cx} 175 V460 M${cx - 55} 265 H${cx + 55} M${cx - 55} 330 H${cx + 55} M${cx - 55} 395 H${cx + 55}" ` +
            'stroke="#2a2a3c" stroke-width="5"/>';
        const pew = (top, scale) => `<g transform="translate(0 ${top}) scale(1 ${scale})">` +
            '<polygon points="140,0 640,0 640,40 120,40" fill="#4a3020"/><rect x="120" y="40" width="520" height="16" fill="#2c1c12"/>' +
            '<polygon points="960,0 1460,0 1480,40 960,40" fill="#4a3020"/><rect x="960" y="40" width="520" height="16"' +
            ' fill="#2c1c12"/></g>';
        return `<defs>${linear(ref, 'wall', [['0', '#262a40'], ['1', '#171a28']])}` +
            `${linear(ref, 'beam', [['0', '#b8c8ff', 0.2], ['1', '#b8c8ff', 0]])}` +
            `${linear(ref, 'cloth', [['0', '#f2efe6'], ['1', '#bdb8aa']])}</defs>` +
            `<rect width="1600" height="900" fill="${ref.url('wall')}"/>` +
            '<path d="M0 120 L800 20 L1600 120" fill="none" stroke="#141624" stroke-width="40"/>' +
            `${[300, 600, 900, 1200].map((px) => `<path d="M${px} 40 V0" stroke="#141624" stroke-width="20"/>`).join('')}` +
            `${window(560, ['#3a5aa8', '#a83a4a', '#c9a227', '#3a8a6a', '#6a3aa8', '#3a5aa8', '#a83a4a', '#c9a227'])}` +
            `${window(800, ['#c9a227', '#3a5aa8', '#a83a4a', '#c9a227', '#3a8a6a', '#a83a4a', '#3a5aa8', '#6a3aa8'])}` +
            `${window(1040, ['#3a8a6a', '#a83a4a', '#3a5aa8', '#c9a227', '#a83a4a', '#6a3aa8', '#c9a227', '#3a5aa8'])}` +
            `<polygon points="500,460 1100,460 1300,900 300,900" fill="${ref.url('beam')}"/>` +
            '<rect y="640" width="1600" height="260" fill="#202334"/>' +
            // The altar, with its cold candles
            `<rect x="660" y="500" width="280" height="150" fill="#4b4f66"/><rect x="640" y="490" width="320" height="22"` +
            ` fill="${ref.url('cloth')}"/>` +
            '<path d="M700 512 V600 L730 580 L760 600 V512 M840 512 V600 L870 580 L900 600 V512" fill="#e8e2d0"/>' +
            '<rect x="676" y="430" width="14" height="60" fill="#ece6d4"/><rect x="910" y="430" width="14" height="60" fill="#ece6d4"/>' +
            '<path d="M683 430 v-10 M917 430 v-10" stroke="#222" stroke-width="2"/>' +
            `${pew(700, 1)}${pew(780, 1.15)}` +
            // The stairs to the tower
            `${range(7).map((ix) => `<rect x="${1330 + ix * 30}" y="${620 - ix * 60}" width="${270 - ix * 30}" height="60" ` +
                `fill="${ix % 2 ? '#3b3f55' : '#45495f'}"/>`).join('')}` +
            '<path d="M1500 220 V120 a50 50 0 0 1 100 0 V220z" fill="#0a0b12"/>' +
            `${motes(rand, 30, [480, 300, 640, 500], '#e6ecff')}`;
    },

    'belfry': (view, ref) => {
        const rand = random(14);
        return `<defs>${linear(ref, 'sky', [['0', '#050a1c'], ['1', '#2a3a6a']])}` +
            `${linear(ref, 'bronze', [['0', '#a77a3a'], ['0.45', '#e0b56a'], ['1', '#6b4a1e']], true)}</defs>` +
            `<rect width="1600" height="900" fill="${ref.url('sky')}"/>${stars(rand, 70, 0, 520)}` +
            // The town far below
            '<rect y="560" width="1600" height="340" fill="#1a2240"/>' +
            `${range(16).map((ix) => {
                const left = ix * 100 + rand() * 30;
                const top = 600 + rand() * 60;
                return `<polygon points="${fx(left)},${fx(top + 30)} ${fx(left + 45)},${fx(top)} ${fx(left + 90)},${fx(top + 30)}" ` +
                    `fill="#c9d4e8"/><rect x="${fx(left + 8)}" y="${fx(top + 30)}" width="74" height="40" fill="#2a2a46"/>`;
            }).join('')}` +
            // The tower's arches
            '<path d="M0 0 H1600 V900 H1440 V260 A640 240 0 0 0 160 260 V900 H0Z" fill="#3b3550"/>' +
            '<path d="M160 900 V260 A640 240 0 0 1 1440 260 V900" fill="none" stroke="#2a2440" stroke-width="24"/>' +
            '<rect y="680" width="1600" height="220" fill="#4a4460"/><rect y="672" width="1600" height="20" fill="#5d5675"/>' +
            '<path d="M0 760 H1600 M200 692 V900 M500 692 V900 M800 692 V900 M1100 692 V900 M1400 692 V900" stroke="#3b3550" ' +
            'stroke-width="4"/>' +
            // The great bell, and its rope
            '<rect x="770" y="0" width="60" height="110" fill="#2a2018"/><rect x="560" y="90" width="480" height="30" fill="#3a2a1e"/>' +
            '<g class="sway">' +
            `<path d="M800 110 C700 110 690 200 680 300 C672 380 630 420 610 450 H990 C970 420 928 380 920 300 C910 200 900 110 800` +
            ` 110Z" ` +
            `fill="${ref.url('bronze')}" stroke="#4a3010" stroke-width="4"/>` +
            '<rect x="600" y="440" width="400" height="22" rx="10" fill="#8a6228" stroke="#4a3010" stroke-width="3"/>' +
            '<path d="M690 300 H910" stroke="#4a3010" stroke-width="5" opacity="0.6"/>' +
            '<path d="M720 170 C708 240 700 330 670 420" stroke="#fff3c8" stroke-width="10" opacity="0.35" fill="none"/>' +
            '<path d="M800 300 V475" stroke="#4a3010" stroke-width="10"/><circle cx="800" cy="485" r="20" fill="#5a3c14"/>' +
            '<path d="M640 455 C620 520 600 600 590 690" stroke="#c8a878" stroke-width="10" fill="none"/></g>' +
            `${snow(rand, 40)}`;
    },

    'millyard': (view, ref) => {
        const rand = random(15);
        return `<defs>${linear(ref, 'sky', [['0', '#060b1f'], ['1', '#33467a']])}` +
            `${linear(ref, 'snow', [['0', '#c9d4e8'], ['1', '#7d8fb3']])}` +
            `${linear(ref, 'ice', [['0', '#3a6a9a'], ['1', '#1c3a5c']])}</defs>` +
            `<rect width="1600" height="900" fill="${ref.url('sky')}"/>${stars(rand, 70, 0, 400)}` +
            '<path d="M0 500 C300 430 600 470 900 440 C1200 410 1400 460 1600 430 V900 H0Z" fill="#26345f"/>' +
            // The mill
            '<rect x="520" y="330" width="420" height="320" fill="#55506a"/>' +
            `${range(6).map((ix) => `<path d="M520 ${360 + ix * 50} H940" stroke="#454058" stroke-width="3"/>`).join('')}` +
            '<rect x="500" y="250" width="460" height="90" fill="#5d4632"/><polygon points="480,250 730,120 980,250" fill="#2a2440"/>' +
            '<polyline points="480,250 730,120 980,250" fill="none" stroke="#e4ecf8" stroke-width="12" stroke-linejoin="round"/>' +
            '<path d="M680 650 V540 a50 50 0 0 1 100 0 V650z" fill="#1d1528"/><rect x="580" y="380" width="56" height="60"' +
            ' fill="#121830"/>' +
            '<rect x="830" y="380" width="56" height="60" fill="#121830"/>' +
            // The water wheel, still turning in the stream
            '<g transform="translate(1100 470)"><g class="wheel"><circle r="190" fill="none" stroke="#4a3a2a" stroke-width="22"/>' +
            '<circle r="120" fill="none" stroke="#4a3a2a" stroke-width="10"/><circle r="26" fill="#3a2a1e"/>' +
            `${range(12).map((ix) => {
                const angle = (ix * Math.PI) / 6;
                const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
                return `<path d="M0 0 L${fx(cos * 190)} ${fx(sin * 190)}" stroke="#4a3a2a" stroke-width="9"/>` +
                    `<rect x="-10" y="-30" width="20" height="60" fill="#5d4632" ` +
                    `transform="translate(${fx(cos * 200)} ${fx(sin * 200)}) rotate(${fx((angle * 180) / Math.PI)})"/>`;
            }).join('')}</g></g>` +
            // Icicles along the mill's eaves
            `${range(14).map((ix) => `<polygon points="${504 + ix * 32},250 ${512 + ix * 32},${276 + (ix % 3) * 16} ` +
                `${520 + ix * 32},250" fill="#dff1ff" opacity="0.85"/>`).join('')}` +
            // The snow, the stream, and the lane
            `<path d="M0 640 C300 620 600 660 960 650 C1200 640 1400 650 1600 640 V900 H0Z" fill="${ref.url('snow')}" opacity="0.95"/>` +
            `<path d="M940 680 C1100 650 1300 680 1600 660 V760 C1300 780 1100 760 940 790Z" fill="${ref.url('ice')}"/>` +
            `${range(4).map((ix) => `<path class="flow" d="M960 ${700 + ix * 20} C1100 ${676 + ix * 20} 1300 ${704 + ix * 20} 1600 ` +
                `${684 + ix * 20}" stroke="#e8f6ff" stroke-width="3" fill="none" stroke-dasharray="40 70" opacity="0.6"/>`).join('')}` +
            '<path d="M730 650 C720 740 700 820 680 900 H920 C880 820 840 740 780 650Z" fill="#a9b6d1"/>' +
            `${range(6).map((ix) => `<rect x="${200 + ix * 70}" y="${600 + ix * 4}" width="12" height="70" fill="#4a3a2a"/>`).join('')}` +
            '<path d="M200 615 L620 640" stroke="#4a3a2a" stroke-width="6"/>' +
            `${snow(rand, 60)}`;
    },

    'mill': (view, ref) => {
        const rand = random(16);
        const moved = view.flags.sacksMoved === true;
        const sack = (px, py, angle) => `<g transform="translate(${px} ${py}) rotate(${angle})"><path d="M-70 50 C-80 0 -60 -50 -40 -56 ` +
            'L-20 -70 L20 -70 L40 -56 C60 -50 80 0 70 50Z" fill="#a8885a" stroke="#6b5230" stroke-width="3"/>' +
            '<path d="M-30 -56 Q0 -46 30 -56" stroke="#6b5230" stroke-width="4" fill="none"/></g>';
        const sacks = moved ? `${sack(260, 700, -8)}${sack(380, 690, 6)}${sack(310, 610, -2)}`
            : `${sack(600, 700, -6)}${sack(740, 705, 4)}${sack(880, 700, -3)}${sack(670, 610, 2)}${sack(810, 615, -5)}`;
        const hatch = view.flags.trapdoorOpen === true ? '<polygon points="640,700 960,700 1000,790 600,790" fill="#050404"/>' +
            '<path d="M720 790 L740 700 M880 790 L860 700 M733 730 H867 M726 760 H874" stroke="#5c3b25" stroke-width="8"/>' +
            '<polygon points="640,700 960,700 940,560 660,560" fill="#5c3b25" stroke="#2c1c12" stroke-width="4"/>'
            : '<polygon points="640,700 960,700 1000,790 600,790" fill="#5c3b25" stroke="#2c1c12" stroke-width="4"/>' +
            '<path d="M700 700 L680 790 M780 700 L772 790 M860 700 L868 790" stroke="#2c1c12" stroke-width="3"/>' +
            '<circle cx="800" cy="755" r="16" fill="none" stroke="#6b7280" stroke-width="6"/>';
        return `<defs>${linear(ref, 'wall', [['0', '#3a3040'], ['1', '#221c26']])}` +
            `${linear(ref, 'stone', [['0', '#8a8a96'], ['1', '#55556a']])}` +
            `${linear(ref, 'beam', [['0', '#dfe8ff', 0.22], ['1', '#dfe8ff', 0]])}</defs>` +
            `<rect width="1600" height="900" fill="${ref.url('wall')}"/>` +
            `${range(9).map((ix) => `<rect x="${ix * 200 - 20}" y="0" width="34" height="660" fill="#2a2230"/>`).join('')}` +
            '<rect y="70" width="1600" height="40" fill="#2a2230"/><rect x="1180" y="150" width="120" height="100" fill="#1a2650"/>' +
            '<path d="M1240 150 V250 M1180 200 H1300" stroke="#2a2230" stroke-width="8"/>' +
            `<polygon points="1180,250 1300,250 900,900 400,900" fill="${ref.url('beam')}"/>` +
            '<rect y="640" width="1600" height="260" fill="#3a3038"/><ellipse cx="600" cy="800" rx="500" ry="60" fill="#e8e2d6"' +
            ' opacity="0.18"/>' +
            // The millstone
            '<rect x="790" y="110" width="20" height="300" fill="#4a3a2a"/>' +
            `<ellipse cx="800" cy="470" rx="260" ry="70" fill="#3d3d4a"/><rect x="540" y="400" width="520" height="70"` +
            ` fill="${ref.url('stone')}"/>` +
            `<ellipse cx="800" cy="400" rx="260" ry="70" fill="${ref.url('stone')}" stroke="#44445a" stroke-width="4"/>` +
            '<ellipse cx="800" cy="400" rx="40" ry="12" fill="#2a2a36"/>' +
            `${range(8).map((ix) => `<path d="M800 400 L${fx(800 + Math.cos(ix * Math.PI / 4) * 240)} ` +
                `${fx(400 + Math.sin(ix * Math.PI / 4) * 62)}" stroke="#66667a" stroke-width="3"/>`).join('')}` +
            '<rect x="560" y="470" width="480" height="170" fill="#4a3a2a"/><path d="M560 520 H1040 M560 580 H1040" stroke="#3a2a1e"' +
            ' stroke-width="4"/>' +
            `${moved ? `<g data-part="trapdoor">${hatch}</g>` : ''}${sacks}` +
            `${motes(rand, 40, [400, 200, 900, 600], '#f2ece0')}`;
    },

    'cellar': (view, ref) => {
        const rand = random(17);
        return `<defs>${linear(ref, 'shaft', [['0', '#d8e2ff', 0.3], ['1', '#d8e2ff', 0]])}</defs>` +
            `${cave(rand, 120, 680, ['#2e2118', '#20160f', '#3a2a1c'])}` +
            `${range(14).map((ix) => root(rand, 60 + ix * 110, 80 + rand() * 120)).join('')}` +
            // The hatch above, and its ladder
            '<rect x="420" y="40" width="200" height="40" fill="#8c95b5" opacity="0.5"/>' +
            `<polygon points="420,80 620,80 700,900 340,900" fill="${ref.url('shaft')}"/>` +
            '<path d="M450 70 L410 720 M590 70 L630 720" stroke="#6b4a2e" stroke-width="16"/>' +
            `${range(9).map((ix) => `<path d="M${fx(447 - ix * 4.4)} ${130 + ix * 68} H${fx(593 + ix * 4.4)}" ` +
                'stroke="#6b4a2e" stroke-width="12"/>')
                .join('')}` +
            // The shelves of turnips
            `${[340, 470, 600].map((py) => `<rect x="20" y="${py}" width="300" height="16" fill="#5c3b25"/>${range(5).map((ix) =>
                `<circle cx="${50 + ix * 58}" cy="${py - 22}" r="22" fill="#d8c8e8"/><path d="M${50 + ix * 58} ${py - 22} a22 22 0 0 1` +
                ` 0 -22 ` +
                `a22 22 0 0 1 0 44z" fill="#8a4a9a" opacity="0.6"/><path d="M${50 + ix * 58} ${py - 44} l-8 -20 M${50 + ix * 58}` +
                ` ${py - 44} ` +
                `l8 -22" stroke="#4a8a3a" stroke-width="4"/>`).join('')}`).join('')}` +
            // The tunnel, north
            '<path d="M1180 700 V430 C1180 330 1400 330 1400 430 V700Z" fill="#050303"/>' +
            '<path d="M1180 700 V430 C1180 330 1400 330 1400 430 V700" fill="none" stroke="#4a3626" stroke-width="14"/>' +
            `${motes(rand, 20, [360, 100, 320, 700], '#e6ecff')}`;
    },

    'tunnel': (view, ref) => {
        const rand = random(18);
        const hand = (px, py, angle, color) => `<g transform="translate(${px} ${py}) rotate(${angle})" fill="${color}" opacity="0.75">` +
            '<ellipse cx="0" cy="10" rx="20" ry="24"/>' +
            `${[[-18, -14, -30], [-7, -26, -10], [5, -28, 5], [16, -22, 18], [24, 6, 60]].map(([hx, hy, tilt]) =>
                `<rect x="${hx - 5}" y="${hy - 18}" width="10" height="30" rx="5" ` +
                `transform="rotate(${tilt} ${hx} ${hy})"/>`).join('')}</g>`;
        return `<defs>${radial(ref, 'west', '#5dffc0', 0.45)}${radial(ref, 'east', '#5db8ff', 0.4)}</defs>` +
            `${cave(rand, 170, 690, ['#1c1612', '#120d0a', '#2a2019'])}` +
            '<path d="M0 170 C300 260 500 300 620 340 L620 620 C500 650 300 680 0 720Z" fill="#2a2019"/>' +
            '<path d="M1600 170 C1300 260 1100 300 980 340 L980 620 C1100 650 1300 680 1600 720Z" fill="#2a2019"/>' +
            // The fork - west to a green glow, east to the sound of water
            `<circle cx="660" cy="480" r="260" fill="${ref.url('west')}" class="pulse"/>` +
            `<circle cx="940" cy="480" r="260" fill="${ref.url('east')}" class="pulse" style="animation-delay:-2s"/>` +
            '<path d="M540 640 C520 520 560 400 660 370 C740 350 860 350 940 370 C1040 400 1080 520 1060 640Z" fill="#050807"/>' +
            '<path d="M560 640 C560 540 600 450 680 420 C700 470 690 560 700 640Z" fill="#0b2a20" opacity="0.8"/>' +
            '<path d="M1040 640 C1040 540 1000 450 920 420 C900 470 910 560 900 640Z" fill="#0b1c2e" opacity="0.8"/>' +
            '<path d="M690 650 C680 560 700 470 740 420 C770 390 830 390 860 420 C900 470 920 560 910 650Z" fill="#2a2019"/>' +
            '<path d="M740 420 C770 390 830 390 860 420" stroke="#4a3a2c" stroke-width="6" fill="none"/>' +
            // The handprints
            `${hand(240, 420, -12, '#d9a066')}${hand(330, 470, 8, '#e8d8c0')}${hand(200, 520, -4, '#c97a4a')}` +
            `${hand(410, 400, 14, '#d9a066')}` +
            '<path d="M0 720 C400 700 600 640 800 640 C1000 640 1200 700 1600 720 V900 H0Z" fill="#17110d"/>' +
            `${range(6).map((ix) => `<circle class="drip" cx="${300 + ix * 200}" cy="${190 + (ix % 3) * 20}" r="4" fill="#9fc4e8" ` +
                `style="animation-delay:-${fx(rand() * 3)}s"/>`).join('')}`;
    },

    'grotto': (view, ref) => {
        const rand = random(19);
        const mushroom = (cx, base, width, height, delay) => `<g class="pulse" style="animation-delay:-${delay}s">` +
            `<circle cx="${cx}" cy="${base - height}" r="${width * 1.6}" fill="${ref.url('glow')}"/></g>` +
            `<path d="M${cx - width * 0.16} ${base} C${cx - width * 0.2} ${base - height * 0.5} ${cx - width * 0.1}` +
            ` ${base - height * 0.8} ` +
            `${cx - width * 0.12} ${base - height} H${cx + width * 0.12} C${cx + width * 0.1} ${base - height * 0.8} ` +
            `${cx + width * 0.2} ${base - height * 0.5} ${cx + width * 0.16} ${base}Z" fill="#cfeee0"/>` +
            `<path d="M${cx - width} ${base - height + 10} C${cx - width} ${base - height - width * 0.9} ${cx + width} ` +
            `${base - height - width * 0.9} ${cx + width} ${base - height + 10} Q${cx} ${base - height - 10} ${cx - width} ` +
            `${base - height + 10}Z" fill="${ref.url('cap')}"/>` +
            `${range(4).map((ix) => `<circle cx="${fx(cx - width * 0.55 + ix * width * 0.36)}" ` +
                `cy="${fx(base - height - width * 0.25 - (ix % 2) * 18)}" ` +
                `r="${fx(width * 0.08)}" fill="#e6fff5" opacity="0.8"/>`).join('')}`;
        const moth = (px, py, delay) => `<g class="flutter" style="animation-delay:-${delay}s"><g transform="translate(${px} ${py})">` +
            '<g class="wings"><path d="M0 0 C-16 -18 -30 -8 -22 4 C-16 12 -6 6 0 0 C6 6 16 12 22 4 C30 -8 16 -18 0 0Z" fill="#f2ecd8" ' +
            'opacity="0.9"/></g><ellipse cx="0" cy="2" rx="3" ry="8" fill="#a89a7a"/></g></g>';
        return `<defs>${radial(ref, 'glow', '#4dffc3', 0.55)}${linear(ref, 'cap', [['0', '#7dffd8'], ['1', '#1f8a6a']])}` +
            `${radial(ref, 'north', '#8ad8ff', 0.5)}</defs>` +
            `${cave(rand, 150, 700, ['#0d1a18', '#07100e', '#143029'])}` +
            `<circle cx="800" cy="380" r="200" fill="${ref.url('north')}" class="pulse"/>` +
            '<path d="M720 560 V400 C720 330 880 330 880 400 V560Z" fill="#050d14"/>' +
            `${range(4).map((ix) => `<polygon points="${750 + ix * 30},${380 + (ix % 2) * 20} ${762 + ix * 30},${330 + (ix % 2) * 20} ` +
                `${774 + ix * 30},${380 + (ix % 2) * 20}" fill="#8ad8ff" opacity="0.6"/>`).join('')}` +
            '<path d="M1500 700 V420 C1500 360 1600 360 1600 420 V700Z" fill="#050d0b"/>' +
            `${range(16).map((ix) => root(rand, 30 + ix * 100, 120 + rand() * 200)).join('')}` +
            `${mushroom(300, 720, 150, 330, 0)}${mushroom(540, 700, 80, 180, 1.3)}${mushroom(1080, 710, 110, 260, 2.1)}` +
            `${mushroom(1300, 720, 170, 380, 0.7)}${mushroom(980, 690, 50, 110, 3)}${mushroom(640, 690, 40, 90, 1.8)}` +
            `${moth(480, 300, 0)}${moth(1000, 260, 2.5)}${moth(1200, 420, 5)}${moth(700, 220, 7.5)}${moth(380, 470, 3.7)}` +
            `${motes(rand, 40, [100, 200, 1400, 500], '#7dffd8')}`;
    },

    'crystals': (view, ref) => {
        const rand = random(20);
        const shattered = view.flags.crystalsShattered === true;
        const cluster = (cx, base, size, color) => range(5).map((ix) => {
            const angle = -40 + ix * 20 + (rand() - 0.5) * 10;
            const length = size * (0.6 + rand() * 0.6);
            return `<polygon points="${-size * 0.12},0 ${-size * 0.12},${fx(-length)} 0,${fx(-length - size * 0.25)} ` +
                `${size * 0.12},${fx(-length)} ` +
                `${size * 0.12},0" fill="${color}" stroke="#e6f4ff" stroke-width="2" opacity="0.85" ` +
                `transform="translate(${cx} ${base}) rotate(${fx(angle)})"/>`;
        }).join('');
        const sparkles = range(16).map(() => `<g transform="translate(${fx(200 + rand() * 1200)} ${fx(150 + rand() * 500)})">` +
            `<path class="sparkle" d="M0 -12 L3 -3 L12 0 L3 3 L0 12 L-3 3 L-12 0 L-3 -3Z" fill="#fff"` +
            ` style="animation-delay:-${fx(rand() * 4)}s"/></g>`)
            .join('');
        const wall = shattered ? '<g data-part="shards">' +
            '<path d="M560 640 L600 300 L680 220 L760 280 L800 180 L860 260 L940 210 L1010 320 L1040 640Z" fill="#0b0a1a"/>' +
            `${range(30).map(() => `<polygon points="0,0 ${fx(10 + rand() * 30)},${fx(-6 - rand() * 14)} ` +
                `${fx(20 + rand() * 30)},${fx(rand() * 10)}" ` +
                `fill="${rand() < 0.5 ? '#9fd8ff' : '#c6a8ff'}" opacity="0.85" transform="translate(${fx(480 + rand() * 640)} ` +
                `${fx(650 + rand() * 90)}) rotate(${fx(rand() * 360)})"/>`).join('')}</g>`
            : `<circle cx="800" cy="420" r="90" fill="${ref.url('core')}" class="pulse"/>` +
            `${COLUMNS.map(([px, top], ix) =>
                `<polygon points="${px - 34},650 ${px - 34},${top + 40} ${px},${top} ${px + 34},${top + 40} ${px + 34},650" ` +
                `fill="${ref.url(ix % 2 ? 'wall' : 'wall2')}" stroke="#e6f4ff" stroke-width="2" opacity="0.82"/>` +
                `<path d="M${px} ${top} V650" stroke="#ffffff" stroke-width="2" opacity="0.35"/>`).join('')}`;
        return `<defs>${linear(ref, 'wall', [['0', '#c8ecff'], ['0.5', '#7f9bff'], ['1', '#4a2ab8']])}` +
            `${linear(ref, 'wall2', [['0', '#e0d0ff'], ['0.5', '#9a7fff'], ['1', '#3a2a98']])}${radial(ref, 'glow', '#9fd8ff', 0.4)}` +
            `${radial(ref, 'core', '#4f8cff', 0.9)}</defs>` +
            `${cave(rand, 140, 660, ['#0c0b1c', '#070612', '#1c1a3a'])}` +
            `<circle cx="800" cy="420" r="420" fill="${ref.url('glow')}"/>${wall}` +
            `${cluster(200, 700, 220, '#7fc8ff')}${cluster(380, 680, 140, '#b48cff')}${cluster(1220, 690, 160, '#9fd8ff')}` +
            `${cluster(1420, 710, 240, '#b48cff')}${cluster(300, 140, -120, '#7fc8ff')}${cluster(1300, 130, -150, '#9fd8ff')}${sparkles}`;
    },

    'riverbank': (view, ref) => {
        const rand = random(21);
        return `<defs>${linear(ref, 'water', [['0', '#0b2a3a'], ['1', '#123f52']])}</defs>` +
            `${cave(rand, 130, 520, ['#10141a', '#090b0f', '#1c222b'])}` +
            '<path d="M0 470 C300 440 600 460 900 430 C1200 400 1400 440 1600 420 V540 H0Z" fill="#161b22"/>' +
            '<path d="M640 470 V380 C640 340 720 340 720 380 V470Z" fill="#05070a" opacity="0.8"/>' +
            `<rect y="520" width="1600" height="200" fill="${ref.url('water')}"/>` +
            `${range(7).map((ix) => `<path class="flow" d="M-100 ${540 + ix * 26} C200 ${530 + ix * 26} 400 ${552 + ix * 26} ` +
                `800 ${540 + ix * 26} ` +
                `S1400 ${530 + ix * 26} 1700 ${545 + ix * 26}" stroke="#7fd0e8" stroke-width="2" fill="none"` +
                ` opacity="${fx(0.2 + (ix % 3) * 0.12)}" ` +
                `stroke-dasharray="60 90" style="animation-duration:${fx(2 + rand() * 2)}s"/>`).join('')}` +
            '<path d="M0 720 C300 700 500 690 800 700 C1100 710 1300 690 1600 700 V900 H0Z" fill="#1c222b"/>' +
            // The boat, tied to its iron ring
            '<g class="bob"><path d="M520 640 H1000 C980 700 920 720 760 720 C600 720 540 700 520 640Z" fill="#6b4a2e" stroke="#3a2614" ' +
            'stroke-width="4"/><path d="M540 660 H990" stroke="#3a2614" stroke-width="4"/><rect x="700" y="640" width="120" height="12" ' +
            'fill="#4a3220"/></g>' +
            '<circle cx="400" cy="730" r="22" fill="none" stroke="#6b7280" stroke-width="8"/><rect x="390" y="740" width="20"' +
            ' height="40" fill="#3a3f4a"/><path d="M420 726 C460 700 500 690 530 660" stroke="#b8a070" stroke-width="5" fill="none"/>';
    },

    'farbank': (view, ref) => {
        const rand = random(22);
        const solved = view.flags.riddleSolved === true;
        const face = '<g data-part="face"><ellipse cx="800" cy="300" rx="110" ry="130" fill="#6a6f80" stroke="#3a3e4a" stroke-width="5"/>' +
            '<path d="M720 260 C740 245 770 245 780 262 M820 262 C830 245 860 245 880 260" stroke="#3a3e4a" stroke-width="6"' +
            ' fill="none"/>' +
            `${solved ? '<path d="M735 285 q20 10 40 0 M825 285 q20 10 40 0" stroke="#2a2d36" stroke-width="5" fill="none"/>'
                : '<ellipse class="pulse" cx="755" cy="288" rx="20" ry="12" fill="#bff3ff"/>' +
                '<ellipse class="pulse" cx="845" cy="288" rx="20" ry="12" ' +
                'fill="#bff3ff"/><circle cx="755" cy="290" r="6" fill="#16323a"/><circle cx="845" cy="290" r="6" fill="#16323a"/>'}` +
            '<path d="M800 300 L788 352 H812Z" fill="#545866"/>' +
            `<path d="M755 385 C780 ${solved ? 400 : 392} 820 ${solved ? 400 : 392} 845 385" stroke="#2a2d36" stroke-width="7"` +
            ` fill="none"/></g>`;
        const door = solved ? '<g data-part="door"><path d="M620 760 V470 H980 V760Z" fill="#c9f2e6" class="pulse"/>' +
            '<path d="M620 760 V470 H980 V760Z" fill="#14424a" opacity="0.5"/>' +
            '<rect class="door-slab" x="620" y="470" width="360" height="290" fill="#5a5e6c" stroke="#3a3e4a" stroke-width="6"/></g>'
            : '<g data-part="door"><rect x="620" y="470" width="360" height="290" fill="#5a5e6c" stroke="#3a3e4a" stroke-width="6"/>' +
            '<path d="M800 470 V760" stroke="#3a3e4a" stroke-width="4"/>' +
            '<circle cx="800" cy="610" r="50" fill="none" stroke="#3a3e4a" stroke-width="5"/></g>';
        return `<defs>${linear(ref, 'cliff', [['0', '#2c303a'], ['1', '#1c1f26']])}${radial(ref, 'glow', '#a8f0ff', 0.25)}</defs>` +
            `<rect width="1600" height="900" fill="${ref.url('cliff')}"/>` +
            `${range(12).map(() => `<path d="M${fx(rand() * 1600)} ${fx(rand() * 700)} l${fx(rand() * 80 - 40)} ${fx(40 + rand() * 80)}" ` +
                'stroke="#14161c" stroke-width="4"/>').join('')}` +
            `<circle cx="800" cy="420" r="460" fill="${ref.url('glow')}"/>` +
            '<path d="M560 780 V160 C560 80 1040 80 1040 160 V780Z" fill="#3a3e4a"/>' +
            // The words carved above the door
            `<g opacity="0.85">${range(18).map((ix) => `<path d="M${612 + ix * 21} 150 l${fx(rand() * 10 - 5)} 18 m-6 -10 h12" ` +
                'stroke="#a8f0ff" stroke-width="3" fill="none"/>').join('')}</g>` +
            `${face}${door}` +
            '<rect y="760" width="1600" height="60" fill="#22252c"/>' +
            '<rect y="820" width="1600" height="80" fill="#0e2c3a"/>' +
            `${range(3).map((ix) => `<path class="flow" d="M-100 ${840 + ix * 20} H1700" ` +
                'stroke="#7fd0e8" stroke-width="2" stroke-dasharray="60 90" opacity="0.35"/>').join('')}` +
            '<path d="M1200 800 H1560 C1540 850 1500 860 1380 860 C1260 860 1220 850 1200 800Z" fill="#6b4a2e" stroke="#3a2614" ' +
            'stroke-width="4" class="bob"/>';
    },

    'library': (view, ref) => {
        const rand = random(23);
        const shelf = (left, width) => `<rect x="${left}" y="100" width="${width}" height="640" fill="#3a2616"/>` +
            `${[180, 300, 420, 540].map((top) => `<rect x="${left}" y="${top}" width="${width}" height="12" fill="#22150c"/>` +
                `${range(Math.floor(width / 24)).map((ix) => `<rect x="${left + 6 + ix * 24}" y="${fx(top - 70 - rand() * 20)}" ` +
                    `width="20" height="${fx(70 + rand() * 18)}" fill="${BOOKS[ix % BOOKS.length]}"/>`).join('')}`)
                .join('')}`;
        return `<defs>${linear(ref, 'water', [['0', '#1a5a62', 0.85], ['1', '#0a2a30', 0.95]])}` +
            `${radial(ref, 'glow', '#5ad8d0', 0.3)}</defs>` +
            '<rect width="1600" height="900" fill="#1a140f"/>' +
            `${shelf(40, 380)}${shelf(1180, 380)}` +
            '<path d="M0 60 H1600 M120 60 V20 M520 60 C560 120 600 120 640 60 M1000 60 C1040 140 1100 140 1140 60" stroke="#b08d57" ' +
            'stroke-width="18" fill="none"/>' +
            `${[[580, 110], [1070, 130], [300, 70], [1300, 70]].map(([px, py], ix) => `<circle class="drip" cx="${px}" cy="${py}" ` +
                `r="5" fill="#8fd8e0" style="animation-delay:-${fx(ix * 0.9)}s"/>`).join('')}` +
            // The archway east, to the gate
            '<path d="M1460 640 V420 C1460 360 1560 360 1560 420 V640Z" fill="#070504"/>' +
            // The pool
            `<rect y="600" width="1600" height="300" fill="${ref.url('water')}"/><circle cx="800" cy="720" r="500"` +
            ` fill="${ref.url('glow')}"/>` +
            `${[[480, 700], [1100, 760], [760, 820], [300, 800]].map(([px, py], ix) => `<ellipse class="ripple" cx="${px}" cy="${py}" ` +
                `rx="60" ry="12" fill="none" stroke="#a8f0f0" stroke-width="2" style="animation-delay:-${fx(ix * 1.1)}s"/>`).join('')}` +
            // The reading desk and its great book
            '<rect x="620" y="540" width="360" height="80" fill="#4a3020"/><rect x="700" y="620" width="200" height="60" fill="#3a2616"/>' +
            '<polygon points="640,540 960,540 940,500 660,500" fill="#5c3b25"/>' +
            '<path d="M680 500 C720 470 780 470 800 490 C820 470 880 470 920 500 L900 520 C870 500 820 505 800 515 C780 505 730 500' +
            ' 700 520Z" fill="#efe6cc" stroke="#8a7a5a" stroke-width="2"/>' +
            `${range(4).map((ix) => `<path d="M${712 + ix * 4} ${494 - ix * 5} q30 -10 70 2 M${816} ${492 - ix * 5} q30 -12 70 0" ` +
                'stroke="#8a7a5a" stroke-width="2" fill="none"/>').join('')}`;
    },

    'gate': (view, ref) => {
        const open = view.flags.gateOpen === true;
        const placed = view.flags.gearPlaced === true;
        const spin = open ? 'class="spin"' : '';
        const half = (side) => {
            const sign = side === 'left' ? -1 : 1;
            return `<g class="gate-${side}" transform="translate(${open ? sign * 300 : 0} 0)">` +
                `<path d="M800 120 A340 340 0 0 ${side === 'left' ? 0 : 1} 800 800Z" fill="${ref.url('bronze')}" stroke="#3a2a10"` +
                ` stroke-width="6"/>` +
                `${gear(800 + sign * 160, 300, 70, 12, '#b08d2f', spin)}${gear(800 + sign * 120, 560, 100, 16, '#9c7a28', spin)}` +
                `${gear(800 + sign * 250, 470, 50, 9, '#c9a227', spin)}</g>`;
        };
        return `<defs>${linear(ref, 'bronze', [['0', '#7a5a24'], ['0.5', '#a8823a'], ['1', '#4a3414']], true)}` +
            `${radial(ref, 'forge', '#ff7a2f', 0.85)}<clipPath id="${ref.id('opening')}"><circle cx="800" cy="460"` +
            ` r="340"/></clipPath></defs>` +
            '<rect width="1600" height="900" fill="#14100c"/>' +
            `<circle cx="800" cy="460" r="340" fill="${open ? ref.url('forge') : '#0a0806'}"/>` +
            `<g clip-path="url(#${ref.id('opening')})" data-part="gate">${half('left')}${half('right')}</g>` +
            '<path d="M0 0 H1600 V900 H0Z M800 120 A340 340 0 1 0 800 800 A340 340 0 1 0 800 120Z" fill="#2a2118" fill-rule="evenodd"/>' +
            '<circle cx="800" cy="460" r="352" fill="none" stroke="#5a4a2a" stroke-width="26"/>' +
            `${range(16).map((ix) => `<circle cx="${fx(800 + Math.cos(ix * Math.PI / 8) * 352)}" ` +
                `cy="${fx(460 + Math.sin(ix * Math.PI / 8) * 352)}" r="6" fill="#8a7040"/>`).join('')}` +
            // The socket, and the crank
            '<circle cx="1290" cy="400" r="70" fill="#3a2a14" stroke="#7a5a24" stroke-width="10"/><circle cx="1290" cy="400" r="46"' +
            ' fill="#0a0806"/>' +
            `${placed ? `<g data-part="gear">${gear(1290, 400, 48, 10, '#c9a227', spin)}</g>` : ''}` +
            '<circle cx="1290" cy="600" r="34" fill="#5a4a2a" stroke="#3a2a14" stroke-width="6"/>' +
            '<path d="M1290 600 L1400 690" stroke="#8a6a30" stroke-width="22" stroke-linecap="round"/>' +
            '<circle cx="1400" cy="690" r="22" fill="#3a2a14" stroke="#8a6a30" stroke-width="6"/>' +
            '<rect y="820" width="1600" height="80" fill="#1c1610"/>';
    },

    'forge': (view, ref) => {
        const rand = random(25);
        const asleep = view.flags.salamanderAsleep === true;
        const fire = view.things.includes('fire') ? `<circle cx="800" cy="260" r="300" fill="${ref.url('heart')}" class="glow"/>` +
            `<g data-thing="fire">${flame(800, 350, 90, 250, ['#ffb000', '#ffe066', '#fffbe0'])}</g>` +
            `${embers(rand, 24, 800, 300, 140)}` : '';
        const eyes = asleep ? '<path d="M-22 -26 q12 9 24 0 M18 -30 q12 9 24 0" stroke="#3a0c04" stroke-width="5" fill="none"/>'
            : '<ellipse class="blink" cx="-10" cy="-28" rx="14" ry="11" fill="#ffe14d"/>' +
            '<ellipse class="blink" cx="30" cy="-32" rx="14" ry="11" ' +
            'fill="#ffe14d"/><rect x="-13" y="-37" width="6" height="18" rx="3" fill="#2a0800"/><rect x="27" y="-41" width="6"' +
            ' height="18" rx="3" fill="#2a0800"/>';
        const breath = asleep ? range(3).map((ix) => `<text class="zzz" x="${1240 + ix * 30}" y="${470 - ix * 34}" ` +
            `font-size="${34 + ix * 12}" ` +
            `fill="#ffe0c0" style="animation-delay:-${ix}s" font-family="Georgia, serif">z</text>`).join('')
            : range(3).map((ix) => `<circle class="smoke" cx="${1250 + ix * 14}" cy="${520 - ix * 26}" r="${14 + ix * 7}" fill="#9a8a8a" ` +
                `opacity="0.4" style="animation-delay:-${fx(ix * 0.8)}s"/>`).join('');
        const leg = (px, py, dx) => `<path d="M${px} ${py} q${dx} 30 ${dx * 1.4} 62" stroke="${ref.url('scales')}" stroke-width="26" ` +
            'stroke-linecap="round" fill="none"/>' +
            `${range(3).map((ix) => `<circle cx="${fx(px + dx * 1.4 + (ix - 1) * 12)}" cy="${py + 66}" r="7" ` +
                'fill="#c8401a"/>').join('')}`;
        const body = 'M560 690 C520 640 600 600 700 630 C800 660 900 690 1000 650 C1080 620 1110 560 1160 540';
        return `<defs>${linear(ref, 'cave', [['0', '#1c0704'], ['1', '#5a1606']])}${radial(ref, 'lava', '#ff5a1f', 0.8)}` +
            `${radial(ref, 'heart', '#ffd23f', 0.6)}${linear(ref, 'scales', [['0', '#ff8a3d'], ['1', '#b0280c']])}</defs>` +
            `${cave(rand, 160, 720, ['#2a0a05', '#140402', '#3a120a'])}` +
            `<rect y="300" width="1600" height="420" fill="${ref.url('cave')}" opacity="0.6"/>` +
            // The lava
            `<ellipse cx="260" cy="770" rx="360" ry="60" fill="${ref.url('lava')}" class="pulse"/>` +
            `<ellipse cx="1360" cy="780" rx="340" ry="60" fill="${ref.url('lava')}" class="pulse" style="animation-delay:-1.5s"/>` +
            '<path d="M0 790 C200 770 360 810 600 800 M1000 810 C1200 790 1400 810 1600 795" stroke="#ffb347" stroke-width="6"' +
            ' fill="none" class="flow" stroke-dasharray="40 60"/>' +
            `${embers(rand, 14, 260, 770, 500)}${embers(rand, 14, 1360, 780, 500)}` +
            // The pillar, and the Heartfire
            '<path d="M730 760 L745 360 H855 L870 760Z" fill="#2a1410" stroke="#140804" stroke-width="5"/>' +
            '<rect x="712" y="336" width="176" height="28" rx="6" fill="#3a1c14"/>' +
            `${range(4).map((ix) => `<path class="pulse" d="M780 ${430 + ix * 70} h40 m-20 -14 v28" stroke="#ff8a3d" stroke-width="4" ` +
                `style="animation-delay:-${ix}s"/>`).join('')}` +
            `${fire}` +
            // The salamander, coiled around the pillar - its tail, legs, body, and head
            `<g class="breathe" data-part="sleep">` +
            `<path d="M560 690 C500 750 410 750 380 710 C360 680 380 650 410 660" stroke="${ref.url('scales')}" stroke-width="30"` +
            ` fill="none" stroke-linecap="round"/>` +
            `${leg(660, 640, -14)}${leg(980, 660, 14)}` +
            `<path d="${body}" stroke="#3a0c04" stroke-width="84" fill="none" stroke-linecap="round"/>` +
            `<path d="${body}" stroke="${ref.url('scales')}" stroke-width="76" fill="none" stroke-linecap="round"/>` +
            `<path d="${body}" stroke="#ffb070" stroke-width="16" fill="none" stroke-linecap="round" opacity="0.5"` +
            ` transform="translate(0 22)"/>` +
            `${[[620, 628], [700, 616], [780, 636], [860, 656], [940, 650], [1020, 622], [1090, 580]].map(([px, py]) =>
                `<circle cx="${px}" cy="${py - 14}" r="9" fill="#ffd27a" opacity="0.8"/>`).join('')}` +
            `${leg(760, 680, -10)}${leg(1060, 640, 16)}` +
            `<g transform="translate(1180 540) rotate(${asleep ? 12 : -8})"><path d="M-70 10 C-70 -40 -20 -60 40 -56 C90 -52 120 -30` +
            ` 118 0 ` +
            `C116 30 80 44 20 44 C-30 44 -70 40 -70 10Z" fill="${ref.url('scales')}" stroke="#3a0c04" stroke-width="5"/>` +
            '<path d="M40 22 C70 26 96 18 110 6" stroke="#3a0c04" stroke-width="4" fill="none"/>' +
            `<circle cx="96" cy="-12" r="4" fill="#3a0c04"/>${eyes}</g></g>${breath}`;
    }
};


// The darkness - a dark room without a light
function darkness(ref) {
    const rand = random(99);
    return `<defs>${radial(ref, 'dim', '#3a3050', 0.25)}</defs><rect width="1600" height="900" fill="#020104"/>` +
        `<ellipse cx="800" cy="900" rx="700" ry="260" fill="${ref.url('dim')}"/>` +
        '<path d="M300 900 L520 760 L640 790 L760 740 L860 780 L1000 750 L1300 900Z" fill="#000"/>' +
        `${motes(rand, 24, [200, 200, 1200, 600], '#6a6080')}`;
}


// The lantern's light, in a dark room - the darkness, with a hole around the player
function lanternLight(ref, flags, light) {
    const heart = flags.heartfire === true;
    const radius = heart ? 1000 : 780;
    return `<defs><radialGradient id="${ref.id('hole')}"><stop offset="0" stop-color="#000"/><stop offset="0.5" stop-color="#000" ` +
        `stop-opacity="0.85"/><stop offset="1" stop-color="#000"` +
        ` stop-opacity="0"/></radialGradient>${radial(ref, 'warm', heart ? '#ffd23f' : '#ffb347', 0.3)}` +
        `<mask id="${ref.id('dark')}"><rect width="1600" height="900" fill="#fff"/><circle class="lamp${light ? ' lamp-on' : ''}"` +
        ` cx="800" cy="640" ` +
        `r="${radius}" fill="${ref.url('hole')}"/></mask></defs>` +
        `<rect width="1600" height="900" fill="#020104" opacity="0.96" mask="url(#${ref.id('dark')})"/>` +
        `<circle class="lamp${light ? ' lamp-on' : ''}" cx="800" cy="640" r="${fx(radius * 0.8)}" fill="${ref.url('warm')}"/>`;
}


/**
 * Draw the player's room
 *
 * @param {Object} view - The game's view (Game.view())
 * @param {string} [uid = 'scene'] - A prefix for the scene's element IDs, unique on the page
 * @param {boolean} [light = false] - The lantern was just lit - its light grows
 * @returns {string} The SVG markup
 */
export function scene(view, uid = 'scene', light = false) {
    const ref = references(uid);
    const art = view.lit ? `${SCENES[view.room](view, ref)}${things(view)}${view.dark ? lanternLight(ref, view.flags, light) : ''}`
        : darkness(ref);
    return `<svg class="art" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${view.name}">${art}</svg>`;
}
