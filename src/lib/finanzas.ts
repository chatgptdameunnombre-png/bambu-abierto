import { dateKey, linkPago, makeId, type AppData, type Cuenta, type CuentaTipo, type GastoFijo, type Movimiento, type MovTipo } from './model'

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

const descuenta = (m: Movimiento) => m.tipo === 'mover' || !m.noDescuenta

export function saldoDe(data: AppData, c: Cuenta): number {
  let entra = 0, sale = 0
  for (const m of data.movimientos) {
    if (!descuenta(m)) continue
    if (m.cuenta === c.id) { if (m.tipo === 'ingreso') entra += m.monto; else sale += m.monto }
    if (m.tipo === 'mover' && m.destino === c.id) entra += m.monto
  }
  return c.tipo === 'credito' ? c.inicial + sale - entra : c.inicial + entra - sale
}

export function mesCuenta(data: AppData, c: Cuenta, mes: string): number {
  let neto = 0
  for (const m of data.movimientos) {
    if (mesDe(m.day) !== mes) continue
    if (m.cuenta === c.id) neto += m.tipo === 'ingreso' ? m.monto : -m.monto
    if (m.tipo === 'mover' && m.destino === c.id) neto += m.monto
  }
  return neto
}

export type Totales = { tienes: number; debes: number; neto: number; conSaldo: number }
export function totales(data: AppData): Totales {
  let tienes = 0, debes = 0, conSaldo = 0
  for (const c of activas(data)) {
    if (c.sinSaldo) continue
    conSaldo++
    const s = saldoDe(data, c)
    if (c.tipo === 'credito') debes += s; else tienes += s
  }
  return { tienes, debes, neto: tienes - debes, conSaldo }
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
export const idFijo = (fijoId: string, mes: string) => `fijo~${fijoId}~${mes}`

export type FijoMes = { fijo: GastoFijo; day: string; anotado: boolean; saltado: boolean }
export function fijosMes(data: AppData, hoy: string): FijoMes[] {
  const mes = mesDe(hoy)
  return data.fijos.map(fijo => ({
    fijo, day: diaDelFijo(fijo, mes),
    anotado: data.movimientos.some(m => m.fijo === fijo.id && mesDe(m.day) === mes),
    saltado: !!fijo.saltar?.includes(mes),
  })).sort((a, b) => a.day.localeCompare(b.day) || a.fijo.nombre.localeCompare(b.fijo.nombre))
}

export function cobrarFijos(data: AppData, hoy: string, ahora = Date.now()): AppData {
  if (!data.fijos.length) return data
  const hay = new Set(data.movimientos.map(m => m.id))
  const nuevos: Movimiento[] = []
  for (const f of data.fijos) {
    const desde = f.at > 0 ? dateKey(new Date(f.at)) : hoy
    let mes = mesDe(desde) < mesMas(mesDe(hoy), -11) ? mesMas(mesDe(hoy), -11) : mesDe(desde)
    for (let k = 0; k < 12 && mes <= mesDe(hoy); k++, mes = mesMas(mes, 1)) {
      const day = diaDelFijo(f, mes)
      const id = idFijo(f.id, mes)
      if (day < desde || day > hoy || hay.has(id) || f.saltar?.includes(mes)) continue
      if (data.movimientos.some(m => m.fijo === f.id && mesDe(m.day) === mes)) continue
      const existe = !f.cuenta || data.cuentas.some(c => c.id === f.cuenta && !c.archivada)
      nuevos.push({ id, tipo: 'gasto', monto: f.monto, cuenta: existe ? f.cuenta : '', categoria: f.categoria, nota: f.nombre, day, at: ahora, fijo: f.id, porConfirmar: true })
      hay.add(id)
    }
  }
  return nuevos.length ? { ...data, movimientos: [...data.movimientos, ...nuevos] } : data
}
export function porConfirmar(data: AppData): Movimiento[] {
  return data.movimientos.filter(m => m.porConfirmar).sort((a, b) => a.day.localeCompare(b.day))
}
export function confirmar(data: AppData, id: string): AppData {
  return { ...data, movimientos: data.movimientos.map(m => m.id === id && m.porConfirmar ? (({ porConfirmar: _, ...resto }) => resto)(m) : m) }
}

export type NuevoMov = { tipo: MovTipo; monto: number; cuenta: string; destino?: string; categoria?: string; nota?: string; day: string; fijo?: string; noDescuenta?: boolean }
export function guardarMov(data: AppData, mov: NuevoMov, id?: string, ahora = Date.now()): AppData {
  const existe = (cid: string | undefined) => !!cid && data.cuentas.some(c => c.id === cid)
  if (mov.monto <= 0 || mov.monto > MAX) return data
  if (mov.tipo === 'mover' ? !existe(mov.cuenta) || !existe(mov.destino) || mov.destino === mov.cuenta : mov.cuenta !== '' && !existe(mov.cuenta)) return data
  const previo = id ? data.movimientos.find(m => m.id === id) : undefined
  const fijo = mov.fijo ?? previo?.fijo
  const fila: Movimiento = {
    id: previo?.id ?? makeId(), tipo: mov.tipo, monto: mov.monto, cuenta: mov.cuenta, day: mov.day, at: previo?.at ?? ahora,
    ...(mov.tipo === 'mover' ? { destino: mov.destino } : { categoria: mov.categoria || 'Otros' }),
    ...(mov.nota?.trim() ? { nota: mov.nota.trim().slice(0, 120) } : {}),
    ...(fijo ? { fijo } : {}),
    ...(mov.tipo !== 'mover' && mov.cuenta && mov.noDescuenta ? { noDescuenta: true } : {}),
  }
  return { ...data, movimientos: previo ? data.movimientos.map(m => m.id === previo.id ? fila : m) : [...data.movimientos, fila] }
}
export function borrarMov(data: AppData, id: string): AppData {
  const m = data.movimientos.find(x => x.id === id)
  if (!m) return data
  const movimientos = data.movimientos.filter(x => x.id !== id)
  const mes = mesDe(m.day)
  const fijos = m.fijo ? data.fijos.map(f => f.id === m.fijo && !f.saltar?.includes(mes) ? { ...f, saltar: [...(f.saltar ?? []), mes].sort().slice(-36) } : f) : data.fijos
  return { ...data, movimientos, fijos }
}

export function guardarCuenta(data: AppData, c: { nombre: string; tipo: CuentaTipo; saldo: number | null }, id?: string, ahora = Date.now()): AppData {
  const nombre = c.nombre.trim().slice(0, 40)
  if (!nombre || (c.saldo !== null && Math.abs(c.saldo) > MAX)) return data
  const sinSaldo = c.saldo === null
  const previa = id ? data.cuentas.find(x => x.id === id) : undefined
  if (previa) {
    const inicial = sinSaldo ? 0 : c.saldo! - saldoDe(data, { ...previa, tipo: c.tipo, inicial: 0 })
    const { sinSaldo: _, ...resto } = previa
    return { ...data, cuentas: data.cuentas.map(x => x.id === previa.id ? { ...resto, nombre, tipo: c.tipo, inicial, ...(sinSaldo ? { sinSaldo: true } : {}) } : x) }
  }
  const orden = data.cuentas.reduce((n, x) => Math.max(n, x.orden + 1), 0)
  return { ...data, cuentas: [...data.cuentas, { id: makeId(), nombre, tipo: c.tipo, inicial: sinSaldo ? 0 : c.saldo!, orden, at: ahora, ...(sinSaldo ? { sinSaldo: true } : {}) }] }
}
export function quitarCuenta(data: AppData, id: string): AppData {
  const usada = data.movimientos.some(m => m.cuenta === id || m.destino === id) || data.fijos.some(f => f.cuenta === id)
  return usada
    ? { ...data, cuentas: data.cuentas.map(c => c.id === id ? { ...c, archivada: true } : c) }
    : { ...data, cuentas: data.cuentas.filter(c => c.id !== id) }
}

export function guardarFijo(data: AppData, f: { nombre: string; monto: number; cuenta: string; categoria: string; dia: number; link?: string }, id?: string, ahora = Date.now()): AppData {
  const nombre = f.nombre.trim().slice(0, 60)
  if (!nombre || f.monto <= 0 || f.monto > MAX || f.dia < 1 || f.dia > 31 || (f.cuenta !== '' && !data.cuentas.some(c => c.id === f.cuenta))) return data
  const previo = id ? data.fijos.find(x => x.id === id) : undefined
  const fila: GastoFijo = { id: previo?.id ?? makeId(), nombre, monto: f.monto, cuenta: f.cuenta, categoria: f.categoria || 'Otros', dia: Math.round(f.dia), at: previo?.at ?? ahora, ...(previo?.saltar ? { saltar: previo.saltar } : {}), ...(linkPago(f.link) ? { link: linkPago(f.link) } : {}) }
  return { ...data, fijos: previo ? data.fijos.map(x => x.id === previo.id ? fila : x) : [...data.fijos, fila] }
}
export function quitarFijo(data: AppData, id: string): AppData {
  return { ...data, fijos: data.fijos.filter(f => f.id !== id), movimientos: data.movimientos.map(m => m.fijo === id && m.porConfirmar ? (({ porConfirmar: _, ...resto }) => resto)(m) : m) }
}
