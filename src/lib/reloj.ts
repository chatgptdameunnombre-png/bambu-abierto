import type { Activity, AppData, Movimiento, TrainingSet } from './model'
import type { RegReloj } from './firebase'
import { DEPORTE_PREFIX, deportePorId } from './deportes'
import { conCorta, routineFor } from './rutina'
import { recortable, recortar } from './armar'

const DIA = /^\d{4}-\d{2}-\d{2}$/
function momento(r: RegReloj): number {
  const seg = Number(r.id.slice(0, -3))
  if (Number.isFinite(seg) && seg > 1.6e9 && seg < 4e9) return seg * 1000
  const t = Date.parse(`${r.dia}T${/^\d{2}:\d{2}$/.test(r.hora) ? r.hora : '12:00'}:00`)
  return Number.isFinite(t) ? t : Date.now()
}

export function actividadReloj(r: RegReloj): Activity | null {
  const dep = r.tipo === 'deporte' && DIA.test(r.dia) && r.id ? deportePorId(r.nota) : null
  if (!dep) return null
  const seconds = Math.max(60, Math.min(86400, Math.round(r.cantidad)))
  const corte = r.extra.indexOf('~'), metros = Number(corte < 0 ? r.extra : r.extra.slice(0, corte))
  const nota = corte < 0 ? '' : r.extra.slice(corte + 1).replace(/\s+/g, ' ').trim().slice(0, 80)
  const km = Number.isFinite(metros) && metros >= 10 ? Math.min(500, Math.round(metros / 10) / 100) : 0
  const sport = (['caminar', 'correr', 'bici'] as const).find(x => x === dep.id)
  return { id: `reloj-${r.id}`, day: r.dia, kind: sport === 'caminar' ? 'walk' : 'other', minutes: Math.max(1, Math.round(seconds / 60)), seconds, deporte: dep.id, note: `${DEPORTE_PREFIX} ${dep.name}`, ...(km ? { km } : {}), ...(sport ? { sport } : {}), sinAjuste: true, ...(nota ? { nota } : {}) }
}

function inicioReloj(id: string): number {
  const m = /^reloj-(\d{10})\d{3}$/.exec(id)
  return m ? Number(m[1]) : 0
}
function mismaSalida(id: string, otra: string): boolean {
  const a = inicioReloj(id), b = inicioReloj(otra)
  return a > 0 && b > 0 && Math.abs(a - b) <= 10
}

export type ModoGarmin = 'preguntar' | 'solas' | 'no'
export function modoGarmin(data: AppData): ModoGarmin {
  return data.settings.garminModo ?? 'preguntar'
}
export function pendientesReloj(data: AppData): Activity[] {
  return data.settings.relojPend ?? []
}
export type Respuesta = 'si' | 'personal' | 'no'
export function confirmarReloj(data: AppData, id: string, r: Respuesta): AppData {
  const pend = pendientesReloj(data), a = pend.find(x => x.id === id)
  if (!a) return data
  const resto = pend.filter(x => x.id !== id)
  const settings = { ...data.settings, relojPend: resto.length ? resto : undefined, ...(r === 'no' ? { relojNo: [...(data.settings.relojNo ?? []).filter(x => x !== id), id].slice(-60) } : {}) }
  const activities = r !== 'no' && !data.activities.some(x => x.id === id) ? [...data.activities, r === 'personal' ? { ...a, privada: true } : a] : data.activities
  return { ...data, settings, activities }
}

export function aplicarReloj(data: AppData, regs: RegReloj[]): AppData {
  const sets = [...data.sets], movimientos = [...data.movimientos], habits = { ...data.habits }, activities = [...data.activities]
  const idsSets = new Set(sets.map(s => s.id)), idsMov = new Set(movimientos.map(m => m.id)), idsAct = new Set(activities.map(a => a.id))
  const modo = modoGarmin(data), pend = [...pendientesReloj(data)]
  const vistos = new Set([...pend.map(a => a.id), ...(data.settings.relojNo ?? [])])
  let nuevasPend = false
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
    } else if (r.tipo === 'deporte' && modo !== 'no' && !idsAct.has(id) && !vistos.has(id)) {
      const a = actividadReloj(r)
      if (a) {
        const igual = (x: Activity) => x.deporte === a.deporte && mismaSalida(x.id, a.id)
        const enLista = activities.findIndex(igual), enPend = pend.findIndex(igual)
        if (enLista >= 0) {
          if (a.nota && !activities[enLista].nota) { activities[enLista] = { ...activities[enLista], nota: a.nota }; cambio = true }
          continue
        }
        if (enPend >= 0) {
          if (a.nota && !pend[enPend].nota) { pend[enPend] = { ...pend[enPend], nota: a.nota }; nuevasPend = true }
          continue
        }
        if ((data.settings.relojNo ?? []).some(x => mismaSalida(x, a.id))) continue
      }
      if (a && modo === 'solas') { activities.push(a); idsAct.add(id); cambio = true }
      else if (a) { pend.push(a); vistos.add(id); nuevasPend = true }
    } else if (r.tipo === 'gasto' && r.cantidad > 0 && !idsMov.has(id) && cuentas.length) {
      const cuenta = cuentas.find(c => c.id === r.extra)?.id ?? cuentas.sort((a, b) => a.orden - b.orden)[0].id
      const m: Movimiento = { id, tipo: 'gasto', monto: Math.round(r.cantidad), cuenta, categoria: r.nota || 'Otros', day: r.dia, at, nota: 'Desde el reloj' }
      movimientos.push(m); idsMov.add(id); cambio = true
    }
  }
  let out = cambio ? { ...data, sets, movimientos, habits, activities } : data
  if (nuevasPend) out = { ...out, settings: { ...out.settings, relojPend: pend.slice(-20) } }
  for (const r of regs) {
    if (r.tipo !== 'corta' || !DIA.test(r.dia) || ![0, 15, 30].includes(r.cantidad)) continue
    const m = r.cantidad as 0 | 15 | 30, ya = out.settings.cortas?.[r.dia]
    if (m ? ya?.m === m : !ya) continue
    const rt = routineFor(out, r.dia)
    if (m && (!rt || !recortable(rt))) continue
    out = conCorta(out, r.dia, m, m && rt ? recortar(rt, m) : null)
  }
  return out
}
