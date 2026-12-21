// Licensed under the MIT License
// https://github.com/craigahobbs/adventure/blob/main/LICENSE

// A fake Web Audio context - it records the nodes made, their connections, and what's scheduled; its time is set by
// the test, and a source ends when the test says


// An audio parameter - its value, and its scheduled changes
class FakeParam {
    constructor(value = 0) {
        this.value = value;
        this.changes = [];
    }

    setValueAtTime(value, time) {
        this.changes.push(['set', value, time]);
    }

    exponentialRampToValueAtTime(value, time) {
        this.changes.push(['ramp', value, time]);
    }
}


// A node - its parameters, and what it connects to
class FakeNode {
    constructor(context, kind, params = {}) {
        this.context = context;
        this.kind = kind;
        this.outputs = [];
        Object.assign(this, Object.fromEntries(Object.entries(params).map(([name, value]) => [name, new FakeParam(value)])));
        context.nodes.push(this);
    }

    connect(node) {
        this.outputs.push(node);
        return node;
    }
}


// A source - an oscillator or a buffer source - started, stopped, and ended
class FakeSource extends FakeNode {
    constructor(context, kind, params) {
        super(context, kind, params);
        this.started = null;
        this.stopped = null;
        this.onended = null;
    }

    start(time) {
        this.started = time;
    }

    stop(time = this.context.currentTime) {
        this.stopped = time;
    }

    // The test ends it
    end() {
        this.onended?.();
    }
}


// An audio buffer - one channel of samples
class FakeBuffer {
    constructor(channels, length, sampleRate) {
        this.numberOfChannels = channels;
        this.length = length;
        this.sampleRate = sampleRate;
        this.samples = new Float32Array(length);
    }

    getChannelData() {
        return this.samples;
    }

    copyToChannel(samples) {
        this.samples.set(samples);
    }
}


/**
 * A fake Web Audio context
 */
export class FakeAudioContext {
    constructor({sampleRate = 48000} = {}) {
        this.sampleRate = sampleRate;
        this.currentTime = 0;
        this.state = 'suspended';
        this.nodes = [];
        this.buffers = [];
        this.destination = {'kind': 'destination'};
        FakeAudioContext.last = this;
    }

    resume() {
        this.state = 'running';
        return Promise.resolve();
    }

    createGain() {
        return new FakeNode(this, 'gain', {'gain': 1});
    }

    createBiquadFilter() {
        const filter = new FakeNode(this, 'filter', {'frequency': 350, 'Q': 1});
        filter.type = 'lowpass';
        return filter;
    }

    createOscillator() {
        const oscillator = new FakeSource(this, 'oscillator', {'frequency': 440});
        oscillator.type = 'sine';
        return oscillator;
    }

    createBufferSource() {
        const source = new FakeSource(this, 'source');
        source.buffer = null;
        return source;
    }

    createBuffer(channels, length, sampleRate) {
        const buffer = new FakeBuffer(channels, length, sampleRate);
        this.buffers.push(buffer);
        return buffer;
    }

    // The buffer sources started
    sources() {
        return this.nodes.filter((node) => node.kind === 'source' && node.started !== null);
    }
}
