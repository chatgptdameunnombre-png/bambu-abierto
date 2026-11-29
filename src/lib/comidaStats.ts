import type { AppData, FoodGroup } from './model'
import { dayTotals, shiftDay } from './nutrition'

export const GRUPO_NOMBRE: Record<FoodGroup, string> = {
  proteina: 'Proteína', lacteo: 'Lácteos', leguminosa: 'Leguminosas', cereal: 'Cereales', verdura: 'Verduras',
  fruta: 'Frutas', grasa: 'Grasas', dulce: 'Dulces', bebida: 'Bebidas', platillo: 'Platillos',
}

export type Metas = { kcal: number; protein: number } | null
export type StatsComida = { dias: number; promKcal: number; promProteina: number; diasProteina: number; racha: number }

export function statsComida(data: AppData, hoy: string, metas: Metas, n = 7): StatsComida {
  const dias = Array.from({ length: n }, (_, i) => shiftDay(hoy, i - n + 1)).map(d => ({ d, t: dayTotals(data, d) })).filter(x => x.t.meals > 0)
  const llega = (p: number) => !!metas && p >= metas.protein * 0.9
  let racha = 0
  for (let k = 0, d = hoy; k < 400; k++, d = shiftDay(d, -1)) {
    const t = dayTotals(data, d)
    if (llega(t.protein)) racha++
    else if (k > 0) break
  }
  return {
    dias: dias.length,
    promKcal: dias.length ? Math.round(dias.reduce((s, x) => s + x.t.kcal, 0) / dias.length) : 0,
    promProteina: dias.length ? Math.round(dias.reduce((s, x) => s + x.t.protein, 0) / dias.length) : 0,
    diasProteina: dias.filter(x => llega(x.t.protein)).length,
    racha,
  }
}

export type DiaComida = { day: string; kcal: number; protein: number; meals: number }
export function serieComida(data: AppData, hoy: string, n: number): DiaComida[] {
  return Array.from({ length: n }, (_, i) => shiftDay(hoy, i - n + 1)).map(day => { const t = dayTotals(data, day); return { day, kcal: t.kcal, protein: t.protein, meals: t.meals } })
}

export type GrupoParte = { grupo: FoodGroup; kcal: number; pct: number }
export function gruposComida(data: AppData, hoy: string, n = 7): GrupoParte[] {
  const desde = shiftDay(hoy, -n + 1)
  const suma = new Map<FoodGroup, number>()
  for (const m of data.meals) {
    if (m.day < desde || m.day > hoy) continue
    for (const i of m.items) suma.set(i.group, (suma.get(i.group) ?? 0) + i.kcal)
  }
  const total = [...suma.values()].reduce((s, v) => s + v, 0)
  if (!total) return []
  return [...suma].map(([grupo, kcal]) => ({ grupo, kcal, pct: kcal / total * 100 })).sort((a, b) => b.kcal - a.kcal || a.grupo.localeCompare(b.grupo))
}
