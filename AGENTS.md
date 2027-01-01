# AGENTS.md

Guidance for anyone, human or AI, who changes code in this repository.

## What this is

An RPG Maker MV plugin that replaces PixiJS 4 by PixiJS 8 at run time. `src/DvLyon_PixiJS8.js` is the source. `DvLyon_PixiJS8.js` in the root folder is built from it and is the file that users install. Never edit the built file.

## Rules

- **Never commit RPG Maker files or copy engine code into the plugin.** The engine is proprietary and this repository is public. Call the original method and adapt around it. When a method must be replaced, write new code.
- Target RPG Maker MV 1.6 on NW.js 0.29 (Chromium 65). Newer syntax such as `?.`, `??` and class fields does not parse there, and newer built-ins need a polyfill in the `Polyfills` section.
- The plugin must work as the first plugin in the list, with the stock engine files unchanged.
- After a change in `src/`, run `npm run build` and commit the built file too.

## Coding style

Follow the [AGENTS.md of dvlyon/RMMV](https://github.com/dvlyon/RMMV/blob/main/AGENTS.md): tabs, no semicolons, single quotes, `const` and `let`, `function` expressions instead of arrow functions, and aliases named `_Class_method`. Native classes are only used to extend PixiJS 8 classes.

## Checking a change

1. Run `npm run build` and `npm run check`.
2. Copy `DvLyon_PixiJS8.js` into a stock RPG Maker MV 1.6 project and put it first in the Plugin Manager.
3. Playtest the title, a map with animated tiles, messages, pictures, weather, screen tint and zoom, the menu, saving and loading, and a battle.
4. Compare with the plugin turned off.

## Pull requests

- `main` is the main branch. Every change reaches it through a pull request.
- Open one pull request for each testable step, and say how to test it.
- Codex reviews each pull request. Fix every finding, then ask for a new review.
- Merge only when the review has finished with no findings.

## Review guidelines

- Missing semicolons, `function` expressions and prototype classes are deliberate. Don't report them.
- Review `src/`, not the library code inside the built file.
- Look for engine code that was copied, for syntax that Chromium 65 cannot parse, and for objects that stay in memory after a scene ends.
