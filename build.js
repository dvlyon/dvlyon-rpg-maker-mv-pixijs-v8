// Writes DvLyon_PixiJS8.js: the plugin from src/ with PixiJS and @pixi/tilemap inside.
// Usage: npm install && npm run build

const fs = require('fs')
const path = require('path')

const MARKER = '\t//@@LIBRARIES@@'

const readLibrary = function(file) {
	const code = fs.readFileSync(path.join(__dirname, 'node_modules', file), 'utf8')
	return code.replace(/^\/\/# sourceMappingURL=.*$/m, '').trim()
}

// Keep the libraries' own variables out of the scope that all plugins share.
// The semicolon is needed because the line above the marker has none.
const wrap = function(code, ending) {
	return ';(function() {\n' + code + '\n' + ending + '}).call(window);'
}

const source = fs.readFileSync(path.join(__dirname, 'src', 'DvLyon_PixiJS8.js'), 'utf8')
if (source.split(MARKER).length !== 2) throw new Error('The library marker must appear exactly once.')

const libraries = [
	wrap(readLibrary('pixi.js/dist/pixi.min.js'), 'window.PIXI = PIXI;\n'),
	wrap(readLibrary('@pixi/tilemap/dist/pixi-tilemap.js'), ''),
].join('\n')

fs.writeFileSync(path.join(__dirname, 'DvLyon_PixiJS8.js'), source.replace(MARKER, function() { return libraries }))
