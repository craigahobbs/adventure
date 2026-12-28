// Licensed under the MIT License
// https://github.com/craigahobbs/adventure/blob/main/LICENSE

// Tests of the game (lib/game.js) and its world (lib/world.js)
// usage: node --test test/testGame.js
import {NOUNS, ROOMS, SCORES, THINGS} from '../lib/world.js';
import {Game} from '../lib/game.js';
import assert from 'node:assert/strict';
import {test} from 'node:test';


// What a turn says - its lines' text, joined
const said = (turn) => turn.lines.map((line) => line.text).join(' ');

// A turn's events of a type
const events = (turn, type) => turn.events.filter((event) => event.type === type);

// Act on commands, in order - the last turn
function play(game, steps) {
    let turn = null;
    for (const [id, values = {}] of steps) {
        turn = game.act(id, values);
    }
    return turn;
}


// The whole game - the walkthrough, step by step
const WALKTHROUGH = [
    ['go', {'direction': 'west'}], ['take', {'thing': 'lantern'}], ['open', {'thing': 'chest'}], ['take', {'thing': 'tinderbox'}],
    ['light', {'thing': 'lantern'}], ['go', {'direction': 'east'}], ['talk', {'thing': 'martha'}], ['go', {'direction': 'east'}],
    ['take', {'thing': 'flute'}], ['go', {'direction': 'up'}], ['take', {'thing': 'bell'}], ['goTo', {'place': 'yard'}],
    ['go', {'direction': 'north'}], ['move', {'thing': 'sacks'}], ['open', {'thing': 'trapdoor'}], ['go', {'direction': 'down'}],
    ['take', {'thing': 'paddle'}], ['go', {'direction': 'north'}], ['go', {'direction': 'west'}], ['go', {'direction': 'north'}],
    ['ring', {'thing': 'bell'}], ['takeAll'], ['goTo', {'place': 'tunnel'}], ['go', {'direction': 'east'}], ['cross'], ['answer'],
    ['go', {'direction': 'north'}], ['read', {'thing': 'book'}], ['take', {'thing': 'hourglass'}], ['go', {'direction': 'east'}],
    ['use', {'thing': 'gear'}], ['turn', {'thing': 'crank'}], ['go', {'direction': 'east'}], ['playMusic'], ['take', {'thing': 'fire'}],
    ['goTo', {'place': 'square'}], ['light', {'thing': 'hearth'}]
];

// A game played to a step of the walkthrough (before the step at the index)
function playedTo(index) {
    const game = new Game();
    game.start();
    play(game, WALKTHROUGH.slice(0, index));
    return game;
}

// The walkthrough's index of a step - the first, or the first from an index
const stepOf = (id, values = {}, from = 0) => WALKTHROUGH.findIndex(([stepId, stepValues = {}], index) =>
    index >= from && stepId === id && JSON.stringify(stepValues) === JSON.stringify(values));


test('the world adds up', () => {
    assert.equal(Object.values(SCORES).reduce((total, points) => total + points, 0), 100);
    for (const [id, thing] of Object.entries(THINGS)) {
        const nouns = typeof thing.nouns === 'function' ? thing.nouns(new Game()) : thing.nouns;
        for (const noun of nouns) {
            assert.ok(noun in NOUNS, `${id}'s noun ${noun}`);
        }
    }
    for (const [id, room] of Object.entries(ROOMS)) {
        for (const exit of Object.values(room.exits)) {
            assert.ok((typeof exit === 'string' ? exit : exit.to) in ROOMS, `${id}'s exit`);
        }
    }
});


test('the whole game - the Heartfire brought home, with every point', () => {
    const game = new Game();
    const start = game.start();
    assert.match(said(start), /^The Heartfire of Wickhollow\. Last night, every flame/);
    assert.deepEqual(start.lines.map((line) => line.who), ['narrator', 'narrator', 'martha', 'narrator', 'narrator']);
    assert.match(start.lines.at(-1).text, /^You stand in the cobbled square of Wickhollow/);

    const scores = [];
    let doorContext = false;
    for (const [id, values = {}] of WALKTHROUGH) {
        const turn = game.act(id, values);
        assert.ok(turn.lines.length > 0, `${id} ${JSON.stringify(values)} says something`);
        scores.push(...events(turn, 'score').map((event) => event.points));
        doorContext ||= game.context === 'door';
    }
    assert.ok(doorContext);
    assert.equal(scores.reduce((total, points) => total + points, 0), 100);
    assert.equal(game.context, 'ended');
    const view = game.view();
    assert.equal(view.ended, 'won');
    assert.equal(view.score, 100);
    assert.equal(view.moves, WALKTHROUGH.length);
    assert.equal(view.flags.hearthLit, true);
    assert.match(said(game.act('score')), /^You have brought the Heartfire home/);
    assert.match(said(game.act('help')), /You have brought the Heartfire home/);
    assert.match(said(game.act('look')), /You have brought the Heartfire home/);
    assert.match(said(game.act('tryAgain')), /You have brought the Heartfire home/);
});


test('the win - its rank, by score', () => {
    const game = playedTo(WALKTHROUGH.length - 1);
    const turn = game.act('light', {'thing': 'hearth'});
    assert.match(said(turn), /glow like embers: what is given back is never lost\./);
    assert.match(said(turn), /The star sapphire in your pocket blazes blue/);
    assert.match(said(turn), /the sand begins to fall again/);
    assert.match(said(turn), /rank of Keeper of the Heartfire/);
    assert.deepEqual(turn.lines.map((line) => line.who), ['narrator', 'narrator', 'narrator', 'narrator', 'martha', 'narrator']);
    assert.deepEqual(turn.events.map((event) => event.type), ['score', 'sound', 'win']);

    // The treasures left behind - nothing said of them
    const plain = playedTo(WALKTHROUGH.length - 1);
    plain.put('sapphire', 'square');
    plain.put('hourglass', 'square');
    assert.doesNotMatch(said(plain.act('light', {'thing': 'hearth'})), /sapphire|hourglass/);

    // Fewer points, a lower rank
    for (const [scored, rank] of [[['light', 'trapdoor'], 'Apprentice Lamplighter'], [Object.keys(SCORES).slice(0, 8), 'Bold Lamplighter'],
        [Object.keys(SCORES).slice(0, 10), 'Lamplighter of Legend']]) {
        const other = playedTo(WALKTHROUGH.length - 1);
        other.state.scored = [...scored];
        assert.match(said(other.act('light', {'thing': 'hearth'})), new RegExp(`rank of ${rank}\\.`));
    }
});


test('deaths - and trying again', () => {
    // A step into the dark - the lantern left behind
    let game = playedTo(stepOf('go', {'direction': 'down'}));
    game.act('drop', {'thing': 'lantern'});
    let turn = game.act('go', {'direction': 'down'});
    assert.equal(game.room, 'cellar');
    assert.equal(game.view().lit, false);
    assert.match(said(turn), /pitch black/);
    turn = game.act('go', {'direction': 'north'});
    assert.match(said(turn), /You fall for a long, long time\. You have died\. Your score was 15 out of 100\. Say try again/);
    assert.deepEqual(turn.events.map((event) => event.type), ['sound', 'death']);
    assert.equal(game.context, 'ended');
    assert.match(said(game.act('go', {'direction': 'up'})), /^Say try again/);
    assert.match(said(game.act('help')), /^Say try again/);
    turn = game.act('tryAgain');
    assert.match(said(turn), /^Time ripples like water/);
    assert.deepEqual(turn.events.map((event) => event.type), ['undo']);
    assert.equal(game.room, 'cellar');
    assert.equal(game.view().ended, null);

    // In the dark, the way back is safe
    assert.match(said(game.act('go', {'direction': 'up'})), /^Inside the mill|\S/);
    assert.equal(game.room, 'mill');
    assert.equal(said(game.act('tryAgain')), said(new Game().act('help')));

    // The river, swum
    game = playedTo(stepOf('cross'));
    assert.match(said(game.act('swim')), /You have died/);
    game.act('tryAgain');
    assert.equal(game.room, 'riverbank');

    // The salamander, awake
    game = playedTo(stepOf('playMusic'));
    turn = game.act('take', {'thing': 'fire'});
    assert.match(said(turn), /You have died/);
    assert.equal(game.view().ended, 'dead');
});


test('going places', () => {
    const game = new Game();
    assert.match(said(game.act('go', {'direction': 'up'})), /^You can't go that way\.$/);
    assert.match(said(game.act('back')), /^You aren't sure which way you came\.$/);
    assert.match(said(game.act('goTo', {'place': 'square'})), /^You are already there\.$/);
    assert.match(said(game.act('goTo', {'place': 'forge'})), /^You don't know the way there yet\.$/);
    const mill = new Game();
    assert.match(said(mill.act('goTo', {'place': 'mill'})), /^You make your way there\. Flour dust/);
    assert.equal(mill.room, 'mill');
    assert.ok(mill.state.visited.includes('millyard'));
    play(mill, [['move', {'thing': 'sacks'}], ['open', {'thing': 'trapdoor'}]]);
    mill.act('goTo', {'place': 'cottage'});
    assert.equal(mill.room, 'cottage');
    let turn = game.act('goTo', {'place': 'chapel'});
    assert.equal(game.room, 'chapel');
    assert.deepEqual(events(turn, 'move'), [{'type': 'move', 'from': 'square', 'to': 'chapel', 'direction': 'east'}]);
    game.act('go', {'direction': 'up'});
    turn = game.act('goTo', {'place': 'cottage'});
    assert.match(said(turn), /^You make your way there\. Your little cottage/);
    assert.deepEqual(events(turn, 'move'), [{'type': 'move', 'from': 'square', 'to': 'cottage', 'direction': null}]);
    turn = game.act('back');
    assert.equal(game.room, 'square');
    assert.match(said(turn), /^You are in the square/);

    // A way that opens - the trapdoor, and the river without a paddle
    const sacks = playedTo(stepOf('move', {'thing': 'sacks'}));
    assert.match(said(sacks.act('go', {'direction': 'down'})), /\S/);
    assert.equal(sacks.room, 'mill');
    const river = playedTo(stepOf('cross'));
    river.put('paddle', 'riverbank');
    assert.match(said(river.act('cross')), /nothing to row with/);
    assert.equal(river.room, 'riverbank');
    river.act('goTo', {'place': 'square'});
    river.state.visited.push('library');
    assert.match(said(river.act('goTo', {'place': 'library'})), /^You can't get there from here right now\.$/);

    // In the dark, there's no finding the way - and a dark way takes a light
    const dark = playedTo(stepOf('go', {'direction': 'north'}) + 5);
    dark.act('drop', {'thing': 'lantern'});
    dark.act('go', {'direction': 'north'});
    assert.match(said(dark.act('goTo', {'place': 'square'})), /^It's too dark to find your way/);
    const unlit = playedTo(stepOf('go', {'direction': 'down'}));
    unlit.act('drop', {'thing': 'lantern'});
    assert.match(said(unlit.act('goTo', {'place': 'cellar'})), /^The way there is dark\. You will need to carry a lit lantern\.$/);

    // The ways down, in, and through
    const ways = playedTo(stepOf('take', {'thing': 'paddle'}));
    ways.act('go', {'direction': 'down'});
    assert.equal(ways.room, 'tunnel');
    ways.act('go', {'direction': 'up'});
    assert.equal(ways.room, 'cellar');
    const door = playedTo(stepOf('answer'));
    assert.match(said(door.act('go', {'direction': 'in'})), /^The stone door is shut fast/);
    door.act('answer');
    door.act('go', {'direction': 'in'});
    assert.equal(door.room, 'library');
    const gate = playedTo(stepOf('go', {'direction': 'east'}, stepOf('turn', {'thing': 'crank'})));
    gate.act('go', {'direction': 'in'});
    assert.equal(gate.room, 'forge');
});


test('things - by name, by "it", and in the dark', () => {
    const game = new Game();
    game.start();
    assert.match(said(game.act('take', {'thing': 'it'})), /^I'm not sure what you mean by it\.$/);
    assert.match(said(game.act('take', {'thing': 'lantern'})), /^You don't see any lantern here\.$/);
    assert.match(said(game.act('examine', {'thing': 'hearth'})), /\S/);
    assert.match(said(game.act('take', {'thing': 'it'})), /^You can't take that\.$/);
    assert.match(said(game.act('takeAll')), /^There is nothing here to take\.$/);
    assert.match(said(game.act('inventory')), /^Your hands are empty\.$/);
    assert.match(said(game.act('drop', {'thing': 'hearth'})), /^You aren't carrying that\.$/);
    assert.match(said(game.act('give', {'thing': 'hearth'})), /^You don't have that\.$/);

    game.act('go', {'direction': 'west'});
    let turn = game.act('take', {'thing': 'lantern'});
    assert.deepEqual(turn.events, [{'type': 'take', 'thing': 'lantern'}]);
    assert.match(said(game.act('take', {'thing': 'lantern'})), /^You already have it\.$/);
    assert.match(said(game.act('give', {'thing': 'lantern'})), /^There is no one here to give it to\.$/);
    assert.match(said(game.act('inventory')), /^You are carrying a brass lantern\.$/);
    turn = game.act('drop', {'thing': 'it'});
    assert.deepEqual(turn.events, [{'type': 'drop', 'thing': 'lantern'}]);
    assert.match(said(game.act('look')), /There is a brass lantern here\./);
    game.act('takeAll');
    game.act('open', {'thing': 'chest'});
    game.act('takeAll');
    game.act('take', {'thing': 'flute'});
    assert.match(said(game.act('inventory')), /^You are carrying a brass lantern and a tinderbox\.$/);
    game.act('light', {'thing': 'lantern'});
    assert.match(said(game.act('inventory')), /a brass lantern, burning brightly/);

    // Martha takes nothing
    game.act('go', {'direction': 'east'});
    assert.match(said(game.act('give', {'thing': 'tinderbox'})), /Keep it, child/);

    // The dark - things can't be seen, and nothing is dropped
    const dark = playedTo(stepOf('go', {'direction': 'down'}));
    dark.act('drop', {'thing': 'lantern'});
    dark.act('go', {'direction': 'down'});
    assert.match(said(dark.act('take', {'thing': 'paddle'})), /^It's too dark to see\.$/);
    assert.match(said(dark.act('look')), /pitch black/);
    assert.match(said(dark.act('drop', {'thing': 'bell'})), /^In this darkness, you would never find it again\. You keep hold of it\.$/);
    assert.ok(dark.has('bell'));

    // Taken and set down, by name - a thing's own words only the first time
    const shards = playedTo(stepOf('takeAll'));
    assert.match(said(shards.act('takeAll')), /^You lift the star sapphire from the shards\. .* You pick up the brass gear\.$/);
    assert.match(said(shards.act('drop', {'thing': 'sapphire'})), /^You set down the star sapphire\.$/);
    assert.match(said(shards.act('take', {'thing': 'sapphire'})), /^You pick up the star sapphire\.$/);
});


test('the lantern stays lit - and the Heartfire', () => {
    const game = playedTo(stepOf('go', {'direction': 'east'}));
    assert.match(said(game.act('extinguish', {'thing': 'lantern'})), /^You cup your hand around the flame, then think better of it/);
    assert.equal(game.flags.lanternLit, true);
    const unlit = playedTo(stepOf('light', {'thing': 'lantern'}));
    assert.match(said(unlit.act('extinguish', {'thing': 'lantern'})), /^It is not lit\.$/);
    const forge = playedTo(stepOf('goTo', {'place': 'square'}));
    assert.match(said(forge.act('extinguish', {'thing': 'lantern'})), /^The Heartfire will not go out/);
    assert.match(said(forge.act('use', {'thing': 'lantern'})), /^The Heartfire already burns inside it\.$/);
});


test('the river, in the dark - rowing is a way out, so only the way back', () => {
    // The lantern left in the tunnel - across is a fall, and back is safe
    const game = playedTo(stepOf('go', {'direction': 'east'}, stepOf('goTo', {'place': 'tunnel'})));
    game.act('drop', {'thing': 'lantern'});
    game.act('go', {'direction': 'east'});
    assert.equal(game.lit(), false);
    assert.match(said(game.act('cross')), /^You take a step into the darkness/);
    game.act('tryAgain');
    game.act('back');
    assert.equal(game.room, 'tunnel');

    // The lantern left on the far bank - rowing back to it is the way back
    const far = playedTo(stepOf('answer'));
    far.act('drop', {'thing': 'lantern'});
    far.act('cross');
    assert.equal(far.room, 'riverbank');
    assert.equal(far.lit(), false);
    far.act('use', {'thing': 'paddle'});
    assert.equal(far.room, 'farbank');
    assert.equal(far.lit(), true);
    far.act('take', {'thing': 'lantern'});
    assert.match(said(far.act('use', {'thing': 'boat'})), /^You row back across the roaring river/);
    assert.match(said(far.act('climb', {'thing': 'boat'})), /^You climb into the boat/);
    assert.match(said(far.act('use', {'thing': 'paddle'})), /^You row back/);
    far.act('go', {'direction': 'west'});
    assert.match(said(far.act('use', {'thing': 'paddle'})), /^There is no water to row on here\.$/);
});


test('the journey home - the Heartfire across the river, and the town waiting', () => {
    const game = playedTo(stepOf('goTo', {'place': 'square'}));
    for (const direction of ['west', 'west', 'south']) {
        game.act('go', {direction});
    }
    assert.match(said(game.act('cross')), /^You row back across the river\. The Heartfire turns the black water to gold/);
    let turn = game.act('goTo', {'place': 'square'});
    assert.match(said(turn), /^You make your way there, the Heartfire lighting every step\./);
    assert.match(said(turn), /the townsfolk gather in the square/);
    assert.deepEqual(turn.lines.map((line) => line.who), ['narrator', 'narrator', 'narrator', 'martha']);
    assert.match(said(game.act('look')), /The townsfolk crowd around it, watching your lantern\./);
    game.act('go', {'direction': 'west'});
    turn = game.act('go', {'direction': 'east'});
    assert.doesNotMatch(said(turn), /townsfolk gather/);

    // Without the lantern, there's no homecoming
    const empty = playedTo(stepOf('goTo', {'place': 'square'}));
    empty.act('drop', {'thing': 'lantern'});
    empty.state.room = 'millyard';
    assert.doesNotMatch(said(empty.act('go', {'direction': 'south'})), /townsfolk/);
});


test('the score, hints, and help - free, and not counted as moves', () => {
    const game = new Game();
    game.act('wait');
    assert.match(said(game.act('score')), /^Your score is 0 out of 100, in 1 move\.$/);
    assert.match(said(game.act('hint')), /lantern is on the workbench/);
    assert.match(said(game.act('help')), /^Say a direction to move/);
    assert.equal(game.view().moves, 1);
    assert.match(said(game.act('sleep')), /There will be time for sleep/);
    assert.match(said(game.act('listen')), /\S/);
    assert.match(said(game.act('cross')), /^There is nothing to cross here\.$/);
    assert.match(said(game.act('swim')), /^There is no water here to swim in\.$/);
    assert.match(said(game.act('answer')), /^Nothing happens\.$/);
    assert.match(said(game.act('guess')), /^No\. That is not my name\.$/);
    assert.match(said(game.act('playMusic')), /^You have nothing to play\.$/);
    assert.throws(() => game.act('fly'), /Unknown command "fly"/);

    // Every step of the walkthrough has a hint, and the riddle's door has its own help
    for (let index = 0; index < WALKTHROUGH.length; index++) {
        assert.match(said(playedTo(index).act('hint')), /\S/);
    }
    const door = playedTo(stepOf('answer'));
    assert.equal(door.context, 'door');
    assert.match(said(door.act('help')), /^The stone face is waiting/);
});


test('the hearth, Martha, and the Heartfire - before their time', () => {
    const game = new Game();
    assert.match(said(game.act('talk', {'thing': 'martha'})), /^Your lantern, child!/);
    assert.match(said(game.act('light', {'thing': 'hearth'})), /^You have nothing to light it with\./);
    const lit = playedTo(stepOf('go', {'direction': 'east'}) + 1);
    assert.match(said(lit.act('light', {'thing': 'hearth'})), /^You hold your lantern to the hearth\. The cold stones/);
    assert.match(said(lit.act('talk', {'thing': 'martha'})), /^The stories say the way down is beneath the mill/);
    const forge = playedTo(stepOf('take', {'thing': 'fire'}));
    forge.act('drop', {'thing': 'lantern'});
    assert.match(said(forge.act('take', {'thing': 'fire'})), /^The flame is far too hot to hold/);
    forge.act('take', {'thing': 'lantern'});
    forge.act('take', {'thing': 'fire'});
    assert.match(said(forge.act('take', {'thing': 'fire'})), /^You already have it\./);
    assert.match(said(forge.act('talk', {'thing': 'martha'})), /^You don't see any Martha here\./);
    forge.act('goTo', {'place': 'square'});
    assert.match(said(forge.act('talk', {'thing': 'martha'})), /^Is that the Heartfire\?/);
});


test('the puzzles\' details - closed ways, emptied chests, and hints for what is left', () => {
    const mill = playedTo(stepOf('open', {'thing': 'trapdoor'}));
    assert.match(said(mill.act('examine', {'thing': 'trapdoor'})), /^A square wooden trapdoor/);
    assert.match(said(mill.act('go', {'direction': 'down'})), /^The trapdoor is closed\.$/);
    mill.act('open', {'thing': 'trapdoor'});
    assert.match(said(mill.act('examine', {'thing': 'trapdoor'})), /^The trapdoor stands open/);

    const cottage = playedTo(stepOf('light', {'thing': 'lantern'}));
    cottage.act('close', {'thing': 'chest'});
    assert.match(said(cottage.act('open', {'thing': 'chest'})), /^The lid creaks open\. Inside are spare wicks and folded cloth\.$/);

    const gate = playedTo(stepOf('turn', {'thing': 'crank'}));
    assert.match(said(gate.act('examine', {'thing': 'gate'})), /your small brass gear sits snugly in its socket/);

    // Hints skip what's done, though the paddle and flute are left behind
    const across = playedTo(stepOf('answer'));
    across.act('drop', {'thing': 'paddle'});
    assert.match(said(across.act('hint')), /stone face wants her name/);
    assert.match(said(across.act('hint')), /^Her name is shadow\. Say the answer is shadow\.$/);
    const asleep = playedTo(stepOf('take', {'thing': 'fire'}));
    asleep.act('drop', {'thing': 'flute'});
    assert.match(said(asleep.act('hint')), /\S/);
    assert.doesNotMatch(said(asleep.act('hint')), /flute/);
});


test('hints - where the player is first, a nudge before the answer, and where things were left', () => {
    const hint = (game) => said(game.act('hint'));

    // In the dark - the way back, or the light
    const dark = playedTo(stepOf('go', {'direction': 'down'}));
    dark.act('drop', {'thing': 'lantern'});
    dark.act('go', {'direction': 'down'});
    assert.match(hint(dark), /^It is too dark to go on without a light\. Say go back/);
    const unlit = playedTo(stepOf('light', {'thing': 'lantern'}));
    for (const [id, values] of [['goTo', {'place': 'mill'}], ['move', {'thing': 'sacks'}], ['open', {'thing': 'trapdoor'}],
        ['go', {'direction': 'down'}]]) {
        unlit.act(id, values);
    }
    assert.match(hint(unlit), /^Say light the lantern\.$/);

    // Where things were left
    const left = playedTo(stepOf('light', {'thing': 'lantern'}));
    left.act('drop', {'thing': 'tinderbox'});
    assert.match(hint(left), /^You left the tinderbox in your cottage\.$/);
    left.act('drop', {'thing': 'lantern'});
    left.act('go', {'direction': 'east'});
    assert.match(hint(left), /^You left the brass lantern in your cottage\.$/);
    const bell = playedTo(stepOf('take', {'thing': 'paddle'}));
    bell.act('drop', {'thing': 'bell'});
    assert.match(hint(bell), /^You left the silver bell in the root cellar\.$/);

    // A nudge, then the answer - and the answer again
    const mill = playedTo(stepOf('move', {'thing': 'sacks'}));
    assert.match(hint(mill), /^The way down is somewhere in the mill/);
    assert.match(hint(mill), /^In the mill, move the heavy sacks of grain\.$/);
    assert.match(hint(mill), /^In the mill, move the heavy sacks of grain\.$/);

    // The crystals - here, or how to get there
    assert.match(hint(playedTo(stepOf('ring', {'thing': 'bell'}))), /^The crystals here hum/);
    assert.match(hint(playedTo(stepOf('go', {'direction': 'north'}, stepOf('take', {'thing': 'paddle'})))),
        /^In the cavern west of the tunnel and then north, crystals hum/);

    // The river - here, or how to get there
    assert.match(hint(playedTo(stepOf('cross'))), /^Say cross the river\.$/);
    assert.match(hint(playedTo(stepOf('goTo', {'place': 'tunnel'}))), /^The underground river is east of the tunnel/);

    // The riddle, before the crystals - the riddle first, here
    const early = playedTo(stepOf('light', {'thing': 'lantern'}) + 1);
    play(early, [['go', {'direction': 'east'}], ['go', {'direction': 'north'}], ['go', {'direction': 'north'}],
        ['move', {'thing': 'sacks'}], ['open', {'thing': 'trapdoor'}], ['go', {'direction': 'down'}], ['take', {'thing': 'paddle'}],
        ['go', {'direction': 'north'}], ['go', {'direction': 'east'}], ['cross']]);
    assert.equal(early.room, 'farbank');
    assert.match(hint(early), /^The stone face wants her name/);

    // The gate - here, or where it is
    assert.match(hint(playedTo(stepOf('use', {'thing': 'gear'}))), /^The clockwork gate is missing one of its gears\.$/);
    assert.match(hint(playedTo(stepOf('take', {'thing': 'hourglass'}))), /^The clockwork gate, east of the library, is missing/);

    // The paddle and the flute, passed by - where they are
    const passed = (thing, index) => {
        const game = new Game();
        game.start();
        play(game, WALKTHROUGH.slice(0, index).filter(([id, values = {}]) => !(id === 'take' && values.thing === thing)));
        return game;
    };
    assert.match(hint(passed('paddle', stepOf('goTo', {'place': 'tunnel'}))), /^There is a paddle in the root cellar\./);
    assert.match(hint(passed('flute', stepOf('turn', {'thing': 'crank'}) + 1)), /There is a flute on the chapel altar\.$/);

    // The salamander - awake without the flute, awake with it, and asleep
    const awake = passed('flute', stepOf('playMusic'));
    assert.equal(awake.room, 'forge');
    assert.match(hint(awake), /There is a flute on the chapel altar\.$/);
    assert.match(hint(playedTo(stepOf('playMusic'))), /loves music more than fire\.$/);
    assert.match(hint(playedTo(stepOf('playMusic') + 1)), /^With the salamander asleep, take the Heartfire/);

    // Across the river, without the paddle - where it was left
    const library = playedTo(stepOf('take', {'thing': 'hourglass'}));
    library.act('drop', {'thing': 'paddle'});
    assert.match(hint(library), /^You left the wooden paddle in the sunken library\. You will need it to row home\.$/);
});


test('touching, looking behind (moving), and putting things down', () => {
    const game = new Game();
    assert.match(said(game.act('touch', {'thing': 'martha'})), /^Martha squeezes your hand/);
    assert.match(said(game.act('touch', {'thing': 'hearth'})), /^The stones are cold as ice\.$/);
    assert.match(said(game.act('touch', {'thing': 'stars'})), /^You touch it\. Nothing happens\.$/);
    assert.match(said(game.act('move', {'thing': 'hearth'})), /^You find nothing there, and it won't budge\.$/);

    // The mill - the sacks looked behind, the trapdoor lifted
    const mill = playedTo(stepOf('move', {'thing': 'sacks'}));
    assert.match(said(mill.act('move', {'thing': 'sacks'})), /^You heave the sacks aside/);
    assert.match(said(mill.act('look')), /uncovering a trapdoor in the floor/);
    assert.match(said(mill.act('move', {'thing': 'trapdoor'})), /^The trapdoor groans open/);
    assert.match(said(mill.act('look')), /an open trapdoor leads down into the dark/);
    assert.match(said(mill.act('touch', {'thing': 'millstone'})), /^You snatch your fingers back/);
    mill.act('go', {'direction': 'south'});
    assert.match(said(mill.act('go', {'direction': 'north'})), /^You are inside the mill, beside the rumbling millstone\. The open trap/);
    assert.match(said(mill.act('put', {'thing': 'flute'})), /^You set down the wooden flute\.$/);
    const belfry = playedTo(stepOf('take', {'thing': 'bell'}));
    assert.match(said(belfry.act('move', {'thing': 'rope'})), /^It crumbles to dust/);

    // Below - the handprints, the crystals, and the shelves
    const tunnel = playedTo(stepOf('go', {'direction': 'west'}, stepOf('take', {'thing': 'paddle'})));
    assert.match(said(tunnel.act('touch', {'thing': 'handprints'})), /^You press your hand against one of the old prints/);
    const crystals = playedTo(stepOf('ring', {'thing': 'bell'}));
    assert.match(said(crystals.act('touch', {'thing': 'crystals'})), /hums very faintly under your fingers/);
    assert.match(said(crystals.act('touch', {'thing': 'wall'})), /hums very faintly under your fingers/);
    assert.match(said(crystals.act('playMusic')), /^The crystals shiver at the soft, breathy notes/);
    assert.match(said(crystals.act('put', {'thing': 'bell'})), /^You set down the silver bell\.$/);
    const cellar = playedTo(stepOf('take', {'thing': 'paddle'}));
    assert.match(said(cellar.act('examine', {'thing': 'shelves'})), /^Rough wooden shelves/);
    assert.match(said(cellar.act('look')), /smells of earth and roots/);

    // The gear - only the gate's socket
    const library = playedTo(stepOf('take', {'thing': 'hourglass'}) + 1);
    assert.match(said(library.act('turn', {'thing': 'hourglass'})), /as if it were waiting for something\.$/);
    assert.match(said(library.act('use', {'thing': 'gear'})), /^You turn the gear over in your fingers\. There is nothing here it would/);
    library.act('go', {'direction': 'east'});
    assert.match(said(library.act('use', {'thing': 'gear'})), /^You fit the brass gear into the empty socket/);

    // The forge - the salamander, the Heartfire, and the pillar
    const forge = playedTo(stepOf('playMusic'));
    assert.match(said(forge.act('touch', {'thing': 'salamander'})), /^You reach toward it\. The heat stops your hand/);
    assert.match(said(forge.act('ring', {'thing': 'bell'})), /^The silver bell sings out\. The salamander's ear twitches/);
    forge.act('playMusic');
    assert.match(said(forge.act('touch', {'thing': 'salamander'})), /^Its scales are as hot as a stove/);
    assert.match(said(forge.act('touch', {'thing': 'fire'})), /heat stings your fingertips/);
    assert.match(said(forge.act('touch', {'thing': 'pillar'})), /^The black stone is warm/);
    assert.match(said(forge.act('use', {'thing': 'lantern'})), /^You open your lantern and hold it near the pillar/);

    // The square - the Heartfire put in the hearth ("put the fire in the hearth" - use the fire, here the hearth)
    const hearth = playedTo(stepOf('light', {'thing': 'hearth'}));
    assert.match(said(hearth.act('use', {'thing': 'fire'})), /^You open your lantern beside the great hearth/);
});


test('the things the story names - each answers to its name', () => {
    // The cottage's odds and ends - wicks, tools, oil, and cloth, in the chest and on the workbench
    const cottage = new Game();
    cottage.act('go', {'direction': 'west'});
    for (const thing of ['wicks', 'tools', 'oil', 'cloth']) {
        assert.match(said(cottage.act('take', {thing})), /^Your lantern is full of oil, .* your lantern and your tinderbox\.$/);
    }
    assert.match(said(cottage.act('examine', {'thing': 'oil'})), /^Spare wicks, a jug of lamp oil/);
    cottage.act('go', {'direction': 'east'});
    assert.match(said(cottage.act('take', {'thing': 'oil'})), /^You don't see any lamp oil here\.$/);

    // The crystal wall's shards - only once it shatters
    const crystals = playedTo(stepOf('ring', {'thing': 'bell'}));
    assert.match(said(crystals.act('take', {'thing': 'wall'})), /^You can't take that\.$/);
    assert.match(said(crystals.act('take', {'thing': 'shards'})), /^You don't see any shards here\.$/);
    crystals.act('ring', {'thing': 'bell'});
    assert.match(said(crystals.act('take', {'thing': 'shards'})), /^The shards are as sharp as knives/);
    assert.match(said(crystals.act('examine', {'thing': 'shards'})), /crystal/i);
});


test('Martha - what she makes of what she is given', () => {
    const game = playedTo(stepOf('light', {'thing': 'hearth'}));
    assert.match(said(game.act('give', {'thing': 'sapphire'})), /^Treasure from under the hill!/);
    assert.match(said(game.act('give', {'thing': 'flute'})), /^Keep it, child/);
    assert.match(said(game.act('give', {'thing': 'lantern'})), /^Not to me, child\. To the hearth!$/);
    const chest = playedTo(stepOf('take', {'thing': 'tinderbox'}));
    assert.match(said(chest.act('examine', {'thing': 'chest'})), /^The chest is open\. Among the spare wicks and folded cloth is your/);
    chest.act('take', {'thing': 'tinderbox'});
    assert.match(said(chest.act('examine', {'thing': 'chest'})), /^The chest is open\. It holds spare wicks and folded cloth\.$/);
});


test('a saved game - its state, restored', () => {
    const game = playedTo(5);
    const saved = new Game(JSON.parse(JSON.stringify(game.state)));
    assert.deepEqual(saved.view(), game.view());
    assert.match(said(saved.start()), /^Welcome back to Wickhollow\. /);
    assert.equal(new Game({'room': 'nowhere'}).room, 'square');
    const won = playedTo(WALKTHROUGH.length);
    assert.match(said(new Game(won.state).start()), /^Welcome back to Wickhollow\. The square of Wickhollow glows gold and warm\./);
    assert.equal(new Game(null).view().moves, 0);
});


test('every verb, on every thing, everywhere - something is said', () => {
    const verbs = ['examine', 'take', 'drop', 'open', 'close', 'light', 'extinguish', 'read', 'ring', 'playMusic', 'move', 'turn', 'use',
        'put', 'touch', 'give', 'attack', 'talk', 'eat', 'drink', 'climb'];
    const others = ['look', 'listen', 'cross', 'swim', 'inventory', 'takeAll', 'back', 'answer'];
    for (const raw of [new Game(), playedTo(stepOf('go', {'direction': 'east'}))]) {
        for (const room of Object.keys(ROOMS)) {
            const state = JSON.stringify({...raw.state, room, 'visited': Object.keys(ROOMS)});
            for (const verb of verbs) {
                for (const thing of ['lantern', 'tinderbox', 'chest', 'hearth']) {
                    assert.ok(new Game(JSON.parse(state)).act(verb, {thing}).lines.length > 0, `${verb} ${thing} in ${room}`);
                }
            }
        }
    }
    for (const index of [0, 12, stepOf('ring', {'thing': 'bell'}), stepOf('cross'), stepOf('answer') + 1, stepOf('playMusic'),
        WALKTHROUGH.length - 2]) {
        const base = playedTo(index);
        base.put('lantern', 'inventory');
        base.flags.lanternLit = true;
        for (const room of Object.keys(ROOMS)) {
            const state = JSON.stringify({...base.state, room, 'visited': Object.keys(ROOMS)});
            for (const verb of verbs) {
                for (const thing of Object.keys(NOUNS)) {
                    const game = new Game(JSON.parse(state));
                    assert.ok(game.act(verb, {thing}).lines.length > 0, `${verb} ${thing} in ${room}`);
                    assert.ok(game.act(verb, {thing}).lines.length > 0, `${verb} ${thing} in ${room}, again`);
                }
            }
            for (const id of others) {
                assert.ok(new Game(JSON.parse(state)).act(id).lines.length > 0, `${id} in ${room}`);
            }
            for (const direction of ['north', 'south', 'east', 'west', 'up', 'down', 'in', 'out']) {
                assert.ok(new Game(JSON.parse(state)).act('go', {direction}).lines.length > 0, `go ${direction} in ${room}`);
            }
        }
    }
});
