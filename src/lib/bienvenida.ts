import type { Modules } from './model'

export type Meta = 'fuerte' | 'cel' | 'leer' | 'dios' | 'tareas' | 'comer' | 'dinero' | 'dormir'
export const METAS: { id: Meta; label: string; text: string }[] = [
  { id: 'fuerte', label: 'Ponerme fuerte', text: 'Rutina con cámara' },
  { id: 'cel', label: 'Soltar el cel', text: 'Redes tras entrenar' },
  { id: 'leer', label: 'Leer más', text: 'Cinco minutos al día' },
  { id: 'dios', label: 'Acercarme a Dios', text: 'Tu avance en la Biblia' },
  { id: 'tareas', label: 'Ordenar mi día', text: 'Lista de pendientes' },
  { id: 'comer', label: 'Comer mejor', text: 'Registra en segundos' },
  { id: 'dinero', label: 'Cuidar mi dinero', text: 'Cuentas y gastos' },
  { id: 'dormir', label: 'Dormir mejor', text: 'Despierta a tu hora' },
]

export function modulosDe(metas: Meta[]): Modules {
  const m = new Set(metas)
  const mods = { training: m.has('fuerte') || m.has('cel'), reading: m.has('leer') || m.has('dios'), bible: m.has('dios'), focus: m.has('tareas'), food: m.has('comer') }
  const money = m.has('dinero')
  return Object.values(mods).some(Boolean) || money ? { ...mods, money } : { reading: true, bible: false, training: true, focus: true, food: false, money: false }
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

export type Paso = 'wake' | 'metas' | 'edad' | 'deporte' | 'reloj' | 'despertar' | 'finanzas' | 'final'
export function pasosDe(metas: Meta[], competir: boolean): Paso[] {
  const mods = modulosDe(metas)
  return ['wake', 'metas',
    ...(mods.food ? ['edad' as Paso] : []),
    ...(!competir && mods.training ? ['deporte' as Paso] : []),
    ...(competir || mods.training ? ['reloj' as Paso] : []),
    ...(!competir && metas.includes('dormir') ? ['despertar' as Paso] : []),
    ...(mods.money ? ['finanzas' as Paso] : []),
    'final']
}
