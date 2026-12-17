import fs from 'fs'
const r = p => fs.readFileSync(p, 'utf8')
const three = r('node_modules/three/build/three.min.js')
const rapier = 'var RAPIER=(function(){var exports={},module={exports:exports};' + r('node_modules/@dimforge/rapier3d-compat/dist/rapier.cjs') + ';return module.exports})();'
const strip = t => t.replace(/^import .*$/gm, '').replace(/^export \{[^}]*\}\s*$/gm, '').replace(/^export (const|function) /gm, '$1 ')
const sim = 'var SIM=(function(){' + strip(r('src/sim.js')) + '\n' + strip(r('src/demolish.js')) + ';return {createSim,SPEC,math,TOOLS,TOOL_ORDER,TOOL_AXIS,MATS}})();'
const app = '{' + r('src/models.js') + '\n' + r('src/tutor.js').replace(/^export (const|function) /gm, '$1 ') + '\n' + r('src/mission.js') + '\n' + r('src/net.js') + '\n' + r('src/touch.js') + '\n' + r('src/demoview.js') + '\n' + r('src/app.js') + '}'
let html = r('src/index.tpl.html')
for (const [k, v] of [['THREE', three], ['RAPIER', rapier], ['SIM', sim], ['APP', app]]) html = html.replace(`/*${k}*/`, () => v.replace(/<\/script/gi, '<\\/script'))
fs.writeFileSync('../public/index.html', html)
console.log('../public/index.html', (html.length / 1e6).toFixed(2), 'MB')
// 只有 200 噸吊車的單機版（同一份程式，SOLO200 讓其他車停到場外、直接開 200 噸吊車）
const solo = html.replace('<script>', () => '<script>var SOLO200=true;</script><script>')
fs.writeFileSync('../public/crane200.html', solo)
console.log('../public/crane200.html', (solo.length / 1e6).toFixed(2), 'MB')
// 拆除場單機版（DEMOLISH：只有挖土機＋五種工具＋可破壞建築，其他車停到場外）
const demo = html.replace('<script>', () => '<script>var DEMOLISH=true;</script><script>')
fs.writeFileSync('../public/demolish.html', demo)
console.log('../public/demolish.html', (demo.length / 1e6).toFixed(2), 'MB')
