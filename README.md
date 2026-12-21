# The Heartfire of Wickhollow

[![Responsible Maintenance](https://craigahobbs.github.io/responsible-maintenance/badge.svg)](https://craigahobbs.github.io/responsible-maintenance/)

A text adventure you play with your voice. Every flame in the little town of Wickhollow went out at once in the night,
and a killing frost is creeping down from the hills. You are the town's lamplighter. Bring the Heartfire home from deep
beneath the hill before the town freezes.

The game reads everything aloud, each sentence highlighted as it's read. There is no keyboard: you speak every command,
such as "look around", "go north", "take the lantern", or "ring the bell". Say "help" at any time to hear what you can
say, or "hint" if you're stuck. Each room has its own artwork, and things happen in it: gates grind open, crystals
shatter, the lantern's light pushes back the dark, and the things you take fly into your pack.

Everything runs in the page, in plain JavaScript, and no audio leaves the computer:

- [voice-commands](https://github.com/craigahobbs/voice-commands) listens for the game's commands
  (`commands.json`), with [PicoHear](https://github.com/craigahobbs/picohear), a small speech recognizer that favors
  the game's phrases
- [PicoVox](https://github.com/craigahobbs/picovox) reads the story aloud, in three voices: the narrator, old Martha,
  and the stone face
- The artwork is SVG drawn by code (`lib/art.js`), and the sound effects are Web Audio oscillators and noise
  (`lib/sounds.js`). There are no image or audio files.


## Play

Browsers let a page use the microphone and play sound only after a tap or click, so the game starts with one tap. After
that, you only speak. The microphone needs `localhost` or HTTPS.

| Say | To |
| --- | --- |
| "go north", "go up", "go back", "go to the mill", "where can I go" | Move (to a place you've been, or can see the way to) |
| "look around", "examine the chest", "look behind the sacks", "read the book" | Look |
| "take the lantern", "take everything", "drop the bell", "what am I carrying" | Carry things |
| "open", "light", "ring", "play", "turn", "touch", "put the gear in the socket", "talk to Martha" | Act on things |
| "what can I do", "I'm stuck" (again for the answer), "score" | Get help ("help" and "hint" work too, but are often misheard) |
| "stop", "repeat that", "faster", "slower" | Control the reading |
| "new game", "try again", "quit" | Control the game (quitting goes back to the start screen - tap to continue) |

The game saves itself in the browser as you play.


## Development

This is a [javascript-build](https://github.com/craigahobbs/javascript-build#readme) project. Before committing, run:

```sh
make commit
```

It runs the unit tests, the linter, the coverage check (100%, branches included), and the documentation, and builds
the static site in `build/app/`. To play it locally:

```sh
make run
```

and open http://localhost:8000/.

The game:

- `lib/world.js` - the story: rooms, things, puzzles, and what's said
- `lib/game.js` - the game engine
- `lib/art.js` - each room's scene, and the pictures of things
- `lib/narrator.js` - reading aloud with PicoVox, and when each sentence starts
- `lib/sounds.js` - the sound effects
- `lib/app.js` - the page: the scene, the story, and the voice commands
- `commands.json` - the voice commands, compiled to `lib/commands.js` (`make commands`)
- `test/voice-dev.json` - spoken test cases for the voice commands (`make validate` - macOS, about 8 minutes)
- `test/voice-heldout.json` - held-out spoken cases, written from the commands' descriptions alone - for measuring, not
  for writing patterns (`node ../voice-commands/tools/validate.js test/voice-heldout.json --voices=all
  --commands=commands.json` - 28 voices)

To publish the game to GitHub Pages, `make gh-pages` copies `build/app/` to the `gh-pages` branch's checkout beside this
one (`../adventure.gh-pages`).
