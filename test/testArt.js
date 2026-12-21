// Licensed under the MIT License
// https://github.com/craigahobbs/adventure/blob/main/LICENSE

// Tests of the artwork (lib/art.js) - each room's scene, in its states, and the pictures of things
// usage: node --test test/testArt.js
import {ROOMS, THINGS} from '../lib/world.js';
import {item, scene} from '../lib/art.js';
import {Game} from '../lib/game.js';
import {JSDOM} from 'jsdom';
import assert from 'node:assert/strict';
import {test} from 'node:test';


const {DOMParser} = new JSDOM('').window;


// A room's view - the game in the room, with flags, the lantern carried (lit, or not), and things moved
function view(room, flags = {}, locations = {}) {
    const game = new Game();
    Object.assign(game.state, {room, 'flags': {...flags}, 'locations': {'lantern': 'inventory', ...locations}});
    return game.view();
}

// Parse an SVG - it must be well formed, and every url(#id) must name an element in it
function parse(markup) {
    const document = new DOMParser().parseFromString(markup, 'image/svg+xml');
    assert.equal(document.getElementsByTagName('parsererror').length, 0, markup.slice(0, 200));
    const ids = [...document.querySelectorAll('[id]')].map((element) => element.id);
    assert.equal(new Set(ids).size, ids.length, 'unique IDs');
    for (const [, id] of markup.matchAll(/url\(#([^)]+)\)/g)) {
        assert.ok(ids.includes(id), `url(#${id})`);
    }
    return document;
}


// Each room, in each of its states
const STATES = [
    ['square', {}], ['square', {'hearthLit': true}], ['cottage', {}], ['cottage', {'chestOpen': true}], ['chapel', {}], ['belfry', {}],
    ['millyard', {}], ['mill', {}], ['mill', {'sacksMoved': true}], ['mill', {'sacksMoved': true, 'trapdoorOpen': true}],
    ['cellar', {'lanternLit': true}], ['tunnel', {'lanternLit': true}], ['grotto', {}], ['crystals', {'lanternLit': true}],
    ['crystals', {'lanternLit': true, 'crystalsShattered': true}], ['riverbank', {'lanternLit': true}], ['farbank', {'lanternLit': true}],
    ['farbank', {'lanternLit': true, 'riddleSolved': true}], ['library', {'lanternLit': true}], ['gate', {'lanternLit': true}],
    ['gate', {'lanternLit': true, 'gearPlaced': true}], ['gate', {'lanternLit': true, 'gearPlaced': true, 'gateOpen': true}],
    ['forge', {}], ['forge', {'salamanderAsleep': true}], ['forge', {'salamanderAsleep': true, 'heartfire': true}, {'fire': null}]
];


test('every room, in each of its states - well-formed SVG', () => {
    for (const [room, flags, locations] of STATES) {
        const roomView = view(room, flags, locations);
        assert.ok(roomView.lit, room);
        const markup = scene(roomView, 'test');
        const svg = parse(markup).documentElement;
        assert.equal(svg.getAttribute('aria-label'), ROOMS[room].name);
        assert.equal(svg.getAttribute('viewBox'), '0 0 1600 900');
        assert.equal(scene(roomView, 'test'), markup, 'the same each time');
    }
    assert.equal(Object.keys(ROOMS).filter((room) => !STATES.some(([stateRoom]) => stateRoom === room)).length, 0);
});


test('the scenes show what has happened', () => {
    const has = (markup, pattern) => pattern.test(markup);
    assert.ok(!has(scene(view('square')), /window-wake/));
    assert.ok(has(scene(view('square', {'hearthLit': true})), /window-wake/));
    assert.ok(has(scene(view('mill', {'sacksMoved': true})), /data-part="trapdoor"/));
    assert.ok(!has(scene(view('mill')), /data-part="trapdoor"/));
    assert.ok(has(scene(view('crystals', {'lanternLit': true, 'crystalsShattered': true})), /data-part="shards"/));
    assert.ok(has(scene(view('farbank', {'lanternLit': true, 'riddleSolved': true})), /door-slab/));
    assert.ok(has(scene(view('gate', {'lanternLit': true, 'gearPlaced': true})), /data-part="gear"/));
    assert.ok(has(scene(view('gate', {'lanternLit': true, 'gateOpen': true})), /class="spin"/));
    assert.ok(has(scene(view('forge')), /class="blink"/));
    assert.ok(has(scene(view('forge', {'salamanderAsleep': true})), /class="zzz"/));
    assert.ok(has(scene(view('forge')), /data-thing="fire"/));
    assert.ok(!has(scene(view('forge', {}, {'fire': null})), /data-thing="fire"/));
});


test('the things that can be carried - at home, and dropped elsewhere', () => {
    // At home - the lantern on the workbench
    const cottage = parse(scene(view('cottage', {}, {'lantern': 'cottage'})));
    assert.match(cottage.querySelector('[data-thing="lantern"] g').getAttribute('transform'), /^translate\(910 388\) scale\(1\.8\)$/);

    // Dropped - on the floor, each in its own place
    const dropped = parse(scene(view('square', {}, {'lantern': 'square', 'flute': 'square', 'bell': 'square'})));
    const places = [...dropped.querySelectorAll('[data-thing] > g')].map((element) => element.getAttribute('transform'));
    assert.deepEqual(places, ['translate(755 615) scale(0.9)', 'translate(615 605) scale(0.9)', 'translate(895 610) scale(0.9)']);

    // Carried things aren't in the scene
    assert.equal(parse(scene(view('cottage'))).querySelectorAll('[data-thing="lantern"]').length, 0);
});


test('the dark - without a light, and with the lantern', () => {
    const dark = scene(view('cellar'));
    assert.ok(!view('cellar').lit);
    assert.doesNotMatch(dark, /data-thing/);
    assert.equal(parse(dark).documentElement.getAttribute('aria-label'), 'The Root Cellar');

    // The lantern's light - its hole in the darkness, growing as it's lit, and larger with the Heartfire
    const lit = scene(view('cellar', {'lanternLit': true}), 'one');
    assert.match(lit, /class="lamp" cx="800" cy="640" r="780"/);
    assert.match(scene(view('cellar', {'lanternLit': true}), 'two', true), /class="lamp lamp-on"/);
    assert.match(scene(view('cellar', {'lanternLit': true, 'heartfire': true})), /r="1000"/);
    assert.doesNotMatch(scene(view('square', {'lanternLit': true})), /class="lamp/);
});


test('the pictures of things', () => {
    for (const id of Object.keys(THINGS).filter((thing) => THINGS[thing].portable)) {
        const svg = parse(item(id, {})).documentElement;
        assert.equal(svg.getAttribute('viewBox'), '0 0 100 100');
    }
    assert.doesNotMatch(item('lantern', {}), /flicker/);
    assert.match(item('lantern', {'lanternLit': true}), /#ff6a1f/);
    assert.match(item('lantern', {'lanternLit': true, 'heartfire': true}), /#ffb000/);
});
