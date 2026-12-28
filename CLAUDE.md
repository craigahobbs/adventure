# CLAUDE.md

Notes for coding agents working in this repository.

## javascript-build

This is a [javascript-build](https://github.com/craigahobbs/javascript-build#readme) project. Read the javascript-build
skill before running tests, lint, or coverage, changing the Makefile, adding or upgrading a dependency, optimizing or
simplifying code, or preparing a release:
[`../javascript-build/SKILL.md`](../javascript-build/SKILL.md) if that file exists, otherwise
[https://raw.githubusercontent.com/craigahobbs/javascript-build/main/SKILL.md](https://raw.githubusercontent.com/craigahobbs/javascript-build/main/SKILL.md).

Local Makefile overrides:

- `GHPAGES_SRC` - `build/app/`
- `ICONS_RENDERS` - the favicon's PNG fallback and the home screen icon, from `static/icon.svg`
- `USE_JSDOM` - jsdom is a development dependency (the page's and the art's tests)
- `LINT_ARGS`, `COVER_ARGS`, `JSDOC_ARGS` - not the generated `lib/commands.js`
- `commit` also depends on `app`; `test`, `cover`, and `doc` depend on `lib/commands.js`

Project-specific targets:

- `make commands` - compile `commands.json` to `lib/commands.js` (generated, not in git)
- `make app` - the site, `build/app/`: `index.html`, `lib/`, `static/`, and PicoHear, PicoVox, and voice-commands in
  `node_modules/<package>/` (where the page's import map has them)
- `make run` - serve the repository (for the user, not for a coding agent - it starts a server that never returns)
- `make validate` - the voice commands with the spoken development cases (`test/voice-dev.json`, 8 macOS voices,
  about 8 minutes), with voice-commands' validator, from its checkout beside this one (`../voice-commands` - the npm
  package doesn't have it). Don't change a case to make it pass.
- `test/voice-heldout.json` - held-out cases, written from the choice model alone (each command's description and
  examples): don't read it when writing patterns. Measure with `node ../voice-commands/tools/validate.js
  test/voice-heldout.json --voices=all --commands=<old commands.json> --commands=commands.json` (28 voices), and say so
  if a change was tuned on it.

## Responsible Maintenance

This project follows [Responsible Maintenance](https://craigahobbs.github.io/responsible-maintenance/): 100% unit test
coverage, minimal total dependencies, pedantic static analysis, and no unused code. The javascript-build skill says how
each is carried out here. After a meaningful code change, run its profile-guided optimization loop and then its
simplification loop.

`make commit` is the gate: the tests, lint, documentation, and coverage. Run single tests with
`node --test test/testGame.js`.

The runtime dependencies - PicoHear, PicoVox, and voice-commands - are the maintainer's own, by the maintainer's choice.

## Code

- `lib/world.js` - the story: rooms, things (each verb's handler), scores, hints, and help. The story is original - keep
  it so (no names, places, or puzzles from existing games).
- `lib/game.js` - the engine: `act(id, values)` takes a voice command's ID and slot values and returns a turn
  (`{lines, events}`); events drive the page's effects. `view()` is what the page draws.
- `lib/art.js` - SVG scenes (1600 x 900) for each room and its states, and item pictures; deterministic (seeded)
- `lib/narrator.js` - PicoVox synthesis scheduled in Web Audio, a block at a time, with each sentence's start time (the
  highlight)
- `lib/sounds.js` - the sound effects, synthesized
- `lib/app.js` - the page (`main(window)`), with the voice, narrator, and sound injectable for tests
- `commands.json` - the voice commands. Its `thing`, `place`, and `direction` lists must match the world's nouns,
  places, and exits (`test/testCommands.js`). A phrase change can change recognition: run `make validate` after one.
- `test/` - `node --test` unit tests; jsdom and fakes (`test/fakeAudio.js`) stand in for the browser
- PicoHear and voice-commands are their own repositories - don't change them from here
