// 重現巡檢抓到的異常：印出指定時間附近、指定物體的接觸狀態
import RAPIER from '@dimforge/rapier3d-compat'
import { createSim } from '../src/sim.js'
await RAPIER.init()
globalThis.__SOAK_HOOK = (sim, i, name) => { if (!name.startsWith('三台')) return
  if (i < 120 * (+process.env.T - 0.6) || i > 120 * +process.env.T) return
  const K = sim.exc.parts.K.body, p = K.translation(), v = K.linvel()
  if (i % 6 === 0) console.log((i / 120).toFixed(2), 'bucket y', p.y.toFixed(3), 'vy', v.y.toFixed(3), 'dig.force', (sim.dig.force / 1e3).toFixed(1), 'soilH', sim.soil.heightAt(p.x, p.z)?.toFixed(2), 'cyl p', sim.exc.cyl.bucket.p.toExponential(2), sim.exc.cyl.arm.p.toExponential(2), 'x', p.x.toFixed(2), p.z.toFixed(2))
}
await import('./soak.mjs')
