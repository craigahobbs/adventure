// Licensed under the MIT License
// https://github.com/craigahobbs/adventure/blob/main/LICENSE

// Tests of the sound effects (lib/sounds.js)
// usage: node --test test/testSounds.js
import {FakeAudioContext} from './fakeAudio.js';
import assert from 'node:assert/strict';
import {playSound} from '../lib/sounds.js';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';


// Every sound the game makes - by its source (the game's, and the page's own)
const GAME_SOUNDS = [...new Set(['app.js', 'game.js', 'world.js'].flatMap((name) => [
    ...readFileSync(new URL(`../lib/${name}`, import.meta.url), 'utf8').matchAll(/\b(?:(?:game|this)\.sound\(|sound\(audio, )'(\w+)'\)/g)
].map(([, sound]) => sound)))].sort();


test('every sound the game makes - played, under the narrator, and all of it reaching the speakers', () => {
    assert.deepEqual(GAME_SOUNDS, [
        'bell', 'click', 'creak', 'doom', 'fanfare', 'flute', 'gears', 'grind', 'hiss', 'rumble', 'score', 'shatter', 'spark', 'splash',
        'thud', 'whoosh'
    ]);
    for (const name of GAME_SOUNDS) {
        const context = new FakeAudioContext();
        context.currentTime = 10;
        playSound(context, name);
        const [out, ...nodes] = context.nodes;
        assert.equal(out.gain.value, 0.35, name);
        assert.deepEqual(out.outputs, [context.destination]);

        // Every source starts after now, and leads (through its filter and envelope) to the sound's output
        const sources = nodes.filter((node) => 'started' in node);
        assert.ok(sources.length > 0, name);
        for (const source of sources) {
            assert.ok(source.started >= 10.02, name);
            let node = source;
            while (node !== out) {
                assert.equal(node.outputs.length, 1, name);
                [node] = node.outputs;
            }
        }

        // Every envelope rises and falls - never to zero, which an exponential ramp can't reach
        for (const node of nodes.filter((other) => other.kind === 'gain')) {
            assert.ok(node.gain.changes.length === 3 && node.gain.changes.every(([, value]) => value > 0), name);
        }

        // The noise is noise - between -1 and 1, and not silent
        for (const source of nodes.filter((other) => other.kind === 'source')) {
            const {samples} = source.buffer;
            assert.ok(samples.every((sample) => sample >= -1 && sample <= 1) && samples.some((sample) => sample !== 0), name);
        }
    }
});


test('an unknown sound', () => {
    assert.throws(() => playSound(new FakeAudioContext(), 'kazoo'), /^Error: Unknown sound "kazoo"$/);
});
