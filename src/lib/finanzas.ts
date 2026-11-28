import { makeId, type AppData, type Cuenta, type CuentaTipo, type GastoFijo, type Movimiento, type MovTipo } from './model'

export const CATEGORIAS_GASTO = ['Comida', 'Súper', 'Transporte', 'Casa y servicios', 'Suscripciones', 'Salud', 'Salidas', 'Compras', 'Negocio', 'Otros'] as const
export const CATEGORIAS_INGRESO = ['Clientes', 'Ventas', 'Regalo', 'Otros'] as const
export const TIPO_CUENTA: Record<CuentaTipo, { nombre: string; ayuda: string }> = {
  efectivo: { nombre: 'Efectivo', ayuda: 'Lo que traes en la cartera.' },
  debito: { nombre: 'Débito', ayuda: 'Tu dinero en el banco.' },
  credito: { nombre: 'Crédito', ayuda: 'Lo que gastas con ella sube lo que debes.' },
  ahorro: { nombre: 'Ahorro', ayuda: 'Dinero apartado.' },
}

const MAX = 10_000_000_000

export function aCentavos(texto: string): number | null {
  const limpio = texto.replace(/[\s$,]/g, '')
  if (!/^\d+(\.\d{0,2})?$/.test(limpio)) return null
  const [ent, dec = ''] = limpio.split('.')
  const c = Number(ent) * 100 + Number((dec + '00').slice(0, 2))
  return Number.isSafeInteger(c) && c <= MAX ? c : null
}

export function pesos(c: number, signo = false): string {
  const neg = c < 0
  const abs = Math.abs(c)
  const ent = Math.floor(abs / 100).toLocaleString('en-US')
  const dec = abs % 100
  const txt = `$${ent}${dec ? `.${String(dec).padStart(2, '0')}` : ''}`
  return neg ? `-${txt}` : signo && c > 0 ? `+${txt}` : txt
}

export function activas(data: AppData): Cuenta[] {
  return data.cuentas.filter(c => !c.archivada).sort((a, b) => a.orden - b.orden || a.at - b.at)
}

export function saldoDe(data: AppData, cuenta: Cuenta): number {
  let entra = 0, sale = 0
  for (const m of data.movimientos) {
    if (m.cuenta === cuenta.id) { if (m.tipo === 'ingreso') entra += m.monto; else sale += m.monto }
    if (m.tipo === 'mover' && m.destino === cuenta.id) entra += m.monto
  }
  return cuenta.tipo === 'credito' ? cuenta.inicial + sale - entra : cuenta.inicial + entra - sale
}

export type Totales = { tienes: number; debes: number; neto: number }
export function totales(data: AppData): Totales {
  let tienes = 0, debes = 0
  for (const c of activas(data)) { const s = saldoDe(data, c); if (c.tipo === 'credito') debes += s; else tienes += s }
  return { tienes, debes, neto: tienes - debes }
}

export const mesDe = (day: string) => day.slice(0, 7)
export function mesMas(mes: string, n: number): string {
  const [a, m] = mes.split('-').map(Number)
  const d = new Date(a, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export function nombreMes(mes: string): string {
  const [a, m] = mes.split('-').map(Number)
  return `${MESES[m - 1]} ${a}`
}

export type Resumen = { entro: number; salio: number; quedo: number; porCategoria: { categoria: string; monto: number }[] }
export function resumenMes(data: AppData, mes: string): Resumen {
  let entro = 0, salio = 0
  const cat = new Map<string, number>()
  for (const m of data.movimientos) {
    if (mesDe(m.day) !== mes || m.tipo === 'mover') continue
    if (m.tipo === 'ingreso') entro += m.monto
    else { salio += m.monto; const k = m.categoria ?? 'Otros'; cat.set(k, (cat.get(k) ?? 0) + m.monto) }
  }
  const porCategoria = [...cat].map(([categoria, monto]) => ({ categoria, monto })).sort((a, b) => b.monto - a.monto || a.categoria.localeCompare(b.categoria))
  return { entro, salio, quedo: entro - salio, porCategoria }
}

export function movimientosMes(data: AppData, mes: string): Movimiento[] {
  return data.movimientos.filter(m => mesDe(m.day) === mes).sort((a, b) => b.day.localeCompare(a.day) || b.at - a.at)
}

export function diaDelFijo(f: GastoFijo, mes: string): string {
  const [a, m] = mes.split('-').map(Number)
  const ultimo = new Date(a, m, 0).getDate()
  return `${mes}-${String(Math.min(f.dia, ultimo)).padStart(2, '0')}`
}
export type FijoMes = { fijo: GastoFijo; day: string; pagado: boolean; toca: boolean }
export function fijosMes(data: AppData, hoy: string): FijoMes[] {
  const mes = mesDe(hoy)
  return data.fijos.map(fijo => {
    const day = diaDelFijo(fijo, mes)
    const pagado = data.movimientos.some(m => m.fijo === fijo.id && mesDe(m.day) === mes)
    return { fijo, day, pagado, toca: !pagado && day <= hoy }
  }).sort((a, b) => a.day.localeCompare(b.day) || a.fijo.nombre.localeCompare(b.fijo.nombre))
}

export type NuevoMov = { tipo: MovTipo; monto: number; cuenta: string; destino?: string; categoria?: string; nota?: string; day: string; fijo?: string }
export function guardarMov(data: AppData, mov: NuevoMov, id?: string, ahora = Date.now()): AppData {
  if (mov.monto <= 0 || mov.monto > MAX || !data.cuentas.some(c => c.id === mov.cuenta)) return data
  if (mov.tipo === 'mover' && (!mov.destino || mov.destino === mov.cuenta || !data.cuentas.some(c => c.id === mov.destino))) return data
  const previo = id ? data.movimientos.find(m => m.id === id) : undefined
  const fila: Movimiento = {
    id: previo?.id ?? makeId(), tipo: mov.tipo, monto: mov.monto, cuenta: mov.cuenta, day: mov.day, at: previo?.at ?? ahora,
    ...(mov.tipo === 'mover' ? { destino: mov.destino } : { categoria: mov.categoria || 'Otros' }),
    ...(mov.nota?.trim() ? { nota: mov.nota.trim().slice(0, 120) } : {}),
    ...((mov.fijo ?? previo?.fijo) ? { fijo: mov.fijo ?? previo?.fijo } : {}),
  }
  return { ...data, movimientos: previo ? data.movimientos.map(m => m.id === previo.id ? fila : m) : [...data.movimientos, fila] }
}
export function borrarMov(data: AppData, id: string): AppData {
  return { ...data, movimientos: data.movimientos.filter(m => m.id !== id) }
}

export function guardarCuenta(data: AppData, c: { nombre: string; tipo: CuentaTipo; saldo: number }, id?: string, ahora = Date.now()): AppData {
  const nombre = c.nombre.trim().slice(0, 40)
  if (!nombre || Math.abs(c.saldo) > MAX) return data
  const previa = id ? data.cuentas.find(x => x.id === id) : undefined
  if (previa) {
    const inicial = c.saldo - saldoDe(data, { ...previa, tipo: c.tipo, inicial: 0 })
    return { ...data, cuentas: data.cuentas.map(x => x.id === previa.id ? { ...x, nombre, tipo: c.tipo, inicial } : x) }
  }
  const orden = data.cuentas.reduce((n, x) => Math.max(n, x.orden + 1), 0)
  return { ...data, cuentas: [...data.cuentas, { id: makeId(), nombre, tipo: c.tipo, inicial: c.saldo, orden, at: ahora }] }
}
export function quitarCuenta(data: AppData, id: string): AppData {
  const usada = data.movimientos.some(m => m.cuenta === id || m.destino === id) || data.fijos.some(f => f.cuenta === id)
  return usada
    ? { ...data, cuentas: data.cuentas.map(c => c.id === id ? { ...c, archivada: true } : c) }
    : { ...data, cuentas: data.cuentas.filter(c => c.id !== id) }
}

export function guardarFijo(data: AppData, f: { nombre: string; monto: number; cuenta: string; categoria: string; dia: number }, id?: string, ahora = Date.now()): AppData {
  const nombre = f.nombre.trim().slice(0, 60)
  if (!nombre || f.monto <= 0 || f.monto > MAX || f.dia < 1 || f.dia > 31 || !data.cuentas.some(c => c.id === f.cuenta)) return data
  const previo = id ? data.fijos.find(x => x.id === id) : undefined
  const fila: GastoFijo = { id: previo?.id ?? makeId(), nombre, monto: f.monto, cuenta: f.cuenta, categoria: f.categoria || 'Otros', dia: Math.round(f.dia), at: previo?.at ?? ahora }
  return { ...data, fijos: previo ? data.fijos.map(x => x.id === previo.id ? fila : x) : [...data.fijos, fila] }
}
export function quitarFijo(data: AppData, id: string): AppData {
  return { ...data, fijos: data.fijos.filter(f => f.id !== id) }
}
export function pagarFijo(data: AppData, id: string, hoy: string, ahora = Date.now()): AppData {
  const f = data.fijos.find(x => x.id === id)
  if (!f || fijosMes(data, hoy).find(x => x.fijo.id === id)?.pagado) return data
  return guardarMov(data, { tipo: 'gasto', monto: f.monto, cuenta: f.cuenta, categoria: f.categoria, nota: f.nombre, day: hoy, fijo: f.id }, undefined, ahora)
}
