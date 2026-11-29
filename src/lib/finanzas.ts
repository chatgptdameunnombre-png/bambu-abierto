import { dateKey, linkPago, makeId, type AppData, type Cuenta, type CuentaTipo, type Deuda, type DeudaTipo, type GastoFijo, type MetaAhorro, type Movimiento, type MovTipo } from './model'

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

export const DIAS_SEMANA = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'] as const
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const dt = (day: string) => new Date(`${day}T12:00:00`)
const masDias = (day: string, n: number) => { const d = dt(day); d.setDate(d.getDate() + n); return dateKey(d) }

export function diaDelFijo(f: GastoFijo, mes: string): string {
  const [a, m] = mes.split('-').map(Number)
  const ultimo = new Date(a, m, 0).getDate()
  return `${mes}-${String(Math.min(f.dia, ultimo)).padStart(2, '0')}`
}
function diaDelAnio(f: GastoFijo, anio: number): string {
  return diaDelFijo(f, `${anio}-${String(f.mes ?? 1).padStart(2, '0')}`)
}
export function claveDe(f: GastoFijo, day: string): string {
  return f.cada === 'semana' ? day : f.cada === 'anio' ? day.slice(0, 4) : day.slice(0, 7)
}
export function cadaTexto(f: GastoFijo): string {
  if (f.cada === 'semana') return `Cada ${DIAS_SEMANA[f.dia - 1]}`
  if (f.cada === 'anio') return `Cada ${f.dia} ${MESES_CORTOS[(f.mes ?? 1) - 1]}`
  return `Día ${f.dia}`
}
function ocurrencias(f: GastoFijo, desde: string, hasta: string): string[] {
  const out: string[] = []
  if (f.cada === 'semana') {
    let d = desde < masDias(hasta, -7 * 11) ? masDias(hasta, -7 * 11) : desde
    const quiero = f.dia % 7
    while (dt(d).getDay() !== quiero) d = masDias(d, 1)
    for (; d <= hasta; d = masDias(d, 7)) out.push(d)
  } else if (f.cada === 'anio') {
    for (let a = Math.max(Number(desde.slice(0, 4)), Number(hasta.slice(0, 4)) - 2); a <= Number(hasta.slice(0, 4)); a++) out.push(diaDelAnio(f, a))
  } else {
    let mes = mesDe(desde) < mesMas(mesDe(hasta), -11) ? mesMas(mesDe(hasta), -11) : mesDe(desde)
    for (let k = 0; k < 12 && mes <= mesDe(hasta); k++, mes = mesMas(mes, 1)) out.push(diaDelFijo(f, mes))
  }
  return out.filter(d => d >= desde && d <= hasta)
}
export function proximaVez(f: GastoFijo, hoy: string): string {
  if (f.cada === 'semana') { let d = hoy; while (dt(d).getDay() !== f.dia % 7) d = masDias(d, 1); return d }
  if (f.cada === 'anio') { const este = diaDelAnio(f, Number(hoy.slice(0, 4))); return este >= hoy ? este : diaDelAnio(f, Number(hoy.slice(0, 4)) + 1) }
  const este = diaDelFijo(f, mesDe(hoy)); return este >= hoy ? este : diaDelFijo(f, mesMas(mesDe(hoy), 1))
}
export const idFijo = (fijoId: string, clave: string) => `fijo~${fijoId}~${clave}`

export type FijoMes = { fijo: GastoFijo; day: string; anotado: boolean; saltado: boolean }
export function fijosMes(data: AppData, hoy: string): FijoMes[] {
  return data.fijos.map(fijo => {
    const ultima = ocurrencias(fijo, '0000-00-00', hoy).at(-1)
    const enCurso = fijo.cada === 'semana' ? (ultima && ultima > masDias(hoy, -7) ? ultima : '') : fijo.cada === 'anio' ? diaDelAnio(fijo, Number(hoy.slice(0, 4))) : diaDelFijo(fijo, mesDe(hoy))
    const clave = enCurso ? claveDe(fijo, enCurso) : ''
    const anotado = !!clave && data.movimientos.some(m => m.fijo === fijo.id && claveDe(fijo, m.day) === clave)
    const saltado = !!clave && !!fijo.saltar?.includes(clave)
    return { fijo, day: anotado || saltado ? enCurso : proximaVez(fijo, hoy), anotado, saltado }
  }).sort((a, b) => a.day.localeCompare(b.day) || a.fijo.nombre.localeCompare(b.fijo.nombre))
}

export function cobrarFijos(data: AppData, hoy: string, ahora = Date.now()): AppData {
  if (!data.fijos.length) return data
  const hay = new Set(data.movimientos.map(m => m.id))
  const nuevos: Movimiento[] = []
  for (const f of data.fijos) {
    const desde = f.at > 0 ? dateKey(new Date(f.at)) : hoy
    for (const day of ocurrencias(f, desde, hoy)) {
      const clave = claveDe(f, day)
      const id = idFijo(f.id, clave)
      if (hay.has(id) || f.saltar?.includes(clave)) continue
      if (data.movimientos.some(m => m.fijo === f.id && claveDe(f, m.day) === clave)) continue
      const existe = !f.cuenta || data.cuentas.some(c => c.id === f.cuenta && !c.archivada)
      const cuenta = existe ? f.cuenta : ''
      nuevos.push({ id, tipo: f.tipo === 'ingreso' ? 'ingreso' : 'gasto', monto: f.monto, cuenta, categoria: f.categoria, nota: f.nombre, day, at: ahora, fijo: f.id, porConfirmar: true, ...(cuenta && f.noDescuenta ? { noDescuenta: true } : {}) })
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

export type NuevoMov = { tipo: MovTipo; monto: number; cuenta: string; destino?: string; categoria?: string; nota?: string; day: string; fijo?: string; noDescuenta?: boolean; deuda?: string }
export function guardarMov(data: AppData, mov: NuevoMov, id?: string, ahora = Date.now()): AppData {
  const existe = (cid: string | undefined) => !!cid && data.cuentas.some(c => c.id === cid)
  if (mov.monto <= 0 || mov.monto > MAX) return data
  if (mov.tipo === 'mover' ? !existe(mov.cuenta) || !existe(mov.destino) || mov.destino === mov.cuenta : mov.cuenta !== '' && !existe(mov.cuenta)) return data
  const previo = id ? data.movimientos.find(m => m.id === id) : undefined
  const fijo = mov.fijo ?? previo?.fijo
  const deuda = mov.tipo === 'mover' ? undefined : mov.deuda ?? previo?.deuda
  const fila: Movimiento = {
    id: previo?.id ?? makeId(), tipo: mov.tipo, monto: mov.monto, cuenta: mov.cuenta, day: mov.day, at: previo?.at ?? ahora,
    ...(mov.tipo === 'mover' ? { destino: mov.destino } : { categoria: mov.categoria || 'Otros' }),
    ...(mov.nota?.trim() ? { nota: mov.nota.trim().slice(0, 120) } : {}),
    ...(fijo ? { fijo } : {}),
    ...(mov.tipo !== 'mover' && mov.cuenta && mov.noDescuenta ? { noDescuenta: true } : {}),
    ...(deuda ? { deuda } : {}),
  }
  return { ...data, movimientos: previo ? data.movimientos.map(m => m.id === previo.id ? fila : m) : [...data.movimientos, fila] }
}
export function borrarMov(data: AppData, id: string): AppData {
  const m = data.movimientos.find(x => x.id === id)
  if (!m) return data
  const movimientos = data.movimientos.filter(x => x.id !== id)
  const fijos = m.fijo ? data.fijos.map(f => { if (f.id !== m.fijo) return f; const clave = claveDe(f, m.day); return f.saltar?.includes(clave) ? f : { ...f, saltar: [...(f.saltar ?? []), clave].sort().slice(-60) } }) : data.fijos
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

export type NuevoFijo = { nombre: string; monto: number; cuenta: string; categoria: string; dia: number; link?: string; cada?: 'semana' | 'anio'; mes?: number; tipo?: 'ingreso'; noDescuenta?: boolean }
export function guardarFijo(data: AppData, f: NuevoFijo, id?: string, ahora = Date.now()): AppData {
  const nombre = f.nombre.trim().slice(0, 60)
  if (!nombre || f.monto <= 0 || f.monto > MAX || f.dia < 1 || f.dia > (f.cada === 'semana' ? 7 : 31) || (f.cada === 'anio' && !(f.mes && f.mes >= 1 && f.mes <= 12)) || (f.cuenta !== '' && !data.cuentas.some(c => c.id === f.cuenta))) return data
  const previo = id ? data.fijos.find(x => x.id === id) : undefined
  const fila: GastoFijo = { id: previo?.id ?? makeId(), nombre, monto: f.monto, cuenta: f.cuenta, categoria: f.categoria || 'Otros', dia: Math.round(f.dia), at: previo?.at ?? ahora, ...(previo?.saltar ? { saltar: previo.saltar } : {}), ...(linkPago(f.link) ? { link: linkPago(f.link) } : {}), ...(f.cada ? { cada: f.cada } : {}), ...(f.cada === 'anio' ? { mes: f.mes } : {}), ...(f.tipo === 'ingreso' ? { tipo: 'ingreso' as const } : {}), ...(f.cuenta && f.noDescuenta ? { noDescuenta: true } : {}) }
  return { ...data, fijos: previo ? data.fijos.map(x => x.id === previo.id ? fila : x) : [...data.fijos, fila] }
}
export function quitarFijo(data: AppData, id: string): AppData {
  return { ...data, fijos: data.fijos.filter(f => f.id !== id), movimientos: data.movimientos.map(m => m.fijo === id && m.porConfirmar ? (({ porConfirmar: _, ...resto }) => resto)(m) : m) }
}

export type MesBarra = { mes: string; entro: number; salio: number }
export function ultimosMeses(data: AppData, hasta: string, n = 6): MesBarra[] {
  return Array.from({ length: n }, (_, k) => mesMas(hasta, k - n + 1)).map(mes => { const r = resumenMes(data, mes); return { mes, entro: r.entro, salio: r.salio } })
}

export type Progreso = { llevas: number; pct: number; faltan: number; porMes?: number; meses?: number; mide: 'cuenta' | 'manual' | 'sin-cuenta' }
export function progresoMeta(data: AppData, m: MetaAhorro, hoy: string): Progreso {
  const c = m.cuenta ? data.cuentas.find(x => x.id === m.cuenta && !x.archivada) : undefined
  const mide = m.cuenta ? c && !c.sinSaldo ? 'cuenta' : 'sin-cuenta' : 'manual'
  const llevas = mide === 'cuenta' && c ? Math.max(0, c.tipo === 'credito' ? 0 : saldoDe(data, c)) : mide === 'manual' ? m.llevas ?? 0 : 0
  const faltan = Math.max(0, m.objetivo - llevas)
  const pct = Math.min(100, Math.floor(llevas / m.objetivo * 100))
  if (!m.fecha || faltan === 0 || m.fecha <= hoy) return { llevas, pct, faltan, mide }
  const [a1, m1] = hoy.split('-').map(Number), [a2, m2] = m.fecha.split('-').map(Number)
  const meses = Math.max(1, (a2 - a1) * 12 + (m2 - m1))
  return { llevas, pct, faltan, meses, porMes: Math.ceil(faltan / meses), mide }
}
export function guardarMeta(data: AppData, m: { nombre: string; objetivo: number; cuenta?: string; llevas?: number; fecha?: string }, id?: string, ahora = Date.now()): AppData {
  const nombre = m.nombre.trim().slice(0, 60)
  if (!nombre || m.objetivo <= 0 || m.objetivo > MAX || (m.cuenta && !data.cuentas.some(c => c.id === m.cuenta)) || (m.llevas !== undefined && (m.llevas < 0 || m.llevas > MAX))) return data
  const previa = id ? data.ahorros.find(x => x.id === id) : undefined
  const fila: MetaAhorro = { id: previa?.id ?? makeId(), nombre, objetivo: m.objetivo, at: previa?.at ?? ahora, ...(m.cuenta ? { cuenta: m.cuenta } : { llevas: m.llevas ?? 0 }), ...(m.fecha && /^\d{4}-\d{2}-\d{2}$/.test(m.fecha) ? { fecha: m.fecha } : {}) }
  return { ...data, ahorros: previa ? data.ahorros.map(x => x.id === previa.id ? fila : x) : [...data.ahorros, fila] }
}
export function quitarMeta(data: AppData, id: string): AppData {
  return { ...data, ahorros: data.ahorros.filter(m => m.id !== id) }
}

export function fechasFijos(data: AppData, hoy: string, dias = 45): string[] {
  const hasta = masDias(hoy, dias)
  const out = new Set<string>()
  for (const f of data.fijos) if (f.tipo !== 'ingreso') for (const day of ocurrencias(f, hoy, hasta)) if (!f.saltar?.includes(claveDe(f, day))) out.add(day)
  return [...out].sort().slice(0, 40)
}

export function fechasCobros(data: AppData, hoy: string, dias = 45): string[] {
  const hasta = masDias(hoy, dias)
  const out = new Set<string>()
  for (const f of data.fijos) if (f.tipo === 'ingreso') for (const day of ocurrencias(f, hoy, hasta)) if (!f.saltar?.includes(claveDe(f, day))) out.add(day)
  for (const e of deudasCon(data, 'meDeben')) if (e.deuda.fecha && e.pendiente > 0 && e.deuda.fecha >= hoy && e.deuda.fecha <= hasta) out.add(e.deuda.fecha)
  return [...out].sort().slice(0, 40)
}
export function fechasPagos(data: AppData, hoy: string, dias = 45): string[] {
  const hasta = masDias(hoy, dias)
  return [...new Set(deudasCon(data, 'debo').filter(e => e.deuda.fecha && e.pendiente > 0 && e.deuda.fecha >= hoy && e.deuda.fecha <= hasta).map(e => e.deuda.fecha!))].sort().slice(0, 40)
}

export type EstadoDeuda = { deuda: Deuda; pagado: number; pendiente: number; pct: number }
export function estadoDeuda(data: AppData, d: Deuda): EstadoDeuda {
  const tipo: MovTipo = d.tipo === 'meDeben' ? 'ingreso' : 'gasto'
  const pagado = data.movimientos.reduce((s, m) => s + (m.deuda === d.id && m.tipo === tipo ? m.monto : 0), 0)
  return { deuda: d, pagado, pendiente: Math.max(0, d.monto - pagado), pct: Math.min(100, Math.floor(pagado / d.monto * 100)) }
}
function deudasCon(data: AppData, tipo: DeudaTipo): EstadoDeuda[] {
  return data.deudas.filter(d => d.tipo === tipo).map(d => estadoDeuda(data, d))
}
export type Deudas = { meDeben: EstadoDeuda[]; debo: EstadoDeuda[]; saldadas: EstadoDeuda[]; teDeben: number; debes: number }
export function deudas(data: AppData): Deudas {
  const todas = data.deudas.map(d => estadoDeuda(data, d))
  const orden = (a: EstadoDeuda, b: EstadoDeuda) => (a.deuda.fecha ?? '9999').localeCompare(b.deuda.fecha ?? '9999') || b.pendiente - a.pendiente || a.deuda.quien.localeCompare(b.deuda.quien)
  const meDeben = todas.filter(e => e.deuda.tipo === 'meDeben' && e.pendiente > 0).sort(orden)
  const debo = todas.filter(e => e.deuda.tipo === 'debo' && e.pendiente > 0).sort(orden)
  return { meDeben, debo, saldadas: todas.filter(e => e.pendiente === 0).sort((a, b) => b.deuda.at - a.deuda.at), teDeben: meDeben.reduce((s, e) => s + e.pendiente, 0), debes: debo.reduce((s, e) => s + e.pendiente, 0) }
}
export function guardarDeuda(data: AppData, d: { tipo: DeudaTipo; quien: string; monto: number; nota?: string; fecha?: string }, id?: string, ahora = Date.now()): AppData {
  const quien = d.quien.trim().slice(0, 60)
  if (!quien || d.monto <= 0 || d.monto > MAX || (d.tipo !== 'meDeben' && d.tipo !== 'debo')) return data
  const previa = id ? data.deudas.find(x => x.id === id) : undefined
  const fila: Deuda = { id: previa?.id ?? makeId(), tipo: d.tipo, quien, monto: d.monto, at: previa?.at ?? ahora, ...(d.nota?.trim() ? { nota: d.nota.trim().slice(0, 120) } : {}), ...(d.fecha && /^\d{4}-\d{2}-\d{2}$/.test(d.fecha) ? { fecha: d.fecha } : {}) }
  return { ...data, deudas: previa ? data.deudas.map(x => x.id === previa.id ? fila : x) : [...data.deudas, fila] }
}
export function quitarDeuda(data: AppData, id: string): AppData {
  return { ...data, deudas: data.deudas.filter(d => d.id !== id) }
}

export type Presupuesto = { categoria: string; tope: number; gastado: number; pct: number; estado: 'bien' | 'cerca' | 'pasado' }
export function presupuestoMes(data: AppData, mes: string): Presupuesto[] {
  const topes = data.settings.presupuestos ?? {}
  const gastado = new Map<string, number>()
  for (const m of data.movimientos) if (m.tipo === 'gasto' && mesDe(m.day) === mes) { const k = m.categoria ?? 'Otros'; gastado.set(k, (gastado.get(k) ?? 0) + m.monto) }
  const orden = (c: string) => { const i = (CATEGORIAS_GASTO as readonly string[]).indexOf(c); return i < 0 ? 99 : i }
  return Object.entries(topes).map(([categoria, tope]) => {
    const g = gastado.get(categoria) ?? 0
    const pct = Math.floor(g / tope * 100)
    return { categoria, tope, gastado: g, pct, estado: g > tope ? 'pasado' as const : pct >= 80 ? 'cerca' as const : 'bien' as const }
  }).sort((a, b) => orden(a.categoria) - orden(b.categoria) || a.categoria.localeCompare(b.categoria))
}
export function guardarPresupuestos(data: AppData, topes: Record<string, number>): AppData {
  const limpio = Object.fromEntries(Object.entries(topes).filter(([k, v]) => k.length > 0 && k.length <= 40 && Number.isSafeInteger(v) && v > 0 && v <= MAX))
  const { presupuestos: _, ...resto } = data.settings
  return { ...data, settings: Object.keys(limpio).length ? { ...resto, presupuestos: limpio } : resto }
}
