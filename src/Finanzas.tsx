import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { dateKey, linkPago, type AppData, type Cuenta, type CuentaTipo, type Deuda, type DeudaTipo, type GastoFijo, type MetaAhorro, type Movimiento, type MovTipo } from './lib/model'
import { activas, aCentavos, borrarMov, cadaTexto, guardarMeta, progresoMeta, quitarMeta, ultimosMeses, CATEGORIAS_GASTO, DIAS_SEMANA, CATEGORIAS_INGRESO, confirmar, fijosMes, guardarCuenta, guardarFijo, guardarMov, mesCuenta, mesDe, mesMas, movimientosMes, nombreMes, pesos, porConfirmar, quitarCuenta, quitarFijo, resumenMes, saldoDe, TIPO_CUENTA, totales, deudas, estadoDeuda, guardarDeuda, quitarDeuda, presupuestoMes, guardarPresupuestos, type NuevoMov, type NuevoFijo, type EstadoDeuda } from './lib/finanzas'
import { DuoIcon, type DuoIconName } from './DuoIcons'
import { Sheet } from './Sheet'
import { LogoGoogle } from './LogoGoogle'
import { haptic } from './lib/haptic'
import { abrirFinanzas, anotarFallo, cerrarFinanzas, crearClave, esperaRestante, finanzasAbierta, FUERA_MS, MIN_CLAVE, revisarClave } from './lib/clave'
import { confirmarContrasena, googleFinanzas } from './lib/firebase'

type Commit = (update: (d: AppData) => AppData) => void
type Props = { data: AppData; commit: Commit; onMessage: (t: string, undo?: () => void) => void }
type Abierto =
  | { que: 'mov'; tipo: MovTipo; mov?: Movimiento; deuda?: Deuda }
  | { que: 'cuenta'; tipo?: CuentaTipo; cuenta?: Cuenta }
  | { que: 'fijo'; fijo?: GastoFijo }
  | { que: 'meta'; meta?: MetaAhorro }
  | { que: 'deuda'; deuda?: Deuda }
  | { que: 'presupuesto' }

const TIPOS: CuentaTipo[] = ['efectivo', 'debito', 'credito', 'ahorro']
const ICONO: Record<CuentaTipo, DuoIconName> = { efectivo: 'dinero', debito: 'tarjeta', credito: 'tarjeta', ahorro: 'cofre' }
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

function colorCat(categoria: string | undefined, tipo: MovTipo = 'gasto'): string {
  if (tipo === 'ingreso') return 'var(--d-green)'
  if (tipo === 'mover') return 'var(--d-blue)'
  const i = (CATEGORIAS_GASTO as readonly string[]).indexOf(categoria ?? '')
  return `var(--d-m${i < 0 ? 9 : i})`
}
const pinta = (color: string) => ({ '--c': color }) as CSSProperties
const inicial = (texto?: string) => (texto?.trim().charAt(0) || '?').toUpperCase()

function diaTexto(day: string, hoy: string): string {
  if (day === hoy) return 'Hoy'
  const d = new Date(`${day}T12:00:00`)
  const ayer = new Date(`${hoy}T12:00:00`); ayer.setDate(ayer.getDate() - 1)
  if (dateKey(ayer) === day) return 'Ayer'
  return `${DIAS[d.getDay()]} ${d.getDate()} ${MESES_CORTOS[d.getMonth()]}`
}

function fechaCorta(day: string): string {
  const d = new Date(`${day}T12:00:00`)
  return `${d.getDate()} ${MESES_CORTOS[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : ''}`
}

function montoTexto(c: number): string {
  return c ? (c / 100).toFixed(2).replace(/\.00$/, '') : ''
}

function Externo({ grande }: { grande?: boolean }) {
  return <svg viewBox="0 0 24 24" width={grande ? 22 : 16} height={grande ? 22 : 16} aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
}

function Flecha({ izq }: { izq?: boolean }) {
  return <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d={izq ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
}


export function FinanzasPage(props: Props) {
  const clave = props.data.settings.finanzasClave
  const protegida = !!(clave || props.data.settings.finanzasGoogle)
  const [abierta, setAbierta] = useState(() => !protegida || finanzasAbierta())
  useEffect(() => {
    let oculta = 0
    const ver = () => {
      if (document.hidden) { oculta = Date.now(); return }
      if (oculta && Date.now() - oculta > FUERA_MS) { cerrarFinanzas(); setAbierta(false) }
      oculta = 0
    }
    document.addEventListener('visibilitychange', ver)
    return () => { document.removeEventListener('visibilitychange', ver); cerrarFinanzas() }
  }, [])
  if (protegida && !abierta) return <Candado clave={clave} onAbrir={() => { abrirFinanzas(); setAbierta(true) }} />
  return <FinanzasContenido {...props} />
}

function Candado({ clave, onAbrir }: { clave?: AppData['settings']['finanzasClave']; onAbrir: () => void }) {
  const [texto, setTexto] = useState('')
  const [modo, setModo] = useState<'clave' | 'cuenta' | 'google'>(clave ? 'clave' : 'google')
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [, setTic] = useState(0)
  const espera = esperaRestante()
  useEffect(() => { if (!espera) return; const t = window.setInterval(() => setTic(x => x + 1), 1000); return () => window.clearInterval(t) }, [espera > 0]) // eslint-disable-line react-hooks/exhaustive-deps
  async function probar() {
    if (!texto || ocupado || esperaRestante()) return
    setOcupado(true); setError('')
    const ok = modo === 'clave' && clave ? await revisarClave(texto, clave) : await confirmarContrasena(texto)
    setOcupado(false)
    if (ok) { haptic([10, 20, 10]); onAbrir(); return }
    haptic([40, 60, 40]); anotarFallo(); setTexto('')
    setError(modo === 'clave' ? 'Esa no es la contraseña de Finanzas.' : 'Esa no es la contraseña de tu cuenta.')
  }
  return <section className="d-page d-fin">
    <div className="d-hero green">
      <div className="d-hero-text"><p>Finanzas</p><h1>Protegida</h1><span>{modo === 'clave' ? 'Escribe tu contraseña para entrar' : modo === 'google' ? 'Ábrela con tu cuenta de Google' : 'Escribe la contraseña de tu cuenta Bambú'}</span></div>
      <DuoIcon name="candado" size={64} />
    </div>
    {modo === 'google' ? <div className="d-card d-fin-candado">
      <button type="button" className="d-google" onClick={() => googleFinanzas.ir()}><LogoGoogle />Abrir con Google</button>
      <button type="button" className="d-link" onClick={() => { setModo('cuenta'); setTexto(''); setError('') }}>Usar la contraseña de mi cuenta</button>
    </div> : <form className="d-card d-fin-candado" onSubmit={e => { e.preventDefault(); void probar() }}>
      <label className="d-field"><span>{modo === 'clave' ? 'Contraseña de Finanzas' : 'Contraseña de tu cuenta'}</span>
        <input className="d-input" type="password" autoFocus autoComplete={modo === 'clave' ? 'off' : 'current-password'} enterKeyHint="go" value={texto} onChange={e => { setTexto(e.target.value); setError('') }} /></label>
      {espera > 0 ? <p className="d-hint left red">Muchos intentos. Espera {Math.ceil(espera / 1000)} s.</p> : error && <p className="d-hint left red">{error}</p>}
      <button type="submit" className="d-btn green wide" disabled={!texto || ocupado || espera > 0}>{ocupado ? 'Revisando…' : 'Abrir'}</button>
      <div className="d-auth-or"><span>o</span></div>
      <button type="button" className="d-google" onClick={() => googleFinanzas.ir()}><LogoGoogle />Abrir con Google</button>
      <button type="button" className="d-link" onClick={() => { setModo(m => m === 'clave' ? 'cuenta' : clave ? 'clave' : 'google'); setTexto(''); setError('') }}>{modo === 'clave' ? '¿La olvidaste? Usa la contraseña de tu cuenta' : clave ? 'Usar la contraseña de Finanzas' : 'Volver'}</button>
    </form>}
  </section>
}

function FinanzasContenido({ data, commit, onMessage }: Props) {
  const hoy = dateKey()
  const [mes, setMes] = useState(mesDe(hoy))
  const [abierto, setAbierto] = useState<Abierto | null>(null)
  const [claveAbierta, setClaveAbierta] = useState<'elegir' | 'clave' | null>(null)
  const protegida = !!(data.settings.finanzasClave || data.settings.finanzasGoogle)
  const cuentas = activas(data)
  const nombreDe = useMemo(() => new Map(data.cuentas.map(c => [c.id, c.nombre])), [data.cuentas])
  const t = totales(data)
  const r = resumenMes(data, mes)
  const movs = movimientosMes(data, mes)
  const fijos = fijosMes(data, hoy)
  const pendientes = porConfirmar(data)
  const linkDe = (fid?: string) => fid ? data.fijos.find(f => f.id === fid)?.link : undefined
  const rHoy = mes === mesDe(hoy) ? r : resumenMes(data, mesDe(hoy))
  const cuentaTxt = (m: Movimiento) => !m.cuenta ? 'Solo anotado' : `${nombreDe.get(m.cuenta) ?? '?'}${m.noDescuenta ? ' · sin descontar' : ''}`
  const cerrar = () => setAbierto(null)
  const dd = deudas(data)
  const pres = presupuestoMes(data, mes)
  const fijosGasto = fijos.filter(f => f.fijo.tipo !== 'ingreso'), fijosIngreso = fijos.filter(f => f.fijo.tipo === 'ingreso')
  const soloIngresos = pendientes.every(m => m.tipo === 'ingreso'), soloGastos = pendientes.every(m => m.tipo === 'gasto')
  const porDia = movs.reduce<[string, Movimiento[]][]>((out, m) => { const last = out.at(-1); if (last && last[0] === m.day) last[1].push(m); else out.push([m.day, [m]]); return out }, [])

  return <section className="d-page d-fin dos-col">
    <div className="d-hero green">
      <div className="d-hero-text">
        <p>Finanzas</p>
        <h1>{t.conSaldo ? `Tienes ${pesos(t.tienes)}` : rHoy.salio ? `Gastaste ${pesos(rHoy.salio)}` : 'Tu dinero'}</h1>
        {!t.conSaldo ? <span>{rHoy.salio || rHoy.entro ? `en ${nombreMes(mesDe(hoy)).split(' ')[0]} · entró ${pesos(rHoy.entro)}` : 'Anota tus gastos e ingresos'}</span> : t.debes ? <>
          <span>Debes {pesos(t.debes)} en tarjetas</span>
          <span className="d-fin-neto">Te queda libre {pesos(t.neto)}</span>
        </> : <span>Sin deudas de tarjeta</span>}
      </div>
      <DuoIcon name="dinero" size={64} />
    </div>

    {data.settings.finanzasPideGoogle && !protegida && <div className="d-card d-fin-toca">
      <h2>Falta un paso</h2>
      <p className="d-hint left">Elegiste proteger Finanzas con Google. Confirma tu cuenta una vez para activarlo.</p>
      <button type="button" className="d-google" onClick={() => googleFinanzas.ir('activar')}><LogoGoogle />Confirmar con Google</button>
      <button type="button" className="d-link" onClick={() => commit(d => { const { finanzasPideGoogle: _, ...resto } = d.settings; return { ...d, settings: resto } })}>Mejor sin contraseña</button>
    </div>}
    {!data.settings.finanzasAviso ? <div className="d-card d-fin-aviso">
      <h2>Solo tú ves esto</h2>
      <p className="d-hint left">Tus cuentas, saldos, gastos e ingresos se guardan en tu cuenta para mostrártelos. No salen en amigos, tablas ni en tu perfil, y no se usan para nada más. Bambú no se conecta a tu banco ni te pide números de tarjeta.</p>
      <p className="d-hint left">Al tocar Acepto das tu consentimiento para que se guarden tus datos financieros.</p>
      <button type="button" className="d-btn green wide" onClick={() => commit(d => ({ ...d, settings: { ...d.settings, finanzasAviso: true } }))}>Acepto</button>
    </div> : <>
      {!cuentas.length && <div className="d-card">
      <h2>¿Dónde tienes tu dinero?</h2>
      <p className="d-hint left">Agrega tus cuentas: efectivo, tarjetas, ahorro. Poner cuánto tienen es opcional.</p>
      <div className="d-fin-tipos">{TIPOS.map(tipo => <button key={tipo} type="button" className="d-card" onClick={() => setAbierto({ que: 'cuenta', tipo })}>
        <span className={`d-fin-ico ${tipo}`}><DuoIcon name={ICONO[tipo]} size={30} /></span>
        <b>{TIPO_CUENTA[tipo].nombre}</b><small>{TIPO_CUENTA[tipo].ayuda}</small>
      </button>)}</div>
    </div>}
      <div className="d-fin-acciones">
        <button type="button" className="d-btn red" onClick={() => setAbierto({ que: 'mov', tipo: 'gasto' })}><span aria-hidden="true">−</span> Gasto</button>
        <button type="button" className="d-btn green" onClick={() => setAbierto({ que: 'mov', tipo: 'ingreso' })}><span aria-hidden="true">+</span> Ingreso</button>
        <button type="button" className="d-btn white" disabled={cuentas.length < 2} onClick={() => setAbierto({ que: 'mov', tipo: 'mover' })}>Mover</button>
      </div>

      {pendientes.length > 0 && <div className="d-card d-fin-toca">
        <div className="d-card-head"><h2>{soloGastos ? '¿Lo pagaste?' : soloIngresos ? '¿Te llegó?' : 'Por confirmar'}</h2><DuoIcon name="reloj" size={30} /></div>
        <p className="d-hint left">{soloGastos ? `${pendientes.length === 1 ? 'Este gasto fijo se anotó solo.' : 'Estos gastos fijos se anotaron solos.'} Toca uno para cambiar de dónde salió.` : soloIngresos ? `${pendientes.length === 1 ? 'Este ingreso fijo se anotó solo.' : 'Estos ingresos fijos se anotaron solos.'} Si llegó otra cantidad, tócalo para cambiarla.` : 'Se anotaron solos. Toca uno para cambiar la cuenta o la cantidad.'}</p>
        {pendientes.map(m => { const entra = m.tipo === 'ingreso'; const cuando = mesDe(m.day) === mesDe(hoy) ? 'este mes' : `en ${nombreMes(mesDe(m.day)).split(' ')[0]}`; return <div className="d-fin-fila" key={m.id}>
          <button type="button" className="d-fin-fila-txt" onClick={() => setAbierto({ que: 'mov', tipo: m.tipo, mov: m })}>
            <span className="d-fin-ava" style={pinta(colorCat(m.categoria, m.tipo))}>{entra ? '+' : inicial(m.nota ?? m.categoria)}</span>
            <span className="d-fin-txt"><b>{m.nota ?? m.categoria}</b><small>{cuentaTxt(m)} · {diaTexto(m.day, hoy).toLowerCase()}</small></span>
            <strong className={entra ? 'pos' : ''}>{entra ? `+${pesos(m.monto)}` : pesos(m.monto)}</strong>
          </button>
          {!entra && linkDe(m.fijo) && <a className="d-fin-pagar" href={linkDe(m.fijo)} target="_blank" rel="noopener noreferrer">Ir a pagar <Externo /></a>}
          <div className="d-fin-sino">
            <button type="button" className="d-btn white small" onClick={() => { haptic(8); commit(d => borrarMov(d, m.id)); onMessage(entra ? `${m.nota ?? 'Ingreso'}: no llegó ${cuando}.` : `${m.nota ?? 'Gasto'}: no se pagó ${cuando}.`) }}>{entra ? 'No llegó' : 'No lo pagué'}</button>
            <button type="button" className="d-btn green small" onClick={() => { haptic(10); commit(d => confirmar(d, m.id)) }}>{entra ? 'Sí, me llegó' : 'Sí, lo pagué'}</button>
          </div>
        </div> })}
      </div>}

      <div className="d-card">
        <div className="d-card-head"><h2>Cuentas</h2><button type="button" className="d-link" onClick={() => setAbierto({ que: 'cuenta' })}>+ Cuenta</button></div>
        {!cuentas.length ? <p className="d-hint left">Sin cuentas todavía. Puedes anotar sin cuenta con "Solo anotar".</p> : <ul className="d-fin-lista">{cuentas.map(c => { const s = saldoDe(data, c); const tipo = TIPO_CUENTA[c.tipo].nombre; const delMes = mesCuenta(data, c, mesDe(hoy)); return <li key={c.id}>
          <button type="button" onClick={() => setAbierto({ que: 'cuenta', cuenta: c })}>
            <span className={`d-fin-ico ${c.tipo}`}><DuoIcon name={ICONO[c.tipo]} size={28} /></span>
            <span className="d-fin-txt"><b>{c.nombre}</b>{c.nombre.toLowerCase() !== tipo.toLowerCase() && <small>{tipo}</small>}</span>
            {c.sinSaldo
              ? <strong className="sinsaldo"><small>{c.tipo === 'credito' ? 'Cargos del mes' : 'Este mes'}</small>{c.tipo === 'credito' ? pesos(Math.max(0, -delMes)) : pesos(delMes, true)}</strong>
              : c.tipo === 'credito'
              ? <strong className={s > 0 ? 'deuda' : ''}>{s > 0 ? <><small>Debes</small>{pesos(s)}</> : s < 0 ? <><small>A favor</small>{pesos(-s)}</> : 'Sin deuda'}</strong>
              : <strong className={s < 0 ? 'neg' : ''}>{pesos(s)}</strong>}
          </button>
        </li> })}</ul>}
      </div>

      <div className="d-card">
        <div className="d-card-head"><h2>Me deben y debo</h2><button type="button" className="d-link" onClick={() => setAbierto({ que: 'deuda' })}>+ Agregar</button></div>
        {!data.deudas.length ? <p className="d-hint left">Anota quién te debe y a quién le debes. Si le pones fecha, ese día te aviso al teléfono.</p> : <>
          {dd.meDeben.length > 0 && <><h3 className="d-fin-h3 d-fin-h3-par"><span>Te deben</span><b className="pos">{pesos(dd.teDeben)}</b></h3>
            <ul className="d-fin-metas d-fin-deudas">{dd.meDeben.map(e => <FilaDeuda key={e.deuda.id} e={e} hoy={hoy} onClick={() => setAbierto({ que: 'deuda', deuda: e.deuda })} />)}</ul></>}
          {dd.debo.length > 0 && <><h3 className="d-fin-h3 d-fin-h3-par"><span>Debes</span><b className="neg">{pesos(dd.debes)}</b></h3>
            <ul className="d-fin-metas d-fin-deudas">{dd.debo.map(e => <FilaDeuda key={e.deuda.id} e={e} hoy={hoy} onClick={() => setAbierto({ que: 'deuda', deuda: e.deuda })} />)}</ul></>}
          {!dd.meDeben.length && !dd.debo.length && <p className="d-hint left">Nadie te debe y no debes nada. 🎉</p>}
          {dd.saldadas.length > 0 && <details className="d-fin-saldadas"><summary>Ya saldadas ({dd.saldadas.length})</summary>
            <ul className="d-fin-metas d-fin-deudas">{dd.saldadas.map(e => <FilaDeuda key={e.deuda.id} e={e} hoy={hoy} onClick={() => setAbierto({ que: 'deuda', deuda: e.deuda })} />)}</ul></details>}
        </>}
      </div>

      <div className="d-card">
        <div className="d-fin-mes">
          <button type="button" className="d-fin-flecha" aria-label="Mes anterior" onClick={() => setMes(m => mesMas(m, -1))}><Flecha izq /></button>
          <h2>{nombreMes(mes)}</h2>
          <button type="button" className="d-fin-flecha" aria-label="Mes siguiente" disabled={mes >= mesDe(hoy)} onClick={() => setMes(m => mesMas(m, 1))}><Flecha /></button>
        </div>
        {pres.length > 0 && <>
          <h3 className="d-fin-h3">Presupuesto</h3>
          <ul className="d-fin-cats d-fin-presu">{pres.map(x => <li key={x.categoria} className={x.estado}>
            <div><span><i style={pinta(colorCat(x.categoria))} />{x.categoria}</span><b>{pesos(x.gastado)} <small>de {pesos(x.tope)}</small></b></div>
            <em role="progressbar" aria-label={`${x.categoria}: ${x.pct}% del presupuesto`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, x.pct)}><u style={{ width: `${Math.min(100, Math.max(x.gastado ? 2 : 0, x.pct))}%` }} /></em>
            <small>{x.estado === 'pasado' ? `Te pasaste ${pesos(x.gastado - x.tope)}` : x.estado === 'cerca' ? `Cuidado: te quedan ${pesos(x.tope - x.gastado)}` : `Te quedan ${pesos(x.tope - x.gastado)}`}</small>
          </li>)}</ul>
        </>}
        {!movs.length ? <div className="d-fin-vacio"><DuoIcon name="dinero" size={44} off /><p className="d-hint">Sin movimientos en {nombreMes(mes)}.</p></div> : <>
          <div className="d-fin-tiles">
            <div><span>Entró</span><b className="pos">{pesos(r.entro)}</b></div>
            <div><span>Salió</span><b>{pesos(r.salio)}</b></div>
            <div className="quedo"><span>Te quedó</span><b className={r.quedo < 0 ? 'neg' : ''}>{pesos(r.quedo)}</b></div>
          </div>
          {r.porCategoria.length > 0 && <>
            <h3 className="d-fin-h3">En qué se fue</h3>
            <ul className="d-fin-cats">{r.porCategoria.map(c => { const pct = r.salio ? c.monto / r.salio * 100 : 0; return <li key={c.categoria}>
              <div><span><i style={pinta(colorCat(c.categoria))} />{c.categoria}</span><b>{pesos(c.monto)} <small>{Math.round(pct)}%</small></b></div>
              <em role="img" aria-label={`${c.categoria}: ${Math.round(pct)}% de lo que salió`}><u style={{ width: `${Math.max(2, pct)}%` }} /></em>
            </li> })}</ul>
          </>}
        </>}
        <button type="button" className="d-link d-fin-presu-link" onClick={() => setAbierto({ que: 'presupuesto' })}>{pres.length ? 'Cambiar presupuesto' : 'Poner presupuesto por categoría'}</button>
      </div>

      <SeisMeses data={data} hoy={hoy} />

      <div className="d-card">
        <div className="d-card-head"><h2>Metas de ahorro</h2><button type="button" className="d-link" onClick={() => setAbierto({ que: 'meta' })}>+ Meta</button></div>
        {!data.ahorros.length ? <p className="d-hint left">Un viaje, un colchón para emergencias, algo que quieres comprar. Pon cuánto y para cuándo, y ve cuánto te falta.</p>
          : <ul className="d-fin-metas">{data.ahorros.map(m => { const pr = progresoMeta(data, m, hoy); return <li key={m.id}><button type="button" onClick={() => setAbierto({ que: 'meta', meta: m })}>
            <span className="d-fin-meta-top"><b>{m.nombre}</b><strong className={pr.faltan ? '' : 'pos'}>{pr.faltan ? `${pr.pct}%` : '¡Lista!'}</strong></span>
            <em role="progressbar" aria-label={m.nombre} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pr.pct}><u style={{ width: `${Math.max(pr.pct, pr.llevas ? 2 : 0)}%` }} /></em>
            <small>{pesos(pr.llevas)} de {pesos(m.objetivo)}{pr.faltan ? ` · faltan ${pesos(pr.faltan)}` : ''}{pr.porMes ? ` · ${pesos(pr.porMes)} al mes` : ''}{m.fecha ? ` · para el ${fechaCorta(m.fecha)}` : ''}{pr.mide === 'cuenta' ? ` · en ${nombreDe.get(m.cuenta ?? '')}` : pr.mide === 'sin-cuenta' ? ' · cuenta sin saldo' : ''}</small>
          </button></li> })}</ul>}
      </div>

      {porDia.length > 0 && <div className="d-card">
        <h2>Movimientos</h2>
        {porDia.map(([day, lista]) => { const gasto = lista.reduce((s, m) => s + (m.tipo === 'gasto' ? m.monto : 0), 0); return <div key={day} className="d-fin-dia">
          <p className="d-fin-dia-head"><span>{diaTexto(day, hoy)}</span>{gasto > 0 && <span>−{pesos(gasto)}</span>}</p>
          <ul className="d-fin-lista">{lista.map(m => <li key={m.id}><button type="button" onClick={() => setAbierto({ que: 'mov', tipo: m.tipo, mov: m })}>
            <span className="d-fin-ava" style={pinta(colorCat(m.categoria, m.tipo))}>{m.tipo === 'ingreso' ? '+' : m.tipo === 'mover' ? '⇄' : inicial(m.nota || m.categoria)}</span>
            <span className="d-fin-txt"><b>{m.tipo === 'mover' ? m.nota || 'Mover dinero' : m.nota || m.categoria}</b><small>{m.tipo === 'mover' ? `${nombreDe.get(m.cuenta) ?? '?'} → ${nombreDe.get(m.destino ?? '') ?? '?'}` : `${m.nota ? `${m.categoria} · ` : ''}${cuentaTxt(m)}${m.fijo ? ' · fijo' : ''}${m.deuda ? ' · abono' : ''}`}</small></span>
            <strong className={m.tipo === 'ingreso' ? 'pos' : m.tipo === 'mover' ? 'mov' : ''}>{m.tipo === 'gasto' ? `−${pesos(m.monto)}` : m.tipo === 'ingreso' ? `+${pesos(m.monto)}` : pesos(m.monto)}</strong>
          </button></li>)}</ul>
        </div> })}
      </div>}

      <div className="d-card">
        <div className="d-card-head"><h2>Fijos</h2><button type="button" className="d-link" onClick={() => setAbierto({ que: 'fijo' })}>+ Agregar</button></div>
        {!fijos.length ? <p className="d-hint left">Renta, suscripciones o un cliente que te paga cada mes. Se anotan solos el día que tocan y te pregunta si se pagaron.</p> : <>
          {([['Pagas', fijosGasto], ['Te pagan', fijosIngreso]] as const).map(([titulo, lista]) => lista.length > 0 && <div key={titulo}>
            {fijosGasto.length > 0 && fijosIngreso.length > 0 && <h3 className="d-fin-h3">{titulo}</h3>}
            <ul className="d-fin-lista">{lista.map(f => { const entra = f.fijo.tipo === 'ingreso', espera = f.anotado && pendientes.some(m => m.fijo === f.fijo.id); return <li key={f.fijo.id} className={!entra && f.fijo.link ? 'con-link' : ''}><button type="button" onClick={() => setAbierto({ que: 'fijo', fijo: f.fijo })}>
              <span className="d-fin-ava" style={pinta(colorCat(f.fijo.categoria, entra ? 'ingreso' : 'gasto'))}>{entra ? '+' : inicial(f.fijo.nombre)}</span>
              <span className="d-fin-txt"><b>{f.fijo.nombre}</b><small>{cadaTexto(f.fijo)} · {f.fijo.cuenta ? `${nombreDe.get(f.fijo.cuenta) ?? 'Cuenta borrada'}${f.fijo.noDescuenta ? (entra ? ' · sin sumar' : ' · sin descontar') : ''}` : entra ? 'Solo anotar' : 'Sin cuenta'}</small></span>
              <strong className={espera ? (entra ? 'pos' : '') : f.anotado ? 'pagado' : f.saltado ? 'saltado' : entra ? 'pos' : ''}><small>{espera ? (entra ? '¿Llegó?' : '¿Pagado?') : f.anotado ? (entra ? '✓ Llegó' : '✓ Anotado') : f.saltado ? (entra ? 'No llegó' : 'No se pagó') : f.day === hoy ? 'Hoy' : fechaCorta(f.day)}</small>{entra ? `+${pesos(f.fijo.monto)}` : pesos(f.fijo.monto)}</strong>
            </button>{!entra && f.fijo.link && <a className="d-fin-ir" href={f.fijo.link} target="_blank" rel="noopener noreferrer" aria-label={`Ir a pagar ${f.fijo.nombre}`} title="Ir a pagar"><Externo grande /></a>}</li> })}</ul>
          </div>)}
        </>}
      </div>
    </>}

    {data.settings.finanzasAviso && <div className="d-card d-fin-proteger">
      <label className="d-fin-switch"><input type="checkbox" checked={protegida} onChange={e => { haptic(6); if (e.target.checked) setClaveAbierta('elegir'); else if (window.confirm('¿Quitar la protección de Finanzas? Cualquiera con tu teléfono podrá ver esta sección.')) { commit(d => { const { finanzasClave: _, finanzasGoogle: __, ...resto } = d.settings; return { ...d, settings: resto } }); onMessage('Finanzas ya no está protegida.') } }} />
        <span><b>Proteger Finanzas</b><small>{data.settings.finanzasClave ? 'Se abre con tu contraseña. Se cierra al salir.' : data.settings.finanzasGoogle ? 'Se abre con Google. Se cierra al salir.' : 'Pide contraseña o Google para entrar.'}</small></span></label>
      {protegida && <div className="d-fin-links">
        {data.settings.finanzasClave && <button type="button" className="d-link" onClick={() => setClaveAbierta('clave')}>Cambiar contraseña</button>}
        <button type="button" className="d-link" onClick={() => setClaveAbierta('elegir')}>Cambiar cómo se abre</button>
      </div>}
    </div>}
    {claveAbierta && <ClaveSheet paso={claveAbierta} cambiar={!!data.settings.finanzasClave} onClose={() => setClaveAbierta(null)} onGoogle={() => googleFinanzas.ir('activar')} onGuardar={async nueva => { const c = await crearClave(nueva); commit(d => { const { finanzasGoogle: _, ...resto } = d.settings; return { ...d, settings: { ...resto, finanzasClave: c } } }); abrirFinanzas(); setClaveAbierta(null); onMessage('Listo: Finanzas pide contraseña al entrar.') }} />}
    {abierto?.que === 'mov' && <MovSheet data={data} hoy={hoy} tipo={abierto.tipo} mov={abierto.mov} deuda={abierto.deuda} onClose={cerrar}
      onGuardar={m => {
        commit(d => guardarMov(d, m, abierto.mov?.id))
        if (abierto.mov?.porConfirmar) { cerrar(); return }
        const de = abierto.deuda
        const falta = de ? estadoDeuda(data, de).pendiente - m.monto : 0
        onMessage(de ? (falta > 0 ? `Anotado: ${pesos(m.monto)}. ${de.tipo === 'meDeben' ? `${de.quien} todavía te debe` : `Todavía le debes a ${de.quien}`} ${pesos(falta)}.` : `Listo: ${de.tipo === 'meDeben' ? `${de.quien} ya te pagó todo` : `ya le pagaste todo a ${de.quien}`}.`)
          : abierto.mov ? 'Movimiento corregido.' : m.tipo === 'gasto' ? `Gasto anotado: ${pesos(m.monto)}.` : m.tipo === 'ingreso' ? `Ingreso anotado: ${pesos(m.monto)}.` : `Movido: ${pesos(m.monto)}.`)
        cerrar()
      }}
      onBorrar={abierto.mov ? () => { const m = abierto.mov!; commit(d => borrarMov(d, m.id)); onMessage(m.fijo ? `Borrado. Ese ${m.tipo === 'ingreso' ? 'ingreso' : 'gasto'} fijo no se vuelve a anotar ${m.day.slice(0, 7) === hoy.slice(0, 7) ? 'este mes' : 'ese mes'}.` : 'Movimiento borrado.', m.fijo ? undefined : () => commit(d => d.movimientos.some(x => x.id === m.id) ? d : { ...d, movimientos: [...d.movimientos, m] })); cerrar() } : undefined} />}
    {abierto?.que === 'cuenta' && <CuentaSheet data={data} tipo={abierto.tipo} cuenta={abierto.cuenta} onClose={cerrar}
      onGuardar={c => { commit(d => guardarCuenta(d, c, abierto.cuenta?.id)); onMessage(abierto.cuenta ? `${c.nombre} actualizada.` : `${c.nombre} agregada.`); cerrar() }}
      onQuitar={abierto.cuenta ? () => { const c = abierto.cuenta!; if (!window.confirm(`¿Quitar ${c.nombre}? Lo que ya anotaste se queda.`)) return; commit(d => quitarCuenta(d, c.id)); onMessage(`${c.nombre} quitada.`); cerrar() } : undefined} />}
    {abierto?.que === 'meta' && <MetaSheet data={data} meta={abierto.meta} onClose={cerrar}
      onGuardar={m => { commit(d => guardarMeta(d, m, abierto.meta?.id)); onMessage(`${m.nombre.trim()} guardada.`); cerrar() }}
      onQuitar={abierto.meta ? () => { const m = abierto.meta!; if (!window.confirm(`¿Quitar la meta ${m.nombre}?`)) return; commit(d => quitarMeta(d, m.id)); onMessage('Meta quitada.'); cerrar() } : undefined} />}
    {abierto?.que === 'deuda' && <DeudaSheet data={data} deuda={abierto.deuda} onClose={cerrar}
      onGuardar={x => { commit(d => guardarDeuda(d, x, abierto.deuda?.id)); onMessage(abierto.deuda ? 'Guardado.' : x.tipo === 'meDeben' ? `Anotado: ${x.quien.trim()} te debe ${pesos(x.monto)}.` : `Anotado: le debes ${pesos(x.monto)} a ${x.quien.trim()}.`); cerrar() }}
      onAbono={abierto.deuda ? () => { const de = abierto.deuda!; setAbierto({ que: 'mov', tipo: de.tipo === 'meDeben' ? 'ingreso' : 'gasto', deuda: de }) } : undefined}
      onQuitar={abierto.deuda ? () => { const de = abierto.deuda!; if (!window.confirm(`¿Quitar lo de ${de.quien}? Los pagos que anotaste se quedan en tus movimientos.`)) return; commit(d => quitarDeuda(d, de.id)); onMessage('Quitado.', () => commit(d => d.deudas.some(x => x.id === de.id) ? d : { ...d, deudas: [...d.deudas, de] })); cerrar() } : undefined} />}
    {abierto?.que === 'presupuesto' && <PresupuestoSheet data={data} hoy={hoy} onClose={cerrar} onGuardar={topes => { commit(d => guardarPresupuestos(d, topes)); onMessage(Object.keys(topes).length ? 'Presupuesto guardado.' : 'Presupuesto quitado.'); cerrar() }} />}
    {abierto?.que === 'fijo' && <FijoSheet data={data} fijo={abierto.fijo} onClose={cerrar}
      onGuardar={f => { commit(d => guardarFijo(d, f, abierto.fijo?.id)); onMessage(`${f.nombre} guardado.`); cerrar() }}
      onQuitar={abierto.fijo ? () => { const f = abierto.fijo!; commit(d => quitarFijo(d, f.id)); onMessage(`${f.nombre} quitado.`); cerrar() } : undefined} />}
  </section>
}

function FilaDeuda({ e, hoy, onClick }: { e: EstadoDeuda; hoy: string; onClick: () => void }) {
  const d = e.deuda, cobro = d.tipo === 'meDeben'
  const vence = e.pendiente > 0 && d.fecha ? d.fecha < hoy ? 'paso' : d.fecha === hoy ? 'hoy' : '' : ''
  const cuando = !d.fecha || !e.pendiente ? '' : vence === 'hoy' ? (cobro ? 'hoy toca cobrar' : 'hoy toca pagar') : vence === 'paso' ? `se pasó el ${fechaCorta(d.fecha)}` : `${cobro ? 'cobrar' : 'pagar'} el ${fechaCorta(d.fecha)}`
  const partes = [e.pendiente ? (cobro ? 'Te debe' : 'Le debes') : 'Saldado', e.pagado && e.pendiente ? `${cobro ? 'pagó' : 'pagaste'} ${pesos(e.pagado)} de ${pesos(d.monto)}` : '', d.nota ?? '', cuando].filter(Boolean)
  return <li className={vence}><button type="button" onClick={onClick}>
    <span className="d-fin-meta-top"><b>{d.quien}</b><strong className={!e.pendiente ? 'pagado' : cobro ? 'pos' : 'neg'}>{pesos(e.pendiente || d.monto)}</strong></span>
    {e.pagado > 0 && e.pendiente > 0 && <em role="progressbar" aria-label={`${d.quien}: lleva ${e.pct}% pagado`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={e.pct}><u style={{ width: `${Math.max(2, e.pct)}%` }} /></em>}
    <small>{partes.join(' · ')}</small>
  </button></li>
}

function DeudaSheet({ data, deuda, onClose, onGuardar, onAbono, onQuitar }: { data: AppData; deuda?: Deuda; onClose: () => void; onGuardar: (d: { tipo: DeudaTipo; quien: string; monto: number; nota?: string; fecha?: string }) => void; onAbono?: () => void; onQuitar?: () => void }) {
  const [tipo, setTipo] = useState<DeudaTipo>(deuda?.tipo ?? 'meDeben')
  const [quien, setQuien] = useState(deuda?.quien ?? '')
  const [monto, setMonto] = useState(deuda ? montoTexto(deuda.monto) : '')
  const [nota, setNota] = useState(deuda?.nota ?? '')
  const [fecha, setFecha] = useState(deuda?.fecha ?? '')
  const e = deuda ? estadoDeuda(data, deuda) : null
  const centavos = aCentavos(monto)
  const cobro = tipo === 'meDeben'
  const falta = !quien.trim() ? (cobro ? 'Escribe quién te debe' : 'Escribe a quién le debes') : !centavos ? 'Escribe cuánto' : ''
  return <Sheet title={deuda ? deuda.quien : cobro ? 'Me deben' : 'Debo'} onClose={onClose}>
    {e && <div className="d-fin-abono">
      <p><b>{e.pendiente ? `${cobro ? 'Te debe' : 'Le debes'} ${pesos(e.pendiente)}` : 'Ya quedó saldado'}</b><span>{e.pagado ? `${cobro ? 'Te ha pagado' : 'Le has pagado'} ${pesos(e.pagado)} de ${pesos(e.deuda.monto)}` : 'Todavía no hay pagos'}</span></p>
      {e.pagado > 0 && <em role="progressbar" aria-label="Pagado" aria-valuemin={0} aria-valuemax={100} aria-valuenow={e.pct}><u style={{ width: `${Math.max(2, e.pct)}%` }} /></em>}
      {e.pendiente > 0 && onAbono && <button type="button" className="d-btn green wide" onClick={() => { haptic(8); onAbono() }}>{cobro ? 'Me pagó' : 'Ya pagué'}</button>}
    </div>}
    {!deuda && <div className="d-seg d-fin-seg">{([['meDeben', 'Me deben'], ['debo', 'Debo']] as [DeudaTipo, string][]).map(([v, l]) => <button key={v} type="button" className={tipo === v ? 'on' : ''} aria-pressed={tipo === v} onClick={() => { haptic(6); setTipo(v) }}>{l}</button>)}</div>}
    <label className="d-field"><span>{cobro ? '¿Quién te debe?' : '¿A quién le debes?'}</span><input className="d-input" maxLength={60} placeholder={cobro ? 'Ej. un cliente, un amigo' : 'Ej. tu hermano, la tienda'} value={quien} onChange={ev => setQuien(ev.target.value)} /></label>
    <Monto label="¿Cuánto en total?" valor={monto} on={setMonto} enfoque={!deuda} />
    <div className="d-fin-dos">
      <label className="d-field"><span>Nota (opcional)</span><input className="d-input" maxLength={120} placeholder="Ej. la página web" value={nota} onChange={ev => setNota(ev.target.value)} /></label>
      <label className="d-field"><span>{cobro ? '¿Cuándo te paga?' : '¿Cuándo pagas?'}</span><input className="d-input" type="date" value={fecha} onChange={ev => setFecha(ev.target.value)} /></label>
    </div>
    <p className="d-hint left d-fin-nota">{fecha ? 'Ese día te llega un aviso al teléfono a las 9 am.' : 'La fecha es opcional. Si la pones, ese día te aviso al teléfono.'}</p>
    <Pie>
      <button type="button" className="d-btn green wide" disabled={!!falta} onClick={() => { if (falta || !centavos) return; onGuardar({ tipo, quien, monto: centavos, nota, fecha: fecha || undefined }) }}>{falta || 'Guardar'}</button>
      {onQuitar && <button type="button" className="d-link d-fin-borrar" onClick={onQuitar}>Quitar</button>}
    </Pie>
  </Sheet>
}

function PresupuestoSheet({ data, hoy, onClose, onGuardar }: { data: AppData; hoy: string; onClose: () => void; onGuardar: (topes: Record<string, number>) => void }) {
  const actual = data.settings.presupuestos ?? {}
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(CATEGORIAS_GASTO.map(c => [c, actual[c] ? montoTexto(actual[c]) : ''])))
  const pasado = resumenMes(data, mesMas(mesDe(hoy), -1))
  const gastoPasado = new Map(pasado.porCategoria.map(c => [c.categoria, c.monto]))
  const malos = Object.values(vals).some(v => v.trim() !== '' && !aCentavos(v))
  return <Sheet title="Presupuesto del mes" onClose={onClose}>
    <p className="d-hint left d-fin-nota">Pon un tope a lo que quieres gastar al mes en cada categoría. Deja vacío lo que no quieras limitar.</p>
    <ul className="d-fin-presu-form">{CATEGORIAS_GASTO.map(c => <li key={c}>
      <span><i style={pinta(colorCat(c))} /><b>{c}</b><small>{gastoPasado.get(c) ? `Mes pasado: ${pesos(gastoPasado.get(c)!)}` : 'Sin gastos el mes pasado'}</small></span>
      <div className="d-fin-monto"><i>$</i><input className="d-input" inputMode="decimal" autoComplete="off" aria-label={`Tope de ${c}`} placeholder="Sin tope" value={vals[c]} onChange={ev => { const v = ev.target.value.replace(/[^\d.,]/g, ''); setVals(x => ({ ...x, [c]: v })) }} /></div>
    </li>)}</ul>
    <Pie>
      <button type="button" className="d-btn green wide" disabled={malos} onClick={() => { if (malos) return; onGuardar(Object.fromEntries(Object.entries(vals).filter(([, v]) => v.trim() !== '').map(([k, v]) => [k, aCentavos(v)!]))) }}>{malos ? 'Revisa los montos' : 'Guardar'}</button>
    </Pie>
  </Sheet>
}

const MESES_C = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
function SeisMeses({ data, hoy }: { data: AppData; hoy: string }) {
  const meses = ultimosMeses(data, mesDe(hoy))
  const [sel, setSel] = useState(meses.length - 1)
  if (!meses.some(m => m.entro || m.salio)) return null
  const max = Math.max(1, ...meses.flatMap(m => [m.entro, m.salio]))
  const m = meses[sel]
  const alto = (v: number) => v ? `${Math.max(2, v / max * 100)}%` : '0'
  return <div className="d-card d-fin-6">
    <div className="d-card-head"><h2>Últimos 6 meses</h2><span className="d-fin-leyenda"><span><i className="entro" />Entró</span><span><i className="salio" />Salió</span></span></div>
    <div className="d-fin-barras" role="group" aria-label="Entró y salió por mes">{meses.map((x, i) => <button key={x.mes} type="button" className={i === sel ? 'on' : ''} aria-pressed={i === sel} aria-label={`${nombreMes(x.mes)}: entró ${pesos(x.entro)}, salió ${pesos(x.salio)}`} onClick={() => { haptic(6); setSel(i) }}>
      <span className="d-fin-par"><u className="entro" style={{ height: alto(x.entro) }} /><u className="salio" style={{ height: alto(x.salio) }} /></span>
      <small>{MESES_C[Number(x.mes.slice(5)) - 1]}</small>
    </button>)}</div>
    <p className="d-fin-detalle"><b>{nombreMes(m.mes)}</b><span>Entró {pesos(m.entro)} · Salió {pesos(m.salio)} · Quedó <span className={m.entro - m.salio < 0 ? 'neg' : 'pos'}>{pesos(m.entro - m.salio)}</span></span></p>
  </div>
}

function MetaSheet({ data, meta, onClose, onGuardar, onQuitar }: { data: AppData; meta?: MetaAhorro; onClose: () => void; onGuardar: (m: { nombre: string; objetivo: number; cuenta?: string; llevas?: number; fecha?: string }) => void; onQuitar?: () => void }) {
  const opciones = activas(data).filter(c => !c.sinSaldo && c.tipo !== 'credito')
  const [nombre, setNombre] = useState(meta?.nombre ?? '')
  const [objetivo, setObjetivo] = useState(meta ? montoTexto(meta.objetivo) : '')
  const [cuenta, setCuenta] = useState(meta?.cuenta ?? (opciones.find(c => c.tipo === 'ahorro')?.id ?? ''))
  const [llevas, setLlevas] = useState(meta?.llevas ? montoTexto(meta.llevas) : '')
  const [fecha, setFecha] = useState(meta?.fecha ?? '')
  const obj = aCentavos(objetivo)
  const lleva = llevas.trim() === '' ? 0 : aCentavos(llevas)
  const falta = !nombre.trim() ? 'Escribe qué es' : !obj ? 'Escribe cuánto quieres juntar' : cuenta === '' && lleva === null ? 'Revisa cuánto llevas' : ''
  return <Sheet title={meta ? meta.nombre : 'Nueva meta'} onClose={onClose}>
    <label className="d-field"><span>¿Para qué ahorras?</span><input className="d-input" maxLength={60} placeholder="Ej. Viaje, emergencias, una laptop" value={nombre} onChange={e => setNombre(e.target.value)} /></label>
    <Monto label="¿Cuánto quieres juntar?" valor={objetivo} on={setObjetivo} />
    <Chips label="¿Cómo se mide?" opciones={[...opciones.map(c => [c.id, `Saldo de ${c.nombre}`] as [string, string]), ['', 'Lo anoto yo']]} valor={cuenta} on={setCuenta} />
    {cuenta === '' ? <Monto label="¿Cuánto llevas?" valor={llevas} on={setLlevas} /> : <p className="d-hint left d-fin-nota">Avanza sola con el saldo de esa cuenta.</p>}
    <label className="d-field"><span>¿Para cuándo? (opcional)</span><input className="d-input" type="date" min={dateKey()} value={fecha} onChange={e => setFecha(e.target.value)} /></label>
    <Pie>
      <button type="button" className="d-btn green wide" disabled={!!falta} onClick={() => { if (falta || !obj) return; onGuardar({ nombre, objetivo: obj, ...(cuenta ? { cuenta } : { llevas: lleva ?? 0 }), ...(fecha ? { fecha } : {}) }) }}>{falta || 'Guardar meta'}</button>
      {onQuitar && <button type="button" className="d-link d-fin-borrar" onClick={onQuitar}>Quitar meta</button>}
    </Pie>
  </Sheet>
}

function ClaveSheet({ paso: paso0, cambiar, onClose, onGuardar, onGoogle }: { paso: 'elegir' | 'clave'; cambiar: boolean; onClose: () => void; onGuardar: (c: string) => Promise<void>; onGoogle: () => void }) {
  const [paso, setPaso] = useState(paso0)
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const falta = a.length < MIN_CLAVE ? `Mínimo ${MIN_CLAVE} caracteres` : a !== b ? 'Repítela igual' : ''
  if (paso === 'elegir') return <Sheet title="¿Cómo quieres abrir Finanzas?" onClose={onClose}>
    <p className="d-hint left d-fin-nota">Se pide cada vez que entres. Se cierra al salir de Finanzas o si dejas la app más de un minuto.</p>
    <div className="d-fin-modos">
      <button type="button" className="d-card" onClick={() => { haptic(6); setPaso('clave') }}><span className="d-fin-ico ahorro"><DuoIcon name="candado" size={28} /></span><b>Con contraseña</b><small>Una contraseña solo para Finanzas. Si la olvidas, abres con Google o con la de tu cuenta.</small></button>
      <button type="button" className="d-card" onClick={() => { haptic(6); onGoogle() }}><span className="d-fin-ico google"><LogoGoogle /></span><b>Con Google</b><small>Sin contraseña nueva: confirmas con tu cuenta de Google. Te mandamos a Google una vez para activarlo.</small></button>
    </div>
  </Sheet>
  return <Sheet title={cambiar ? 'Cambiar contraseña' : 'Contraseña de Finanzas'} onClose={onClose}>
    <p className="d-hint left d-fin-nota">Se pide cada vez que entres a Finanzas. Si la olvidas, puedes abrir con Google o con la contraseña de tu cuenta.</p>
    <label className="d-field"><span>Contraseña nueva</span><input className="d-input" type="password" autoComplete="new-password" autoFocus value={a} onChange={e => setA(e.target.value)} /></label>
    <label className="d-field"><span>Repítela</span><input className="d-input" type="password" autoComplete="new-password" value={b} onChange={e => setB(e.target.value)} /></label>
    <Pie>
      <button type="button" className="d-btn green wide" disabled={!!falta || ocupado} onClick={() => { if (falta || ocupado) return; setOcupado(true); void onGuardar(a).finally(() => setOcupado(false)) }}>{falta || (ocupado ? 'Guardando…' : 'Guardar contraseña')}</button>
    </Pie>
  </Sheet>
}

function Chips<T extends string>({ opciones, valor, on, label, color }: { opciones: [T, string][]; valor: T | '' | undefined; on: (v: T) => void; label: string; color?: (v: T) => string }) {
  return <div className="d-field"><span>{label}</span><div className="d-chips d-fin-chips">{opciones.map(([v, l]) => <button key={v} type="button" className={valor === v ? 'on' : ''} aria-pressed={valor === v} onClick={() => { haptic(6); on(v) }}>{color && <i style={pinta(color(v))} />}{l}</button>)}</div></div>
}

function Monto({ valor, on, label, enfoque }: { valor: string; on: (v: string) => void; label: string; enfoque?: boolean }) {
  return <label className="d-field"><span>{label}</span><div className="d-fin-monto"><i>$</i><input className="d-input" inputMode="decimal" autoComplete="off" autoFocus={enfoque} placeholder="0" value={valor} onChange={e => on(e.target.value.replace(/[^\d.,]/g, ''))} /></div></label>
}

function Pie({ children }: { children: React.ReactNode }) {
  return <div className="d-fin-pie">{children}</div>
}

function MovSheet({ data, hoy, tipo: tipo0, mov, deuda, onClose, onGuardar, onBorrar }: { data: AppData; hoy: string; tipo: MovTipo; mov?: Movimiento; deuda?: Deuda; onClose: () => void; onGuardar: (m: NuevoMov) => void; onBorrar?: () => void }) {
  const pendiente = deuda ? estadoDeuda(data, deuda).pendiente : 0
  const cuentas = activas(data)
  const ultima = (t: MovTipo) => [...data.movimientos].filter(m => m.tipo === t && !m.fijo).sort((a, b) => b.at - a.at)[0]
  const [tipo, setTipo] = useState<MovTipo>(mov?.tipo ?? tipo0)
  const [monto, setMonto] = useState(mov ? montoTexto(mov.monto) : deuda ? montoTexto(pendiente) : '')
  const [cuenta, setCuenta] = useState(mov?.cuenta ?? ultima(tipo0)?.cuenta ?? cuentas[0]?.id ?? '')
  const [destino, setDestino] = useState(mov?.destino ?? (tipo0 === 'mover' ? ultima('mover')?.destino ?? '' : ''))
  const [categoria, setCategoria] = useState(mov?.categoria ?? (tipo0 === 'mover' ? '' : ultima(tipo0)?.categoria ?? ''))
  const [nota, setNota] = useState(mov?.nota ?? deuda?.quien ?? '')
  const [day, setDay] = useState(mov?.day ?? hoy)
  const [descontar, setDescontar] = useState(!mov?.noDescuenta)
  const centavos = aCentavos(monto)
  const cats = tipo === 'ingreso' ? CATEGORIAS_INGRESO : CATEGORIAS_GASTO
  const listas: [string, string][] = cuentas.map(c => [c.id, c.nombre])
  const elegida = cuentas.find(c => c.id === cuenta)
  const okCuenta = tipo === 'mover' ? !!elegida : cuenta === '' || !!elegida
  const falta = !centavos ? 'Escribe cuánto' : !okCuenta ? 'Elige la cuenta' : tipo === 'mover' ? (!destino || destino === cuenta ? 'Elige a dónde entra' : '') : !(cats as readonly string[]).includes(categoria) ? 'Elige la categoría' : !/^\d{4}-\d{2}-\d{2}$/.test(day) ? 'Elige la fecha' : ''
  const cambiarTipo = (t: MovTipo) => { haptic(6); setTipo(t); if (t !== 'mover') setCategoria(c => ((t === 'ingreso' ? CATEGORIAS_INGRESO : CATEGORIAS_GASTO) as readonly string[]).includes(c) ? c : ultima(t)?.categoria ?? '') }
  const color = tipo === 'gasto' ? 'red' : tipo === 'ingreso' ? 'green' : 'blue'
  const fijoEntra = mov?.porConfirmar && mov.tipo === 'ingreso'
  return <Sheet title={deuda ? (deuda.tipo === 'meDeben' ? `¿Cuánto te pagó ${deuda.quien}?` : `¿Cuánto le pagaste a ${deuda.quien}?`) : mov?.porConfirmar ? (fijoEntra ? `¿Cuánto te llegó de ${mov.nota ?? 'esto'}?` : `¿Cómo pagaste ${mov.nota ?? 'esto'}?`) : mov ? 'Corregir movimiento' : tipo === 'gasto' ? 'Anotar gasto' : tipo === 'ingreso' ? 'Anotar ingreso' : 'Mover dinero'} onClose={onClose}>
    {!deuda && !mov?.deuda && <div className={`d-seg d-fin-seg ${color}`}>{([['gasto', 'Gasto'], ['ingreso', 'Ingreso'], ['mover', 'Mover']] as [MovTipo, string][]).map(([t, l]) => <button key={t} type="button" className={tipo === t ? 'on' : ''} aria-pressed={tipo === t} onClick={() => cambiarTipo(t)}>{l}</button>)}</div>}
    <Monto label="¿Cuánto?" valor={monto} on={setMonto} enfoque={!mov} />
    {deuda && <p className="d-hint left d-fin-nota">{deuda.tipo === 'meDeben' ? `Te debía ${pesos(pendiente)}. Si te pagó una parte, pon solo esa parte.` : `Debías ${pesos(pendiente)}. Si pagaste una parte, pon solo esa parte.`}</p>}
    {tipo === 'mover' ? <>
      <Chips label="Sale de" opciones={listas} valor={cuenta} on={setCuenta} />
      <Chips label="Entra a" opciones={listas.filter(([id]) => id !== cuenta)} valor={destino} on={setDestino} />
      <p className="d-hint left d-fin-nota">Para sacar del cajero, pagar tu tarjeta o mandar a ahorro. No cuenta como gasto.</p>
    </> : <>
      <Chips label={tipo === 'gasto' ? '¿Con qué pagaste?' : '¿A dónde entró?'} opciones={[...listas, ['', 'Solo anotar']]} valor={cuenta} on={setCuenta} />
      {cuenta === '' && <p className="d-hint left d-fin-nota">Se anota en tu resumen del mes sin tocar ninguna cuenta.</p>}
      {elegida && !elegida.sinSaldo && <label className="d-fin-switch"><input type="checkbox" checked={descontar} onChange={e => { haptic(6); setDescontar(e.target.checked) }} /><span><b>{tipo === 'gasto' ? `Descontar de ${elegida.nombre}` : `Sumar a ${elegida.nombre}`}</b><small>{descontar ? 'Cambia el saldo de la cuenta.' : 'Solo se anota; el saldo no cambia.'}</small></span></label>}
      <Chips label="Categoría" opciones={cats.map(c => [c, c] as [string, string])} valor={categoria} on={setCategoria} color={c => colorCat(c, tipo)} />
    </>}
    <div className="d-fin-dos">
      <label className="d-field"><span>Nota</span><input className="d-input" maxLength={120} placeholder={tipo === 'gasto' ? 'Ej. tacos' : tipo === 'ingreso' ? 'Ej. pago de un cliente' : 'Ej. cajero'} value={nota} onChange={e => setNota(e.target.value)} /></label>
      <label className="d-field"><span>Fecha</span><input className="d-input" type="date" max={hoy} value={day} onChange={e => setDay(e.target.value)} /></label>
    </div>
    <Pie>
      <button type="button" className={`d-btn ${mov?.porConfirmar ? 'green' : color} wide`} disabled={!!falta} onClick={() => { if (falta || !centavos) return; haptic([10, 20, 10]); onGuardar({ tipo, monto: centavos, cuenta, destino: tipo === 'mover' ? destino : undefined, categoria: tipo === 'mover' ? undefined : categoria, nota, day, noDescuenta: tipo !== 'mover' && !!elegida && !elegida.sinSaldo && !descontar, ...(deuda ? { deuda: deuda.id } : {}) }) }}>{falta || (mov?.porConfirmar ? (fijoEntra ? 'Sí, así me llegó' : 'Sí, así lo pagué') : mov ? 'Guardar cambios' : `Guardar ${pesos(centavos ?? 0)}`)}</button>
      {onBorrar && <button type="button" className="d-link d-fin-borrar" onClick={onBorrar}>{mov?.porConfirmar ? (fijoEntra ? 'No me llegó' : 'No lo pagué') : 'Borrar movimiento'}</button>}
    </Pie>
  </Sheet>
}

function CuentaSheet({ data, tipo: tipo0, cuenta, onClose, onGuardar, onQuitar }: { data: AppData; tipo?: CuentaTipo; cuenta?: Cuenta; onClose: () => void; onGuardar: (c: { nombre: string; tipo: CuentaTipo; saldo: number | null }) => void; onQuitar?: () => void }) {
  const [tipo, setTipo] = useState<CuentaTipo>(cuenta?.tipo ?? tipo0 ?? 'efectivo')
  const [nombre, setNombre] = useState(cuenta?.nombre ?? TIPO_CUENTA[tipo0 ?? 'efectivo'].nombre)
  const actual = cuenta ? saldoDe(data, cuenta) : 0
  const [saldo, setSaldo] = useState(cuenta && !cuenta.sinSaldo ? montoTexto(Math.max(0, actual)) || '0' : '')
  const vacio = saldo.trim() === ''
  const centavos = vacio ? null : aCentavos(saldo)
  const valido = !!nombre.trim() && (vacio || centavos !== null)
  const cambiarTipo = (t: CuentaTipo) => { haptic(6); if (!cuenta && Object.values(TIPO_CUENTA).some(x => x.nombre === nombre)) setNombre(TIPO_CUENTA[t].nombre); setTipo(t) }
  return <Sheet title={cuenta ? cuenta.nombre : 'Nueva cuenta'} onClose={onClose}>
    <div className="d-fin-tipo-sel">{TIPOS.map(t => <button key={t} type="button" className={tipo === t ? `on ${t}` : t} aria-pressed={tipo === t} onClick={() => cambiarTipo(t)}><span className={`d-fin-ico ${t}`}><DuoIcon name={ICONO[t]} size={24} /></span>{TIPO_CUENTA[t].nombre}</button>)}</div>
    <p className="d-hint left d-fin-nota">{TIPO_CUENTA[tipo].ayuda}</p>
    <label className="d-field"><span>Nombre</span><input className="d-input" maxLength={40} placeholder="Ej. BBVA, Nu, Cartera" value={nombre} onChange={e => setNombre(e.target.value)} /></label>
    <Monto label={tipo === 'credito' ? '¿Cuánto debes hoy? (opcional)' : '¿Cuánto tiene hoy? (opcional)'} valor={saldo} on={setSaldo} />
    <p className="d-hint left d-fin-nota">{vacio ? 'Sin saldo: solo se anota lo que entra y sale de esta cuenta.' : cuenta ? 'Bambú ajusta la cuenta para que quede en eso sin tocar tus movimientos.' : 'Desde aquí Bambú lleva el saldo con lo que anotes.'}</p>
    <Pie>
      <button type="button" className="d-btn green wide" disabled={!valido} onClick={() => { if (!valido) return; onGuardar({ nombre, tipo, saldo: vacio ? null : centavos }) }}>{cuenta ? 'Guardar' : 'Agregar cuenta'}</button>
      {onQuitar && <button type="button" className="d-link d-fin-borrar" onClick={onQuitar}>Quitar cuenta</button>}
    </Pie>
  </Sheet>
}

type Cada = 'mes' | 'semana' | 'anio'
function FijoSheet({ data, fijo, onClose, onGuardar, onQuitar }: { data: AppData; fijo?: GastoFijo; onClose: () => void; onGuardar: (f: NuevoFijo) => void; onQuitar?: () => void }) {
  const cuentas = activas(data)
  const [tipo, setTipo] = useState<'gasto' | 'ingreso'>(fijo?.tipo === 'ingreso' ? 'ingreso' : 'gasto')
  const entra = tipo === 'ingreso'
  const cats: readonly string[] = entra ? CATEGORIAS_INGRESO : CATEGORIAS_GASTO
  const [descontar, setDescontar] = useState(!fijo?.noDescuenta)
  const [nombre, setNombre] = useState(fijo?.nombre ?? '')
  const [monto, setMonto] = useState(fijo ? montoTexto(fijo.monto) : '')
  const [cuenta, setCuenta] = useState(fijo ? fijo.cuenta : cuentas[0]?.id ?? '')
  const [categoria, setCategoria] = useState(fijo?.categoria ?? 'Suscripciones')
  const [cada, setCada] = useState<Cada>(fijo?.cada ?? 'mes')
  const [dia, setDia] = useState(fijo && !fijo.cada ? String(fijo.dia) : '')
  const [semana, setSemana] = useState(fijo?.cada === 'semana' ? String(fijo.dia) : '')
  const [fecha, setFecha] = useState(fijo?.cada === 'anio' ? `${new Date().getFullYear()}-${String(fijo.mes).padStart(2, '0')}-${String(fijo.dia).padStart(2, '0')}` : '')
  const [link, setLink] = useState(fijo?.link ?? '')
  const linkMalo = tipo === 'gasto' && !!link.trim() && !linkPago(link)
  const centavos = aCentavos(monto)
  const d = cada === 'semana' ? Number(semana) : cada === 'anio' ? Number(fecha.slice(8, 10)) : Number(dia)
  const mesAnio = Number(fecha.slice(5, 7))
  const diaOk = cada === 'semana' ? d >= 1 && d <= 7 : cada === 'anio' ? /^\d{4}-\d{2}-\d{2}$/.test(fecha) && mesAnio >= 1 : Number.isInteger(d) && d >= 1 && d <= 31
  const elegida = cuentas.find(c => c.id === cuenta)
  const falta = !nombre.trim() ? 'Escribe qué es' : !centavos ? 'Escribe cuánto' : !cats.includes(categoria) ? 'Elige la categoría' : !diaOk ? (cada === 'semana' ? 'Elige el día de la semana' : cada === 'anio' ? 'Elige la fecha' : 'Elige el día (1 a 31)') : cuenta !== '' && !cuentas.some(c => c.id === cuenta) ? 'Elige la cuenta' : linkMalo ? 'Revisa el link' : ''
  return <Sheet title={fijo ? fijo.nombre : entra ? 'Nuevo ingreso fijo' : 'Nuevo gasto fijo'} onClose={onClose}>
    <div className={`d-seg d-fin-seg ${entra ? 'green' : 'red'}`}>{([['gasto', 'Gasto'], ['ingreso', 'Ingreso']] as ['gasto' | 'ingreso', string][]).map(([v, l]) => <button key={v} type="button" className={tipo === v ? 'on' : ''} aria-pressed={tipo === v} onClick={() => { haptic(6); setTipo(v); setCategoria(c => ((v === 'ingreso' ? CATEGORIAS_INGRESO : CATEGORIAS_GASTO) as readonly string[]).includes(c) ? c : v === 'ingreso' ? 'Clientes' : 'Suscripciones') }}>{l}</button>)}</div>
    <label className="d-field"><span>¿Qué es?</span><input className="d-input" maxLength={60} placeholder={entra ? 'Ej. sueldo, un cliente que paga cada mes' : 'Ej. Renta, Netflix, gimnasio'} value={nombre} onChange={e => setNombre(e.target.value)} /></label>
    <div className="d-seg d-fin-seg">{([['mes', 'Mensual'], ['semana', 'Semanal'], ['anio', 'Anual']] as [Cada, string][]).map(([v, l]) => <button key={v} type="button" className={cada === v ? 'on' : ''} aria-pressed={cada === v} onClick={() => { haptic(6); setCada(v) }}>{l}</button>)}</div>
    <div className={cada === 'semana' ? 'd-fin-uno' : `d-fin-dos ${cada === 'mes' ? 'fijo' : 'par'}`}>
      <Monto label="¿Cuánto?" valor={monto} on={setMonto} />
      {cada === 'mes' && <label className="d-field"><span>Día del mes</span><input className="d-input d-fin-dia-in" inputMode="numeric" placeholder="1 a 31" value={dia} onChange={e => setDia(e.target.value.replace(/\D/g, '').slice(0, 2))} /></label>}
      {cada === 'anio' && <label className="d-field"><span>¿Qué día del año?</span><input className="d-input" type="date" value={fecha} onChange={e => setFecha(e.target.value)} /></label>}
    </div>
    {cada === 'semana' && <Chips label="¿Qué día de la semana?" opciones={DIAS_SEMANA.map((n, i) => [String(i + 1), n.charAt(0).toUpperCase() + n.slice(1, 3)] as [string, string])} valor={semana} on={setSemana} />}
    <Chips label={entra ? '¿A dónde entra?' : '¿Con qué se paga?'} opciones={[...cuentas.map(c => [c.id, c.nombre] as [string, string]), ['', entra ? 'Solo anotar' : 'Sin cuenta']]} valor={cuenta} on={setCuenta} />
    {elegida && !elegida.sinSaldo && <label className="d-fin-switch"><input type="checkbox" checked={descontar} onChange={e => { haptic(6); setDescontar(e.target.checked) }} /><span><b>{entra ? `Sumar a ${elegida.nombre}` : `Descontar de ${elegida.nombre}`}</b><small>{descontar ? 'Cambia el saldo de la cuenta.' : 'Solo se anota; el saldo no cambia.'}</small></span></label>}
    <p className="d-hint left d-fin-nota">{entra ? 'Se anota solo cada vez que toca y te pregunta si te llegó. Si llega otra cantidad, la cambias ahí.' : 'Se anota solo cada vez que toca y te pregunta si lo pagaste.'}</p>
    <Chips label="Categoría" opciones={cats.map(c => [c, c] as [string, string])} valor={categoria} on={setCategoria} color={c => colorCat(c, entra ? 'ingreso' : 'gasto')} />
    {!entra && <><label className="d-field"><span>Link para pagar (opcional)</span><input className="d-input" type="url" inputMode="url" autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={300} placeholder="Ej. la página de pago de tu banco o servicio" value={link} onChange={e => setLink(e.target.value)} /></label>
    {linkMalo ? <p className="d-hint left red d-fin-nota">Ese link no parece válido. Debe ser una página segura (https).</p> : <p className="d-hint left d-fin-nota">Te sale un botón "Ir a pagar" que abre esa página.</p>}</>}
    <Pie>
      <button type="button" className="d-btn green wide" disabled={!!falta} onClick={() => { if (falta || !centavos) return; onGuardar({ nombre, monto: centavos, cuenta, categoria, dia: d, link: entra ? undefined : link.trim() || undefined, ...(cada === 'mes' ? {} : { cada }), ...(cada === 'anio' ? { mes: mesAnio } : {}), ...(entra ? { tipo: 'ingreso' as const } : {}), ...(elegida && !elegida.sinSaldo && !descontar ? { noDescuenta: true } : {}) }) }}>{falta || 'Guardar'}</button>
      {onQuitar && <button type="button" className="d-link d-fin-borrar" onClick={onQuitar}>{entra ? 'Quitar ingreso fijo' : 'Quitar gasto fijo'}</button>}
    </Pie>
  </Sheet>
}
