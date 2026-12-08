import type { AppData, Movimiento, TrainingSet } from './model'
import type { RegReloj } from './firebase'

const DIA = /^\d{4}-\d{2}-\d{2}$/
function momento(r: RegReloj): number {
  const seg = Number(r.id.slice(0, -3))
  if (Number.isFinite(seg) && seg > 1.6e9 && seg < 4e9) return seg * 1000
  const t = Date.parse(`${r.dia}T${/^\d{2}:\d{2}$/.test(r.hora) ? r.hora : '12:00'}:00`)
  return Number.isFinite(t) ? t : Date.now()
}

export function aplicarReloj(data: AppData, regs: RegReloj[]): AppData {
  const sets = [...data.sets], movimientos = [...data.movimientos], habits = { ...data.habits }
  const idsSets = new Set(sets.map(s => s.id)), idsMov = new Set(movimientos.map(m => m.id))
  const habitos = new Set(data.settings.habits.map(h => h.id))
  const cuentas = data.cuentas.filter(c => !c.archivada)
  let cambio = false
  for (const r of regs) {
    if (!DIA.test(r.dia) || !r.id) continue
    const id = `reloj-${r.id}`, at = momento(r)
    if (r.tipo === 'serie' && r.nota && !idsSets.has(id)) {
      const kind = r.extra === 'seconds' ? 'seconds' : r.extra === 'free' ? 'free' : 'reps'
      const v = Math.max(0, Math.min(3600, Math.round(r.cantidad)))
      const row: TrainingSet = kind === 'seconds' ? { id, day: r.dia, at, exercise: r.nota, seconds: v } : { id, day: r.dia, at, exercise: r.nota, reps: kind === 'free' ? 1 : v, ...(kind === 'free' ? { note: 'hecho' } : {}) }
      sets.push(row); idsSets.add(id); cambio = true
    } else if (r.tipo === 'habito' && habitos.has(r.nota)) {
      const dia = habits[r.dia] ?? []
      if (r.cantidad > 0 && !dia.includes(r.nota)) { habits[r.dia] = [...dia, r.nota]; cambio = true }
      if (r.cantidad === 0 && dia.includes(r.nota)) { habits[r.dia] = dia.filter(x => x !== r.nota); cambio = true }
    } else if (r.tipo === 'gasto' && r.cantidad > 0 && !idsMov.has(id) && cuentas.length) {
      const cuenta = cuentas.find(c => c.id === r.extra)?.id ?? cuentas.sort((a, b) => a.orden - b.orden)[0].id
      const m: Movimiento = { id, tipo: 'gasto', monto: Math.round(r.cantidad), cuenta, categoria: r.nota || 'Otros', day: r.dia, at, nota: 'Desde el reloj' }
      movimientos.push(m); idsMov.add(id); cambio = true
    }
  }
  return cambio ? { ...data, sets, movimientos, habits } : data
}
