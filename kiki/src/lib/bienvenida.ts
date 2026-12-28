import type { Modules, Routine } from './model'
import { CATALOG, newItem } from './rutina'

export type Meta = 'fuerte' | 'cel' | 'leer' | 'dios' | 'tareas' | 'comer' | 'dinero' | 'dormir'
export const METAS: { id: Meta; label: string; text: string }[] = [
  { id: 'fuerte', label: 'Ejercicio', text: 'La cámara cuenta tus repeticiones' },
  { id: 'comer', label: 'Comida', text: 'Calorías y proteína' },
  { id: 'cel', label: 'Redes', text: 'Tu tiempo en redes cada día' },
  { id: 'dinero', label: 'Dinero', text: 'Gastos y cuentas' },
  { id: 'leer', label: 'Lectura', text: 'Cuánto lees al día' },
  { id: 'tareas', label: 'Pendientes', text: 'Tu lista del día' },
  { id: 'dormir', label: 'Sueño', text: 'Tu hora de dormir y despertar' },
  { id: 'dios', label: 'Biblia', text: 'Tu avance capítulo por capítulo' },
]

export function modulosDe(metas: Meta[]): Modules {
  const m = new Set(metas)
  const mods = { training: m.has('fuerte') || m.has('cel'), reading: m.has('leer'), bible: m.has('dios'), focus: m.has('tareas'), food: m.has('comer') }
  const money = m.has('dinero')
  return Object.values(mods).some(Boolean) || money || m.has('dormir') ? { ...mods, money } : { reading: false, bible: false, training: false, focus: true, food: false, money: false }
}

export function habitosDe(metas: Meta[]): string[] {
  const out = new Set<string>(['cama'])
  if (metas.includes('dios')) out.add('oracion')
  if (metas.includes('dormir')) { out.add('dormir'); out.add('pantallas') }
  if (metas.includes('cel')) out.add('pantallas')
  if (metas.includes('comer')) { out.add('comida'); out.add('agua') }
  if (metas.includes('fuerte')) out.add('estirar')
  return [...out]
}

export const DEPORTES_INICIO = ['futbol', 'basquet', 'correr', 'bici', 'nadar', 'box', 'voleibol', 'pesas', 'baile']
export const DIAS: [number, string][] = [[1, 'Lun'], [2, 'Mar'], [3, 'Mié'], [4, 'Jue'], [5, 'Vie'], [6, 'Sáb'], [0, 'Dom']]

export function diasTexto(dias: number[]): string {
  const xs = DIAS.filter(([d]) => dias.includes(d)).map(([, l]) => l.toLowerCase())
  return xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`
}

export type Arma = 'bambu' | 'yo'
export type Paso = 'wake' | 'metas' | 'rutina' | 'armar' | 'deporte' | 'reloj' | 'foto' | 'edad' | 'redes' | 'finanzas' | 'sueno' | 'horario' | 'habitos' | 'amigos' | 'final'
export function pasosDe(metas: Meta[], competir: boolean, arma: Arma | null = null): Paso[] {
  const m = new Set(metas), mods = modulosDe(metas), rutina = !competir && m.has('fuerte')
  return ['wake', 'metas',
    ...(rutina ? ['rutina' as Paso] : []),
    ...(rutina && arma === 'bambu' ? ['armar' as Paso, 'deporte' as Paso] : []),
    ...(competir || m.has('fuerte') ? ['reloj' as Paso] : []),
    ...(rutina ? ['foto' as Paso] : []),
    ...(mods.food ? ['edad' as Paso] : []),
    ...(!competir && m.has('cel') ? ['redes' as Paso] : []),
    ...(mods.money ? ['finanzas' as Paso] : []),
    ...(!competir && m.has('dormir') ? ['sueno' as Paso, 'horario' as Paso] : []),
    ...(!competir ? ['habitos' as Paso, 'amigos' as Paso] : []),
    'final']
}

export const MIS_EJERCICIOS = ['Lagartijas', 'Sentadillas', 'Dominadas', 'Plancha', 'Desplantes', 'Burpees', 'Fondos en banco', 'Puente de glúteo', 'Dominadas australianas', 'Crunches', 'Mountain climbers', 'Jumping jacks']

export function semanaMia(dias: number[], nombres: string[]): (Routine | null)[] {
  const items = nombres.flatMap(n => { const c = CATALOG.find(x => x[0] === n); return c ? [{ ...newItem(c[0], c[1], c[2]), ...(c[4] ? { sides: true } : {}) }] : [] })
  return Array.from({ length: 7 }, (_, i) => items.length && dias.includes((i + 1) % 7) ? { title: 'Mi rutina', rounds: 3, items: items.map((it, j) => ({ ...it, id: `m${i}-${j}` })) } : null)
}
