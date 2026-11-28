import type { RoutineItem } from './model'

export type Intervalo = { arriba: number; descanso: number; intentos: number; total: number }
export type Fase = { fase: 'arriba' | 'descanso'; intento: number; quedan: number; dura: number }

export function intervaloDe(item: Pick<RoutineItem, 'name' | 'kind' | 'target'>): Intervalo | null {
  if (item.kind !== 'seconds' || item.target < 120 || !/^pr[aá]ctica de handstand/i.test(item.name.trim())) return null
  const arriba = 30, descanso = 30
  const intentos = Math.max(2, Math.round(item.target / (arriba + descanso)))
  return { arriba, descanso, intentos, total: intentos * arriba + (intentos - 1) * descanso }
}

export function faseDe(iv: Intervalo, elapsed: number): Fase {
  const t = Math.max(0, Math.min(elapsed, iv.total))
  const ciclo = iv.arriba + iv.descanso
  const k = Math.min(iv.intentos - 1, Math.floor(t / ciclo))
  const dentro = t - k * ciclo
  if (dentro < iv.arriba || k === iv.intentos - 1) return { fase: 'arriba', intento: k + 1, quedan: Math.max(0, iv.arriba - dentro), dura: iv.arriba }
  return { fase: 'descanso', intento: k + 1, quedan: ciclo - dentro, dura: iv.descanso }
}

export function textoIntervalo(iv: Intervalo): string {
  return `${iv.intentos} intentos de ${iv.arriba} s · ${iv.descanso} s de descanso`
}
