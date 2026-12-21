// Licensed under the MIT License
// https://github.com/craigahobbs/adventure/blob/main/LICENSE

// The Heartfire of Wickhollow - the page: the scene, the story (read aloud, each sentence highlighted as it's read), and the
// voice commands. The game itself is lib/game.js.
//
//   <script type="module">
//   import {main} from './lib/app.js';
//   main(window);
//   </script>
//
// Browsers let a page use the microphone and play sound only after a tap or click, so the game starts with one. After
// that, the player only speaks.

import {CHARACTERS, THINGS} from './world.js';
import {Narrator, SAMPLE_RATE, sentences} from './narrator.js';
import {item, scene} from './art.js';
import {Game} from './game.js';
import {VoiceCommands} from 'voice-commands';
import commands from './commands.js';
import {playSound} from './sounds.js';


// The saved game's local storage key
const STORAGE_KEY = 'wickhollow';


// The speaking rate's range, and its step for "faster" and "slower"
const MIN_RATE = 0.7;
const MAX_RATE = 1.6;
const RATE_STEP = 0.15;


// The story's turns kept on the page
const MAX_TURNS = 30;


// How a scene comes in, by the direction the player went (a journey's direction is null)
const TRANSITIONS = {
    'north': 'forward', 'in': 'forward', 'up': 'up', 'south': 'back', 'out': 'back', 'down': 'down', 'east': 'right', 'west': 'left'
};


// Who says a line, shown before it
const SPEAKERS = {'martha': 'Martha', 'face': 'The stone face'};


// What the page says itself - a text, or texts to choose from in turn
const REPLIES = {
    'hello': ['Hello, lamplighter.', 'Well met, lamplighter.'],
    'thanks': ["You're welcome, lamplighter.", 'Of course.'],
    'faster': 'A little faster.',
    'slower': 'A little slower.',
    'fastest': "That's as fast as I can go.",
    'slowest': "That's as slow as I can go.",
    'newGame': 'Start a new game, and leave this one behind? Say yes or no.',
    'carryOn': 'All right. On with the story.',
    'stopListening': 'Rest your voice, lamplighter. Tap the screen when you want to play again.',
    'unheard': ["Sorry, I didn't understand that.", "I didn't catch that.", "Sorry, I'm not sure what you mean."],
    'unheardHelp': "I didn't understand that. Say what can I do to hear what you can say, or I'm stuck for a hint.",
    'insecure': 'This page needs a secure connection to hear you.',
    'denied': "I can't hear you. Allow the microphone for this page, then tap the screen to try again.",
    'microphone': "I couldn't open the microphone. Tap the screen to try again.",
    'load': "The speech recognizer didn't load. Tap the screen to try again.",
    'disconnected': 'The microphone disconnected. Tap the screen to listen again.',
    'muted': 'The microphone went quiet.',
    'worker': 'The speech recognizer stopped. Tap the screen to listen again.'
};


// Escape text for HTML
const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');


// A thing's name, without its article ("brass lantern")
const label = (id) => THINGS[id].name.replace(/^(?:a|an|the|your) /, '');


// An utterance meant as a command, but not one - at least two words, and half of them, begin like a command's phrase
const isNearMiss = (transcript) => transcript.commandWords >= 2 && transcript.commandWords * 2 >= transcript.words;


// The saved game - {state, rate} - or an empty object
function loadSaved(storage) {
    try {
        const saved = JSON.parse(storage.getItem(STORAGE_KEY));
        return typeof saved === 'object' && saved !== null ? saved : {};
    } catch {
        return {};
    }
}


/**
 * Run the game in the window's page (index.html)
 *
 * @param {Object} window - The browser window
 * @param {Object} [options = {}] - The options - the voice, speech, and sound, for the tests
 * @param {function} [options.Voice = VoiceCommands] - The voice commands class (voice-commands')
 * @param {function} [options.Speaker = Narrator] - The narrator class
 * @param {function} [options.sound = playSound] - Play a sound effect
 * @returns {Object} The page's voice commands (a Voice)
 */
export function main(window, {Voice = VoiceCommands, Speaker = Narrator, sound = playSound} = {}) {
    const {document, localStorage} = window;
    const byId = (id) => document.getElementById(id);
    const later = (callback, ms) => window.setTimeout(callback, ms);
    const saved = loadSaved(localStorage);
    let game = new Game(saved.state ?? null);
    let rate = typeof saved.rate === 'number' ? Math.min(MAX_RATE, Math.max(MIN_RATE, saved.rate)) : 1;
    const voice = new Voice(commands, {'stopCommands': ['stop']});
    voice.setContext(game.context);
    let audio = null;
    let narrator = null;
    let lastTurn = null;
    let signature = null;
    let sceneCount = 0;
    let misses = 0;
    let confirming = false;
    const replyCounts = {};


    // The scene - drawn again when what can be seen changes, coming in as the player went
    function renderScene(transition, light) {
        const view = game.view();
        const key = JSON.stringify([view.room, view.lit, view.things, view.flags]);
        if (key === signature) {
            return;
        }
        signature = key;
        sceneCount += 1;
        const scenes = byId('scenes');
        const current = scenes.querySelector('.scene:not(.leaving)');
        const next = document.createElement('div');
        next.className = `scene enter-${transition}`;
        next.innerHTML = scene(view, `s${sceneCount}`, light);
        if (current !== null) {
            current.classList.add('leaving', `leave-${transition}`);
            later(() => current.remove(), 1400);
        }
        scenes.append(next);
    }

    // The room's name, the score, and what the player carries
    function renderStatus(newRoom) {
        const view = game.view();
        if (newRoom) {
            byId('title').innerHTML = `<h1 class="room-name">${escape(view.lit ? view.name : 'Darkness')}</h1>`;
        }
        byId('score-value').textContent = `${view.score}`;
        byId('inventory').innerHTML = view.inventory.map((id) =>
            `<li data-item="${id}" title="${escape(label(id))}">${item(id, view.flags)}<span>${escape(label(id))}</span></li>`).join('');
        const stage = byId('stage');
        stage.classList.toggle('dead', view.ended === 'dead');
        stage.classList.toggle('won', view.ended === 'won');
        const banner = byId('banner');
        banner.hidden = view.ended === null;
        banner.innerHTML = view.ended === 'dead' ? '<strong>You have died</strong><span>Say "try again" or "new game"</span>'
            : '<strong>Wickhollow is warm again</strong><span>Say "new game" to play again</span>';
    }


    // The effects - a flash of color, the stage shaking, sparks, and a thing flying into the player's pack
    function flash(color) {
        const element = document.createElement('div');
        element.className = `flash flash-${color}`;
        byId('stage').append(element);
        later(() => element.remove(), 1600);
    }

    function stageClass(name, ms) {
        const stage = byId('stage');
        stage.classList.add(name);
        later(() => stage.classList.remove(name), ms);
    }

    function sparks(color, count) {
        const particles = byId('particles');
        for (let ix = 0; ix < count; ix++) {
            const spark = document.createElement('span');
            spark.className = `spark spark-${color}`;
            spark.style.setProperty('--x', `${Math.round(Math.random() * 100)}%`);
            spark.style.setProperty('--drift', `${Math.round((Math.random() - 0.5) * 200)}px`);
            spark.style.setProperty('--delay', `${(Math.random() * 1.2).toFixed(2)}s`);
            particles.append(spark);
            later(() => spark.remove(), 4000);
        }
    }

    function scoreUp(points) {
        const score = byId('score');
        const float = document.createElement('span');
        float.className = 'points';
        float.textContent = `+${points}`;
        score.append(float);
        later(() => float.remove(), 1800);
        stageClass('scored', 900);
        sound(audio, 'score');
    }

    function fly(id, from) {
        const target = byId('inventory').querySelector(`[data-item="${id}"]`);
        const to = target.getBoundingClientRect();
        const flyer = document.createElement('div');
        flyer.className = 'flyer';
        flyer.innerHTML = item(id, game.view().flags);
        flyer.style.left = `${from.left}px`;
        flyer.style.top = `${from.top}px`;
        flyer.style.width = `${from.width}px`;
        flyer.style.height = `${from.height}px`;
        flyer.style.setProperty('--dx', `${Math.round(to.left + (to.width / 2) - from.left - (from.width / 2))}px`);
        flyer.style.setProperty('--dy', `${Math.round(to.top + (to.height / 2) - from.top - (from.height / 2))}px`);
        flyer.style.setProperty('--scale', `${(to.width / Math.max(from.width, 1)).toFixed(2)}`);
        document.body.append(flyer);
        target.classList.add('arrive');
        later(() => flyer.remove(), 1200);
    }


    // Play a turn - its events' effects, the scene and status, and its lines, read aloud
    function play(turn, newRoom = false) {
        const plan = {'transition': 'fade', 'light': false, 'reveals': [], 'flights': [], 'drops': [], newRoom};
        const effects = {
            'move': ({direction}) => {
                plan.transition = TRANSITIONS[direction] ?? 'fade';
                plan.newRoom = true;
            },
            'take': ({thing}) => {
                const source = byId('scenes').querySelector(`.scene:not(.leaving) [data-thing="${thing}"]`);
                plan.flights.push([thing, source.getBoundingClientRect()]);
                source.style.visibility = 'hidden';
            },
            'drop': ({thing}) => plan.drops.push(thing),
            'sound': ({'sound': name}) => sound(audio, name),
            'score': ({points}) => scoreUp(points),
            'flash': ({color}) => flash(color),
            'shake': () => stageClass('shake', 900),
            'light': () => {
                plan.light = true;
                flash('warm');
            },
            'reveal': ({part}) => plan.reveals.push(part),
            'death': () => flash('red'),
            'win': () => {
                flash('gold');
                sparks('gold', 60);
            },
            'undo': () => stageClass('rewind', 1400)
        };
        for (const {type, ...detail} of turn.events) {
            effects[type](detail);
        }
        renderStatus(plan.newRoom);
        renderScene(plan.transition, plan.light);
        const current = byId('scenes').querySelector('.scene:not(.leaving)');
        for (const part of plan.reveals) {
            for (const element of current.querySelectorAll(`[data-part="${part}"]`)) {
                element.classList.add('reveal');
            }
            if (part === 'shards') {
                sparks('ice', 40);
            }
        }
        for (const thing of plan.drops) {
            current.querySelector(`[data-thing="${thing}"]`).classList.add('dropped');
        }
        for (const [thing, from] of plan.flights) {
            fly(thing, from);
        }
        voice.setContext(game.context);
        localStorage.setItem(STORAGE_KEY, JSON.stringify({'state': game.state, rate}));
        lastTurn = {'lines': turn.lines, 'element': addTurn(turn.lines, 'turn')};
        return narrate(lastTurn.lines, lastTurn.element);
    }


    // The story - each turn's lines, each sentence its own element (to highlight as it's read)
    function addTurn(lines, className) {
        const log = byId('log');
        for (const previous of log.querySelectorAll('.current')) {
            previous.classList.remove('current');
        }
        const turn = document.createElement('div');
        turn.className = `${className} current`;
        turn.innerHTML = lines.map(({who, text}) => {
            const speaker = who in SPEAKERS ? `<span class="speaker">${SPEAKERS[who]}</span>` : '';
            const spans = sentences(text).map((sentence) =>
                `<span class="sentence" data-index="${sentence.index}">${escape(text.slice(sentence.start, sentence.end))}</span>`);
            return `<p class="line line-${who}">${speaker}${spans.join(' ')}</p>`;
        }).join('');
        log.append(turn);
        const turns = log.querySelectorAll('.turn, .aside, .said');
        for (const old of [...turns].slice(0, Math.max(0, turns.length - MAX_TURNS))) {
            old.remove();
        }
        log.scrollTop = log.scrollHeight;
        return turn;
    }

    // Read lines aloud, highlighting each sentence as it's read - resolves when they're read (or stopped)
    function narrate(lines, element) {
        const lineElements = [...element.querySelectorAll('.line')];
        let reading = null;
        const saying = narrator.say(lines.map(({who, text}) => ({text, ...CHARACTERS[who]})), (lineIndex, sentenceIndex) => {
            reading?.classList.remove('reading');
            reading = lineIndex === null ? null : lineElements[lineIndex].querySelector(`[data-index="${sentenceIndex}"]`);
            if (reading !== null) {
                reading.classList.add('reading', 'read');
                reading.scrollIntoView({'block': 'nearest', 'behavior': 'smooth'});
            }
            byId('orb').dataset.speaking = `${reading !== null}`;
        });
        voice.speaking(lines.map(({text}) => text).join(' '), saying.finished);
        return saying.finished.catch((error) => {
            caption(`Speech failed: ${error.message}`);
        });
    }

    // Say one of the page's own replies
    function reply(key) {
        const texts = [REPLIES[key]].flat();
        const count = replyCounts[key] ?? 0;
        replyCounts[key] = count + 1;
        const lines = [{'who': 'narrator', 'text': texts[count % texts.length]}];
        return narrate(lines, addTurn(lines, 'aside'));
    }

    // What was heard, shown
    function caption(text) {
        const element = byId('caption');
        element.textContent = text;
        element.classList.remove('fresh');
        later(() => element.classList.add('fresh'), 20);
    }


    // The page's own commands - the rest are the game's
    const actions = {
        'help': () => (voice.question === null ? play(game.act('help', {})) : reply('newGame')),
        'stop': () => null,
        'repeat': () => narrate(lastTurn.lines, lastTurn.element),
        'faster': () => changeRate(RATE_STEP),
        'slower': () => changeRate(-RATE_STEP),
        'newGame': async () => {
            // Asked only when there's a game to leave behind - and asking for a new game again, as it's asked, is yes
            const {moves, ended} = game.view();
            if (confirming || moves === 0 || ended !== null) {
                newGame();
                return;
            }
            confirming = true;
            const answer = await voice.ask('yesNo', {'after': reply('newGame')});
            confirming = false;
            if (answer?.id === 'yes') {
                newGame();
            } else if (answer?.id === 'no') {
                reply('carryOn');
            }
        },
        'stopListening': () => reply('stopListening').finally(() => {
            voice.stop();
            showStart();
        }),
        'hello': () => reply('hello'),
        'thanks': () => reply('thanks')
    };

    function changeRate(step) {
        const changed = Math.round(Math.min(MAX_RATE, Math.max(MIN_RATE, rate + step)) * 100) / 100;
        if (changed === rate) {
            return reply(step > 0 ? 'fastest' : 'slowest');
        }
        rate = changed;
        narrator.rate = rate;
        localStorage.setItem(STORAGE_KEY, JSON.stringify({'state': game.state, rate}));
        return reply(step > 0 ? 'faster' : 'slower');
    }

    function newGame() {
        game = new Game();
        byId('log').replaceChildren();
        signature = null;
        return play(game.start(), true);
    }


    // Voice
    voice.addEventListener('choice', ({detail}) => {
        narrator.stop();
        misses = 0;
        const said = document.createElement('p');
        said.className = 'said';
        said.textContent = detail.text;
        byId('log').append(said);
        byId('log').scrollTop = byId('log').scrollHeight;
        caption(`"${said.textContent}"`);
        if (detail.id in actions) {
            actions[detail.id](detail.values);
        } else {
            play(game.act(detail.id, detail.values));
        }
    });
    voice.addEventListener('transcript', ({detail}) => {
        byId('orb').dataset.state = voice.listening ? 'listening' : 'off';
        if (!detail.acted && detail.echo === null && !detail.filler) {
            caption(`"${detail.text}"`);
            if (isNearMiss(detail)) {
                misses += 1;
                reply(misses >= 2 ? 'unheardHelp' : 'unheard');
            }
        }
    });
    voice.addEventListener('state', ({detail}) => {
        byId('orb').dataset.state = detail.state;
        byId('orb').title = detail.message;
    });
    voice.addEventListener('speech', () => {
        byId('orb').dataset.state = 'hearing';
    });
    voice.addEventListener('level', ({detail}) => {
        const level = Math.max(0, Math.min(1, (detail.level - detail.noise) / 30));
        byId('orb').style.setProperty('--level', level.toFixed(2));
    });
    voice.addEventListener('error', ({detail}) => {
        caption(detail.message);
        reply(detail.code);
    });


    // The start screen - one tap, for the microphone and sound, and quitting comes back to it. A tap there continues the
    // game (or, if it has ended, begins a new one); a tap in the game listens again.
    const start = byId('start');
    function showStart() {
        const {moves, ended} = game.view();
        start.querySelector('.tap').textContent = moves > 0 && ended === null ? 'Tap to continue your journey' : 'Tap to begin';
        start.hidden = false;
        start.classList.remove('gone');
    }
    showStart();
    document.addEventListener('click', () => {
        if (!start.classList.contains('gone')) {
            if (audio === null) {
                audio = new window.AudioContext({'sampleRate': SAMPLE_RATE});
                narrator = new Speaker(audio, {rate});
            }
            audio.resume();
            start.classList.add('gone');
            later(() => {
                start.hidden = start.classList.contains('gone');
            }, 1200);
            if (game.view().ended === null) {
                play(game.start(), true);
            } else {
                newGame();
            }
            voice.start();
        } else if (!voice.listening) {
            audio.resume();
            voice.start();
        }
    });
    return voice;
}
