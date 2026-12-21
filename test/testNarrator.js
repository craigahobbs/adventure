// Licensed under the MIT License
// https://github.com/craigahobbs/adventure/blob/main/LICENSE

// Tests of the narrator (lib/narrator.js) - with a fake Web Audio context, and a fake PicoVox (and once, the real one)
// usage: node --test test/testNarrator.js
import {Narrator, SAMPLE_RATE, sentences} from '../lib/narrator.js';
import {afterEach, beforeEach, mock, test} from 'node:test';
import {FakeAudioContext} from './fakeAudio.js';
import assert from 'node:assert/strict';
import {setImmediate} from 'node:timers/promises';


// Settle the narrator - its synthesis yields to the page after each block
async function settle() {
    for (let ix = 0; ix < 30; ix++) {
        await setImmediate();
    }
}

// A fake PicoVox - each sentence two blocks of half a second, the first sample the sentence's seed
function fakePicovox() {
    const calls = [];
    const picovox = {
        'paragraphPause': 0.4,
        'sentencePause': 0.2,
        * 'sentenceBlocks'(text, options) {
            calls.push([text, options]);
            for (let ix = 0; ix < 2; ix++) {
                const block = new Float32Array(SAMPLE_RATE / 2);
                block[0] = options.seed;
                yield block;
            }
        }
    };
    return {picovox, calls};
}

// The narrator - its context, fake PicoVox, and the sentences it has highlighted
function narrator({rate = 1, load = null} = {}) {
    const context = new FakeAudioContext({'sampleRate': SAMPLE_RATE});
    const {picovox, calls} = fakePicovox();
    const speaker = new Narrator(context, {'load': load ?? (() => Promise.resolve(picovox)), rate});
    const heard = [];
    const onSentence = (line, sentence) => heard.push([line, sentence]);
    return {context, speaker, calls, heard, onSentence};
}

// The audio has played to a time - the sources ended by then end
function playTo(context, time) {
    context.currentTime = time;
    for (const source of context.sources()) {
        if (source.started + source.buffer.length / SAMPLE_RATE <= time + 1e-9 && source.stopped === null) {
            source.stopped = time;
            source.end();
        }
    }
}

const LINES = [
    {'text': 'One. Two.\n\nThree.', 'voice': 'james', 'style': 'neutral'},
    {'text': 'Hello, child.', 'voice': 'helen', 'style': 'soft'}
];


beforeEach(() => {
    mock.timers.enable({'apis': ['setTimeout']});
});

afterEach(() => {
    mock.timers.reset();
});


test('sentences - as the narrator says them', () => {
    assert.deepEqual(sentences('One. Two.').map((sentence) => sentence.text), ['One.', 'Two.']);
});


test('lines said - each sentence synthesized in its voice, scheduled end to end, and highlighted as it starts', async () => {
    const {context, speaker, calls, heard, onSentence} = narrator({'rate': 2});
    const saying = speaker.say(LINES, onSentence);
    let finished = false;
    saying.finished.then(() => {
        finished = true;
    });
    await settle();

    // Each sentence's options - its voice, style, rate, seed, and the pause before it (none before the first)
    assert.deepEqual(calls, [
        ['One.', {'voice': 'james', 'style': 'neutral', 'rate': 2, 'seed': 1000, 'pause': 0, 'sampleRate': SAMPLE_RATE}],
        ['Two.', {'voice': 'james', 'style': 'neutral', 'rate': 2, 'seed': 1001, 'pause': 0.2, 'sampleRate': SAMPLE_RATE}],
        ['Three.', {'voice': 'james', 'style': 'neutral', 'rate': 2, 'seed': 1002, 'pause': 0.4, 'sampleRate': SAMPLE_RATE}],
        ['Hello, child.', {'voice': 'helen', 'style': 'soft', 'rate': 2, 'seed': 1003, 'pause': 0.4, 'sampleRate': SAMPLE_RATE}]
    ]);

    // Synthesis stays at most four seconds ahead of playback - the last block waits
    const starts = () => context.sources().map((source) => Number(source.started.toFixed(2)));
    assert.deepEqual(starts(), [0.05, 0.55, 1.05, 1.55, 2.05, 2.55, 3.05, 3.55]);
    assert.ok(context.sources().every((source) => source.outputs[0] === context.destination));
    playTo(context, 0.5);
    await settle();
    assert.equal(context.sources().length, 8);

    // Sentences are highlighted as they start - after the pause before each
    assert.deepEqual(heard, []);
    mock.timers.tick(50);
    assert.deepEqual(heard, [[0, 0]]);
    mock.timers.tick(1110);
    assert.deepEqual(heard, [[0, 0], [0, 1]]);
    mock.timers.tick(3000);
    assert.deepEqual(heard, [[0, 0], [0, 1], [0, 2], [1, 0]]);

    // It finishes when the audio has played
    playTo(context, 3.5);
    await settle();
    assert.equal(finished, false);
    playTo(context, 4.05);
    await saying.finished;
    assert.deepEqual(heard.at(-1), [null, null]);
    assert.equal(heard.length, 5);

    // Stopping it now does nothing
    saying.stop();
    speaker.stop();
    assert.equal(heard.length, 5);
});


test('stopped - its audio, its highlights, and its synthesis', async () => {
    const {context, speaker, calls, heard, onSentence} = narrator();
    const saying = speaker.say(LINES, onSentence);
    await settle();
    mock.timers.tick(50);
    assert.deepEqual(heard, [[0, 0]]);
    speaker.stop();
    await saying.finished;
    assert.deepEqual(heard, [[0, 0], [null, null]]);
    assert.ok(context.sources().every((source) => source.stopped === 0 && source.onended === null));
    mock.timers.tick(10000);
    assert.equal(heard.length, 2);
    assert.equal(calls.length, 4);

    // Its stop, while it synthesizes - nothing more is scheduled
    const second = narrator();
    const secondSaying = second.speaker.say([{'text': 'One. Two. Three. Four. Five. Six.', 'voice': 'james', 'style': 'neutral'}]);
    await setImmediate();
    secondSaying.stop();
    await secondSaying.finished;
    assert.ok(second.context.sources().length < 12);
});


test('a new saying stops the last', async () => {
    const {context, speaker, heard, onSentence} = narrator();
    const first = speaker.say(LINES, onSentence);
    await settle();
    const second = speaker.say([{'text': 'Taken.', 'voice': 'james', 'style': 'neutral'}], onSentence);
    await first.finished;
    assert.deepEqual(heard, [[null, null]]);
    await settle();

    // The first's stop now doesn't stop the second
    first.stop();
    mock.timers.tick(50);
    assert.deepEqual(heard, [[null, null], [0, 0]]);
    playTo(context, 10);
    await second.finished;
    assert.deepEqual(heard, [[null, null], [0, 0], [null, null]]);
});


test('stopped while PicoVox loads', async () => {
    const {picovox} = fakePicovox();
    let loaded = null;
    const {context, speaker} = narrator({'load': () => new Promise((resolve) => {
        loaded = () => resolve(picovox);
    })});
    const saying = speaker.say(LINES);
    speaker.stop();
    loaded();
    await saying.finished;
    assert.equal(context.sources().length, 0);
});


test('PicoVox fails to load - the saying fails, and the next tries again', async () => {
    const {picovox} = fakePicovox();
    const results = [Promise.reject(new Error('offline')), Promise.resolve(picovox)];
    const loads = [];
    const {context, speaker, heard, onSentence} = narrator({'load': () => {
        loads.push(loads.length);
        return results[loads.length - 1];
    }});
    await assert.rejects(speaker.say(LINES, onSentence).finished, /offline/);
    assert.deepEqual(heard, [[null, null]]);
    const saying = speaker.say([{'text': 'Again.', 'voice': 'james', 'style': 'neutral'}]);
    await settle();
    playTo(context, 10);
    await saying.finished;
    assert.deepEqual(loads, [0, 1]);
    assert.equal(context.sources().length, 2);
});


test('the real PicoVox - a sentence said', async () => {
    mock.timers.reset();
    const context = new FakeAudioContext({'sampleRate': SAMPLE_RATE});
    const speaker = new Narrator(context);
    assert.equal(speaker.rate, 1);
    const saying = speaker.say([{'text': 'Hello there.', 'voice': 'james', 'style': 'neutral'}]);
    while (context.sources().length === 0) {
        await setImmediate();
    }
    await settle();
    const samples = context.sources().flatMap((source) => [...source.buffer.samples]);
    assert.ok(samples.length > SAMPLE_RATE / 4);
    assert.ok(samples.some((sample) => Math.abs(sample) > 0.01));
    playTo(context, 100);
    await saying.finished;
});
