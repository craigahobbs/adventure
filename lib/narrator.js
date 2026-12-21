// Licensed under the MIT License
// https://github.com/craigahobbs/adventure/blob/main/LICENSE

// The narrator - lines read aloud with PicoVox, each in its character's voice. Each sentence is synthesized a fraction of
// a second at a time and its audio scheduled in Web Audio as it comes (a few seconds ahead of playback), and the page is
// told when each sentence starts, to highlight it - as MarkdownUp's voice playback does.

import {speechText, splitSentences} from 'picovox/lib/sentences.js';


/**
 * The narrator's sample rate (Hz) - PicoVox's. Play in an audio context at this rate, so the blocks join exactly.
 */
export const SAMPLE_RATE = 24000;


// How far ahead of the audio context's time a sentence starts, and how far ahead of playback synthesis runs (s)
const LEAD = 0.05;
const AHEAD = 4;


// The noise seed of the first sentence (sentence i is rendered with seed + i)
const SEED = 1000;


/**
 * Split text into its sentences - as the narrator says them
 *
 * @param {string} text - The text
 * @returns {Object[]} The sentences - {index, start, end, text, paragraphStart} (PicoVox's splitSentences)
 */
export function sentences(text) {
    return splitSentences(text);
}


// Load PicoVox - its synthesis module and its models: {paragraphPause, sentencePause, sentenceBlocks(text, options)}
async function loadPicovox() {
    const synthesis = await import('picovox/lib/synthesis.js');
    const loadModel = synthesis.modelLoader(
        () => import('picovox/lib/models/g2pModel.js'),
        () => import('picovox/lib/models/voiceModel.js')
    );
    const model = await loadModel();
    return {
        'paragraphPause': synthesis.paragraphPause,
        'sentencePause': synthesis.sentencePause,
        'sentenceBlocks': (text, options) => synthesis.sentenceBlocks(model, text, options)
    };
}


// Wake a saying's synthesis, waiting for its audio to play
function wake(run) {
    for (const resolve of run.waiting.splice(0)) {
        resolve();
    }
}

// Wait for a saying's audio to play (or the saying to stop)
function wait(run) {
    return new Promise((resolve) => {
        run.waiting.push(resolve);
    });
}


// The next task - a message to the page itself (timers are throttled in background tabs)
function nextTask() {
    return new Promise((resolve) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => {
            channel.port1.close();
            resolve();
        };
        channel.port2.postMessage(null);
    });
}


/**
 * The narrator
 */
export class Narrator {
    #run = null;
    #loading = null;

    /**
     * Create a narrator
     *
     * @param {Object} context - The Web Audio context to play in, at SAMPLE_RATE
     * @param {Object} [options = {}] - The options
     * @param {function} [options.load = loadPicovox] - Load PicoVox
     * @param {number} [options.rate = 1] - The speaking rate (0.5 to 2)
     */
    constructor(context, {load = loadPicovox, rate = 1} = {}) {
        this.context = context;
        this.load = load;
        this.rate = rate;
    }


    /**
     * Say lines, in their voices - stopping anything being said
     *
     * @param {Object[]} lines - The lines - [{text, voice, style}] (PicoVox's voice and speaking style)
     * @param {function} [onSentence] - Called with the line and sentence indexes as each sentence starts, and with
     *     (null, null) when the lines are said or stopped
     * @returns {Object} The saying - {finished, stop()}: finished resolves when the lines are said or stopped (and
     *     rejects if speech fails)
     */
    say(lines, onSentence = () => null) {
        this.stop();
        const run = {'stopped': false, 'sources': new Set(), 'timers': new Set(), 'waiting': [], onSentence};
        this.#run = run;
        const finished = this.#play(run, lines).finally(() => {
            this.#end(run);
        });
        return {finished, 'stop': () => this.#end(run)};
    }

    /**
     * Stop saying anything
     */
    stop() {
        if (this.#run !== null) {
            this.#end(this.#run);
        }
    }

    // Stop a saying - its audio and its sentence timers - and tell the page it's done
    #end(run) {
        if (this.#run === run) {
            this.#run = null;
        }
        if (!run.stopped) {
            run.stopped = true;
            for (const source of run.sources) {
                source.onended = null;
                source.stop();
            }
            for (const timer of run.timers) {
                clearTimeout(timer);
            }
            wake(run);
            run.onSentence(null, null);
        }
    }

    // Load PicoVox, once - if it fails, the next saying tries again
    #picovox() {
        if (this.#loading === null) {
            this.#loading = this.load();
            this.#loading.catch(() => {
                this.#loading = null;
            });
        }
        return this.#loading;
    }


    // Synthesize and schedule the lines' sentences, a block at a time (yielding to the page after each), staying at most a
    // few seconds ahead of playback - then wait for the audio to end
    async #play(run, lines) {
        const picovox = await this.#picovox();
        const {context} = this;
        let time = 0;
        let count = 0;
        for (const [lineIndex, line] of lines.entries()) {
            for (const sentence of sentences(line.text)) {
                let pause = picovox.sentencePause;
                if (count === 0) {
                    pause = 0;
                } else if (sentence.paragraphStart) {
                    pause = picovox.paragraphPause;
                }
                const options = {
                    'voice': line.voice, 'style': line.style, 'rate': this.rate, 'seed': SEED + count, pause, 'sampleRate': SAMPLE_RATE
                };
                count += 1;
                let first = true;
                for (const block of picovox.sentenceBlocks(speechText(sentence.text), options)) {
                    if (run.stopped) {
                        return;
                    }
                    time = Math.max(time, context.currentTime + LEAD);
                    if (first) {
                        first = false;
                        this.#sentenceStarts(run, time + pause / this.rate, lineIndex, sentence.index);
                    }
                    this.#schedule(run, block, time);
                    time += block.length / SAMPLE_RATE;
                    await nextTask();
                    while (!run.stopped && time - context.currentTime > AHEAD) {
                        await wait(run);
                    }
                }
            }
        }
        while (!run.stopped && run.sources.size > 0) {
            await wait(run);
        }
    }

    // Schedule a block of audio
    #schedule(run, block, time) {
        const {context} = this;
        const buffer = context.createBuffer(1, block.length, SAMPLE_RATE);
        buffer.copyToChannel(block, 0);
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(context.destination);
        source.onended = () => {
            run.sources.delete(source);
            wake(run);
        };
        run.sources.add(source);
        source.start(time);
    }

    // Tell the page when a sentence starts
    #sentenceStarts(run, time, lineIndex, sentenceIndex) {
        const timer = setTimeout(() => {
            run.timers.delete(timer);
            run.onSentence(lineIndex, sentenceIndex);
        }, Math.max(0, time - this.context.currentTime) * 1000);
        run.timers.add(timer);
    }
}
