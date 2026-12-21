// Licensed under the MIT License
// https://github.com/craigahobbs/adventure/blob/main/LICENSE

// The sound effects - each made with Web Audio's oscillators, filtered noise, and envelopes (no audio files)


// The sound effects' loudness, under the narrator's voice
const VOLUME = 0.35;


// A tone - an oscillator with an attack and an exponential decay, its frequency gliding from freq to end
function tone(context, out, time, {freq, end = freq, duration, gain = 1, type = 'sine', attack = 0.005}) {
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(freq, time);
    oscillator.frequency.exponentialRampToValueAtTime(end, time + duration);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.exponentialRampToValueAtTime(gain, time + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    oscillator.connect(envelope).connect(out);
    oscillator.start(time);
    oscillator.stop(time + duration);
}


// White noise - the same each time (a fixed seed), so it's made once, and made longer when a longer burst needs it
let whiteNoise = new Float32Array(0);

function noiseSamples(length) {
    if (whiteNoise.length < length) {
        whiteNoise = new Float32Array(length);
        let seed = 1;
        for (let ix = 0; ix < length; ix++) {
            seed = (seed * 16807) % 2147483647;
            whiteNoise[ix] = (seed / 1073741823.5) - 1;
        }
    }
    return whiteNoise.subarray(0, length);
}


// A burst of filtered noise, its filter's frequency gliding from freq to end
function noise(context, out, time, {freq, end = freq, duration, gain = 1, filter = 'bandpass', resonance = 1, attack = 0.005}) {
    const length = Math.ceil(duration * context.sampleRate);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    buffer.getChannelData(0).set(noiseSamples(length));
    const source = context.createBufferSource();
    source.buffer = buffer;
    const shaper = context.createBiquadFilter();
    shaper.type = filter;
    shaper.Q.value = resonance;
    shaper.frequency.setValueAtTime(freq, time);
    shaper.frequency.exponentialRampToValueAtTime(end, time + duration);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.exponentialRampToValueAtTime(gain, time + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    source.connect(shaper).connect(envelope).connect(out);
    source.start(time);
}


// A bell's strike - its inharmonic partials, the higher ones dying sooner
function bell(context, out, time, freq, duration, gain = 1) {
    for (const [ratio, level] of [[1, 1], [2, 0.5], [2.76, 0.4], [4.07, 0.25], [5.4, 0.15]]) {
        tone(context, out, time, {'freq': freq * ratio, 'duration': duration / ratio ** 0.5, 'gain': gain * level * 0.4});
    }
}


// The sound effects - each plays at a time
const SOUNDS = {
    'bell': (context, out, time) => bell(context, out, time, 1318, 3.5),
    'shatter': (context, out, time) => {
        noise(context, out, time + 0.6, {'freq': 6000, 'end': 2000, 'duration': 0.9, 'gain': 0.8, 'filter': 'highpass'});
        for (let ix = 0; ix < 14; ix++) {
            const freq = 2200 + ((ix * 1733) % 4000);
            tone(context, out, time + 0.6 + ix * 0.045, {freq, 'duration': 0.35, 'gain': 0.25, 'type': 'triangle'});
        }
    },
    'flute': (context, out, time) => {
        const notes = [659, 784, 880, 784, 659, 587, 659, 523];
        for (const [ix, freq] of notes.entries()) {
            const start = time + ix * 0.38;
            tone(context, out, start, {freq, 'end': freq * 1.003, 'duration': 0.5, 'gain': 0.5, 'attack': 0.06});
            noise(context, out, start, {'freq': freq * 2, 'duration': 0.25, 'gain': 0.05, 'resonance': 4});
        }
    },
    'splash': (context, out, time) => {
        for (let ix = 0; ix < 3; ix++) {
            const start = time + ix * 0.7;
            noise(context, out, start, {'freq': 400, 'end': 1500, 'duration': 0.6, 'gain': 0.7, 'filter': 'lowpass', 'attack': 0.15});
        }
    },
    'spark': (context, out, time) => {
        noise(context, out, time, {'freq': 5000, 'duration': 0.04, 'gain': 1, 'filter': 'highpass'});
        noise(context, out, time + 0.12, {'freq': 4000, 'duration': 0.05, 'gain': 0.9, 'filter': 'highpass'});
        noise(context, out, time + 0.2, {'freq': 300, 'end': 1200, 'duration': 0.6, 'gain': 0.5, 'filter': 'lowpass', 'attack': 0.1});
    },
    'creak': (context, out, time) => {
        tone(context, out, time, {'freq': 90, 'end': 150, 'duration': 0.8, 'gain': 0.3, 'type': 'sawtooth', 'attack': 0.1});
        tone(context, out, time + 0.1, {'freq': 180, 'end': 120, 'duration': 0.6, 'gain': 0.15, 'type': 'sawtooth', 'attack': 0.1});
    },
    'thud': (context, out, time) => {
        tone(context, out, time, {'freq': 90, 'end': 40, 'duration': 0.4, 'gain': 1});
        noise(context, out, time, {'freq': 300, 'end': 100, 'duration': 0.3, 'gain': 0.6, 'filter': 'lowpass'});
    },
    'click': (context, out, time) => {
        tone(context, out, time, {'freq': 1800, 'duration': 0.03, 'gain': 0.6, 'type': 'square'});
        tone(context, out, time + 0.08, {'freq': 2400, 'duration': 0.04, 'gain': 0.5, 'type': 'square'});
    },
    'grind': (context, out, time) => {
        tone(context, out, time, {'freq': 55, 'end': 45, 'duration': 0.9, 'gain': 0.4, 'type': 'sawtooth', 'attack': 0.05});
        noise(context, out, time, {'freq': 800, 'duration': 0.9, 'gain': 0.4, 'resonance': 2});
    },
    'gears': (context, out, time) => {
        let start = time;
        for (let ix = 0; ix < 24; ix++) {
            tone(context, out, start, {'freq': 1400 + (ix % 3) * 300, 'duration': 0.04, 'gain': 0.4, 'type': 'square'});
            start += 0.2 * 0.88 ** ix;
        }
        noise(context, out, time, {'freq': 120, 'duration': 2.5, 'gain': 0.8, 'filter': 'lowpass', 'attack': 0.8});
    },
    'hiss': (context, out, time) => {
        noise(context, out, time, {'freq': 3000, 'end': 5000, 'duration': 1.4, 'gain': 0.6, 'filter': 'highpass', 'attack': 0.3});
    },
    'whoosh': (context, out, time) => {
        noise(context, out, time, {'freq': 200, 'end': 3000, 'duration': 1.2, 'gain': 0.9, 'resonance': 2, 'attack': 0.4});
        tone(context, out, time + 0.3, {'freq': 110, 'end': 220, 'duration': 1.5, 'gain': 0.5, 'attack': 0.3});
    },
    'rumble': (context, out, time) => {
        noise(context, out, time, {'freq': 150, 'end': 60, 'duration': 2.2, 'gain': 1, 'filter': 'lowpass', 'attack': 0.3});
        tone(context, out, time, {'freq': 45, 'end': 35, 'duration': 2, 'gain': 0.6, 'attack': 0.3});
    },
    'doom': (context, out, time) => {
        tone(context, out, time, {'freq': 220, 'end': 55, 'duration': 2.8, 'gain': 0.6, 'type': 'triangle', 'attack': 0.05});
        tone(context, out, time + 0.4, {'freq': 165, 'end': 41, 'duration': 2.6, 'gain': 0.4, 'type': 'triangle', 'attack': 0.05});
        noise(context, out, time, {'freq': 200, 'duration': 2.5, 'gain': 0.4, 'filter': 'lowpass', 'attack': 0.5});
    },
    'score': (context, out, time) => {
        bell(context, out, time + 0.4, 1568, 1.2, 0.5);
        bell(context, out, time + 0.55, 2093, 1.6, 0.5);
    },
    'fanfare': (context, out, time) => {
        for (const [ix, freq] of [523, 659, 784, 1047].entries()) {
            bell(context, out, time + ix * 0.18, freq, 2.5, 0.8);
        }
        for (const freq of [523, 659, 784, 1047]) {
            bell(context, out, time + 0.9, freq, 4, 0.6);
        }
    }
};


/**
 * Play a sound effect
 *
 * @param {Object} context - The Web Audio context
 * @param {string} name - The sound's name
 * @throws {Error} The sound is unknown
 */
export function playSound(context, name) {
    if (!(name in SOUNDS)) {
        throw new Error(`Unknown sound "${name}"`);
    }
    const out = context.createGain();
    out.gain.value = VOLUME;
    out.connect(context.destination);
    SOUNDS[name](context, out, context.currentTime + 0.02);
}
