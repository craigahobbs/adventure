// Licensed under the MIT License
// https://github.com/craigahobbs/adventure/blob/main/LICENSE

// The Heartfire of Wickhollow - the game engine: the player's state, and what each command does. The world - its rooms,
// its things, and their text - is lib/world.js.
//
//   const game = new Game();                              // or new Game(state) - a saved game's state (game.state)
//   const opening = game.start();                         // the opening - or, for a saved game, where the player is
//   const turn = game.act('take', {'thing': 'lantern'});  // a command (commands.json's ID) and its slot values
//
// A turn is {lines, events}: the lines to say, [{who, text}] - who is a character (world.js's CHARACTERS) - and what
// happened, for the page to show, [{type, ...}]:
//   move {from, to, direction} - the player moved (direction is null for a journey of several rooms)
//   take {thing}, drop {thing} - the player took or dropped a thing
//   light - the lantern was lit
//   reveal {part} - something appeared or changed (the trapdoor, the shattered crystals, the open gate)
//   sound {sound} - a sound effect
//   shake, flash {color} - the scene shakes, or flashes
//   score {points} - points were scored
//   death, win, undo - the player died, won, or went back to before dying
//
// The voice commands' context is the game's (context) - "play", "door" (the stone face asks her riddle), or "ended".

import {HELP, HINTS, INTRO, NOUNS, RANKS, ROOMS, SCORES, START, THINGS, theName} from './world.js';


// The most points there are
const MAX_SCORE = Object.values(SCORES).reduce((total, points) => total + points, 0);


// What is said in the dark
const DARK = "It is pitch black. You can't see a thing, and somewhere close by, loose stones are trickling down into a deep, " +
    'deep hole. Moving about blind could be the end of you.';


// The commands that don't take a move
const FREE_COMMANDS = new Set(['help', 'hint', 'score', 'tryAgain']);

// The commands of a game that has ended
const ENDED_COMMANDS = new Set(['help', 'tryAgain']);


// A text - or a function of the game that returns one
const text = (value, game) => (typeof value === 'function' ? value(game) : value);


// An exit's room
const exitRoom = (exit) => (typeof exit === 'string' ? exit : exit.to);


// A list of things, said: "a lantern, a flute, and a bell"
function sayList(items) {
    if (items.length <= 2) {
        return items.join(' and ');
    }
    return `${items.slice(0, -1).join(', ')}, and ${items.at(-1)}`;
}


// What each verb does to a thing that doesn't have its own handler
const DEFAULTS = {
    'examine': (game, id) => game.say(text(THINGS[id].description, game)),
    'take': (game, id) => {
        if (THINGS[id].portable) {
            game.take(id);
        } else {
            game.say("You can't take that.");
        }
    },
    'drop': (game, id) => {
        if (!game.has(id)) {
            game.say("You aren't carrying that.");
        } else if (!game.lit()) {
            game.say('In this darkness, you would never find it again. You keep hold of it.');
        } else {
            game.drop(id);
        }
    },
    'open': (game) => game.say("That isn't something you can open."),
    'close': (game) => game.say("That isn't something you can close."),
    'light': (game) => game.say("That won't burn."),
    'extinguish': (game) => game.say("That isn't burning."),
    'read': (game) => game.say('There is nothing written on it.'),
    'ring': (game) => game.say("It doesn't ring."),
    'playMusic': (game) => game.say("You can't play that."),
    'move': (game) => game.say("You find nothing there, and it won't budge."),
    'turn': (game) => game.say('Nothing happens.'),
    'use': (game) => game.say("You aren't sure how to use that here."),
    'put': (game, id) => DEFAULTS.drop(game, id),
    'touch': (game) => game.say('You touch it. Nothing happens.'),
    'give': (game, id) => {
        const someone = Object.keys(THINGS).find((other) => other !== id && THINGS[other].on?.give && game.visible(other));
        if (!game.has(id)) {
            game.say("You don't have that.");
        } else if (someone === undefined) {
            game.say('There is no one here to give it to.');
        } else {
            THINGS[someone].on.give(game, id);
        }
    },
    'attack': (game) => game.say('Violence will not help with that.'),
    'talk': (game) => game.say('It has nothing to say.'),
    'eat': (game) => game.say("That isn't something you can eat."),
    'drink': (game) => game.say("You can't drink that."),
    'climb': (game) => game.say("You can't climb that.")
};


// The commands - each command's ID (commands.json's) and what it does, with its slot values
const COMMANDS = {
    'go': (game, {direction}) => game.go(direction),
    'goTo': (game, {place}) => game.travel(place),
    'back': (game) => game.back(),
    'look': (game) => game.describe(true),
    'inventory': (game) => game.inventory(),
    'takeAll': (game) => game.takeAll(),
    'score': (game) => game.say(game.scoreText()),
    'hint': (game) => game.hint(),
    'help': (game) => game.say(HELP[game.state.ended ?? game.context]),
    'listen': (game) => game.say(text(ROOMS[game.room].listen, game)),
    'wait': (game) => game.say('Time passes. Somewhere far off, the frost creaks.'),
    'sleep': (game) => game.say('There will be time for sleep when the Heartfire is home.'),
    'cross': (game) => game.roomVerb('cross', 'There is nothing to cross here.'),
    'swim': (game) => game.roomVerb('swim', 'There is no water here to swim in.'),
    'answer': (game) => game.answerRiddle(),
    'guess': (game) => game.speak('face', 'No. That is not my name.'),
    'tryAgain': (game) => game.tryAgain(),
    'playMusic': (game, {thing}) => {
        if (thing !== undefined) {
            game.thingVerb('playMusic', thing);
        } else if (game.visible('flute')) {
            game.thingVerb('playMusic', 'flute');
        } else {
            game.say('You have nothing to play.');
        }
    },
    ...Object.fromEntries(Object.keys(DEFAULTS).filter((verb) => verb !== 'playMusic').map((verb) => [
        verb, (game, {thing}) => game.thingVerb(verb, thing)
    ]))
};


/**
 * The game - its state, and what each command does
 */
export class Game {
    #lines = [];
    #events = [];

    /**
     * Create a game - new, or a saved game
     *
     * @param {?Object} [state = null] - A saved game's state (a game's state property, from JSON), or null for a new game
     */
    constructor(state = null) {
        this.state = state !== null && state.room in ROOMS ? state : newState();
    }


    /**
     * The game's flags - what has happened ({lanternLit, chestOpen, ...})
     *
     * @returns {Object} The flags
     */
    get flags() {
        return this.state.flags;
    }

    /**
     * The player's room's ID
     *
     * @returns {string} The room ID
     */
    get room() {
        return this.state.room;
    }

    /**
     * The player's score
     *
     * @returns {number} The points scored
     */
    get points() {
        return this.state.scored.reduce((total, key) => total + SCORES[key], 0);
    }

    /**
     * The voice commands' context - "play", "door" (the stone face asks her riddle), or "ended"
     *
     * @returns {string} The context
     */
    get context() {
        if (this.state.ended !== null) {
            return 'ended';
        }
        return this.room === 'farbank' && !this.flags.riddleSolved ? 'door' : 'play';
    }


    /**
     * What the page shows - the room, what can be seen there, what the player carries, and the score
     *
     * @returns {Object} The view - {room, name, lit, dark, things, inventory, flags, score, moves, ended}
     */
    view() {
        const ids = Object.keys(THINGS);
        return {
            'room': this.room,
            'name': ROOMS[this.room].name,
            'lit': this.lit(),
            'dark': ROOMS[this.room].dark === true,
            'things': ids.filter((id) => !this.has(id) && this.visible(id)),
            'inventory': ids.filter((id) => this.has(id)),
            'flags': {...this.flags},
            'score': this.points,
            'moves': this.state.moves,
            'ended': this.state.ended
        };
    }


    /**
     * Start the game - the opening, or, for a saved game, where the player is
     *
     * @returns {Object} The turn - {lines, events}
     */
    start() {
        if (this.state.moves === 0) {
            for (const [who, line] of INTRO) {
                this.speak(who, line);
            }
        } else {
            this.say('Welcome back to Wickhollow.');
        }
        this.describe(true);
        return this.#turn();
    }


    /**
     * Act on a command
     *
     * @param {string} id - The command's ID (commands.json's)
     * @param {Object} [values = {}] - The command's slot values ({thing: 'lantern'})
     * @returns {Object} The turn - {lines, events}
     * @throws {Error} The command isn't the game's
     */
    act(id, values = {}) {
        if (!(id in COMMANDS)) {
            throw new Error(`Unknown command "${id}"`);
        }
        if (this.state.ended !== null && !ENDED_COMMANDS.has(id)) {
            this.say(HELP[this.state.ended]);
            return this.#turn();
        }
        const before = structuredClone(this.state);
        if (!FREE_COMMANDS.has(id)) {
            this.state.moves += 1;
        }
        COMMANDS[id](this, values);
        if (this.state.ended === 'dead' && before.ended === null) {
            this.state.undo = before;
        }
        return this.#turn();
    }

    // The turn's lines and events - and a new turn
    #turn() {
        const turn = {'lines': this.#lines, 'events': this.#events};
        this.#lines = [];
        this.#events = [];
        return turn;
    }


    // Say a line - the narrator's
    say(line) {
        this.#lines.push({'who': 'narrator', 'text': line});
    }

    // Say a character's line
    speak(who, line) {
        this.#lines.push({who, 'text': line});
    }

    // Something happened, for the page to show
    event(type, detail = {}) {
        this.#events.push({type, ...detail});
    }

    // A sound effect
    sound(sound) {
        this.event('sound', {sound});
    }

    // Score an achievement's points, once
    score(key) {
        if (!this.state.scored.includes(key)) {
            this.state.scored.push(key);
            this.event('score', {'points': SCORES[key]});
        }
    }

    // The score, said
    scoreText() {
        const {moves} = this.state;
        return `Your score is ${this.points} out of ${MAX_SCORE}, in ${moves} ${moves === 1 ? 'move' : 'moves'}.`;
    }


    // Where a thing is - a room ID, a list of room IDs, a container's ID, "inventory", or null
    location(id) {
        return id in this.state.locations ? this.state.locations[id] : THINGS[id].location;
    }

    // Put a thing somewhere
    put(id, location) {
        this.state.locations[id] = location;
    }

    // Does the player carry a thing?
    has(id) {
        return this.location(id) === 'inventory';
    }

    // Can the player see (or feel) a thing - carried, or in the room, if it's lit (in an open container there)?
    visible(id) {
        return this.has(id) || (this.lit() && this.#inRoom(this.location(id)));
    }

    #inRoom(location) {
        if (location === null) {
            return false;
        } else if (Array.isArray(location)) {
            return location.includes(this.room);
        } else if (location in ROOMS) {
            return location === this.room;
        }
        return THINGS[location].contents(this) && this.#inRoom(this.location(location));
    }

    // Is the player's room lit - not dark, or the lit lantern is here?
    lit() {
        return ROOMS[this.room].dark !== true || (this.flags.lanternLit && (this.has('lantern') || this.location('lantern') === this.room));
    }


    // Act on a thing, by its noun (a thing value of commands.json) - its own handler for the verb, or the default
    thingVerb(verb, noun) {
        const id = this.#resolve(noun);
        if (id === null) {
            if (noun === 'it') {
                this.say("I'm not sure what you mean by it.");
            } else if (!this.lit()) {
                this.say("It's too dark to see.");
            } else {
                this.say(`You don't see any ${NOUNS[noun]} here.`);
            }
            return;
        }
        this.#thingVerb(verb, id);
    }

    #thingVerb(verb, id) {
        this.state.lastThing = id;
        (THINGS[id].on?.[verb] ?? DEFAULTS[verb])(this, id);
    }

    // The thing a noun names - the first that the player can see - or null
    #resolve(noun) {
        if (noun === 'it') {
            const {lastThing} = this.state;
            return lastThing !== null && this.visible(lastThing) ? lastThing : null;
        }
        return Object.keys(THINGS).find((id) => text(THINGS[id].nouns, this).includes(noun) && this.visible(id)) ?? null;
    }

    // A room's verb (cross, swim) - or what's said if the room doesn't have it
    roomVerb(verb, otherwise) {
        const handler = ROOMS[this.room].on?.[verb];
        if (handler === undefined) {
            this.say(otherwise);
        } else {
            handler(this);
        }
    }


    // Take a thing - with its own words (first), the first time it's taken
    take(id, first = null) {
        if (this.has(id)) {
            this.say('You already have it.');
            return;
        }
        this.put(id, 'inventory');
        const again = this.state.taken.includes(id);
        this.say(first !== null && !again ? first : `You pick up ${theName(id)}.`);
        if (!again) {
            this.state.taken.push(id);
        }
        this.event('take', {'thing': id});
    }

    // Drop a thing
    drop(id) {
        this.put(id, this.room);
        this.say(`You set down ${theName(id)}.`);
        this.event('drop', {'thing': id});
    }

    // Take everything here that can be taken
    takeAll() {
        const ids = Object.keys(THINGS).filter((id) => THINGS[id].portable && !this.has(id) && this.visible(id));
        if (ids.length === 0) {
            this.say('There is nothing here to take.');
        }
        for (const id of ids) {
            this.#thingVerb('take', id);
        }
    }

    // Say what the player carries
    inventory() {
        const carried = Object.keys(THINGS).filter((id) => this.has(id)).map((id) => {
            if (id === 'lantern' && this.flags.heartfire) {
                return 'a brass lantern, glowing with the Heartfire';
            }
            return id === 'lantern' && this.flags.lanternLit ? 'a brass lantern, burning brightly' : THINGS[id].name;
        });
        this.say(carried.length === 0 ? 'Your hands are empty.' : `You are carrying ${sayList(carried)}.`);
    }


    // A hint - for where the player is first, then for what's next; a nudge, and the answer if they ask again
    hint() {
        const here = HINTS.findIndex(([when, , room]) => room === this.room && when(this));
        const index = here === -1 ? HINTS.findIndex(([when]) => when(this)) : here;
        const [, hint] = HINTS[index];
        const again = this.state.hint === index;
        this.state.hint = index;
        this.say(text(Array.isArray(hint) ? hint[again ? 1 : 0] : hint, this));
    }


    // Describe the room - in full, or in brief - and the things here
    describe(full) {
        if (!this.lit()) {
            this.say(DARK);
            return;
        }
        const things = Object.keys(THINGS).filter((id) => THINGS[id].portable && !this.has(id) && this.visible(id))
            .map((id) => (
                THINGS[id].here !== undefined && !this.state.taken.includes(id) ? THINGS[id].here : `There is ${THINGS[id].name} here.`
            ));
        this.say([text(full ? ROOMS[this.room].description : ROOMS[this.room].brief, this), ...things].join(' '));
    }


    // Go in a direction - in the dark, any way but back is a fall
    go(direction) {
        const {exits} = ROOMS[this.room];
        const exit = exits[direction];
        if (!this.lit() && (exit === undefined || exitRoom(exit) !== this.state.previous)) {
            this.die('You take a step into the darkness. The floor is not there. You fall for a long, long time.');
        } else if (exit === undefined) {
            this.say("You can't go that way.");
        } else if (typeof exit === 'string') {
            this.enter(exit, direction);
        } else if (exit.via !== undefined) {
            exit.via(this);
        } else if (exit.when(this)) {
            this.enter(exit.to, direction);
        } else {
            this.say(text(exit.blocked, this));
        }
    }

    // Enter a room - described in full the first time, and in brief after
    enter(room, direction) {
        const from = this.room;
        const first = !this.state.visited.includes(room);
        this.state.previous = from;
        this.state.room = room;
        if (first) {
            this.state.visited.push(room);
        }
        this.event('move', {from, 'to': room, direction});
        this.describe(first);
        ROOMS[room].on?.arrive?.(this);
    }

    // Go back the way the player came
    back() {
        const {exits} = ROOMS[this.room];
        const direction = Object.keys(exits).find((key) => exitRoom(exits[key]) === this.state.previous);
        if (direction === undefined) {
            this.say("You aren't sure which way you came.");
        } else {
            this.go(direction);
        }
    }

    // Journey to a place - through open ways, by the rooms the player has been (and on to the rooms next to them), and
    // through dark ones only with a light. The rooms passed through have been visited.
    travel(place) {
        const targets = Object.keys(ROOMS).filter((room) => ROOMS[room].places.includes(place));
        if (targets.includes(this.room)) {
            this.say('You are already there.');
            return;
        } else if (!this.lit()) {
            this.say("It's too dark to find your way. You could only go back the way you came.");
            return;
        }
        const carriesLight = this.flags.lanternLit && this.has('lantern');
        const way = this.#way(targets, carriesLight);
        if (way === undefined) {
            if (!carriesLight && this.#way(targets, true) !== undefined) {
                this.say('The way there is dark. You will need to carry a lit lantern.');
            } else {
                const known = targets.some((room) => this.state.visited.includes(room));
                this.say(known ? "You can't get there from here right now." : "You don't know the way there yet.");
            }
        } else if (way.length === 1) {
            this.go(way[0][0]);
        } else {
            this.say(this.flags.heartfire && this.has('lantern')
                ? 'You make your way there, the Heartfire lighting every step. Frost melts from the stones as you pass.'
                : 'You make your way there.');
            for (const [, room] of way.slice(0, -1)) {
                if (!this.state.visited.includes(room)) {
                    this.state.visited.push(room);
                }
            }
            const [[, previous], [, room]] = way.slice(-2);
            this.state.room = previous;
            this.enter(room, null);
        }
    }

    // The shortest way to one of the rooms - [[direction, room], ...] - or undefined
    #way(targets, light) {
        const ways = new Map([[this.room, []]]);
        const queue = [this.room];
        while (queue.length > 0 && !targets.some((room) => ways.has(room))) {
            const room = queue.shift();
            const known = this.state.visited.includes(room);
            for (const [direction, exit] of Object.entries(ROOMS[room].exits)) {
                const next = exitRoom(exit);
                const open = typeof exit === 'string' || (exit.when !== undefined && exit.when(this));
                if (open && (known || targets.includes(next)) && !ways.has(next) && (ROOMS[next].dark !== true || light)) {
                    ways.set(next, [...ways.get(room), [direction, next]]);
                    queue.push(next);
                }
            }
        }
        return ways.get(targets.find((room) => ways.has(room)));
    }


    // The riddle's answer - the stone door opens
    answerRiddle() {
        if (this.flags.riddleSolved || this.room !== 'farbank') {
            this.say('Nothing happens.');
            return;
        }
        this.speak('face', 'Shadow. Yes. Pass, child of the lamp.');
        this.say('With a deep grinding, the stone door swings open, and cold air sighs out of the darkness beyond.');
        this.flags.riddleSolved = true;
        this.sound('rumble');
        this.event('reveal', {'part': 'door'});
        this.score('riddle');
    }


    // The player dies
    die(line) {
        this.say(line);
        this.say(`You have died. Your score was ${this.points} out of ${MAX_SCORE}. ${HELP.dead}`);
        this.state.ended = 'dead';
        this.sound('doom');
        this.event('death');
    }

    // The player wins
    win() {
        this.score('hearth');
        this.state.ended = 'won';
        const [, rank] = RANKS.find(([points]) => this.points >= points);
        this.say(`${this.scoreText()} You have earned the rank of ${rank}. ${HELP.won}`);
        this.sound('fanfare');
        this.event('win');
    }

    // Go back to just before dying
    tryAgain() {
        if (this.state.ended !== 'dead') {
            this.say(HELP[this.state.ended ?? 'play']);
            return;
        }
        this.state = this.state.undo;
        this.say('Time ripples like water, and you find yourself back where you were, a moment before.');
        this.event('undo');
        this.describe(false);
    }
}


// A new game's state
function newState() {
    return {
        'room': START,
        'previous': null,
        'visited': [START],
        'locations': {},
        'taken': [],
        'flags': {},
        'scored': [],
        'moves': 0,
        'lastThing': null,
        'hint': null,
        'ended': null,
        'undo': null
    };
}
