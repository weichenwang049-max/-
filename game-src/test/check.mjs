// 一鍵全面檢查：打包 → 24 項物理驗收 → 物理異常巡檢 → 4 人連線測試 → 中文報告 test/REPORT.md
// node test/check.mjs     （SKIP_MP=1 可跳過連線測試）
import { spawnSync } from 'child_process'; import fs from 'fs'
const here = new URL('.', import.meta.url).pathname, root = new URL('..', import.meta.url).pathname
const run = (args, env = {}) => { const t0 = Date.now(); const r = spawnSync(process.execPath, args, { cwd: root, env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 1 << 26 }); return { code: r.status, out: (r.stdout || '') + (r.stderr || ''), sec: (Date.now() - t0) / 1000 } }
const steps = []
const build = run(['build.mjs']); steps.push(['打包遊戲', build.code === 0, build.out.trim().split('\n').pop()])
const unit = run(['test/run.mjs']); const up = (unit.out.match(/(\d+)\/(\d+) passed/) || []); steps.push(['物理驗收測試', unit.code === 0, `${up[1] || 0} / ${up[2] || '?'} 通過`])
const soak = run(['test/soak.mjs']); const sp = soak.out.match(/(\d+)\/(\d+) 情境沒有異常/) || []; steps.push(['物理異常巡檢（隨機亂操作）', soak.code === 0, `${sp[1] || 0} / ${sp[2] || '?'} 情境沒有異常`])
let mp = null; if (!process.env.SKIP_MP) { mp = run(['test/mp.mjs']); const c = fs.existsSync(here + 'mp.json') ? JSON.parse(fs.readFileSync(here + 'mp.json')) : []; steps.push(['4 人連線測試', mp.code === 0, `${c.filter(x => x.pass).length} / ${c.length} 項通過`]) }
let md = `# 自動檢查報告\n\n時間：${new Date().toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' })}（台北）\n\n## 總覽\n\n| 項目 | 結果 | 摘要 |\n|---|---|---|\n`
for (const [n, p, d] of steps) md += `| ${n} | ${p ? '✅ 通過' : '❌ 有問題'} | ${d} |\n`
md += `\n## 物理驗收測試（未通過的項目）\n\n` + (unit.out.split('\n').filter(l => l.startsWith('FAIL')).map(l => '- ' + l.slice(5)).join('\n') || '全部通過') + '\n'
md += `\n## 物理異常巡檢\n\n亂數種子固定，可用 \`SEEDS=種子 node test/soak.mjs\` 重現；\`T=秒數 SEEDS=種子 node test/why.mjs\` 印出當時挖斗狀態。\n\n` + (soak.out.split('\n').filter(l => /^(PASS|FAIL)/.test(l)).map(l => '- ' + l).join('\n')) + '\n'
if (mp) md += `\n## 4 人連線測試\n\n` + (fs.existsSync(here + 'mp.json') ? JSON.parse(fs.readFileSync(here + 'mp.json')).map(c => `- ${c.pass ? '✅' : '❌'} ${c.name}：${c.detail}`).join('\n') : mp.out.slice(-800)) + '\n'
fs.writeFileSync(here + 'REPORT.md', md)
console.log(md)
process.exit(steps.every(s => s[1]) ? 0 : 1)
