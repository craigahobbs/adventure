// Licensed under the MIT License
// https://github.com/craigahobbs/adventure/blob/main/LICENSE

// Tests of the page (lib/app.js) - in jsdom with the page (index.html), voice commands without a microphone
// (voice-commands' VoiceCommands, its questions real), a fake narrator, and a fake Web Audio context
// usage: node --test test/testApp.js
import {afterEach, beforeEach, mock, test} from 'node:test';
import {FakeAudioContext} from './fakeAudio.js';
import {JSDOM} from 'jsdom';
import {VoiceCommands} from 'voice-commands';
import assert from 'node:assert/strict';
import commands from '../lib/commands.js';
import {main} from '../lib/app.js';
import {readFileSync} from 'node:fs';
import {setImmediate} from 'node:timers/promises';


// The page, without its scripts
const HTML = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');


// Each command's parent - an answer's is a question, not a command
const PARENTS = new Map(commands.commands.map(({id, parent}) => [id, parent]));


// Voice commands without a microphone - it starts listening at once (or fails, with FakeVoice.fail); act chooses a command
// (or answers the open question) as one heard does
class FakeVoice extends VoiceCommands {
    constructor(compiled, options) {
        super(compiled, options);
        this.options = options;
        this.fakeListening = false;
        this.contexts = [];
        this.starts = 0;
        this.stops = 0;
        this.spoken = [];
        FakeVoice.last = this;
    }

    get listening() {
        return this.fakeListening;
    }

    emit(type, detail = {}) {
        this.dispatchEvent(new CustomEvent(type, {detail}));
    }

    start() {
        this.starts += 1;
        if (FakeVoice.fail) {
            this.emit('error', {'code': 'denied', 'message': 'Permission denied'});
        } else {
            this.fakeListening = true;
            this.emit('state', {'state': 'listening', 'message': 'Listening to Desk Mic'});
        }
        return Promise.resolve();
    }

    stop() {
        this.stops += 1;
        this.fakeListening = false;
        super.stop();
    }

    setContext(id) {
        this.contexts.push(id);
        super.setContext(id);
    }

    speaking(text, finished) {
        this.spoken.push(text);
        return super.speaking(text, finished);
    }

    act(id, values = {}, text = id) {
        const parent = PARENTS.get(id) ?? null;
        if (parent !== null && !PARENTS.has(parent)) {
            if (parent === this.question) {
                this.answer(id, values);
            }
        } else {
            if (id !== 'help') {
                this.cancel();
            }
            this.emit('choice', {id, values, text, 'source': 'voice'});
        }
    }
}


// A fake narrator - each saying finishes, fails, or stops when told
class FakeNarrator {
    constructor(context, {rate}) {
        this.context = context;
        this.rate = rate;
        this.sayings = [];
        this.current = null;
        FakeNarrator.last = this;
    }

    say(lines, onSentence) {
        this.stop();
        const saying = {lines, onSentence, 'stopped': false};
        saying.finished = new Promise((resolve, reject) => {
            saying.finish = () => {
                onSentence(null, null);
                resolve();
            };
            saying.fail = reject;
        });
        saying.stop = () => {
            if (!saying.stopped) {
                saying.stopped = true;
                saying.finish();
            }
        };
        this.sayings.push(saying);
        this.current = saying;
        return saying;
    }

    stop() {
        if (this.current !== null) {
            this.current.stop();
        }
    }

    // The last saying's text
    get said() {
        return this.current.lines.map((line) => line.text).join(' ');
    }
}


// The page - its window, voice, narrator, sounds, and timers
function page({saved = null} = {}) {
    const {window} = new JSDOM(HTML, {'url': 'https://adventure.test/'});
    if (saved !== null) {
        window.localStorage.setItem('wickhollow', saved);
    }
    window.AudioContext = FakeAudioContext;
    const scrolled = [];
    window.HTMLElement.prototype.scrollIntoView = function scrollIntoView(options) {
        scrolled.push([this, options]);
    };
    const timers = [];
    window.setTimeout = (callback, ms) => {
        timers.push({callback, ms});
    };
    const sounds = [];
    const voice = main(window, {'Voice': FakeVoice, 'Speaker': FakeNarrator, 'sound': (context, name) => {
        assert.equal(context, FakeAudioContext.last);
        sounds.push(name);
    }});
    const {document} = window;
    const element = (id) => document.getElementById(id);
    return {
        window, document, voice, sounds, timers, scrolled, element,
        'tap': () => document.body.click(),
        'narrator': () => FakeNarrator.last,
        'saved': () => JSON.parse(window.localStorage.getItem('wickhollow')),
        'scenes': () => [...element('scenes').querySelectorAll('.scene')],
        'scene': () => element('scenes').querySelector('.scene:not(.leaving)'),
        'log': () => [...element('log').children].map((child) => `${child.className}: ${child.textContent}`),
        'inventory': () => [...element('inventory').querySelectorAll('li')].map((li) => li.dataset.item),
        'runTimers': (ms) => {
            for (const timer of timers.filter((other) => other.ms === ms)) {
                timers.splice(timers.indexOf(timer), 1);
                timer.callback();
            }
        }
    };
}

// Settle the promises waiting
const flush = async (count = 5) => {
    for (let ix = 0; ix < count; ix++) {
        await setImmediate();
    }
};

// A page started - tapped, and its first turn read
async function started(options) {
    const app = page(options);
    app.tap();
    await flush();
    return app;
}

// Say a command - and finish what's said
async function say(app, id, values = {}, text = id) {
    app.voice.act(id, values, text);
    await flush();
}


beforeEach(() => {
    mock.method(Math, 'random', () => 0.5);
    FakeVoice.fail = false;
    FakeAudioContext.last = null;
});

afterEach(() => {
    mock.restoreAll();
});


test('before the tap - the start screen, and nothing said', () => {
    const app = page();
    assert.equal(app.element('start').querySelector('.tap').textContent, 'Tap to begin');
    assert.deepEqual(app.voice.contexts, ['play']);
    assert.deepEqual(app.voice.options, {'stopCommands': ['stop']});
    assert.equal(app.voice.starts, 0);
    assert.equal(app.scenes().length, 0);
    assert.equal(FakeAudioContext.last, null);
});


test('the tap - the microphone on, and the story begins, read aloud and highlighted', async () => {
    const app = await started();
    assert.equal(app.voice.starts, 1);
    assert.equal(app.element('orb').dataset.state, 'listening');
    assert.equal(app.element('orb').title, 'Listening to Desk Mic');
    assert.equal(FakeAudioContext.last.sampleRate, 24000);
    assert.equal(app.narrator().context, FakeAudioContext.last);
    assert.equal(app.narrator().rate, 1);

    // The start screen fades, then hides
    const start = app.element('start');
    assert.ok(start.classList.contains('gone'));
    assert.equal(start.hidden, false);
    app.runTimers(1200);
    assert.equal(start.hidden, true);

    // The scene, the room, the score, and the pack
    assert.equal(app.scenes().length, 1);
    assert.equal(app.scene().className, 'scene enter-fade');
    assert.equal(app.scene().querySelector('svg').getAttribute('aria-label'), 'Wickhollow Square');
    assert.equal(app.element('title').innerHTML, '<h1 class="room-name">Wickhollow Square</h1>');
    assert.equal(app.element('score-value').textContent, '0');
    assert.deepEqual(app.inventory(), []);
    assert.equal(app.element('banner').hidden, true);

    // The story - each line in its voice, each sentence its own element, and Martha's line labeled
    const {lines} = app.narrator().current;
    assert.deepEqual(lines.map((line) => line.voice), ['james', 'james', 'helen', 'james', 'james']);
    assert.deepEqual(lines[2], {'text': lines[2].text, 'voice': 'helen', 'style': 'soft'});
    const turn = app.element('log').querySelector('.turn.current');
    assert.deepEqual([...turn.querySelectorAll('.line')].map((line) => line.className),
        ['line line-narrator', 'line line-narrator', 'line line-martha', 'line line-narrator', 'line line-narrator']);
    assert.equal(turn.querySelector('.line-martha .speaker').textContent, 'Martha');
    assert.equal(app.voice.spoken[0], lines.map((line) => line.text).join(' '));

    // Each sentence highlighted as it's read - and scrolled into view
    const sentence = (line, index) => turn.querySelectorAll('.line')[line].querySelector(`[data-index="${index}"]`);
    app.narrator().current.onSentence(1, 0);
    assert.equal(sentence(1, 0).className, 'sentence reading read');
    assert.deepEqual(app.scrolled, [[sentence(1, 0), {'block': 'nearest', 'behavior': 'smooth'}]]);
    assert.equal(app.element('orb').dataset.speaking, 'true');
    app.narrator().current.onSentence(1, 1);
    assert.equal(sentence(1, 0).className, 'sentence read');
    assert.equal(sentence(1, 1).className, 'sentence reading read');
    app.narrator().current.finish();
    assert.equal(sentence(1, 1).className, 'sentence read');
    assert.equal(app.element('orb').dataset.speaking, 'false');

    // The game is saved
    assert.equal(app.saved().state.room, 'square');
    assert.equal(app.saved().rate, 1);

    // A tap while listening does nothing
    app.tap();
    assert.equal(app.voice.starts, 1);
});


test('commands - shown, said, and played, with their effects', async () => {
    const app = await started();
    const first = app.narrator().current;

    // Going west - the scene slides in from the left, and the old one leaves
    await say(app, 'go', {'direction': 'west'}, 'go west');
    assert.equal(first.stopped, true);
    assert.equal(app.element('caption').textContent, '"go west"');
    assert.equal(app.element('caption').classList.contains('fresh'), false);
    app.runTimers(20);
    assert.equal(app.element('caption').classList.contains('fresh'), true);
    assert.deepEqual(app.log().slice(-2).map((entry) => entry.split(':')[0]), ['said', 'turn current']);
    assert.match(app.log().at(-2), /^said: go west$/);
    const scenes = app.scenes();
    assert.deepEqual(scenes.map((scene) => scene.className), ['scene enter-fade leaving leave-left', 'scene enter-left']);
    app.runTimers(1400);
    assert.equal(app.scenes().length, 1);
    assert.equal(app.element('title').textContent, 'Your Cottage');

    // Taking the lantern - it flies from the scene into the pack
    const lantern = app.scene().querySelector('[data-thing="lantern"]');
    await say(app, 'take', {'thing': 'lantern'}, 'take the lantern');
    assert.equal(lantern.style.visibility, 'hidden');
    assert.deepEqual(app.inventory(), ['lantern']);
    assert.equal(app.element('inventory').querySelector('li').title, 'brass lantern');
    assert.ok(app.element('inventory').querySelector('li').classList.contains('arrive'));
    const flyer = app.document.querySelector('.flyer');
    assert.equal(flyer.style.getPropertyValue('--scale'), '0.00');
    assert.match(flyer.innerHTML, /^<svg/);
    app.runTimers(1200);
    assert.equal(app.document.querySelector('.flyer'), null);
    assert.equal(app.scenes().length, 2, 'the scene without the lantern');

    // The chest opened - its lid creaks, and the scene shows it open
    await say(app, 'open', {'thing': 'chest'});
    assert.deepEqual(app.sounds, ['creak']);
    assert.ok(app.scene().querySelector('[data-part="chest"]').classList.contains('reveal'));

    // The lantern lit - a warm flash, the scene's light grows, and points scored
    await say(app, 'take', {'thing': 'tinderbox'});
    await say(app, 'light', {'thing': 'lantern'});
    assert.ok(app.element('stage').querySelector('.flash-warm'));
    app.runTimers(1600);
    assert.equal(app.element('stage').querySelector('.flash'), null);
    assert.deepEqual(app.inventory(), ['lantern', 'tinderbox']);
    assert.equal(app.element('score').querySelector('.points').textContent, '+5');
    assert.ok(app.element('stage').classList.contains('scored'));
    app.runTimers(1800);
    app.runTimers(900);
    assert.equal(app.element('score').querySelector('.points'), null);
    assert.equal(app.element('stage').classList.contains('scored'), false);
    assert.equal(app.element('score-value').textContent, '5');

    // Dropped - it falls into the scene
    await say(app, 'drop', {'thing': 'tinderbox'});
    assert.ok(app.scene().querySelector('[data-thing="tinderbox"]').classList.contains('dropped'));

    // Nothing changes - the scene stays
    const scene = app.scene();
    await say(app, 'look');
    assert.equal(app.scene(), scene);
    assert.equal(app.element('title').textContent, 'Your Cottage');
});


test('the whole game, by voice - the darkness, the river, the riddle, and the Heartfire home', async () => {
    const app = await started();
    const steps = [
        ['go', {'direction': 'west'}], ['take', {'thing': 'lantern'}], ['open', {'thing': 'chest'}], ['take', {'thing': 'tinderbox'}],
        ['light', {'thing': 'lantern'}], ['go', {'direction': 'east'}], ['go', {'direction': 'east'}], ['take', {'thing': 'flute'}],
        ['go', {'direction': 'up'}], ['take', {'thing': 'bell'}], ['goTo', {'place': 'yard'}], ['go', {'direction': 'north'}],
        ['move', {'thing': 'sacks'}], ['open', {'thing': 'trapdoor'}], ['go', {'direction': 'down'}], ['take', {'thing': 'paddle'}],
        ['go', {'direction': 'north'}], ['go', {'direction': 'west'}], ['go', {'direction': 'north'}], ['ring', {'thing': 'bell'}],
        ['takeAll'], ['goTo', {'place': 'tunnel'}], ['go', {'direction': 'east'}], ['cross'], ['answer'], ['go', {'direction': 'north'}],
        ['take', {'thing': 'hourglass'}], ['go', {'direction': 'east'}], ['use', {'thing': 'gear'}], ['turn', {'thing': 'crank'}],
        ['go', {'direction': 'east'}], ['playMusic'], ['take', {'thing': 'fire'}], ['goTo', {'place': 'square'}]
    ];
    const effects = {};
    const classes = {'art': new Set(), 'page': new Set()};
    for (const [id, values = {}] of steps) {
        await say(app, id, values);
        for (const element of app.document.querySelectorAll('[class]')) {
            const where = element.closest('svg') === null ? 'page' : 'art';
            for (const name of element.classList) {
                classes[where].add(name);
            }
        }
        for (const name of ['shake', 'rewind']) {
            effects[name] ||= app.element('stage').classList.contains(name);
        }
        effects.ice ||= app.element('particles').querySelector('.spark-ice') !== null;
        effects.reveal ||= app.scene().querySelector('.reveal') !== null;
        effects.door ||= app.voice.contexts.at(-1) === 'door';
        app.runTimers(900);
    }
    assert.deepEqual(effects, {'shake': true, 'rewind': false, 'ice': true, 'reveal': true, 'door': true});

    // The art's class names aren't the page's - each would get the other's styles
    assert.deepEqual([...classes.art].filter((name) => classes.page.has(name)), []);
    assert.equal(app.element('title').textContent, 'Wickhollow Square');
    assert.deepEqual(app.sounds.filter((name) => name !== 'score'), [
        'creak', 'spark', 'thud', 'creak', 'bell', 'shatter', 'splash', 'rumble', 'click', 'gears', 'hiss', 'flute', 'whoosh'
    ]);

    // Each score is heard - eleven before the hearth
    assert.equal(app.sounds.filter((name) => name === 'score').length, 11);

    // The hearth lit - the game won
    await say(app, 'light', {'thing': 'hearth'});
    assert.equal(app.sounds.at(-1), 'fanfare');
    assert.ok(app.element('stage').classList.contains('won'));
    assert.equal(app.element('particles').querySelectorAll('.spark-gold').length, 60);
    assert.ok(app.element('stage').querySelector('.flash-gold'));
    assert.equal(app.element('banner').hidden, false);
    assert.match(app.element('banner').textContent, /^Wickhollow is warm again/);
    assert.equal(app.voice.contexts.at(-1), 'ended');
    assert.equal(app.element('score-value').textContent, '100');
    app.runTimers(4000);
    assert.equal(app.element('particles').children.length, 0);

    // Saved, it begins again - a new game
    const again = page({'saved': JSON.stringify(app.saved())});
    assert.equal(again.element('start').querySelector('.tap').textContent, 'Tap to begin');
    again.tap();
    await flush();
    assert.match(again.narrator().said, /^The Heartfire of Wickhollow\./);
    assert.equal(again.element('banner').hidden, true);
});


test('death, in the dark - and trying again', async () => {
    const app = await started();
    for (const [id, values] of [['go', {'direction': 'west'}], ['take', {'thing': 'lantern'}], ['go', {'direction': 'east'}],
        ['go', {'direction': 'north'}], ['go', {'direction': 'north'}], ['move', {'thing': 'sacks'}], ['open', {'thing': 'trapdoor'}],
        ['go', {'direction': 'down'}]]) {
        await say(app, id, values);
    }
    assert.equal(app.element('title').textContent, 'Darkness');
    assert.doesNotMatch(app.scene().innerHTML, /data-thing/);

    // Nothing is dropped in the dark - it would be lost
    await say(app, 'drop', {'thing': 'lantern'});
    assert.match(app.narrator().said, /^In this darkness, you would never find it again/);
    assert.deepEqual(app.inventory(), ['lantern']);
    await say(app, 'take', {'thing': 'paddle'});
    assert.match(app.narrator().said, /too dark/);

    await say(app, 'go', {'direction': 'north'});
    assert.ok(app.element('stage').classList.contains('dead'));
    assert.ok(app.element('stage').querySelector('.flash-red'));
    assert.equal(app.sounds.at(-1), 'doom');
    assert.equal(app.element('banner').hidden, false);
    assert.match(app.element('banner').textContent, /^You have died/);
    assert.equal(app.voice.contexts.at(-1), 'ended');

    await say(app, 'tryAgain', {}, 'try again');
    assert.ok(app.element('stage').classList.contains('rewind'));
    assert.equal(app.element('stage').classList.contains('dead'), false);
    assert.equal(app.element('banner').hidden, true);
    assert.equal(app.voice.contexts.at(-1), 'play');
    app.runTimers(1400);
    assert.equal(app.element('stage').classList.contains('rewind'), false);

    // The way back is safe
    await say(app, 'go', {'direction': 'up'});
    await say(app, 'take', {'thing': 'tinderbox'});
    assert.match(app.narrator().said, /You don't see any tinderbox here/);
});


test('the page\'s own commands - stop, repeat, faster, slower, hello, and thanks', async () => {
    const app = await started();
    const intro = app.narrator().current;

    // Stop - the reading stops
    await say(app, 'stop');
    assert.equal(intro.stopped, true);
    assert.equal(app.narrator().current, intro);

    // Repeat - the last turn, again
    await say(app, 'repeat');
    assert.deepEqual(app.narrator().current.lines, intro.lines);
    assert.equal(app.element('log').querySelectorAll('.turn').length, 1);

    // Faster and slower - to their limits, and saved
    for (const [id, said, rate] of [['faster', 'A little faster.', 1.15], ['faster', 'A little faster.', 1.3],
        ['faster', 'A little faster.', 1.45], ['faster', 'A little faster.', 1.6], ['faster', "That's as fast as I can go.", 1.6],
        ['slower', 'A little slower.', 1.45]]) {
        await say(app, id);
        assert.equal(app.narrator().said, said);
        assert.equal(app.narrator().rate, rate);
        assert.equal(app.saved().rate, rate);
    }
    for (let ix = 0; ix < 5; ix++) {
        await say(app, 'slower');
    }
    assert.equal(app.narrator().said, 'A little slower.');
    await say(app, 'slower');
    assert.equal(app.narrator().said, "That's as slow as I can go.");
    assert.equal(app.narrator().rate, 0.7);
    assert.equal(app.element('log').querySelector('.aside.current').textContent, "That's as slow as I can go.");

    // Hello and thanks - each reply in turn
    const replies = [];
    for (const id of ['hello', 'hello', 'hello', 'thanks', 'thanks']) {
        await say(app, id);
        replies.push(app.narrator().said);
    }
    assert.deepEqual(replies, ['Hello, lamplighter.', 'Well met, lamplighter.', 'Hello, lamplighter.', "You're welcome, lamplighter.",
        'Of course.']);

    // Help - the game's
    await say(app, 'help');
    assert.match(app.narrator().said, /^Say a direction to move/);
});


test('quitting - said, then the microphone off and the start screen back; a tap there continues', async () => {
    const app = await started();
    app.runTimers(1200);
    await say(app, 'go', {'direction': 'west'});
    await say(app, 'stopListening', {}, 'quit');
    assert.match(app.narrator().said, /^Rest your voice/);
    assert.equal(app.voice.stops, 0);
    assert.equal(app.element('start').hidden, true);

    // Once it's said, the microphone is off, and the start screen is back
    app.narrator().current.finish();
    await flush();
    assert.equal(app.voice.stops, 1);
    assert.equal(app.voice.listening, false);
    assert.equal(app.element('orb').dataset.state, 'off');
    const start = app.element('start');
    assert.equal(start.hidden, false);
    assert.equal(start.classList.contains('gone'), false);
    assert.equal(start.querySelector('.tap').textContent, 'Tap to continue your journey');

    // A tap continues where the player was, listening again
    const turns = app.element('log').querySelectorAll('.turn').length;
    app.tap();
    await flush();
    assert.ok(start.classList.contains('gone'));
    assert.equal(app.voice.starts, 2);
    assert.equal(app.voice.listening, true);
    assert.equal(FakeAudioContext.last.state, 'running');
    assert.match(app.narrator().said, /^Welcome back to Wickhollow\. Your little cottage/);
    assert.equal(app.element('log').querySelectorAll('.turn').length, turns + 1);
    assert.equal(app.element('title').textContent, 'Your Cottage');
    app.runTimers(1200);
    assert.equal(start.hidden, true);

    // A tap in the game does nothing while listening
    app.tap();
    assert.equal(app.voice.starts, 2);
});


test('quitting at once - the start screen stays when the last one\'s fade ends', async () => {
    const app = await started();
    await say(app, 'stopListening');
    app.narrator().current.finish();
    await flush();
    app.runTimers(1200);
    assert.equal(app.element('start').hidden, false);
});


test('an ended game - the start screen begins a new one', async () => {
    const app = await started();
    for (const [id, values] of [['go', {'direction': 'west'}], ['take', {'thing': 'lantern'}], ['go', {'direction': 'east'}],
        ['go', {'direction': 'north'}], ['go', {'direction': 'north'}], ['move', {'thing': 'sacks'}], ['open', {'thing': 'trapdoor'}],
        ['go', {'direction': 'down'}], ['go', {'direction': 'north'}]]) {
        await say(app, id, values);
    }
    assert.ok(app.element('stage').classList.contains('dead'));
    await say(app, 'stopListening');
    app.narrator().current.finish();
    await flush();
    assert.equal(app.element('start').querySelector('.tap').textContent, 'Tap to begin');

    app.tap();
    await flush();
    assert.match(app.narrator().said, /^The Heartfire of Wickhollow\./);
    assert.equal(app.element('stage').classList.contains('dead'), false);
    assert.equal(app.voice.contexts.at(-1), 'play');
    assert.equal(app.saved().state.moves, 0);
});


test('a new game - asked, and answered yes, no, help, or nothing', async () => {
    const app = await started();
    await say(app, 'go', {'direction': 'west'});
    await say(app, 'take', {'thing': 'lantern'});

    // No - on with the story
    await say(app, 'newGame', {}, 'new game');
    assert.equal(app.narrator().said, 'Start a new game, and leave this one behind? Say yes or no.');
    assert.equal(app.voice.question, 'yesNo');
    await say(app, 'no');
    assert.equal(app.narrator().said, 'All right. On with the story.');
    assert.equal(app.voice.question, null);
    assert.deepEqual(app.inventory(), ['lantern']);

    // Help, asked - the question again
    await say(app, 'newGame');
    await say(app, 'help');
    assert.equal(app.narrator().said, 'Start a new game, and leave this one behind? Say yes or no.');
    assert.equal(app.voice.question, 'yesNo');

    // Nothing - the question closes, and nothing happens
    app.voice.cancel();
    await flush();
    assert.equal(app.narrator().said, 'Start a new game, and leave this one behind? Say yes or no.');

    // Another command closes it
    await say(app, 'newGame');
    await say(app, 'look');
    assert.equal(app.voice.question, null);
    assert.match(app.narrator().said, /^Your little cottage/);

    // Yes - the story begins again
    await say(app, 'newGame');
    await say(app, 'yes');
    assert.match(app.narrator().said, /^The Heartfire of Wickhollow\./);
    assert.deepEqual(app.inventory(), []);
    assert.equal(app.element('title').textContent, 'Wickhollow Square');
    assert.deepEqual(app.log().map((entry) => entry.split(':')[0]), ['turn current']);
    assert.equal(app.saved().state.moves, 0);

    // With nothing to leave behind, not asked
    await say(app, 'newGame');
    assert.equal(app.voice.question, null);
    assert.match(app.narrator().said, /^The Heartfire of Wickhollow\./);

    // Asked for again, as it's asked - yes
    await say(app, 'go', {'direction': 'west'});
    await say(app, 'newGame');
    assert.equal(app.voice.question, 'yesNo');
    await say(app, 'newGame', {}, 'start over');
    assert.equal(app.voice.question, null);
    assert.match(app.narrator().said, /^The Heartfire of Wickhollow\./);
    assert.equal(app.saved().state.moves, 0);

    // A game that has ended - not asked
    await say(app, 'go', {'direction': 'north'});
    await say(app, 'go', {'direction': 'north'});
    await say(app, 'move', {'thing': 'sacks'});
    await say(app, 'open', {'thing': 'trapdoor'});
    await say(app, 'go', {'direction': 'down'});
    await say(app, 'go', {'direction': 'north'});
    assert.equal(app.voice.contexts.at(-1), 'ended');
    await say(app, 'go', {'direction': 'north'});
    assert.match(app.narrator().said, /^Say try again/);
    await say(app, 'newGame');
    assert.equal(app.voice.question, null);
    assert.match(app.narrator().said, /^The Heartfire of Wickhollow\./);
    assert.equal(app.voice.contexts.at(-1), 'play');
});


test('what was heard - shown, and a near miss answered', async () => {
    const app = await started();
    const heard = (detail) => app.voice.emit('transcript', {
        'text': 'climb the mountain', 'match': null, 'filler': false, 'echo': null, 'acted': false, 'commandWords': 2, 'words': 3, ...detail
    });
    const said = app.narrator().current;

    // Acted, an echo, or a filler - not shown
    heard({'acted': true});
    heard({'echo': 'the hearth'});
    heard({'filler': true, 'text': 'um'});
    assert.equal(app.element('caption').textContent, '');
    assert.equal(app.narrator().current, said);

    // Talk, not a command - shown only
    heard({'commandWords': 1, 'words': 6, 'text': 'what a lovely cottage this is'});
    assert.equal(app.element('caption').textContent, '"what a lovely cottage this is"');
    assert.equal(app.narrator().current, said);

    // A near miss - not understood, and then, help offered
    heard({});
    assert.equal(app.element('caption').textContent, '"climb the mountain"');
    assert.equal(app.narrator().said, "Sorry, I didn't understand that.");
    heard({});
    assert.equal(app.narrator().said, "I didn't understand that. Say what can I do to hear what you can say, or I'm stuck for a hint.");

    // A command understood starts the count again
    await say(app, 'look');
    heard({});
    assert.equal(app.narrator().said, "I didn't catch that.");

    // The orb shows the listening
    assert.equal(app.element('orb').dataset.state, 'listening');
    app.voice.emit('speech');
    assert.equal(app.element('orb').dataset.state, 'hearing');
    heard({'acted': true});
    assert.equal(app.element('orb').dataset.state, 'listening');
    app.voice.fakeListening = false;
    heard({'acted': true});
    assert.equal(app.element('orb').dataset.state, 'off');
    for (const [level, expected] of [[-39, '0.20'], [0, '1.00'], [-60, '0.00']]) {
        app.voice.emit('level', {level, 'noise': -45, 'speaking': false});
        assert.equal(app.element('orb').style.getPropertyValue('--level'), expected);
    }
});


test('errors - shown and said; a tap tries again', async () => {
    FakeVoice.fail = true;
    const app = await started();
    assert.equal(app.element('caption').textContent, 'Permission denied');
    assert.equal(app.narrator().said, "I can't hear you. Allow the microphone for this page, then tap the screen to try again.");
    assert.match(app.log().at(-1), /^aside current: I can't hear you/);
    const expected = {
        'insecure': 'This page needs a secure connection to hear you.',
        'microphone': "I couldn't open the microphone. Tap the screen to try again.",
        'load': "The speech recognizer didn't load. Tap the screen to try again.",
        'disconnected': 'The microphone disconnected. Tap the screen to listen again.',
        'muted': 'The microphone went quiet.',
        'worker': 'The speech recognizer stopped. Tap the screen to listen again.'
    };
    for (const [code, text] of Object.entries(expected)) {
        app.voice.emit('error', {code, 'message': code});
        assert.equal(app.narrator().said, text);
        assert.equal(app.element('caption').textContent, code);
    }

    FakeVoice.fail = false;
    app.tap();
    assert.equal(app.voice.starts, 2);
    assert.equal(app.voice.listening, true);
});


test('speech fails - shown', async () => {
    const app = await started();
    app.narrator().current.fail(new Error('No voice model'));
    await flush();
    assert.equal(app.element('caption').textContent, 'Speech failed: No voice model');
});


test('the story keeps its last thirty turns', async () => {
    const app = await started();
    for (let ix = 0; ix < 20; ix++) {
        await say(app, 'wait');
    }
    assert.equal(app.element('log').querySelectorAll('.turn, .aside, .said').length, 30);
    assert.equal(app.element('log').scrollTop, app.element('log').scrollHeight);
});


test('a saved game - continued, at its speaking rate', async () => {
    const app = await started();
    await say(app, 'go', {'direction': 'west'});
    await say(app, 'faster');
    const saved = JSON.stringify(app.saved());

    const again = page({saved});
    assert.equal(again.element('start').querySelector('.tap').textContent, 'Tap to continue your journey');
    assert.deepEqual(again.voice.contexts, ['play']);
    again.tap();
    await flush();
    assert.equal(again.narrator().rate, 1.15);
    assert.match(again.narrator().said, /^Welcome back to Wickhollow\. Your little cottage/);
    assert.equal(again.element('title').textContent, 'Your Cottage');

    // A rate out of range, none, or not saved right - a new game, at the usual rate
    for (const [stored, rate, tap] of [
        [JSON.stringify({'rate': 9}), 1.6, 'Tap to begin'], [JSON.stringify({'rate': 'fast'}), 1, 'Tap to begin'],
        ['{not json', 1, 'Tap to begin'], ['5', 1, 'Tap to begin'], ['null', 1, 'Tap to begin']
    ]) {
        const other = await started({'saved': stored});
        assert.equal(other.narrator().rate, rate, stored);
        assert.equal(other.element('start').querySelector('.tap').textContent, tap);
    }
});
