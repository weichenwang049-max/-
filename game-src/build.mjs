import fs from 'fs'
const r = p => fs.readFileSync(p, 'utf8')
const three = r('node_modules/three/build/three.min.js')
const rapier = 'var RAPIER=(function(){var exports={},module={exports:exports};' + r('node_modules/@dimforge/rapier3d-compat/dist/rapier.cjs') + ';return module.exports})();'
const sim = 'var SIM=(function(){' + r('src/sim.js').replace(/^export (const|function) /gm, '$1 ') + ';return {createSim,SPEC,math}})();'
const app = '{' + r('src/models.js') + '\n' + r('src/tutor.js').replace(/^export (const|function) /gm, '$1 ') + '\n' + r('src/mission.js') + '\n' + r('src/net.js') + '\n' + r('src/touch.js') + '\n' + r('src/app.js') + '}'
let html = r('src/index.tpl.html')
for (const [k, v] of [['THREE', three], ['RAPIER', rapier], ['SIM', sim], ['APP', app]]) html = html.replace(`/*${k}*/`, () => v.replace(/<\/script/gi, '<\\/script'))
fs.mkdirSync('dist', { recursive: true }); fs.writeFileSync('dist/index.html', html); fs.mkdirSync('server/public', { recursive: true }); fs.writeFileSync('server/public/index.html', html)
console.log('dist/index.html', (html.length / 1e6).toFixed(2), 'MB')
