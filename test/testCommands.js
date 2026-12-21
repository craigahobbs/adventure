// Licensed under the MIT License
// https://github.com/craigahobbs/adventure/blob/main/LICENSE

// Tests of the voice commands (commands.json) - they match the game: its things, places, directions, contexts, and
// commands
// usage: node --test test/testCommands.js
import {NOUNS, ROOMS} from '../lib/world.js';
import {Game} from '../lib/game.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';


const COMMANDS = JSON.parse(readFileSync(new URL('../commands.json', import.meta.url), 'utf8'));


// The page's own commands (lib/app.js's actions) - "help" is the game's too
const PAGE_COMMANDS = ['help', 'stop', 'repeat', 'faster', 'slower', 'newGame', 'stopListening', 'hello', 'thanks'];


// A command's IDs - it and its children
const ids = (command) => [command.id, ...(command.commands ?? []).flatMap(ids)];


test('the things, places, and directions - each the game\'s', () => {
    assert.deepEqual(Object.keys(COMMANDS.lists.thing).sort(), Object.keys(NOUNS).sort());
    assert.deepEqual(Object.keys(COMMANDS.lists.place).sort(), [...new Set(Object.values(ROOMS).flatMap((room) => room.places))].sort());
    assert.deepEqual(Object.keys(COMMANDS.lists.direction).sort(),
        [...new Set(Object.values(ROOMS).flatMap((room) => Object.keys(room.exits)))].sort());
});


test('the commands - the page\'s at the top, and the game\'s in its contexts', () => {
    const top = COMMANDS.commands.filter((command) => command.commands === undefined).map((command) => command.id);
    assert.deepEqual(top, PAGE_COMMANDS);
    const contexts = COMMANDS.commands.filter((command) => command.commands !== undefined);
    const all = COMMANDS.commands.flatMap(ids);
    assert.equal(new Set(all).size, all.length, 'unique IDs');

    // Each context is the game's, and each of its commands, the game's
    const pages = contexts.flatMap((context) => [context, ...context.commands.filter((child) => child.commands !== undefined)]);
    assert.deepEqual(pages.map((page) => page.id), ['play', 'door', 'ended']);
    const game = new Game();
    for (const page of pages) {
        for (const command of page.commands.filter((child) => child.commands === undefined)) {
            assert.doesNotThrow(() => game.act(command.id, {'thing': 'it', 'place': 'square', 'direction': 'north'}), command.id);
        }
    }
    assert.doesNotThrow(() => game.act('help', {}));
});


test('the questions - yes or no', () => {
    assert.deepEqual(COMMANDS.questions.map((question) => [question.id, question.answers.map((answer) => answer.id)]),
        [['yesNo', ['yes', 'no']]]);
});
