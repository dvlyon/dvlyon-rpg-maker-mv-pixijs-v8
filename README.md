# DvLyon PixiJS 8 for RPG Maker MV

A plugin that runs RPG Maker MV on [PixiJS 8](https://pixijs.com) instead of the PixiJS 4 that ships with it. You don't need to replace any engine files: the plugin swaps the library and adapts the engine's classes when the game starts.

It includes PixiJS 8.24.0 and @pixi/tilemap 5.0.2.

## Install

1. Download [`DvLyon_PixiJS8.js`](DvLyon_PixiJS8.js) into your project's `js/plugins/` folder. Keep the file name.
2. In RPG Maker MV, open the Plugin Manager, add the plugin and turn it on.
3. Move it **above every other plugin**.

To go back to PixiJS 4, turn the plugin off.

To check that it works, press F8 in a playtest and type `PIXI.VERSION` in the console. It should say `8.24.0`.

## Requirements

- RPG Maker MV 1.6 with its stock engine files (`js/rpg_*.js` and `js/libs/`).
- WebGL. There is no canvas mode.

## Compatibility with other plugins

- Plugins that only use the engine's classes (`Sprite`, `Bitmap`, `Window_Base` and so on) should work as they are.
- Plugins that use PixiJS directly may need an update, because PixiJS 8 changed much of its API. Numeric blend modes, `PIXI.BaseTexture`, `texture.baseTexture`, `PIXI.filters` and `PIXI.extras.TilingSprite` keep working in the ways the engine uses them.
- Custom PixiJS 4 filters and shaders don't work.
- PixiJS 8 remembers every object it has drawn. The plugin frees them when a scene ends. A plugin that removes its own display objects during a scene should call `destroy()` on them.

## Known differences

- When the screen is zoomed, a few pixels around characters can differ from PixiJS 4.

## Build

The plugin's own code is in `src/DvLyon_PixiJS8.js`. The build puts the libraries inside it and writes the file in the root folder, so edit the one in `src/`.

```
npm install
npm run build
npm run check
```

## License

[Mozilla Public License 2.0](LICENSE). You can use the plugin in any game, commercial ones included. If you share a changed version of the plugin's own files, share their source under the same license.

The included libraries keep their own licenses. See [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

This project is not affiliated with the makers of RPG Maker or PixiJS. It contains no RPG Maker engine code.
