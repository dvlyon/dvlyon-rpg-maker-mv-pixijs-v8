"use strict";

//=============================================================================
// DvLyon Games PixiJS 8
// DvLyon_PixiJS8.js
//=============================================================================

var Imported = Imported || {};
Imported.DvLyon_PixiJS8 = true;

var DvLyon = DvLyon || {};
DvLyon.PixiJS8 = DvLyon.PixiJS8 || {};
DvLyon.PixiJS8.version = 1;

//=============================================================================
/*:
 * @plugindesc Runs RPG Maker MV on PixiJS 8 instead of PixiJS 4. Keep it at the top of the plugin list.
 * @author DvLyon Games
 *
 * @help
 * ============================================================================
 * Description
 * ============================================================================
 *
 * Replaces the PixiJS 4 that ships with RPG Maker MV 1.6 by PixiJS 8 when the
 * game starts. The engine's own files are not changed. PixiJS 8 and its
 * tilemap add-on are included in this file.
 *
 * ============================================================================
 * How to use
 * ============================================================================
 *
 * 1. Copy this file to the js/plugins folder of your project.
 * 2. Turn it on in the Plugin Manager, ABOVE every other plugin.
 *
 * ============================================================================
 * Compatibility
 * ============================================================================
 *
 * - Needs the stock RPG Maker MV 1.6 engine files.
 * - The game always draws with WebGL. There is no canvas mode.
 * - Plugins that only use the engine's classes should work as they are.
 *   Plugins that use PixiJS directly may need an update for PixiJS 8.
 * - Display objects that a plugin removes while a scene is still running
 *   should be freed with destroy(), or PixiJS 8 keeps them in memory.
 *
 * ============================================================================
 * License
 * ============================================================================
 *
 * This plugin is released under the Mozilla Public License 2.0:
 * https://mozilla.org/MPL/2.0/
 *
 * The included libraries keep their own licenses: PixiJS and @pixi/tilemap
 * (MIT), and tiny-lru inside PixiJS (BSD 3-Clause).
 */
//=============================================================================

//=============================================================================
// Plugin Start
//=============================================================================

(function() {
	if (String(PIXI.VERSION).split('.')[0] !== '4') {
		console.error('DvLyon_PixiJS8 needs the PixiJS 4 that comes with RPG Maker MV, but found ' + PIXI.VERSION + '.')
		return
	}

	//=============================================================================
	// Polyfills
	//
	// RPG Maker MV 1.6 runs on NW.js 0.29 (Chromium 65). These are the built-ins
	// that PixiJS 8 needs and that runtime lacks. Newer runtimes skip them.
	//=============================================================================

	const polyfill = function(object, name, value) {
		if (!(name in object)) {
			Object.defineProperty(object, name, { value: value, writable: true, configurable: true })
		}
	}

	polyfill(window, 'globalThis', window)

	polyfill(window, 'queueMicrotask', function(callback) {
		Promise.resolve().then(callback).catch(function(e) {
			setTimeout(function() { throw e }, 0)
		})
	})

	polyfill(Array.prototype, 'at', function(index) {
		const i = Math.trunc(index) || 0
		return this[i < 0 ? this.length + i : i]
	})

	polyfill(Array.prototype, 'flat', function(depth) {
		const levels = depth === undefined ? 1 : depth
		return this.reduce(function(result, item) {
			return result.concat(Array.isArray(item) && levels > 0 ? item.flat(levels - 1) : [item])
		}, [])
	})

	polyfill(Array.prototype, 'flatMap', function(callback, thisArg) {
		return this.map(callback, thisArg).flat()
	})

	polyfill(Object, 'fromEntries', function(entries) {
		const result = {}
		Array.from(entries).forEach(function(entry) {
			result[entry[0]] = entry[1]
		})
		return result
	})

	polyfill(String.prototype, 'matchAll', function(regexp) {
		const copy = new RegExp(regexp.source, regexp.flags)
		const matches = []
		let match = copy.exec(this)
		while (match !== null) {
			matches.push(match)
			if (match[0] === '') {
				copy.lastIndex++
			}
			match = copy.exec(this)
		}
		return matches[Symbol.iterator]()
	})

	//=============================================================================
	// Libraries
	//=============================================================================

	//@@LIBRARIES@@

	//=============================================================================
	// PixiJS
	//
	// Lets the engine's prototype classes sit on top of the native classes of
	// PixiJS 8, and brings back the PixiJS 4 names that the engine uses.
	//=============================================================================

	/* Constructors */

	// The engine calls PIXI constructors on objects that already exist, as in
	// PIXI.Sprite.call(this). Native classes refuse that. Container and Shader (the
	// root of Filter) both extend EventEmitter, and super() looks the parent up at
	// run time, so a parent that returns the existing object makes it work.
	const EventEmitter = PIXI.EventEmitter

	const ExistingObjectBase = function() {
		const target = new.target && new.target._dvlyonTarget
		if (target) {
			EventEmitter.call(target)
			return target
		}
		return Reflect.construct(EventEmitter, [], new.target || ExistingObjectBase)
	}

	ExistingObjectBase.prototype = EventEmitter.prototype
	Object.setPrototypeOf(ExistingObjectBase, EventEmitter)
	Object.setPrototypeOf(PIXI.Container, ExistingObjectBase)
	Object.setPrototypeOf(PIXI.Shader, ExistingObjectBase)

	const makeCallable = function(pixiClass) {
		return new Proxy(pixiClass, {
			apply: function(target, thisArg, args) {
				const marker = function() {}
				marker.prototype = target.prototype
				marker._dvlyonTarget = thisArg
				Reflect.construct(target, args, marker)
			},
		})
	}

	const makeDataCallable = function(pixiClass) {
		return new Proxy(pixiClass, {
			apply: function(target, thisArg, args) {
				Object.assign(thisArg, Reflect.construct(target, args))
			},
		})
	}

	Object.keys(PIXI).forEach(function(name) {
		const value = PIXI[name]
		if (typeof value !== 'function' || !value.prototype) return
		if (value === PIXI.Container || value.prototype instanceof PIXI.Container || value.prototype instanceof PIXI.Shader) {
			PIXI[name] = makeCallable(value)
		}
	})
	PIXI.Point = makeDataCallable(PIXI.Point)
	PIXI.Rectangle = makeDataCallable(PIXI.Rectangle)

	/* Container */

	// PixiJS 4 called updateTransform on every visible object before it drew, and
	// the engine does per-frame work there. PixiJS 8 uses the name for a setter that
	// takes options. Without options, walk the children like PixiJS 4 did.
	const _Container_updateTransform = PIXI.Container.prototype.updateTransform
	PIXI.Container.prototype.updateTransform = function(options) {
		if (options) {
			return _Container_updateTransform.call(this, options)
		}
		for (let i = 0; i < this.children.length; i++) {
			if (this.children[i].visible) {
				this.children[i].updateTransform()
			}
		}
		return this
	}

	// The engine and its data files use blend mode numbers, PixiJS 8 uses names.
	const blendModeNames = [
		'normal', 'add', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn',
		'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity',
	]
	const _Container_blendMode = Object.getOwnPropertyDescriptor(PIXI.Container.prototype, 'blendMode')

	const setBlendMode = function(object, value) {
		const name = typeof value === 'number' ? blendModeNames[value] || 'normal' : value
		_Container_blendMode.set.call(object, name)
	}

	Object.defineProperty(PIXI.Container.prototype, 'blendMode', {
		get: _Container_blendMode.get,
		set: function(value) {
			setBlendMode(this, value)
		},
		configurable: true,
	})

	/* Constants */

	PIXI.BLEND_MODES = {}
	blendModeNames.forEach(function(name, index) {
		PIXI.BLEND_MODES[name.toUpperCase().replace('-', '_')] = index
	})
	PIXI.SCALE_MODES = { LINEAR: 'linear', NEAREST: 'nearest' }
	PIXI.RENDERER_TYPE = { UNKNOWN: 0, WEBGL: PIXI.RendererType.WEBGL, CANVAS: PIXI.RendererType.CANVAS }

	/* Texture */

	const PixiTexture = PIXI.Texture
	const emptySource = PixiTexture.EMPTY.source

	// A texture that behaves like the ones the engine was written for: its frame
	// and baseTexture can be assigned, and it starts out without an image.
	class EngineTexture extends PixiTexture {
		constructor() {
			super({ source: emptySource, frame: new PIXI.Rectangle(), dynamic: true })
			this._detachSource()
		}

		get frame() {
			return this._engineFrame
		}

		// Copy the values, because the engine passes rectangles that it shares.
		set frame(value) {
			if (!this._engineFrame) {
				this._engineFrame = value
				return
			}
			this._engineFrame.copyFrom(value)
			if (value.width <= 0 || value.height <= 0) {
				this._setSource(emptySource)
			}
			this.update()
		}

		// Without an image, hand out a stand-in. The engine writes a size to it, and
		// the real empty source is shared by everything.
		get baseTexture() {
			if (this.source !== emptySource) {
				return this.source
			}
			if (!this._standIn) {
				this._standIn = { width: 0, height: 0, scaleMode: 'nearest' }
			}
			return this._standIn
		}

		set baseTexture(value) {
			if (value !== this._standIn) {
				this._setSource(value)
			}
		}

		_setSource(source) {
			if (this.source !== source) {
				this.source = source
				this._detachSource()
			}
		}

		// A source keeps a listener for each texture that uses it. Cached bitmaps
		// outlive their sprites, so the listener would keep every sprite in memory.
		_detachSource() {
			this.source.off('resize', this.update, this)
		}
	}

	const createSource = function(resource) {
		return new PIXI.ImageSource({
			resource: resource,
			width: Math.max(resource.width || 0, 1),
			height: Math.max(resource.height || 0, 1),
			scaleMode: 'nearest',
		})
	}

	const noBaseTexture = {}

	PIXI.BaseTexture = function(resource) {
		return resource ? createSource(resource) : noBaseTexture
	}

	// new PIXI.Texture(baseTexture) is the PixiJS 4 form, PixiJS 8 takes options.
	PIXI.Texture = new Proxy(PixiTexture, {
		construct: function(target, args, newTarget) {
			if (args[0] !== noBaseTexture && !(args[0] instanceof PIXI.TextureSource)) {
				return Reflect.construct(target, args, newTarget)
			}
			const texture = new EngineTexture()
			if (args[0] !== noBaseTexture) {
				texture.baseTexture = args[0]
				texture.frame = args[1] || new PIXI.Rectangle(0, 0, args[0].width, args[0].height)
			}
			return texture
		},
	})

	/* Filters and extras */

	// Changes nothing, but makes its target draw to a texture of its own first.
	const VoidFilter = function() {
		PIXI.AlphaFilter.call(this, { alpha: 1 })
	}

	VoidFilter.prototype = Object.create(PIXI.AlphaFilter.prototype)
	VoidFilter.prototype.constructor = VoidFilter

	PIXI.filters = {
		AlphaFilter: PIXI.AlphaFilter,
		BlurFilter: PIXI.BlurFilter,
		ColorMatrixFilter: PIXI.ColorMatrixFilter,
		VoidFilter: VoidFilter,
	}

	PIXI.extras = {
		TilingSprite: PIXI.TilingSprite,
		PictureTilingSprite: PIXI.TilingSprite,
	}

	/* Tilemap */

	// The texture slots the engine uses for a tileset. Shadows come after them.
	const TILESET_SLOTS = 9

	let shadowTexture = null

	const getShadowTexture = function() {
		if (!shadowTexture) {
			const bitmap = new Bitmap(1, 1)
			bitmap.fillAll('rgba(0,0,0,0.5)')
			shadowTexture = new PixiTexture({ source: bitmap.baseTexture })
		}
		return shadowTexture
	}

	PIXI.tilemap.ZLayer = class extends PIXI.Container {
		constructor(tilemap, zIndex) {
			super()
			this.tilemap = tilemap
			this.z = zIndex
		}

		clear() {
			this.children.forEach(function(layer) {
				layer.clear()
			})
		}
	}

	PIXI.tilemap.CompositeRectTileLayer = class extends PIXI.tilemap.CompositeTilemap {
		constructor(zIndex, textures) {
			super()
			this.z = zIndex
			this._shadowSlot = TILESET_SLOTS
			this.setBitmaps = function(list) {
				this._setTextures(list)
			}
			this.setBitmaps(textures || [])
			this._wrapAddRect(this.children[0])
		}

		_setTextures(textures) {
			const slots = textures.slice()
			while (slots.length < TILESET_SLOTS) {
				slots.push(PixiTexture.EMPTY)
			}
			this._shadowSlot = slots.length
			slots.push(getShadowTexture())
			this.tileset(slots)
		}

		// The engine draws a shadow as texture number -1.
		_wrapAddRect(tilemap) {
			const layer = this
			const addRect = tilemap.addRect
			tilemap.addRect = function(textureId) {
				const args = Array.from(arguments)
				if (textureId < 0) {
					args[0] = layer._shadowSlot
				}
				return addRect.apply(this, args)
			}
		}

		// The library marks itself as changed without telling the renderer.
		notifyRepaint() {
			this.children.forEach(function(tilemap) {
				tilemap.didViewUpdate = false
				tilemap.onViewUpdate()
			})
		}
	}

	//=============================================================================
	// Engine Classes
	//=============================================================================

	// The engine built its classes on PixiJS 4 before this plugin loaded.
	const rebase = function(engineClass, pixiClass) {
		Object.setPrototypeOf(engineClass.prototype, pixiClass.prototype)
	}

	rebase(Point, PIXI.Point)
	rebase(Rectangle, PIXI.Rectangle)
	rebase(Sprite, PIXI.Sprite)
	rebase(Tilemap, PIXI.Container)
	rebase(TilingSprite, PIXI.TilingSprite)
	rebase(ScreenSprite, PIXI.Container)
	rebase(Window, PIXI.Container)
	rebase(WindowLayer, PIXI.Container)
	rebase(Weather, PIXI.Container)
	rebase(ToneFilter, PIXI.ColorMatrixFilter)
	rebase(ToneSprite, PIXI.Container)
	rebase(Stage, PIXI.Container)

	Rectangle.emptyRectangle = new Rectangle(0, 0, 0, 0)
	Sprite.voidFilter = new VoidFilter()
	WindowLayer.voidFilter = new VoidFilter()

	// PixiJS 8 has an 'origin' of its own, a transform origin. The engine uses the
	// name for the scroll position, so hide the accessor behind a plain property.
	const engineClassesWithOrigin = [Tilemap, TilingSprite, Window, Weather]
	engineClassesWithOrigin.forEach(function(engineClass) {
		Object.defineProperty(engineClass.prototype, 'origin', { value: null, writable: true, configurable: true })
	})

	// Drawing code for PixiJS 4. Nothing calls it any more.
	const engineClassesWithRenderers = [Sprite, ShaderTilemap, TilingSprite, WindowLayer, ToneSprite]
	engineClassesWithRenderers.forEach(function(engineClass) {
		const names = ['_renderCanvas', '_renderWebGL', 'renderCanvas', 'renderWebGL', '_renderCanvas_PIXI', '_renderWebGL_PIXI', '_hackRenderer']
		names.forEach(function(name) {
			delete engineClass.prototype[name]
		})
	})

	/* Bitmap */

	Bitmap.prototype._createBaseTexture = function(source) {
		this.__baseTexture = createSource(source)
		this.__baseTexture.scaleMode = this._smooth ? 'linear' : 'nearest'
	}

	const _Bitmap_resize = Bitmap.prototype.resize
	Bitmap.prototype.resize = function(width, height) {
		_Bitmap_resize.call(this, width, height)
		this._baseTexture.resize(this._canvas.width, this._canvas.height)
	}

	Bitmap.snap = function(stage) {
		const bitmap = new Bitmap(Graphics.width, Graphics.height)
		if (stage && Graphics.isRendererReady()) {
			const target = PIXI.RenderTexture.create({ width: Graphics.width, height: Graphics.height })
			stage.updateTransform()
			Graphics._renderer.render({ container: stage, target: target })
			bitmap._context.drawImage(Graphics._renderer.extract.canvas(target), 0, 0)
			target.destroy(true)
		}
		bitmap._setDirty()
		return bitmap
	}

	/* Graphics */

	Graphics._rendererReady = false
	Graphics._rendererPromise = null

	Graphics._createRenderer = function() {
		if (this._rendererType === 'canvas') {
			console.warn('DvLyon_PixiJS8 has no canvas mode. Using WebGL.')
		}
		this._rendererReady = false
		try {
			this._renderer = this._newRenderer()
			this._rendererPromise = this._renderer.init({
				canvas: this._canvas,
				width: this._width,
				height: this._height,
				backgroundColor: 0x000000,
				// The engine creates many short-lived bitmaps, so free unused textures early.
				gcMaxUnusedTime: 10000,
				gcFrequency: 5000,
				// The engine handles input itself.
				eventMode: 'none',
				eventFeatures: { move: false, globalMove: false, click: false, wheel: false },
				accessibilityOptions: { activateOnTab: false },
			}).then(this._onRendererReady.bind(this))
		} catch (e) {
			this._renderer = null
			this._rendererPromise = Promise.reject(e)
		}
	}

	// A PixiJS 8 renderer that also takes the calls the engine makes: render(stage),
	// and resize() before it is ready.
	Graphics._newRenderer = function() {
		const renderer = new PIXI.WebGLRenderer()
		const render = renderer.render
		const resize = renderer.resize
		renderer.render = function(options) {
			if (!(options instanceof PIXI.Container)) {
				return render.apply(this, arguments)
			}
			if (Graphics.isRendererReady()) {
				options.updateTransform()
				render.call(this, { container: options })
			}
		}
		renderer.resize = function() {
			if (Graphics.isRendererReady()) {
				resize.apply(this, arguments)
			}
		}
		return renderer
	}

	Graphics._onRendererReady = function() {
		this._rendererReady = true
		this._renderer.events.setTargetElement(null)
		this._updateRenderer()
	}

	Graphics.isRendererReady = function() {
		return this._rendererReady
	}

	Graphics.waitForRenderer = function() {
		return this._rendererPromise
	}

	Graphics.callGC = function() {
		if (this.isRendererReady()) {
			this._renderer.gc.run()
		}
	}

	// PixiJS 8 keeps every object it has drawn until the object is unloaded, which
	// would keep each ended scene in memory. The objects can still be drawn again.
	Graphics.releaseObject = function(object) {
		if (object.unload) {
			object.unload()
		}
		if (object instanceof PIXI.Graphics) {
			object.context.unload()
		}
		// The batcher keeps the last draw list of each render group.
		const group = object.renderGroup
		if (group && this.isRendererReady()) {
			this._renderer.renderPipes.batch.destroyInstructionSet(group.instructionSet)
			group.instructionSet.reset()
			group.structureDidChange = true
		}
	}

	// Lists an object and everything below it.
	Graphics.collectObjects = function(object) {
		const objects = [object]
		for (let i = 0; i < objects.length; i++) {
			objects.push.apply(objects, objects[i].children)
		}
		return objects
	}

	/* SceneManager */

	// PixiJS 8 sets its renderer up asynchronously.
	const _SceneManager_requestUpdate = SceneManager.requestUpdate
	SceneManager.requestUpdate = function() {
		if (Graphics.isRendererReady()) {
			_SceneManager_requestUpdate.call(this)
			return
		}
		Graphics.waitForRenderer()
			.then(_SceneManager_requestUpdate.bind(this))
			.catch(this.catchException.bind(this))
	}

	const _SceneManager_changeScene = SceneManager.changeScene
	SceneManager.changeScene = function() {
		const scene = this._scene
		const isEnding = scene && this.isSceneChanging() && !this.isCurrentSceneBusy()
		// Scenes and window layers detach their children when they end, so list
		// everything first.
		const objects = isEnding ? Graphics.collectObjects(scene) : []
		_SceneManager_changeScene.call(this)
		if (scene !== this._scene) {
			objects.forEach(Graphics.releaseObject, Graphics)
		}
	}

	/* Sprite */

	const _Sprite_initialize = Sprite.prototype.initialize
	Sprite.prototype.initialize = function(bitmap) {
		this._blendModeNumber = Graphics.BLEND_NORMAL
		_Sprite_initialize.call(this, bitmap)
		this.allowChildren = true
	}

	// Plugins and the engine read the number back.
	const numericBlendMode = {
		get: function() {
			return this._blendModeNumber
		},
		set: function(value) {
			if (this._blendModeNumber !== value) {
				this._blendModeNumber = value
				setBlendMode(this, value)
			}
		},
		configurable: true,
	}

	Object.defineProperty(Sprite.prototype, 'blendMode', numericBlendMode)

	// Uploads the changes to a bitmap before it is drawn.
	const refreshBitmap = function(sprite) {
		const bitmap = sprite.bitmap
		if (bitmap) {
			bitmap.touch()
			if (bitmap.isReady()) {
				bitmap.checkDirty()
			}
		}
	}

	Sprite.prototype.updateTransform = function() {
		refreshBitmap(this)
		PIXI.Container.prototype.updateTransform.call(this)
	}

	/* Tilemap */

	Tilemap.prototype._sortChildren = function() {
		const compare = this._compareChildOrder.bind(this)
		const isSorted = this.children.every(function(child, index, children) {
			return index === 0 || compare(children[index - 1], child) <= 0
		})
		if (isSorted) return
		this.children.sort(compare)
		// PixiJS 8 caches the draw order, so tell it about the change.
		const renderGroup = this.renderGroup || this.parentRenderGroup
		if (renderGroup) {
			renderGroup.structureDidChange = true
		}
	}

	/* ShaderTilemap */

	ShaderTilemap.prototype.refreshTileset = function() {
		const textures = this.bitmaps.map(function(bitmap) {
			if (!bitmap.isReady()) {
				this._refreshTilesetOnLoad(bitmap)
				return PixiTexture.EMPTY
			}
			bitmap.checkDirty()
			return new PIXI.Texture(bitmap.baseTexture)
		}, this)
		this.lowerLayer.setBitmaps(textures)
		this.upperLayer.setBitmaps(textures)
		this._needsRepaint = true
	}

	ShaderTilemap.prototype._refreshTilesetOnLoad = function(bitmap) {
		bitmap.addLoadListener(function() {
			if (this.bitmaps.contains(bitmap)) {
				this.refreshTileset()
			}
		}.bind(this))
	}

	const _ShaderTilemap_updateTransform = ShaderTilemap.prototype.updateTransform
	ShaderTilemap.prototype.updateTransform = function() {
		this._updateTileAnimation()
		_ShaderTilemap_updateTransform.call(this)
	}

	// Water moves back and forth over three frames, waterfalls run through three.
	ShaderTilemap.prototype._updateTileAnimation = function() {
		const frame = this.animationFrame || 0
		const tileAnim = [[0, 1, 2, 1][frame % 4] * this._tileWidth, (frame % 3) * this._tileHeight]
		this.lowerLayer.tileAnim = tileAnim
		this.upperLayer.tileAnim = tileAnim
	}

	const _ShaderTilemap_paintAllTiles = ShaderTilemap.prototype._paintAllTiles
	ShaderTilemap.prototype._paintAllTiles = function(startX, startY) {
		_ShaderTilemap_paintAllTiles.call(this, startX, startY)
		this.lowerLayer.notifyRepaint()
		this.upperLayer.notifyRepaint()
	}

	/* TilingSprite */

	const _TilingSprite_initialize = TilingSprite.prototype.initialize
	TilingSprite.prototype.initialize = function(bitmap) {
		this._blendModeNumber = Graphics.BLEND_NORMAL
		_TilingSprite_initialize.call(this, bitmap)
		this.allowChildren = true
	}

	Object.defineProperty(TilingSprite.prototype, 'blendMode', numericBlendMode)

	// The engine writes the size to private fields, which PixiJS 8 doesn't notice.
	const _TilingSprite_move = TilingSprite.prototype.move
	TilingSprite.prototype.move = function(x, y, width, height) {
		_TilingSprite_move.call(this, x, y, width, height)
		this.onViewUpdate()
	}

	TilingSprite.prototype.updateTransformTS = function() {
		refreshBitmap(this)
		// An empty frame cannot be tiled.
		this.renderable = this.texture.frame.width > 0 && this.texture.frame.height > 0
		PIXI.Container.prototype.updateTransform.call(this)
	}

	/* ScreenSprite */

	// Draw the rectangle once, and only change its tint afterwards.
	const _ScreenSprite_initialize = ScreenSprite.prototype.initialize
	ScreenSprite.prototype.initialize = function() {
		_ScreenSprite_initialize.call(this)
		// Large enough to cover the screen when it is zoomed.
		this._graphics.rect(-Graphics.width * 5, -Graphics.height * 5, Graphics.width * 10, Graphics.height * 10)
		this._graphics.fill(0xffffff)
	}

	ScreenSprite.prototype.setColor = function(r, g, b) {
		const channels = [r, g, b].map(function(value) {
			return Math.round(value || 0).clamp(0, 255)
		})
		this._red = channels[0]
		this._green = channels[1]
		this._blue = channels[2]
		this._colorText = Utils.rgbToCssColor(this._red, this._green, this._blue)
		this._graphics.tint = (this._red << 16) | (this._green << 8) | this._blue
	}

	/* Window */

	// Hides the windows behind this one. WindowLayer turns it on.
	const _Window_createAllParts = Window.prototype._createAllParts
	Window.prototype._createAllParts = function() {
		_Window_createAllParts.call(this)
		this._windowEraseSprite = new PIXI.Sprite(PixiTexture.WHITE)
		this._windowEraseSprite.blendMode = 'erase'
		this._windowEraseSprite.visible = false
		this.addChildAt(this._windowEraseSprite, 0)
	}

	/* WindowLayer */

	WindowLayer.prototype.initialize = function() {
		PIXI.Container.call(this)
		this._width = 0
		this._height = 0
		// Draw the windows to their own texture, so that a window can erase the ones
		// behind it without erasing the scene.
		this.filterArea = new PIXI.Rectangle()
		this.filters = [WindowLayer.voidFilter]
		this.on('removed', this.onRemoveAsAChild)
	}

	WindowLayer.prototype.updateTransform = function() {
		this.filterArea.width = this.width
		this.filterArea.height = this.height
		const hasArea = this.width > 0 && this.height > 0
		let isFirst = true
		this.children.forEach(function(child) {
			if (!child._isWindow) return
			child.renderable = child.openness > 0
			if (child.visible && child.renderable) {
				this._updateEraseSprite(child, hasArea && !isFirst)
				isFirst = false
			}
		}, this)
		PIXI.Container.prototype.updateTransform.call(this)
	}

	WindowLayer.prototype._updateEraseSprite = function(window, visible) {
		const sprite = window._windowEraseSprite
		const openRate = window.openness / 255
		sprite.visible = visible
		sprite.y = window.height / 2 * (1 - openRate)
		sprite.scale.x = window.width
		sprite.scale.y = window.height * openRate
	}
})()

//=============================================================================
// Plugin End
//=============================================================================
