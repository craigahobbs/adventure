// Licensed under the MIT License
// https://github.com/craigahobbs/adventure/blob/main/LICENSE

// The Heartfire of Wickhollow - the world: its rooms, its things, and what they do. The engine is lib/game.js.
//
// A room: {name, at, description, brief, exits, places, dark, listen, on}
//   at - where the room is, said ("in the mill")
//   description, brief - the full and the short description (text, or a function of the game that returns it)
//   exits - {direction: a room ID, or {to, when, blocked} - open when when(game) is true, otherwise blocked is said - or
//     {to, via, when} - via(game) moves the player itself (the river crossing), and a journey goes that way when when(game)
//     is true}
//   places - the place values ("go to the chapel" - commands.json's place list) that name the room
//   dark - the room is pitch black without a light
//   listen - what the player hears there
//   on - {verb: handler(game)} - the room's own verbs (cross, swim), and arrive - called as the player arrives
//
// A thing: {name, nouns, location, portable, here, description, on}
//   name - its name, with its article ("a brass lantern")
//   nouns - the thing values (commands.json's thing list) that name it (a list, or a function of the game that returns one)
//   location - where it starts: a room ID, a list of room IDs (scenery in several rooms), a container's thing ID, or null
//     (nowhere, until a handler puts it somewhere)
//   portable - it can be taken
//   treasure - it's a treasure (Martha admires it)
//   here - what is said of it in its first room, until it's moved ("Your brass lantern sits on the workbench.")
//   description - what examining it says (text, or a function of the game)
//   on - {verb: handler(game)} - its own verbs; a verb it doesn't have does the default (lib/game.js)
//   contents - for a container, whether its contents can be seen (a function of the game)


// The characters' voices - PicoVox's voices and speaking styles
export const CHARACTERS = {
    'narrator': {'voice': 'james', 'style': 'neutral'},
    'martha': {'voice': 'helen', 'style': 'soft'},
    'face': {'voice': 'grace', 'style': 'whisper'}
};


// The points for each achievement - 100 in all
export const SCORES = {
    'light': 5, 'trapdoor': 5, 'bell': 5, 'crystals': 10, 'sapphire': 10, 'river': 5, 'riddle': 10, 'hourglass': 10, 'gate': 10,
    'salamander': 10, 'heartfire': 10, 'hearth': 10
};


// The player's rank, by score - the first whose score is reached
export const RANKS = [
    [100, 'Keeper of the Heartfire'],
    [90, 'Lamplighter of Legend'],
    [70, 'Bold Lamplighter'],
    [0, 'Apprentice Lamplighter']
];


// The starting room
export const START = 'square';


// The words for the voice commands' thing values, when a thing isn't here ("You don't see any lantern here.")
export const NOUNS = {
    'it': 'it', 'hearth': 'hearth', 'martha': 'Martha', 'lantern': 'lantern', 'chest': 'chest', 'tinderbox': 'tinderbox',
    'bench': 'workbench', 'wicks': 'wicks', 'tools': 'tools', 'oil': 'lamp oil', 'cloth': 'cloth', 'bed': 'bed', 'window': 'window',
    'flute': 'flute', 'altar': 'altar', 'pews': 'pews', 'stairs': 'stairs', 'bell': 'bell', 'greatBell': 'great bell', 'rope': 'rope',
    'town': 'town', 'stars': 'stars', 'wheel': 'water wheel',
    'stream': 'stream', 'mill': 'mill', 'sacks': 'sacks', 'trapdoor': 'trapdoor', 'millstone': 'millstone', 'flour': 'flour',
    'paddle': 'paddle', 'ladder': 'ladder', 'turnips': 'turnips', 'handprints': 'handprints', 'mushrooms': 'mushrooms', 'moths': 'moths',
    'roots': 'roots', 'crystals': 'crystals', 'wall': 'wall', 'shards': 'shards', 'sapphire': 'sapphire', 'gear': 'gear', 'water': 'water',
    'river': 'river', 'boat': 'boat', 'ring': 'iron ring', 'door': 'door', 'face': 'face', 'words': 'words', 'book': 'book',
    'desk': 'desk', 'pool': 'pool', 'pipes': 'pipes', 'shelves': 'shelves', 'hourglass': 'hourglass', 'gate': 'gate',
    'socket': 'socket', 'crank': 'crank', 'salamander': 'salamander', 'fire': 'fire', 'pillar': 'pillar'
};


// The riddle the stone face asks
const RIDDLE = 'I am born of light, yet I am never bright. I walk at your heels all day, and stretch out long at evening. ' +
    'In the dark I am gone. What is my name?';


// The game's opening, before the first room's description
export const INTRO = [
    ['narrator', 'The Heartfire of Wickhollow.'],
    ['narrator', 'Last night, every flame in Wickhollow went out at once. Hearths, candles, and lamps all died together, ' +
        'and now a bitter frost is creeping down from the hills. Before dawn, old Martha came pounding on your door, and now ' +
        'you stand with her in the frozen square.'],
    ['martha', 'Lamplighter! The Heartfire is gone, and without it the town will freeze by morning. The old stories say the ' +
        'first flame came from deep beneath the hill, under the mill. Bring it home to the great hearth. Please.'],
    ['narrator', 'You play by speaking. Say things like look around, go north, or take the lantern. ' +
        "Say what can I do at any time, or I'm stuck if you need a hint."]
];


// Spoken help, by the game's context
export const HELP = {
    'play': 'Say a direction to move, like go north or go down, or go to a place, like go to the chapel. ' +
        'Say look around, examine something, or take something, and ask what am I carrying. ' +
        'You can also open, light, read, ring, play, move, turn, touch, or use things, and look behind them. ' +
        "Say I'm stuck for a hint, and say it again for the answer. " +
        'Say repeat to hear me again, stop to quiet me, and faster or slower to change my pace.',
    'door': 'The stone face is waiting for an answer to her riddle. Say the answer is, and then your guess. ' +
        "Or say I'm stuck for a hint, or say a direction to leave.",
    'dead': 'Say try again to go back to just before you died, or new game to start over.',
    'won': 'You have brought the Heartfire home. Say new game to play again.'
};


// The hints - [when, hint, room]: the first whose room is the player's and whose condition (when) is true, or else the first
// whose condition is true. A hint is a text (or a function of the game that returns one), or [a nudge, the answer] - the
// answer is given when the player asks again.
export const HINTS = [
    [(game) => !game.lit(), (game) => (game.has('lantern') && game.has('tinderbox') ? 'Say light the lantern.'
        : 'It is too dark to go on without a light. Say go back, to return the way you came.')],
    [(game) => !game.has('lantern'), (game) => fetchHint(game, 'lantern',
        'Your lantern is on the workbench in your cottage, west of the square. You will need light below the hill.')],
    [(game) => !game.flags.lanternLit && !game.has('tinderbox'),
        (game) => fetchHint(game, 'tinderbox', 'Your tinderbox is in the chest at the foot of your bed. Open the chest.')],
    [(game) => !game.flags.lanternLit, 'Say light the lantern.'],
    [(game) => FAR_SIDE.has(game.room) && !game.has('paddle'), (game) => `${leftAt(game, 'paddle')} You will need it to row home.`],
    [(game) => !game.flags.sacksMoved, [
        'The way down is somewhere in the mill, north of the square. Listen there, and look behind things.',
        'In the mill, move the heavy sacks of grain.'
    ]],
    [(game) => !game.flags.trapdoorOpen, 'Open the trapdoor in the mill, and go down.'],
    [(game) => !game.flags.crystalsShattered && !game.has('bell'),
        (game) => fetchHint(game, 'bell', 'High in the bell tower, above the chapel, hangs something small and silver.')],
    [(game) => !game.flags.crystalsShattered && game.has('bell'), [
        (game) => `${game.room === 'crystals' ? 'The crystals here hum,'
            : 'In the cavern west of the tunnel and then north, crystals hum,'} as if waiting to sing. What could wake them?`,
        'Ring the silver bell in the crystal cavern.'
    ], 'crystals'],
    [(game) => !game.flags.gearPlaced && !game.has('gear'),
        (game) => fetchHint(game, 'gear', 'Take the brass gear from among the crystal shards.')],
    [(game) => !game.flags.heartfire && !game.has('paddle'),
        (game) => fetchHint(game, 'paddle', 'There is a paddle in the root cellar. You will need it to cross the river.')],
    [(game) => !game.flags.riverCrossed && game.has('paddle'), (game) => (game.room === 'riverbank' ? 'Say cross the river.'
        : 'The underground river is east of the tunnel. With your paddle, you can cross it in the boat.'), 'riverbank'],
    [(game) => !game.flags.riddleSolved, [
        'The stone face wants her name. What follows you all day, grows long at evening, and is gone in the dark?',
        'Her name is shadow. Say the answer is shadow.'
    ], 'farbank'],
    [(game) => !game.flags.gearPlaced && game.has('gear'), [
        (game) => `The clockwork gate${game.room === 'gate' ? '' : ', east of the library,'} is missing one of its gears.`,
        'Put the brass gear in the empty socket of the clockwork gate.'
    ], 'gate'],
    [(game) => !game.flags.gateOpen && game.flags.gearPlaced, 'Turn the crank beside the clockwork gate.', 'gate'],
    [(game) => !game.flags.salamanderAsleep && !game.has('flute'), (game) => fetchHint(game, 'flute',
        'The book in the library says the Warden of the Flame loves music. There is a flute on the chapel altar.')],
    [(game) => !game.flags.salamanderAsleep && game.has('flute'), [
        'The book in the library says the Warden of the Flame loves music more than fire.',
        'Play the flute for the salamander.'
    ], 'forge'],
    [(game) => game.flags.salamanderAsleep && !game.flags.heartfire, 'With the salamander asleep, take the Heartfire in your lantern.',
        'forge'],
    [() => true, 'Carry the Heartfire home to the great hearth in the square, and light the hearth.']
];


// The rooms across the river - coming home from them takes the paddle
const FAR_SIDE = new Set(['farbank', 'library', 'gate', 'forge']);


// A thing's name, said with "the" ("the brass lantern")
export const theName = (id) => THINGS[id].name.replace(/^an? /, 'the ');


// Where the player left a thing ("You left the silver bell in the winding tunnel.")
const leftAt = (game, id) => `You left ${theName(id)} ${ROOMS[game.location(id)].at}.`;


// A hint to fetch a thing - where it is at first, or, once the player has carried it, where they left it
const fetchHint = (game, id, first) => (game.state.taken.includes(id) ? leftAt(game, id) : first);


// The ways through the stone door and the clockwork gate - north or in, and east or in
const STONE_DOOR = {
    'to': 'library',
    'when': (game) => game.flags.riddleSolved,
    'blocked': 'The stone door is shut fast. The carved face waits, her eyes closed.'
};
const CLOCKWORK_GATE = {'to': 'forge', 'when': (game) => game.flags.gateOpen, 'blocked': 'The frozen gears block the way.'};


// The rooms
export const ROOMS = {
    'square': {
        'name': 'Wickhollow Square',
        'at': 'in the square',
        'places': ['square'],
        'description': (game) => {
            if (game.flags.hearthLit) {
                return 'The square of Wickhollow glows gold and warm. The Heartfire roars in the great hearth, and every window ' +
                    'in town is shining. Your cottage is to the west, the chapel to the east, and the lane to the mill runs north.';
            }
            const crowd = game.flags.homecoming ? ' The townsfolk crowd around it, watching your lantern.' : '';
            return 'You stand in the cobbled square of Wickhollow, under a sky crowded with cold stars. Every window in town is ' +
                'dark. In the center of the square sits the great stone hearth, its fire gone out for the first time in a ' +
                `thousand years.${crowd} Your cottage is to the west, the chapel is to the east, and the lane to the old mill runs north.`;
        },
        'brief': 'You are in the square, beside the great stone hearth. Your cottage is west, the chapel east, and the mill north.',
        'exits': {'west': 'cottage', 'east': 'chapel', 'north': 'millyard'},
        'listen': 'You hear the frost creaking on the cobblestones, and Martha humming an old song to keep warm.',
        'on': {
            'arrive': (game) => {
                if (game.flags.heartfire && game.has('lantern') && !game.flags.homecoming) {
                    game.flags.homecoming = true;
                    game.say('Word of your golden light runs ahead of you. Doors creak open, and the townsfolk gather in the ' +
                        'square, wrapped in blankets, their breath white in the cold. Every eye is on your lantern.');
                    game.speak('martha', 'The Heartfire! Oh, child. Go on. Light the hearth!');
                }
            }
        }
    },
    'cottage': {
        'name': 'Your Cottage',
        'at': 'in your cottage',
        'places': ['cottage'],
        'description': 'Your little cottage is cold and smells of lamp oil. A workbench stands beneath the window, cluttered ' +
            'with wicks and tools, and a wooden chest sits at the foot of your narrow bed. The door leads east, back to the square.',
        'brief': 'You are in your cottage. The chest sits at the foot of your bed, and the door leads east to the square.',
        'exits': {'east': 'square', 'out': 'square'},
        'listen': 'The cottage is very quiet. Even the mice have gone somewhere warmer.'
    },
    'chapel': {
        'name': 'The Chapel',
        'at': 'in the chapel',
        'places': ['chapel'],
        'description': 'Moonlight falls through a round window onto rows of empty pews. The chapel is so quiet you can hear ' +
            'the frost on the glass. A narrow stair climbs to the bell tower, and the door to the square is west.',
        'brief': 'You are in the chapel. The stair climbs up to the bell tower, and the square is west.',
        'exits': {'west': 'square', 'out': 'square', 'up': 'belfry'},
        'listen': 'Your own breathing sounds very loud in the empty chapel.'
    },
    'belfry': {
        'name': 'The Bell Tower',
        'at': 'in the bell tower',
        'places': ['belfry'],
        'description': 'Wind whistles through the open arches of the bell tower. The great bell hangs silent above you, its rope ' +
            'long since rotted away. From up here you can see the whole of Wickhollow, dark and still beneath the stars. ' +
            'The stair leads down.',
        'brief': 'You are in the bell tower, under the great silent bell. The stair leads down.',
        'exits': {'down': 'chapel'},
        'listen': 'The wind moans through the arches, and the great bell hums very faintly, as if remembering being rung.'
    },
    'millyard': {
        'name': 'The Mill Yard',
        'at': 'in the mill yard',
        'places': ['yard'],
        'description': 'The old mill looms over a muddy yard. Its great wheel still turns in the stream, creaking slowly ' +
            'round and round. The mill door stands open to the north, and the lane runs south, back to the square.',
        'brief': 'You are in the mill yard, by the turning wheel. The mill is north, and the square is south.',
        'exits': {'north': 'mill', 'in': 'mill', 'south': 'square'},
        'listen': 'The water wheel creaks and splashes, round and round.',
        'on': {
            'swim': (game) => game.say('The stream is shallow, fast, and cold enough to stop your heart. You decide against it.')
        }
    },
    'mill': {
        'name': 'Inside the Mill',
        'at': 'in the mill',
        'places': ['mill'],
        'description': (game) => {
            let sacks = 'Heavy sacks of grain are piled against the back wall.';
            if (game.flags.trapdoorOpen) {
                sacks = 'The sacks of grain lie heaped aside, and an open trapdoor leads down into the dark.';
            } else if (game.flags.sacksMoved) {
                sacks = 'The sacks of grain lie heaped where you dragged them aside, uncovering a trapdoor in the floor.';
            }
            return 'Flour dust hangs in the air. The great millstone grinds round and round with a low rumble, though there is ' +
                `no grain to grind. ${sacks} The door is south.`;
        },
        'brief': (game) => `You are inside the mill, beside the rumbling millstone.${
            game.flags.trapdoorOpen ? ' The open trapdoor leads down.' : ''} The door is south.`,
        'exits': {
            'south': 'millyard',
            'out': 'millyard',
            'down': {
                'to': 'cellar',
                'when': (game) => game.flags.trapdoorOpen,
                'blocked': (game) => (game.flags.sacksMoved ? 'The trapdoor is closed.' : "You can't go that way.")
            }
        },
        'listen': (game) => (game.flags.sacksMoved
            ? 'Under the rumble of the millstone, you hear a cold wind sighing up through the trapdoor.'
            : 'Under the rumble of the millstone, you hear a faint, cold whistle from somewhere behind the sacks.')
    },
    'cellar': {
        'name': 'The Root Cellar',
        'at': 'in the root cellar',
        'places': ['cellar'],
        'dark': true,
        'description': 'This is a damp cellar of packed earth, lined with shelves of shriveled turnips. The air smells of earth ' +
            'and roots. A rough tunnel slopes down to the north, and a ladder climbs back up to the mill.',
        'brief': 'You are in the root cellar. The tunnel slopes down to the north, and the ladder climbs up.',
        'exits': {'up': 'mill', 'north': 'tunnel', 'down': 'tunnel'},
        'listen': 'Far below, beyond the tunnel, something roars without stopping. Water, perhaps.'
    },
    'tunnel': {
        'name': 'The Winding Tunnel',
        'at': 'in the winding tunnel',
        'places': ['tunnel'],
        'dark': true,
        'description': 'The tunnel winds deep into the hill. Ancient handprints, red as rust, cover the walls, hundreds of them, ' +
            'as if many people once passed this way and touched the stone for luck. The cellar is back to the south. To the east ' +
            'you hear rushing water, and to the west there is a faint green glow.',
        'brief': 'You are in the winding tunnel. The cellar is south, rushing water east, and a green glow west.',
        'exits': {'south': 'cellar', 'up': 'cellar', 'east': 'riverbank', 'west': 'grotto'},
        'listen': 'Rushing water to the east. And to the west, very faintly, something like wings.'
    },
    'grotto': {
        'name': 'The Glowing Grotto',
        'at': 'in the glowing grotto',
        'places': ['grotto'],
        'description': 'Giant mushrooms glow a soft green, lighting a cavern hung with dripping roots. Tiny luminous moths drift ' +
            'between their caps like slow sparks. A passage to the north glitters faintly, and the tunnel is back to the east.',
        'brief': 'You are in the glowing grotto, among the giant mushrooms. A glittering passage leads north, and the tunnel is east.',
        'exits': {'east': 'tunnel', 'north': 'crystals'},
        'listen': 'Drip. Drip. And the soft, papery flutter of a thousand moth wings.'
    },
    'crystals': {
        'name': 'The Crystal Cavern',
        'at': 'in the crystal cavern',
        'places': ['cavern'],
        'dark': true,
        'description': (game) => (game.flags.crystalsShattered
            ? 'Your light dances across walls of glassy crystal. Where the great crystal wall once stood, glittering shards ' +
                'cover the floor. The grotto is back to the south.'
            : 'Your light shatters into a thousand colors across walls of glassy crystal. The crystals hum faintly, as if waiting ' +
                'to sing. A great wall of crystal seals the north end of the cavern, and deep inside it something glints, ' +
                'star shaped and blue. The grotto is back to the south.'),
        'brief': 'You are in the crystal cavern. The grotto is south.',
        'exits': {'south': 'grotto'},
        'listen': (game) => (game.flags.crystalsShattered
            ? 'The broken crystals tinkle as they settle.'
            : 'The crystals hum a single, endless note, so faint you feel it more than hear it.')
    },
    'riverbank': {
        'name': 'The Underground River',
        'at': 'by the underground river',
        'places': ['river'],
        'dark': true,
        'description': 'A black river roars through the cavern, far too fast and too cold to swim. A small boat is tied to an ' +
            "iron ring at the water's edge. On the far bank you can just make out a carved stone archway. " +
            'The tunnel is back to the west.',
        'brief': 'You are at the underground river, beside the boat. The far bank is east, and the tunnel is west.',
        'exits': {'west': 'tunnel', 'east': {'to': 'farbank', 'via': crossRiver, 'when': hasPaddle}},
        'listen': 'The river roars so loudly you can barely hear yourself think.',
        'on': {'cross': row, 'swim': drown}
    },
    'farbank': {
        'name': 'The Stone Door',
        'at': 'by the stone door',
        'places': ['river', 'door'],
        'dark': true,
        'description': (game) => {
            const door = game.flags.riddleSolved
                ? 'The tall stone door to the north stands open, and the carved face above it smiles in her sleep.'
                : 'To the north, a tall door of black stone fills the archway, carved with the face of an old woman whose eyes ' +
                    'are closed. Words are cut into the stone above her.';
            return `You stand on a narrow ledge across the river, beside the moored boat. ${door} The boat can carry you back ` +
                'west, across the river.';
        },
        'brief': (game) => `You are on the ledge across the river, before the stone door${
            game.flags.riddleSolved ? ', which stands open to the north' : ''}.`,
        'exits': {
            'west': {'to': 'riverbank', 'via': crossRiver, 'when': hasPaddle},
            'north': STONE_DOOR,
            'in': STONE_DOOR
        },
        'listen': (game) => (
            game.flags.riddleSolved ? 'The river roars behind you.' : 'Under the roar of the river, the stone face is breathing.'
        ),
        'on': {
            'cross': row,
            'swim': drown,
            'arrive': (game) => {
                game.flags.riverCrossed = true;
                game.score('river');
                if (!game.flags.riddleSolved) {
                    askRiddle(game);
                }
            }
        }
    },
    'library': {
        'name': 'The Sunken Library',
        'at': 'in the sunken library',
        'places': ['library'],
        'dark': true,
        'description': 'Shelves of carved stone rise into the darkness, crammed with books swollen by damp. A reading desk stands ' +
            'in a pool of still water, and on it lies a great open book. Brass pipes run along the ceiling and into a passage to ' +
            'the east, toward a slow, heavy ticking. The stone door leads back south.',
        'brief': 'You are in the sunken library, beside the reading desk. The gate is east, and the stone door south.',
        'exits': {'south': 'farbank', 'east': 'gate'},
        'listen': 'The brass pipes hiss softly, and from somewhere to the east comes a slow, heavy ticking.',
        'on': {'swim': (game) => game.say('The pool is only ankle deep. You splash about a little. It does not help.')}
    },
    'gate': {
        'name': 'The Clockwork Gate',
        'at': 'at the clockwork gate',
        'places': ['gate'],
        'dark': true,
        'description': (game) => {
            if (game.flags.gateOpen) {
                return 'The great brass gears have rolled aside, opening the way east. A red glow and a wave of heat pour ' +
                    'through the gap. The library is back to the west.';
            }
            const socket = game.flags.gearPlaced ? 'In the very center, your small brass gear sits snugly in its socket.'
                : 'In the very center, one socket stands empty, waiting for a missing gear.';
            return `A wall of interlocking brass gears blocks the passage east, every one of them frozen in mid turn. ${socket} ` +
                'A heavy crank juts from the wall beside it. The library is back to the west.';
        },
        'brief': (game) => `You are at the clockwork gate${game.flags.gateOpen ? ', which stands open to the east.' : '.'}` +
            ' The library is west.',
        'exits': {
            'west': 'library',
            'east': CLOCKWORK_GATE,
            'in': CLOCKWORK_GATE
        },
        'listen': (game) => (game.flags.gateOpen ? 'The gears tick contentedly.' : 'The gears are silent, waiting.')
    },
    'forge': {
        'name': 'The Heart of the Hill',
        'at': 'in the heart of the hill',
        'places': ['forge'],
        'description': (game) => {
            const fire = game.flags.heartfire
                ? 'The black stone pillar in its center stands empty now, still warm. '
                : 'On a pillar of black stone in its center burns a flame of pure gold. It is the Heartfire! ';
            const salamander = game.flags.salamanderAsleep
                ? 'A great salamander lies curled around the pillar, fast asleep, smoke curling from its nostrils. '
                : 'Coiled around the pillar lies a great salamander, its scales glowing like coals. It lifts its head and watches ' +
                    'you with eyes of molten copper. ';
            return `A vast cavern glows red with heat. ${fire}${salamander}The gate is back to the west.`;
        },
        'brief': (game) => `You are in the heart of the hill. The salamander is ${
            game.flags.salamanderAsleep ? 'asleep' : 'watching you'}.` +
            ' The gate is west.',
        'exits': {'west': 'gate'},
        'listen': (game) => (game.flags.salamanderAsleep
            ? 'The salamander snores, a sound like a bellows in a forge.'
            : 'The salamander breathes, slow and hot, and the Heartfire crackles.'),
        'on': {
            'arrive': (game) => {
                if (!game.flags.salamanderAsleep) {
                    game.say('The salamander hisses a warning. Flame flickers between its teeth.');
                    game.sound('hiss');
                }
            }
        }
    }
};


// Can the player row across the river?
function hasPaddle(game) {
    return game.has('paddle');
}


// Cross the river by boat - with the paddle
function crossRiver(game) {
    if (!game.has('paddle')) {
        game.say('You climb into the boat, but you have nothing to row with. The current would carry you straight into the dark. ' +
            'You climb back out.');
        return;
    }
    const far = game.room === 'riverbank';
    if (far) {
        game.say('You climb into the boat, untie it, and row hard against the current. Spray stings your face as the black water ' +
            'drags at the hull, but at last you bump against the far bank.');
    } else if (game.flags.heartfire && game.has('lantern')) {
        game.say('You row back across the river. The Heartfire turns the black water to gold, and for a moment the roaring river ' +
            'falls quiet.');
    } else {
        game.say('You row back across the roaring river and tie the boat to its iron ring.');
    }
    game.sound('splash');
    game.enter(far ? 'farbank' : 'riverbank', far ? 'east' : 'west');
}


// Row across the river, from either bank - a way out, so in the dark, it's only the way back
function row(game) {
    game.go(game.room === 'riverbank' ? 'east' : 'west');
}


// Swim in the river
function drown(game) {
    game.die('You wade into the river. The cold steals your breath, and the current takes your feet. ' +
        'The black water closes over your head.');
}


// The stone face asks her riddle
function askRiddle(game) {
    game.say('The carved face opens her eyes. They glow like moonlight on water.');
    game.speak('face', RIDDLE);
    game.event('reveal', {'part': 'face'});
}


// Light the lantern - with the tinderbox
function lightLantern(game) {
    if (game.flags.heartfire) {
        game.say('The Heartfire already burns inside it.');
    } else if (game.flags.lanternLit) {
        game.say('It is already lit.');
    } else if (!game.visible('tinderbox')) {
        game.say('You will need something to light it with.');
    } else {
        game.say('You strike the flint. A spark catches, and the lantern blooms with warm yellow light.');
        game.flags.lanternLit = true;
        game.sound('spark');
        game.event('light');
        game.score('light');
    }
}


// Take the Heartfire - in the lantern, with the salamander asleep
function takeHeartfire(game) {
    if (!game.flags.salamanderAsleep) {
        game.die('You reach for the Heartfire. The salamander strikes like a falling tree, and a torrent of flame swallows you.');
    } else if (!game.has('lantern')) {
        game.say('The flame is far too hot to hold in your bare hands. You will need something to carry it in.');
    } else {
        game.say('You open your lantern and hold it near the pillar. The Heartfire seems to notice. With a soft rush, it leaps ' +
            'from the stone into your lantern, burning pure gold.');
        game.flags.heartfire = true;
        game.flags.lanternLit = true;
        game.put('fire', null);
        game.sound('whoosh');
        game.event('flash', {'color': 'gold'});
        game.event('light');
        game.score('heartfire');
    }
}


// Light the great hearth - with the Heartfire, the game is won
function lightHearth(game) {
    if (game.flags.heartfire && game.has('lantern')) {
        game.say('You open your lantern beside the great hearth. The Heartfire leaps out in a golden arc and lands among the cold ' +
            'stones, and the hearth roars to life! Warm light rolls across the square, and the words carved around its rim glow ' +
            'like embers: what is given back is never lost. One after another, every window in Wickhollow flickers awake.');
        game.flags.hearthLit = true;
        game.flags.heartfire = false;
        if (game.has('sapphire')) {
            game.say('The star sapphire in your pocket blazes blue, as if a star had come home too.');
        }
        if (game.has('hourglass')) {
            game.say('And in your golden hourglass, the sand begins to fall again. Time has started once more in Wickhollow.');
        }
        game.say('The townsfolk cheer and crowd close to the warmth, laughing and crying at once.');
        game.speak('martha', 'You did it, lamplighter. You brought the Heartfire home! They will sing of this night for a ' +
            'thousand years.');
        game.win();
    } else if (game.flags.lanternLit && game.has('lantern')) {
        game.say('You hold your lantern to the hearth. The cold stones drink the flame and give nothing back. ' +
            'Only the Heartfire can wake this hearth.');
    } else {
        game.say('You have nothing to light it with. And an ordinary flame would never be enough.');
    }
}


// Ring the silver bell - in the crystal cavern, it shatters the crystal wall
function ringBell(game) {
    if (game.room === 'crystals' && !game.flags.crystalsShattered && game.lit()) {
        game.say('You ring the silver bell. The note swells, and the crystals take it up, humming louder and louder until the ' +
            'whole cavern sings. With a sound like a thousand glasses breaking, the crystal wall shatters! Lying among the ' +
            'shards are a star shaped sapphire and a small brass gear.');
        game.flags.crystalsShattered = true;
        game.put('sapphire', 'crystals');
        game.put('gear', 'crystals');
        game.sound('bell');
        game.sound('shatter');
        game.event('shake');
        game.event('flash', {'color': 'white'});
        game.event('reveal', {'part': 'shards'});
        game.score('crystals');
    } else if (game.room === 'forge' && !game.flags.salamanderAsleep) {
        game.say("The silver bell sings out. The salamander's ear twitches at the bright note, but its eyes stay open. One " +
            'note is not enough for it. A whole song, perhaps.');
        game.sound('bell');
    } else {
        game.say('The silver bell sings out, clear and pure. The note lingers far longer than it should.');
        game.sound('bell');
    }
}


// Play the flute - in the heart of the hill, it puts the salamander to sleep
function playFlute(game) {
    game.sound('flute');
    if (game.room === 'forge' && !game.flags.salamanderAsleep) {
        game.say("You raise the flute and play the gentlest tune you know. The salamander's eyes grow heavy. Its great head " +
            'sinks down onto its coils, and soon it is snoring softly, little puffs of smoke rising from its nostrils.');
        game.flags.salamanderAsleep = true;
        game.event('reveal', {'part': 'sleep'});
        game.score('salamander');
    } else if (game.room === 'forge') {
        game.say('You play softly. The salamander smiles in its sleep.');
    } else if (game.room === 'grotto') {
        game.say('You play a lilting tune. The glowing moths swirl around you, dancing in time.');
    } else if (game.room === 'crystals' && !game.flags.crystalsShattered) {
        game.say('The crystals shiver at the soft, breathy notes, but they want something purer. A single, ringing note, ' +
            'perhaps.');
    } else {
        game.say('You play a soft, drifting tune. The notes hang in the air like warm breath.');
    }
}


// Put the gear in the clockwork gate's socket
function placeGear(game) {
    if (game.room !== 'gate') {
        game.say('You turn the gear over in your fingers. There is nothing here it would fit.');
    } else if (game.flags.gearPlaced) {
        game.say('The gear is already in its socket.');
    } else if (!game.has('gear')) {
        game.say('The socket is waiting for a gear, and you have none.');
    } else {
        game.say('You fit the brass gear into the empty socket. It clicks into place, a perfect fit.');
        game.flags.gearPlaced = true;
        game.put('gear', null);
        game.sound('click');
        game.event('reveal', {'part': 'gear'});
    }
}


// Turn the clockwork gate's crank
function turnCrank(game) {
    if (game.flags.gateOpen) {
        game.say('The crank spins freely. The gate is already open.');
    } else if (!game.flags.gearPlaced) {
        game.say('You heave on the crank. The gears shudder and grind, but the empty socket breaks the chain, and nothing moves.');
        game.sound('grind');
    } else {
        game.say('You heave on the crank. With a sound like a hundred clocks striking at once, the gears begin to turn, faster ' +
            'and faster, and the whole wall rolls aside!');
        game.flags.gateOpen = true;
        game.sound('gears');
        game.event('shake');
        game.event('reveal', {'part': 'gate'});
        game.score('gate');
    }
}


// Move the sacks in the mill - the trapdoor is found
function moveSacks(game) {
    if (game.flags.sacksMoved) {
        game.say('You have already moved the sacks. The trapdoor is in plain sight.');
        return;
    }
    game.say('You heave the sacks aside, one after another. Behind them, set into the floor, is a wooden trapdoor!');
    game.flags.sacksMoved = true;
    game.put('trapdoor', 'mill');
    game.sound('thud');
    game.event('reveal', {'part': 'trapdoor'});
    game.score('trapdoor');
}


// The bell rope, rotted, crumbles
function crumble(game) {
    game.say('It crumbles to dust in your fingers.');
}


// Open the trapdoor in the mill
function openTrapdoor(game) {
    if (game.flags.trapdoorOpen) {
        game.say('It is already open.');
        return;
    }
    game.say('The trapdoor groans open. A ladder leads down into darkness, and a cold breath of air rises from below.');
    game.flags.trapdoorOpen = true;
    game.sound('creak');
    game.event('reveal', {'part': 'trapdoor'});
}


// Touch the crystals
function touchCrystal(game) {
    game.say('The crystal is cold and smooth, and it hums very faintly under your fingers.');
}


// Climb stairs or a ladder - up or down, as the room has it
function climbTo(direction) {
    return (game) => game.go(direction);
}


// Martha's advice, by the player's progress
function talkToMartha(game) {
    if (game.flags.heartfire) {
        game.speak('martha', 'Is that the Heartfire? Quickly, child, to the hearth!');
    } else if (!game.flags.lanternLit) {
        game.speak('martha', "Your lantern, child! You'll need light where you're going. Your tinderbox is in that old chest " +
            "of yours, I'd wager.");
    } else if (!game.flags.sacksMoved) {
        game.speak('martha', 'The stories say the way down is beneath the mill. Look behind things. Mills hide their secrets well.');
    } else {
        game.speak('martha', 'I am too old for caverns, child. But I will keep the stars company until you come home.');
    }
}


// The things
export const THINGS = {
    // The square
    'hearth': {
        'name': 'the great hearth',
        'nouns': ['hearth', 'fire'],
        'location': 'square',
        'description': 'A wide ring of fire blackened stones, cold as a grave. Carved around its rim are the words: what is ' +
            'given back is never lost.',
        'on': {'light': lightHearth, 'use': lightHearth, 'touch': (game) => game.say('The stones are cold as ice.')}
    },
    'martha': {
        'name': 'Martha',
        'nouns': ['martha'],
        'location': 'square',
        'description': "Old Martha has kept the town's stories longer than anyone can remember. Her breath steams in the cold, " +
            'and her eyes are fixed on you, full of hope.',
        'on': {
            'talk': talkToMartha,
            'attack': (game) => game.say('You would never. Martha once gave you a whole pie for your birthday.'),
            'give': (game, id) => {
                if (id === 'lantern' && game.flags.heartfire) {
                    game.speak('martha', 'Not to me, child. To the hearth!');
                } else if (THINGS[id].treasure) {
                    game.speak('martha', 'Treasure from under the hill! Keep it safe, child. The Heartfire first, and then you ' +
                        'can show the whole town.');
                } else {
                    game.speak('martha', 'Keep it, child. You will need it more than I will.');
                }
            },
            'touch': (game) => game.say('Martha squeezes your hand. Her fingers are like ice.')
        }
    },
    'stars': {
        'name': 'the stars',
        'nouns': ['stars'],
        'location': ['square', 'belfry', 'millyard', 'cottage'],
        'description': 'The stars burn cold and bright, but they give no warmth at all.'
    },
    'town': {
        'name': 'the town',
        'nouns': ['town'],
        'location': ['square', 'belfry'],
        'description': 'Every house in Wickhollow is dark. Here and there, someone has hung a blanket over a door against the cold.'
    },

    // The cottage
    'lantern': {
        'name': 'a brass lantern',
        'nouns': (game) => (game.flags.heartfire ? ['lantern', 'fire'] : ['lantern']),
        'location': 'cottage',
        'portable': true,
        'here': 'Your brass lantern sits on the workbench.',
        'description': (game) => {
            const base = 'A sturdy brass lantern with a glass chimney. You have carried it on your rounds for years.';
            if (game.flags.heartfire) {
                return `${base} Inside it, the Heartfire burns pure gold, warm as summer.`;
            }
            return game.flags.lanternLit ? `${base} It burns with a steady, ordinary flame.` : `${base} It is not lit.`;
        },
        'on': {
            'light': lightLantern,
            'extinguish': (game) => {
                if (game.flags.heartfire) {
                    game.say('The Heartfire will not go out, no matter how hard you blow.');
                } else if (game.flags.lanternLit) {
                    game.say('You cup your hand around the flame, then think better of it. Tonight of all nights, your light stays lit.');
                } else {
                    game.say('It is not lit.');
                }
            },
            'open': (game) => game.say("You open the lantern's little glass door, then close it again to keep out the draft."),
            'use': (game) => {
                if (game.room === 'forge' && !game.flags.heartfire) {
                    takeHeartfire(game);
                } else if (game.room === 'square' && game.flags.heartfire) {
                    lightHearth(game);
                } else {
                    lightLantern(game);
                }
            }
        }
    },
    'chest': {
        'name': 'a wooden chest',
        'nouns': ['chest'],
        'location': 'cottage',
        'description': (game) => {
            if (!game.flags.chestOpen) {
                return 'A sturdy wooden chest, painted with faded flowers. It is closed.';
            }
            return game.location('tinderbox') === 'chest' ? 'The chest is open. Among the spare wicks and folded cloth is your tinderbox.'
                : 'The chest is open. It holds spare wicks and folded cloth.';
        },
        'contents': (game) => game.flags.chestOpen,
        'on': {
            'open': (game) => {
                if (game.flags.chestOpen) {
                    game.say('It is already open.');
                    return;
                }
                game.flags.chestOpen = true;
                game.sound('creak');
                game.event('reveal', {'part': 'chest'});
                game.say(game.location('tinderbox') === 'chest'
                    ? 'The lid creaks open. Inside, among spare wicks and folded cloth, is your tinderbox.'
                    : 'The lid creaks open. Inside are spare wicks and folded cloth.');
            },
            'close': (game) => {
                if (game.flags.chestOpen) {
                    game.flags.chestOpen = false;
                    game.sound('thud');
                    game.say('You close the chest.');
                } else {
                    game.say('It is already closed.');
                }
            }
        }
    },
    'tinderbox': {
        'name': 'a tinderbox',
        'nouns': ['tinderbox'],
        'location': 'chest',
        'portable': true,
        'here': 'Your tinderbox sits in the open chest.',
        'description': 'A small tin box holding flint, steel, and dry tinder. Just the thing for lighting a lantern.',
        'on': {
            'use': lightLantern,
            'light': (game) => game.say('You strike a spark. It dies in the cold air. Better to light your lantern with it.')
        }
    },
    'bench': {
        'name': 'your workbench',
        'nouns': ['bench'],
        'location': 'cottage',
        'description': 'Your workbench is covered in wicks, wire, and polishing rags.'
    },
    'wicks': {
        'name': 'your spare wicks',
        'nouns': ['wicks', 'tools', 'oil', 'cloth'],
        'location': 'cottage',
        'description': "Spare wicks, a jug of lamp oil, little tools, and soft cloths for polishing glass. A lamplighter's odds and ends.",
        'on': {
            'take': (game) => game.say('Your lantern is full of oil, and you have wicks and cloths enough for a hundred nights. ' +
                'Tonight, all you need are your lantern and your tinderbox.')
        }
    },
    'bed': {
        'name': 'your bed',
        'nouns': ['bed'],
        'location': 'cottage',
        'description': 'Your narrow bed, its blankets thrown back. There is no time for sleep tonight.'
    },
    'window': {
        'name': 'the window',
        'nouns': ['window'],
        'location': ['cottage', 'chapel'],
        'description': (game) => (game.room === 'chapel'
            ? 'The round window is made of colored glass, though the moonlight turns it all to silver.'
            : 'Frost has painted ferns across the glass.')
    },

    // The chapel and the bell tower
    'flute': {
        'name': 'a wooden flute',
        'nouns': ['flute'],
        'location': 'chapel',
        'portable': true,
        'here': 'A wooden flute lies on the altar, as if someone set it down in a hurry.',
        'description': 'A wooden flute, carved with tiny flames. Your grandmother used to say that music could calm even the ' +
            'fiercest fire.',
        'on': {'playMusic': playFlute, 'use': playFlute}
    },
    'altar': {
        'name': 'the altar',
        'nouns': ['altar'],
        'location': 'chapel',
        'description': 'A plain stone altar, worn smooth by centuries of hands.'
    },
    'pews': {
        'name': 'the pews',
        'nouns': ['pews'],
        'location': 'chapel',
        'description': 'Rows of empty wooden pews. Tonight everyone is home, huddled under blankets.'
    },
    'stairs': {
        'name': 'the stairs',
        'nouns': ['stairs'],
        'location': ['chapel', 'belfry'],
        'description': 'A narrow stone stair winds between the chapel and the bell tower.',
        'on': {'climb': (game) => game.go(game.room === 'chapel' ? 'up' : 'down')}
    },
    'bell': {
        'name': 'a silver bell',
        'nouns': ['bell'],
        'location': 'belfry',
        'portable': true,
        'here': 'A small silver handbell hangs from a hook on the wall.',
        'description': 'A small silver handbell, polished bright. When it moves, it chimes so purely that the note seems to go ' +
            'on forever.',
        'on': {
            'ring': ringBell,
            'use': ringBell,
            'take': (game) => {
                game.take('bell', 'You lift the silver bell from its hook. It gives a tiny, perfect chime.');
                game.score('bell');
            }
        }
    },
    'greatBell': {
        'name': 'the great bell',
        'nouns': ['greatBell', 'bell'],
        'location': 'belfry',
        'description': 'The great bell is as big as a cart, green with age. Its rope has rotted away to nothing.',
        'on': {
            'ring': (game) => game.say('Without its rope, the great bell is far out of reach.'),
            'take': (game) => game.say('The great bell weighs as much as a house. It is staying right where it is.')
        }
    },
    'rope': {
        'name': 'the rotted rope',
        'nouns': ['rope'],
        'location': 'belfry',
        'description': 'A few gray threads, all that is left of the bell rope.',
        'on': {'take': crumble, 'move': crumble}
    },

    // The mill yard and the mill
    'wheel': {
        'name': 'the water wheel',
        'nouns': ['wheel'],
        'location': 'millyard',
        'description': 'The great water wheel turns steadily in the stream. Inside the mill, something is still grinding.',
        'on': {'turn': (game) => game.say('It is already turning. The stream sees to that.')}
    },
    'stream': {
        'name': 'the stream',
        'nouns': ['stream', 'water'],
        'location': 'millyard',
        'description': 'The stream runs fast and black, too cold for comfort.',
        'on': {'drink': (game) => game.say('The water is so cold it makes your teeth ache.')}
    },
    'mill': {
        'name': 'the mill',
        'nouns': ['mill'],
        'location': ['millyard', 'mill'],
        'description': 'The old mill has stood here longer than the town. Its timbers are black with age.'
    },
    'sacks': {
        'name': 'the sacks of grain',
        'nouns': ['sacks'],
        'location': 'mill',
        'description': (game) => (game.flags.sacksMoved
            ? 'The sacks lie heaped where you dragged them.'
            : 'Sacks of grain, piled high against the back wall. A cold draft is blowing out from behind them.'),
        'on': {
            'move': moveSacks,
            'take': (game) => game.say('The sacks are far too heavy to carry. You might be able to drag them aside, though.')
        }
    },
    'trapdoor': {
        'name': 'the trapdoor',
        'nouns': ['trapdoor'],
        'location': null,
        'description': (game) => (game.flags.trapdoorOpen
            ? 'The trapdoor stands open. A ladder leads down into darkness.'
            : 'A square wooden trapdoor with an iron ring for a handle.'),
        'on': {
            'open': openTrapdoor,
            'move': openTrapdoor,
            'close': (game) => {
                if (game.flags.trapdoorOpen) {
                    game.say('You lower the trapdoor shut.');
                    game.flags.trapdoorOpen = false;
                    game.sound('thud');
                } else {
                    game.say('It is already closed.');
                }
            },
            'climb': (game) => game.go('down')
        }
    },
    'millstone': {
        'name': 'the millstone',
        'nouns': ['millstone'],
        'location': 'mill',
        'description': 'The millstone turns on its own, driven by the wheel outside. Best keep your fingers away from it.',
        'on': {
            'take': (game) => game.say('The millstone is the size of a wagon wheel and twice as heavy.'),
            'move': (game) => game.say('You push against the millstone. It pushes back, and keeps turning.'),
            'touch': (game) => game.say('You snatch your fingers back just in time. Best keep them away from it.')
        }
    },
    'flour': {
        'name': 'the flour',
        'nouns': ['flour'],
        'location': 'mill',
        'description': 'Fine white flour dust covers everything.',
        'on': {'take': (game) => game.say('You scoop up a handful of flour. It drifts through your fingers like snow.')}
    },

    // The cellar
    'paddle': {
        'name': 'a wooden paddle',
        'nouns': ['paddle'],
        'location': 'cellar',
        'portable': true,
        'here': 'A wooden paddle leans against the wall.',
        'description': 'A long wooden paddle, worn smooth by many hands.',
        'on': {
            'use': (game) => {
                if (game.room === 'riverbank' || game.room === 'farbank') {
                    row(game);
                } else {
                    game.say('There is no water to row on here.');
                }
            }
        }
    },
    'ladder': {
        'name': 'the ladder',
        'nouns': ['ladder'],
        'location': 'cellar',
        'description': 'A rough wooden ladder, leading up to the trapdoor.',
        'on': {'climb': climbTo('up')}
    },
    'turnips': {
        'name': 'the turnips',
        'nouns': ['turnips'],
        'location': 'cellar',
        'description': 'Turnips, shriveled and gray. They have seen better winters.',
        'on': {
            'eat': (game) => game.say('You take a bite of a shriveled turnip. It tastes exactly as bad as it looks.'),
            'take': (game) => game.say('You decide to leave the turnips alone. They have suffered enough.')
        }
    },

    // The tunnel and the grotto
    'handprints': {
        'name': 'the handprints',
        'nouns': ['handprints', 'wall'],
        'location': 'tunnel',
        'description': 'Small hands and large hands, old and older. Whoever made them, they were all going the same way: down, ' +
            'toward the heart of the hill.',
        'on': {
            'touch': (game) => game.say('You press your hand against one of the old prints. It fits almost exactly. For a moment, ' +
                'you feel less alone down here.')
        }
    },
    'mushrooms': {
        'name': 'the glowing mushrooms',
        'nouns': ['mushrooms'],
        'location': 'grotto',
        'description': 'Each cap is as wide as a cart wheel and glows softly from within.',
        'on': {
            'eat': (game) => game.say('You nibble the edge of a glowing mushroom. For a moment the whole cavern sparkles, and ' +
                'your fingers shine green. Then the feeling fades. Probably for the best.'),
            'take': (game) => game.say('The mushrooms are rooted deep. You would need an axe, and a very good reason.')
        }
    },
    'moths': {
        'name': 'the moths',
        'nouns': ['moths'],
        'location': 'grotto',
        'description': 'The moths are pale and luminous. They circle your head, curious, then drift back to the mushrooms.',
        'on': {'take': (game) => game.say('The moths flutter just out of reach, as if it were a game.')}
    },
    'roots': {
        'name': 'the roots',
        'nouns': ['roots'],
        'location': 'grotto',
        'description': 'Pale roots hang from the ceiling, dripping. Somewhere far above, there are trees.',
        'on': {'climb': (game) => game.say('The roots are wet and slippery. You slide right back down.')}
    },

    // The crystal cavern
    'crystals': {
        'name': 'the crystals',
        'nouns': ['crystals'],
        'location': 'crystals',
        'description': 'The crystals are clear as ice and hum faintly, as though a single note were trapped inside them.',
        'on': {
            'ring': (game) => game.say('You tap a crystal. It chimes softly, and the whole cavern seems to listen.'),
            'take': (game) => game.say('The crystals are part of the rock.'),
            'touch': touchCrystal
        }
    },
    'crystalWall': {
        'name': 'the crystal wall',
        'nouns': (game) => (game.flags.crystalsShattered ? ['wall', 'crystals', 'shards'] : ['wall', 'crystals']),
        'location': 'crystals',
        'description': (game) => (game.flags.crystalsShattered
            ? 'Only glittering shards are left of the crystal wall.'
            : 'The crystal is flawless and hard as iron. Deep inside it you can see a star shaped sapphire, and beside it, ' +
                'a small brass gear.'),
        'on': {
            'attack': (game) => game.say(game.flags.crystalsShattered ? 'There is nothing left of it to break.'
                : 'You strike the crystal. It does not even scratch, but it rings faintly, like a struck glass.'),
            'move': (game) => game.say('The crystal wall is part of the mountain.'),
            'take': (game) => game.say(game.flags.crystalsShattered
                ? 'The shards are as sharp as knives. Better to leave them where they lie.' : "You can't take that."),
            'touch': touchCrystal
        }
    },
    'sapphire': {
        'name': 'a star sapphire',
        'nouns': ['sapphire'],
        'location': null,
        'portable': true,
        'here': 'A star sapphire glitters among the crystal shards.',
        'treasure': true,
        'description': 'A sapphire the size of a plum, with a perfect six pointed star shimmering deep inside it. A true treasure.',
        'on': {
            'take': (game) => {
                game.take('sapphire', 'You lift the star sapphire from the shards. It is cool and heavy, and the star inside it ' +
                    'seems to wink at you.');
                game.score('sapphire');
            }
        }
    },
    'gear': {
        'name': 'a brass gear',
        'nouns': ['gear'],
        'location': null,
        'portable': true,
        'here': 'A small brass gear lies among the shards.',
        'description': 'A small brass gear with fine teeth, engraved with a tiny key.',
        'on': {'use': placeGear}
    },

    // The river
    'river': {
        'name': 'the river',
        'nouns': ['river', 'water'],
        'location': ['riverbank', 'farbank'],
        'description': 'The river is black and fast and loud. It would sweep a swimmer away in a heartbeat.',
        'on': {'drink': (game) => game.say('You cup a little of the icy water. It tastes of stone.')}
    },
    'boat': {
        'name': 'the boat',
        'nouns': ['boat'],
        'location': ['riverbank', 'farbank'],
        'description': 'A small wooden rowboat, old but sound.',
        'on': {
            'take': (game) => game.say('The boat is too big to carry, but you could cross the river in it.'),
            'use': row,
            'climb': row
        }
    },
    'ring': {
        'name': 'the iron ring',
        'nouns': ['ring'],
        'location': 'riverbank',
        'description': "A rusty iron ring, set deep in the rock. The boat's rope is tied to it."
    },
    'door': {
        'name': 'the stone door',
        'nouns': ['door'],
        'location': 'farbank',
        'description': (game) => (game.flags.riddleSolved ? 'The stone door stands open.'
            : 'The door has no handle, no hinge, and no keyhole. Only the carved face, waiting.'),
        'on': {
            'open': (game) => {
                if (game.flags.riddleSolved) {
                    game.say('It is already open.');
                } else {
                    game.say('The door has no handle and will not move. The words above it say: speak my name and pass.');
                }
            }
        }
    },
    'face': {
        'name': 'the stone face',
        'nouns': ['face'],
        'location': 'farbank',
        'description': (game) => (game.flags.riddleSolved ? 'The carved face smiles peacefully, her eyes closed.'
            : 'The carved face of an old woman, peaceful, almost asleep.'),
        'on': {
            'talk': (game) => {
                if (game.flags.riddleSolved) {
                    game.say('The face smiles, but says nothing more.');
                } else {
                    askRiddle(game);
                }
            }
        }
    },
    'words': {
        'name': 'the carved words',
        'nouns': ['words'],
        'location': 'farbank',
        'description': 'The words say: speak my name and pass.',
        'on': {
            'read': (game) => {
                game.say('The words say: speak my name and pass.');
                if (!game.flags.riddleSolved) {
                    askRiddle(game);
                }
            }
        }
    },

    // The library
    'book': {
        'name': 'the great book',
        'nouns': ['book'],
        'location': 'library',
        'description': 'A huge book bound in green leather, open on the desk. Its pages are thick and water stained.',
        'on': {
            'read': (game) => game.say('The ink has faded, but you can make out a few lines. When the Heartfire was carried below ' +
                'the hill, the clockmakers built a gate to guard it, and sealed its last gear in the singing stone, where only a ' +
                'pure bell could wake it. Beyond the gate sleeps the Warden of the Flame, who loves music more than fire.'),
            'take': (game) => game.say('The book is far too heavy, and its pages would fall apart.')
        }
    },
    'desk': {
        'name': 'the reading desk',
        'nouns': ['desk'],
        'location': 'library',
        'description': 'A stone reading desk, standing in a pool of still water.'
    },
    'pool': {
        'name': 'the pool',
        'nouns': ['pool', 'water'],
        'location': 'library',
        'description': 'The water is perfectly still and perfectly clear. Your light shines in it like a second lantern.',
        'on': {'drink': (game) => game.say('The water is icy and tastes of stone and old paper.')}
    },
    'pipes': {
        'name': 'the brass pipes',
        'nouns': ['pipes'],
        'location': 'library',
        'description': 'The pipes hiss faintly. They lead east, toward a slow, heavy ticking.'
    },
    'shelves': {
        'name': 'the shelves',
        'nouns': ['shelves'],
        'location': ['library', 'cellar'],
        'description': (game) => (game.room === 'cellar' ? 'Rough wooden shelves, sagging under shriveled turnips.'
            : 'Shelf after shelf of ruined books. Water has turned most of them to pulp.')
    },
    'hourglass': {
        'name': 'a golden hourglass',
        'nouns': ['hourglass'],
        'location': 'library',
        'portable': true,
        'treasure': true,
        'here': 'A golden hourglass stands on a high shelf, its sand frozen in mid fall.',
        'description': 'The hourglass is made of gold and crystal. Its sand hangs motionless, as if time itself has stopped. ' +
            'A true treasure.',
        'on': {
            'take': (game) => {
                game.take('hourglass', 'You reach up and take the golden hourglass. The sand inside does not even shift.');
                game.score('hourglass');
            },
            'turn': (game) => game.say('You turn the hourglass over. The sand stays exactly where it was, hanging in the air, as if ' +
                'it were waiting for something.')
        }
    },

    // The clockwork gate
    'gate': {
        'name': 'the clockwork gate',
        'nouns': ['gate'],
        'location': 'gate',
        'description': ROOMS.gate.description,
        'on': {
            'open': (game) => game.say(game.flags.gateOpen ? 'It is already open.' : 'The gate has no handle. Perhaps the crank?'),
            'use': placeGear
        }
    },
    'socket': {
        'name': 'the socket',
        'nouns': (game) => (game.flags.gearPlaced ? ['socket', 'gear'] : ['socket']),
        'location': 'gate',
        'description': (game) => (game.flags.gearPlaced ? 'Your brass gear sits snugly in the socket, a perfect fit.'
            : 'An empty socket in the middle of the gears, just the size of a small gear.'),
        'on': {
            'use': placeGear,
            'take': (game) => game.say(game.flags.gearPlaced ? 'The gear is locked in place now.' : "You can't take that.")
        }
    },
    'crank': {
        'name': 'the crank',
        'nouns': ['crank'],
        'location': 'gate',
        'description': 'A heavy iron crank, set into the wall beside the gears.',
        'on': {'turn': turnCrank, 'move': turnCrank, 'use': turnCrank}
    },

    // The heart of the hill
    'salamander': {
        'name': 'the salamander',
        'nouns': ['salamander'],
        'location': 'forge',
        'description': (game) => (game.flags.salamanderAsleep
            ? 'The salamander is fast asleep, curled around the pillar. Smoke drifts from its nostrils.'
            : 'It is as long as a river barge, and the heat rolling off it makes the air shimmer. It does not look like it ' +
                'wants visitors.'),
        'on': {
            'talk': (game) => game.say(game.flags.salamanderAsleep ? 'It snores. You decide not to wake it.'
                : 'The salamander hisses, and a lick of flame curls from its jaws. It does not seem interested in conversation.'),
            'attack': (game) => game.die('You raise your fists at a creature the size of a barge. It is a brave choice, and a ' +
                "short one. The salamander's fiery breath ends your quest."),
            'give': (game) => game.say('The salamander sniffs it and turns away. It wants only the Heartfire, and perhaps a song.'),
            'touch': (game) => game.say(game.flags.salamanderAsleep ? 'Its scales are as hot as a stove. It sighs in its sleep.'
                : "You reach toward it. The heat stops your hand a foot away, and the salamander's eyes narrow. Better not.")
        }
    },
    'fire': {
        'name': 'the Heartfire',
        'nouns': ['fire'],
        'location': 'forge',
        'description': 'A flame of pure gold, burning on bare stone with nothing to feed it. Looking at it, you feel warm all ' +
            'the way through.',
        'on': {
            'take': takeHeartfire,
            'use': takeHeartfire,
            'light': takeHeartfire,
            'touch': (game) => game.say("Even from an arm's length, the heat stings your fingertips.")
        }
    },
    'pillar': {
        'name': 'the pillar',
        'nouns': ['pillar'],
        'location': 'forge',
        'description': 'A pillar of black stone, glassy and warm.',
        'on': {
            'climb': (game) => game.say('The pillar is far too hot to climb.'),
            'touch': (game) => game.say('The black stone is warm, almost alive.')
        }
    }
};
