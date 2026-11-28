import { useMemo, useState } from 'react'
import { dateKey, type AppData, type Cuenta, type CuentaTipo, type GastoFijo, type Movimiento, type MovTipo } from './lib/model'
import { activas, aCentavos, borrarMov, CATEGORIAS_GASTO, CATEGORIAS_INGRESO, fijosMes, guardarCuenta, guardarFijo, guardarMov, mesDe, mesMas, movimientosMes, nombreMes, pagarFijo, pesos, quitarCuenta, quitarFijo, resumenMes, saldoDe, TIPO_CUENTA, totales, type NuevoMov } from './lib/finanzas'
import { DuoIcon } from './DuoIcons'
import { Sheet } from './Sheet'
import { haptic } from './lib/haptic'

type Commit = (update: (d: AppData) => AppData) => void
type Props = { data: AppData; commit: Commit; onMessage: (t: string, undo?: () => void) => void }
type Abierto =
  | { que: 'mov'; tipo: MovTipo; mov?: Movimiento }
  | { que: 'cuenta'; tipo?: CuentaTipo; cuenta?: Cuenta }
  | { que: 'fijo'; fijo?: GastoFijo }

const TIPOS: CuentaTipo[] = ['efectivo', 'debito', 'credito', 'ahorro']
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

function diaTexto(day: string, hoy: string): string {
  if (day === hoy) return 'Hoy'
  const d = new Date(`${day}T12:00:00`)
  const ayer = new Date(`${hoy}T12:00:00`); ayer.setDate(ayer.getDate() - 1)
  if (dateKey(ayer) === day) return 'Ayer'
  return `${DIAS[d.getDay()]} ${d.getDate()} ${MESES_CORTOS[d.getMonth()]}`
}

function montoTexto(c: number): string {
  return c ? (c / 100).toFixed(2).replace(/\.00$/, '') : ''
}

export function FinanzasPage({ data, commit, onMessage }: Props) {
  const hoy = dateKey()
  const [mes, setMes] = useState(mesDe(hoy))
  const [abierto, setAbierto] = useState<Abierto | null>(null)
  const cuentas = activas(data)
  const nombreDe = useMemo(() => new Map(data.cuentas.map(c => [c.id, c.nombre])), [data.cuentas])
  const t = totales(data)
  const r = resumenMes(data, mes)
  const movs = movimientosMes(data, mes)
  const fijos = fijosMes(data, hoy)
  const tocan = fijos.filter(f => f.toca)
  const cerrar = () => setAbierto(null)
  const porDia = movs.reduce<[string, Movimiento[]][]>((out, m) => { const last = out.at(-1); if (last && last[0] === m.day) last[1].push(m); else out.push([m.day, [m]]); return out }, [])

  return <section className="d-page d-fin">
    <div className="d-hero green">
      <div className="d-hero-text">
        <p>Finanzas</p>
        <h1>{cuentas.length ? `Tienes ${pesos(t.tienes)}` : 'Tu dinero'}</h1>
        <span>{!cuentas.length ? 'Agrega tus cuentas para empezar' : t.debes ? `Debes ${pesos(t.debes)} en tarjetas · Neto ${pesos(t.neto)}` : 'Sin deudas de tarjeta'}</span>
      </div>
      <DuoIcon name="dinero" size={64} />
    </div>

    {!data.settings.finanzasAviso ? <div className="d-card d-fin-aviso">
      <h2>Solo tú ves esto</h2>
      <p className="d-hint left">Tus cuentas, saldos, gastos e ingresos se guardan en tu cuenta para mostrártelos. No salen en amigos, tablas ni en tu perfil, y no se usan para nada más. Bambú no se conecta a tu banco ni te pide números de tarjeta.</p>
      <p className="d-hint left">Al tocar Acepto das tu consentimiento para que se guarden tus datos financieros.</p>
      <button type="button" className="d-btn green wide" onClick={() => commit(d => ({ ...d, settings: { ...d.settings, finanzasAviso: true } }))}>Acepto</button>
    </div> : !cuentas.length ? <div className="d-card">
      <h2>¿Dónde tienes tu dinero?</h2>
      <p className="d-hint left">Agrega cada cuenta con lo que tiene hoy. En la de crédito pones lo que debes.</p>
      <div className="d-fin-tipos">{TIPOS.map(tipo => <button key={tipo} type="button" className="d-card" onClick={() => setAbierto({ que: 'cuenta', tipo })}><b>{TIPO_CUENTA[tipo].nombre}</b><small>{TIPO_CUENTA[tipo].ayuda}</small></button>)}</div>
    </div> : <>
      <div className="d-fin-acciones">
        <button type="button" className="d-btn red" onClick={() => setAbierto({ que: 'mov', tipo: 'gasto' })}>− Gasto</button>
        <button type="button" className="d-btn green" onClick={() => setAbierto({ que: 'mov', tipo: 'ingreso' })}>+ Ingreso</button>
        <button type="button" className="d-btn white" onClick={() => setAbierto({ que: 'mov', tipo: 'mover' })}>Mover</button>
      </div>

      {tocan.length > 0 && <div className="d-card d-fin-toca">
        <h2>Toca pagar</h2>
        {tocan.map(f => <div className="d-fin-fila" key={f.fijo.id}>
          <div><b>{f.fijo.nombre} · {pesos(f.fijo.monto)}</b><small>{nombreDe.get(f.fijo.cuenta) ?? 'Cuenta borrada'} · día {f.fijo.dia}</small></div>
          <button type="button" className="d-btn gold small" onClick={() => { haptic(10); commit(d => pagarFijo(d, f.fijo.id, hoy)); onMessage(`${f.fijo.nombre} anotado: ${pesos(f.fijo.monto)}.`) }}>Anotar</button>
        </div>)}
      </div>}

      <div className="d-card">
        <div className="d-card-head"><h2>Cuentas</h2><button type="button" className="d-link" onClick={() => setAbierto({ que: 'cuenta' })}>+ Cuenta</button></div>
        <ul className="d-fin-cuentas">{cuentas.map(c => { const s = saldoDe(data, c); return <li key={c.id}>
          <button type="button" onClick={() => setAbierto({ que: 'cuenta', cuenta: c })}>
            <i className={`d-fin-tipo ${c.tipo}`} aria-hidden="true" />
            <span><b>{c.nombre}</b><small>{TIPO_CUENTA[c.tipo].nombre}</small></span>
            <strong className={s < 0 && c.tipo !== 'credito' ? 'neg' : ''}>{c.tipo === 'credito' ? (s > 0 ? `Debes ${pesos(s)}` : s < 0 ? `A favor ${pesos(-s)}` : 'Sin deuda') : pesos(s)}</strong>
          </button>
        </li> })}</ul>
      </div>

      <div className="d-card">
        <div className="d-fin-mes">
          <button type="button" className="d-x" aria-label="Mes anterior" onClick={() => setMes(m => mesMas(m, -1))}>‹</button>
          <h2>{nombreMes(mes)}</h2>
          <button type="button" className="d-x" aria-label="Mes siguiente" disabled={mes >= mesDe(hoy)} onClick={() => setMes(m => mesMas(m, 1))}>›</button>
        </div>
        <div className="d-fin-tiles">
          <div><span>Entró</span><b className="pos">{pesos(r.entro)}</b></div>
          <div><span>Salió</span><b>{pesos(r.salio)}</b></div>
          <div><span>Te quedó</span><b className={r.quedo < 0 ? 'neg' : ''}>{pesos(r.quedo)}</b></div>
        </div>
        {r.porCategoria.length > 0 && <ul className="d-fin-cats" aria-label="En qué se fue">{r.porCategoria.map(c => { const pct = r.salio ? c.monto / r.salio * 100 : 0; return <li key={c.categoria}>
          <div><span>{c.categoria}</span><b>{pesos(c.monto)} <small>{Math.round(pct)}%</small></b></div>
          <i role="img" aria-label={`${c.categoria}: ${Math.round(pct)}% de lo que salió`}><u style={{ width: `${Math.max(2, pct)}%` }} /></i>
        </li> })}</ul>}
        {!movs.length && <p className="d-hint left">Sin movimientos en {nombreMes(mes)}.</p>}
      </div>

      {porDia.length > 0 && <div className="d-card">
        <h2>Movimientos</h2>
        {porDia.map(([day, lista]) => <div key={day} className="d-fin-dia">
          <p className="d-eyebrow">{diaTexto(day, hoy)}</p>
          <ul className="d-fin-movs">{lista.map(m => <li key={m.id}><button type="button" onClick={() => setAbierto({ que: 'mov', tipo: m.tipo, mov: m })}>
            <span><b>{m.tipo === 'mover' ? m.nota || 'Mover dinero' : m.nota || m.categoria}</b><small>{m.tipo === 'mover' ? `${nombreDe.get(m.cuenta) ?? '?'} → ${nombreDe.get(m.destino ?? '') ?? '?'}` : `${m.nota ? `${m.categoria} · ` : ''}${nombreDe.get(m.cuenta) ?? '?'}`}</small></span>
            <strong className={m.tipo === 'ingreso' ? 'pos' : m.tipo === 'mover' ? 'mov' : ''}>{m.tipo === 'gasto' ? `−${pesos(m.monto)}` : m.tipo === 'ingreso' ? `+${pesos(m.monto)}` : pesos(m.monto)}</strong>
          </button></li>)}</ul>
        </div>)}
      </div>}

      <div className="d-card">
        <div className="d-card-head"><h2>Gastos fijos</h2><button type="button" className="d-link" onClick={() => setAbierto({ que: 'fijo' })}>+ Agregar</button></div>
        {!fijos.length ? <p className="d-hint left">Renta, suscripciones, lo que pagas cada mes. El día que toca te sale arriba para anotarlo con un toque.</p>
          : <ul className="d-fin-movs">{fijos.map(f => <li key={f.fijo.id}><button type="button" onClick={() => setAbierto({ que: 'fijo', fijo: f.fijo })}>
            <span><b>{f.fijo.nombre}</b><small>Día {f.fijo.dia} · {nombreDe.get(f.fijo.cuenta) ?? 'Cuenta borrada'}{f.pagado ? ' · ✓ pagado este mes' : ''}</small></span>
            <strong>{pesos(f.fijo.monto)}</strong>
          </button></li>)}</ul>}
      </div>
    </>}

    {abierto?.que === 'mov' && <MovSheet data={data} hoy={hoy} tipo={abierto.tipo} mov={abierto.mov} onClose={cerrar}
      onGuardar={m => { commit(d => guardarMov(d, m, abierto.mov?.id)); onMessage(abierto.mov ? 'Movimiento corregido.' : m.tipo === 'gasto' ? `Gasto anotado: ${pesos(m.monto)}.` : m.tipo === 'ingreso' ? `Ingreso anotado: ${pesos(m.monto)}.` : `Movido: ${pesos(m.monto)}.`); cerrar() }}
      onBorrar={abierto.mov ? () => { const m = abierto.mov!; commit(d => borrarMov(d, m.id)); onMessage('Movimiento borrado.', () => commit(d => d.movimientos.some(x => x.id === m.id) ? d : { ...d, movimientos: [...d.movimientos, m] })); cerrar() } : undefined} />}
    {abierto?.que === 'cuenta' && <CuentaSheet data={data} tipo={abierto.tipo} cuenta={abierto.cuenta} onClose={cerrar}
      onGuardar={c => { commit(d => guardarCuenta(d, c, abierto.cuenta?.id)); onMessage(abierto.cuenta ? `${c.nombre} actualizada.` : `${c.nombre} agregada.`); cerrar() }}
      onQuitar={abierto.cuenta ? () => { const c = abierto.cuenta!; if (!window.confirm(`¿Quitar ${c.nombre}? Lo que ya anotaste se queda.`)) return; commit(d => quitarCuenta(d, c.id)); onMessage(`${c.nombre} quitada.`); cerrar() } : undefined} />}
    {abierto?.que === 'fijo' && <FijoSheet data={data} fijo={abierto.fijo} onClose={cerrar}
      onGuardar={f => { commit(d => guardarFijo(d, f, abierto.fijo?.id)); onMessage(`${f.nombre} guardado.`); cerrar() }}
      onQuitar={abierto.fijo ? () => { const f = abierto.fijo!; commit(d => quitarFijo(d, f.id)); onMessage(`${f.nombre} quitado.`); cerrar() } : undefined} />}
  </section>
}

function Chips<T extends string>({ opciones, valor, on, label }: { opciones: [T, string][]; valor: T | '' | undefined; on: (v: T) => void; label: string }) {
  return <div className="d-field"><span>{label}</span><div className="d-chips">{opciones.map(([v, l]) => <button key={v} type="button" className={valor === v ? 'on' : ''} aria-pressed={valor === v} onClick={() => { haptic(6); on(v) }}>{l}</button>)}</div></div>
}

function Monto({ valor, on, label }: { valor: string; on: (v: string) => void; label: string }) {
  return <label className="d-field"><span>{label}</span><div className="d-fin-monto"><i>$</i><input className="d-input" inputMode="decimal" autoComplete="off" placeholder="0" value={valor} onChange={e => on(e.target.value)} /></div></label>
}

function MovSheet({ data, hoy, tipo: tipo0, mov, onClose, onGuardar, onBorrar }: { data: AppData; hoy: string; tipo: MovTipo; mov?: Movimiento; onClose: () => void; onGuardar: (m: NuevoMov) => void; onBorrar?: () => void }) {
  const cuentas = activas(data)
  const ultima = (t: MovTipo) => [...data.movimientos].filter(m => m.tipo === t).sort((a, b) => b.at - a.at)[0]
  const [tipo, setTipo] = useState<MovTipo>(mov?.tipo ?? tipo0)
  const [monto, setMonto] = useState(mov ? montoTexto(mov.monto) : '')
  const [cuenta, setCuenta] = useState(mov?.cuenta ?? ultima(tipo0)?.cuenta ?? cuentas[0]?.id ?? '')
  const [destino, setDestino] = useState(mov?.destino ?? (tipo0 === 'mover' ? ultima('mover')?.destino ?? '' : ''))
  const [categoria, setCategoria] = useState(mov?.categoria ?? (tipo0 === 'mover' ? '' : ultima(tipo0)?.categoria ?? ''))
  const [nota, setNota] = useState(mov?.nota ?? '')
  const [day, setDay] = useState(mov?.day ?? hoy)
  const centavos = aCentavos(monto)
  const cats = tipo === 'ingreso' ? CATEGORIAS_INGRESO : CATEGORIAS_GASTO
  const listas: [string, string][] = cuentas.map(c => [c.id, c.nombre])
  const valido = !!centavos && cuentas.some(c => c.id === cuenta) && /^\d{4}-\d{2}-\d{2}$/.test(day) && (tipo === 'mover' ? !!destino && destino !== cuenta : (cats as readonly string[]).includes(categoria))
  const cambiarTipo = (t: MovTipo) => { setTipo(t); if (t !== 'mover') setCategoria(c => ((t === 'ingreso' ? CATEGORIAS_INGRESO : CATEGORIAS_GASTO) as readonly string[]).includes(c) ? c : ultima(t)?.categoria ?? '') }
  return <Sheet title={mov ? 'Corregir movimiento' : tipo === 'gasto' ? 'Anotar gasto' : tipo === 'ingreso' ? 'Anotar ingreso' : 'Mover dinero'} onClose={onClose}>
    <div className="d-seg">{([['gasto', 'Gasto'], ['ingreso', 'Ingreso'], ['mover', 'Mover']] as [MovTipo, string][]).map(([t, l]) => <button key={t} type="button" className={tipo === t ? 'on' : ''} aria-pressed={tipo === t} onClick={() => cambiarTipo(t)}>{l}</button>)}</div>
    <Monto label="¿Cuánto?" valor={monto} on={setMonto} />
    {tipo === 'mover' ? <>
      <Chips label="Sale de" opciones={listas} valor={cuenta} on={setCuenta} />
      <Chips label="Entra a" opciones={listas.filter(([id]) => id !== cuenta)} valor={destino} on={setDestino} />
      <p className="d-hint left">Para sacar del cajero, pagar tu tarjeta o mandar a ahorro. No cuenta como gasto.</p>
    </> : <>
      <Chips label={tipo === 'gasto' ? '¿Con qué pagaste?' : '¿A dónde entró?'} opciones={listas} valor={cuenta} on={setCuenta} />
      <Chips label="Categoría" opciones={cats.map(c => [c, c] as [string, string])} valor={categoria} on={setCategoria} />
    </>}
    <label className="d-field"><span>Nota (opcional)</span><input className="d-input" maxLength={120} placeholder={tipo === 'gasto' ? 'Ej. tacos' : tipo === 'ingreso' ? 'Ej. pago de un cliente' : 'Ej. cajero'} value={nota} onChange={e => setNota(e.target.value)} /></label>
    <label className="d-field"><span>Fecha</span><input className="d-input" type="date" max={hoy} value={day} onChange={e => setDay(e.target.value)} /></label>
    <button type="button" className={`d-btn ${tipo === 'gasto' ? 'red' : tipo === 'ingreso' ? 'green' : 'blue'} wide`} disabled={!valido} onClick={() => { if (!valido || !centavos) return; haptic([10, 20, 10]); onGuardar({ tipo, monto: centavos, cuenta, destino: tipo === 'mover' ? destino : undefined, categoria: tipo === 'mover' ? undefined : categoria, nota, day }) }}>{mov ? 'Guardar cambios' : 'Guardar'}</button>
    {onBorrar && <button type="button" className="d-btn white wide d-quitar" onClick={onBorrar}>Borrar movimiento</button>}
  </Sheet>
}

function CuentaSheet({ data, tipo: tipo0, cuenta, onClose, onGuardar, onQuitar }: { data: AppData; tipo?: CuentaTipo; cuenta?: Cuenta; onClose: () => void; onGuardar: (c: { nombre: string; tipo: CuentaTipo; saldo: number }) => void; onQuitar?: () => void }) {
  const [tipo, setTipo] = useState<CuentaTipo>(cuenta?.tipo ?? tipo0 ?? 'efectivo')
  const [nombre, setNombre] = useState(cuenta?.nombre ?? TIPO_CUENTA[tipo0 ?? 'efectivo'].nombre)
  const actual = cuenta ? saldoDe(data, cuenta) : 0
  const [saldo, setSaldo] = useState(cuenta ? montoTexto(Math.max(0, actual)) : '')
  const centavos = saldo.trim() === '' ? 0 : aCentavos(saldo)
  const valido = !!nombre.trim() && centavos !== null
  const cambiarTipo = (t: CuentaTipo) => { if (!cuenta && Object.values(TIPO_CUENTA).some(x => x.nombre === nombre)) setNombre(TIPO_CUENTA[t].nombre); setTipo(t) }
  return <Sheet title={cuenta ? cuenta.nombre : 'Nueva cuenta'} onClose={onClose}>
    <Chips label="Tipo" opciones={TIPOS.map(t => [t, TIPO_CUENTA[t].nombre] as [CuentaTipo, string])} valor={tipo} on={cambiarTipo} />
    <p className="d-hint left">{TIPO_CUENTA[tipo].ayuda}</p>
    <label className="d-field"><span>Nombre</span><input className="d-input" maxLength={40} placeholder="Ej. BBVA, Nu, Cartera" value={nombre} onChange={e => setNombre(e.target.value)} /></label>
    <Monto label={tipo === 'credito' ? '¿Cuánto debes hoy?' : '¿Cuánto tiene hoy?'} valor={saldo} on={setSaldo} />
    {cuenta && <p className="d-hint left">Si lo cambias, Bambú ajusta la cuenta para que quede en eso sin tocar tus movimientos.</p>}
    <button type="button" className="d-btn green wide" disabled={!valido} onClick={() => { if (!valido || centavos === null) return; onGuardar({ nombre, tipo, saldo: centavos }) }}>{cuenta ? 'Guardar' : 'Agregar cuenta'}</button>
    {onQuitar && <button type="button" className="d-btn white wide d-quitar" onClick={onQuitar}>Quitar cuenta</button>}
  </Sheet>
}

function FijoSheet({ data, fijo, onClose, onGuardar, onQuitar }: { data: AppData; fijo?: GastoFijo; onClose: () => void; onGuardar: (f: { nombre: string; monto: number; cuenta: string; categoria: string; dia: number }) => void; onQuitar?: () => void }) {
  const cuentas = activas(data)
  const [nombre, setNombre] = useState(fijo?.nombre ?? '')
  const [monto, setMonto] = useState(fijo ? montoTexto(fijo.monto) : '')
  const [cuenta, setCuenta] = useState(fijo?.cuenta ?? cuentas[0]?.id ?? '')
  const [categoria, setCategoria] = useState(fijo?.categoria ?? 'Suscripciones')
  const [dia, setDia] = useState(fijo ? String(fijo.dia) : '')
  const centavos = aCentavos(monto)
  const d = Number(dia)
  const valido = !!nombre.trim() && !!centavos && cuentas.some(c => c.id === cuenta) && Number.isInteger(d) && d >= 1 && d <= 31
  return <Sheet title={fijo ? fijo.nombre : 'Nuevo gasto fijo'} onClose={onClose}>
    <label className="d-field"><span>¿Qué es?</span><input className="d-input" maxLength={60} placeholder="Ej. Renta, Claude, Netflix" value={nombre} onChange={e => setNombre(e.target.value)} /></label>
    <Monto label="¿Cuánto?" valor={monto} on={setMonto} />
    <label className="d-field"><span>Día del mes que se paga</span><input className="d-input" inputMode="numeric" placeholder="1 a 31" value={dia} onChange={e => setDia(e.target.value.replace(/\D/g, '').slice(0, 2))} /></label>
    <Chips label="¿Con qué se paga?" opciones={cuentas.map(c => [c.id, c.nombre] as [string, string])} valor={cuenta} on={setCuenta} />
    <Chips label="Categoría" opciones={CATEGORIAS_GASTO.map(c => [c, c] as [string, string])} valor={categoria} on={setCategoria} />
    <button type="button" className="d-btn green wide" disabled={!valido} onClick={() => { if (!valido || !centavos) return; onGuardar({ nombre, monto: centavos, cuenta, categoria, dia: d }) }}>Guardar</button>
    {onQuitar && <button type="button" className="d-btn white wide d-quitar" onClick={onQuitar}>Quitar gasto fijo</button>}
  </Sheet>
}
