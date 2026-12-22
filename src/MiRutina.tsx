import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { dateKey, type AppData, type Routine, type RoutineItem, type RoutineKind, type TrainPlan } from './lib/model'
import { applyBump, avanceRutina, bloqueEmpezado, bloquesDe, bumps, CATALOG, clockOf, conCorta, conHoyNo, conHoyNoVarios, cortaDe, doneCount, hoyNoDe, label, lockActive, logSet, minutosRutina, newItem, nextStep, planOf, quietBump, roundsOf, routineFor, routineProgress, setsNeeded, stepsOf, undoLast, weekIndex, WEEK_DAYS, WEEK_SHORT, type Step } from './lib/rutina'
import { XP } from './lib/xp'
import { chime, useNow, useWakeLock } from './ui'
import { haptic } from './lib/haptic'
import { BroteArt } from './Brote'
import { DuoIcon } from './DuoIcons'
import { LibrePage } from './Libre'
import { AventuraCard, AventuraPage } from './Aventura'
import { ArmarSheet, CambiarSheet, ElegirRutina } from './ArmarRutina'
import { cambiarEnSemana, minutosDe, quitarDeSemana, recortable, recortar, type Tiempo } from './lib/armar'
import { Progreso } from './Progreso'
import { RedesPage } from './Candado'
import { DuelosPage, useDuelosToca } from './Duelos'
import { BotonCamara, CamaraValor } from './Candado'
import { conCamara } from './lib/minutos'
import { guiaDe } from './lib/guias'
import { faseDe, intervaloDe, textoIntervalo } from './lib/intervalos'
import { Sheet } from './Sheet'
import { DeporteSheet } from './DeporteSheet'
import { RelojPendientes } from './RelojPendientes'
import { EditarDeporte } from './EditarDeporte'
import { ajusteDe, decision, deportePorId, deportesOn, detalleDeporte, distanciaTexto, lista, nombreDeporte, recomendacion, tituloDeporte } from './lib/deportes'

type Commit = (update: (d: AppData) => AppData) => void
type Msg = (t: string, undo?: () => void) => void
const PREP = 10
export const RUN_KEY = 'bambu.rutina.abierta'
function runSaved(day: string): boolean { try { return localStorage.getItem(RUN_KEY) === day } catch { return false } }
type Feedback = { name: string; value: string; xp: number; rest: boolean; side?: 1 | 2 }

function Ring({ total, left }: { total: number; left: number }) {
  const frac = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0
  return <svg className="d-dial-ring" viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="46" className="track" pathLength="100" />
    {frac > 0 && <circle cx="50" cy="50" r="46" className="fill" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - frac * 100} />}
  </svg>
}

const CHISPAS: CSSProperties[] = Array.from({ length: 18 }, (_, i) => { const a = i / 18 * Math.PI * 2 + (i % 3) * 0.2, d = 96 + (i % 4) * 22; return { '--dx': `${Math.round(Math.cos(a) * d)}px`, '--dy': `${Math.round(Math.sin(a) * d)}px`, '--rot': `${(i * 47) % 360}deg` } as CSSProperties })

function Completado({ nombre, valor, xp, onFin }: { nombre: string; valor: string; xp: number; onFin: () => void }) {
  const fin = useRef(onFin)
  useEffect(() => {
    const cierra = window.setTimeout(() => fin.current(), 1900)
    return () => window.clearTimeout(cierra)
  }, [])
  return <div className="d-hecho" role="status" aria-live="assertive" onClick={onFin}>
    <div className="d-hecho-in">
      <div className="d-hecho-check"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M18 33 l10 10 l19 -21" /></svg><span className="d-hecho-chispas" aria-hidden="true">{CHISPAS.map((c, i) => <i key={i} className={`c${i % 4}`} style={c} />)}</span></div>
      <b>¡Completado!</b>
      <span>{nombre} · {valor}</span>
      <em>+{xp} XP</em>
    </div>
  </div>
}

function Runner({ data, commit, rt, today, start, rest, onClose, corta = 0, faltan = 0, contada = false, onFalta }: { data: AppData; commit: Commit; rt: Routine; today: string; start: string | null; rest: number; onClose: () => void; corta?: Tiempo; faltan?: number; contada?: boolean; onFalta?: () => void }) {
  useWakeLock(true)
  const [focus, setFocus] = useState<string | null>(start)
  const [count, setCount] = useState(0)
  const [adjust, setAdjust] = useState(false)
  const [timer, setTimer] = useState<{ startedAt: number | null; before: number }>({ startedAt: null, before: 0 })
  const [restUntil, setRestUntil] = useState<number | null>(null)
  const [prepUntil, setPrepUntil] = useState<number | null>(null)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [opened] = useState(() => Date.now())
  const [earned, setEarned] = useState(0)
  const [cam, setCam] = useState(false)
  const [hecho, setHecho] = useState<{ nombre: string; valor: string; xp: number } | null>(null)
  const [guia, setGuia] = useState<string | null>(null)
  const steps = useMemo(() => stepsOf(rt), [rt])
  const pending = steps.filter(st => doneCount(data, today, st.item) < st.slot)
  const step: Step | null = (focus && pending.find(st => st.item.id === focus)) || nextStep(data, today, rt)
  const item = step?.item
  const bloqueAqui = item?.bloque ? bloquesDe(rt).find(b => b.bloque === item.bloque) ?? null : null
  const saltaBloque = bloqueAqui && !bloqueEmpezado(data, today, bloqueAqui.nombres) ? bloqueAqui : null
  const running = timer.startedAt !== null
  const now = useNow(running || restUntil !== null || prepUntil !== null, 200)
  const elapsed = timer.before + (timer.startedAt ? (now - timer.startedAt) / 1000 : 0)
  const iv = item ? intervaloDe(item) : null
  const fase = iv ? faseDe(iv, elapsed) : null
  const left = item ? Math.max(0, (iv ? iv.total : item.target) - elapsed) : 0
  const restLeft = restUntil ? Math.max(0, Math.ceil((restUntil - now) / 1000)) : 0
  const prepLeft = prepUntil ? Math.max(0, Math.ceil((prepUntil - now) / 1000)) : 0
  const beeped = useRef(0)
  const prog = routineProgress(data, today, rt)
  const fired = useRef(false)
  const faseVista = useRef('')
  const faseAviso = useRef('')
  const faseKey = fase && running ? `${fase.intento}-${fase.fase}` : ''
  const faseSeg = fase && running ? Math.ceil(fase.quedan) : 0

  useEffect(() => { setCount(0); setAdjust(false); setTimer({ startedAt: null, before: 0 }); setPrepUntil(null); fired.current = false; faseVista.current = ''; faseAviso.current = '' }, [item?.id, step?.slot])
  useEffect(() => {
    if (!faseKey) return
    if (faseVista.current && faseVista.current !== faseKey) chime()
    faseVista.current = faseKey
  }, [faseKey])
  useEffect(() => {
    if (!faseKey || faseSeg < 1 || faseSeg > 3 || left <= faseSeg) return
    const k = `${faseKey}-${faseSeg}`
    if (faseAviso.current !== k) { faseAviso.current = k; haptic(40) }
  }, [faseKey, faseSeg]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!prepUntil) return
    if (prepLeft <= 0) { setPrepUntil(null); setTimer({ startedAt: Date.now(), before: 0 }); chime(); return }
    if (prepLeft <= 3 && beeped.current !== prepLeft) { beeped.current = prepLeft; haptic(40) }
  }, [prepLeft, prepUntil])
  useEffect(() => { if (restUntil && restLeft <= 0) { chime(); setRestUntil(null) } }, [restLeft, restUntil])
  useEffect(() => {
    if (!item || item.kind !== 'seconds' || !running || item.target <= 0 || left > 0 || fired.current) return
    fired.current = true
    chime()
    save(item.target)
  }, [left, running]) // eslint-disable-line react-hooks/exhaustive-deps

  function save(value: number, camara = false) {
    if (!item || !step) return
    haptic([15, 30, 15])
    const before = step
    setTimer(t => ({ startedAt: null, before: t.before }))
    commit(d => camara ? conCamara(d, today, item.name, item.kind === 'seconds' ? 'seconds' : 'reps', value, Date.now(), false, true) : logSet(d, today, item, value))
    const after = steps.find(st => doneCount(data, today, st.item) + (st.item.name === item.name ? 1 : 0) < st.slot)
    const xp = XP.set + (after || contada ? 0 : XP.routine)
    setEarned(e => e + xp)
    const texto = `${item.kind === 'seconds' ? `${Math.round(value)} s` : item.kind === 'free' ? 'hecho' : `${value} reps`}${before.side ? before.side === 1 ? ', lado izquierdo' : ', lado derecho' : ''}`
    setFeedback({ name: item.name, value: texto, xp, side: before.side, rest: !!after && rest > 0 && before.phase === 'circuit' && after.phase === 'circuit' && after.round > before.round })
    if ((item.kind === 'seconds' || camara) && item.target > 0 && value >= item.target) setHecho({ nombre: item.name, valor: texto, xp })
    setFocus(before.side === 1 ? item.id : null)
  }
  function hold() {
    haptic(10)
    if (prepUntil) return
    if (timer.startedAt) { setTimer(t => ({ startedAt: null, before: t.before + (Date.now() - (t.startedAt ?? Date.now())) / 1000 })); return }
    if (elapsed === 0) { beeped.current = 0; setPrepUntil(Date.now() + PREP * 1000); return }
    setTimer(t => ({ ...t, startedAt: Date.now() }))
  }
  function next() {
    if (feedback?.rest) setRestUntil(Date.now() + rest * 1000)
    setFeedback(null)
  }
  function undo() {
    if (!feedback) return
    commit(d => undoLast(d, today, feedback.name))
    setEarned(e => Math.max(0, e - feedback.xp))
    setFeedback(null)
  }

  const done = !step || !item
  let body
  let footer
  if (restUntil !== null) {
    body = <div className="d-run-body">
      <p className="d-eyebrow blue">Descanso entre rondas</p>
      <div className="d-dial blue"><Ring total={rest} left={restLeft} /><strong>{restLeft}</strong><small>segundos</small></div>
      <p className="d-run-next">Sigue: <b>{item?.name}</b></p>
    </div>
    footer = <button type="button" className="d-btn blue wide" onClick={() => setRestUntil(null)}>Saltar descanso</button>
  } else if (done) {
    const min = minutosRutina(data, today, rt, opened)
    body = <div className="d-run-body">
      <BroteArt mood="orgulloso" size={150} />
      <h2 className="d-run-title">{corta ? `¡Sesión de ${corta} min completa!` : '¡Rutina completa!'}</h2>
      {corta > 0 && <p className="d-run-next">Cuenta como tu rutina de hoy.</p>}
      <div className="d-tiles">
        <div className="d-tile gold"><span>XP ganado</span><b><DuoIcon name="rayo" size={24} />{Math.max(earned, prog.done * XP.set + XP.routine)}</b></div>
        <div className="d-tile green"><span>Series</span><b><DuoIcon name="pesa" size={24} />{prog.done}</b></div>
        <div className="d-tile blue"><span>Tiempo</span><b><DuoIcon name="reloj" size={24} />{min} min</b></div>
      </div>
      <p className="d-run-next">Toca la etiqueta del piso para cerrarla.</p>
    </div>
    footer = corta && faltan > 0 && onFalta ? <div className="d-row2">
      <button type="button" className="d-btn white" onClick={onFalta}>Hacer lo que falta</button>
      <button type="button" className="d-btn green wide" onClick={onClose}>Listo</button>
    </div> : <button type="button" className="d-btn green wide" onClick={onClose}>Continuar</button>
  } else if (item && step) {
    const roundText = step.phase === 'before' ? 'Antes de las rondas' : step.phase === 'after' ? 'Para cerrar' : `Ronda ${step.round} de ${Math.max(rt.rounds, step.of)}`
    const sideText = step.side === 1 ? 'Lado izquierdo' : step.side === 2 ? 'Lado derecho' : ''
    body = <div className="d-run-body">
      <p className="d-eyebrow">{roundText}</p>
      <h2 className="d-run-title">{item.name}</h2>
      {sideText && <span className={`d-side ${step.side === 1 ? 'l' : 'r'}`}>{sideText}</span>}
      <p className="d-run-target">{iv && fase ? elapsed > 0 ? `Intento ${fase.intento} de ${iv.intentos}` : textoIntervalo(iv) : label(item)}{setsNeeded(rt, item) > 1 ? ` · ${doneCount(data, today, item)} de ${setsNeeded(rt, item)} hechas` : ''}</p>
      {!running && !feedback && prepUntil === null && (guiaDe(item.name) || doneCount(data, today, item) === 0) && <div className="d-run-links">
        {guiaDe(item.name) && <button type="button" className="d-link" onClick={() => setGuia(item.name)}>¿Cómo se hace?</button>}
        {saltaBloque ? <button type="button" className="d-link gris" onClick={() => { haptic(10); setFocus(null); commit(d => conHoyNoVarios(d, today, saltaBloque.nombres)) }}>Hoy sin {saltaBloque.bloque.toLowerCase()}</button>
          : doneCount(data, today, item) === 0 && <button type="button" className="d-link gris" onClick={() => { haptic(10); setFocus(null); commit(d => conHoyNo(d, today, item.name)) }}>Hoy no</button>}
      </div>}
      {item.kind === 'reps' && item.target > 0 && !adjust && <>
        <button type="button" className="d-dial green tap" disabled={!!feedback} onClick={() => save(item.target)} aria-label={`Hice las ${item.target}`}>
          <Ring total={1} left={1} />
          <strong>{item.target}</strong><small>reps</small>
        </button>
        {!feedback && <button type="button" className="d-btn white small" onClick={() => { setCount(item.target); setAdjust(true) }}>Hice otra cantidad</button>}
      </>}
      {item.kind === 'reps' && (item.target === 0 || adjust) && <>
        <div className="d-adjust">
          <button type="button" className="d-btn white" disabled={!!feedback} onClick={() => setCount(c => Math.max(0, c - 1))} aria-label="Menos uno">−</button>
          <div className="d-dial green small"><strong>{count}</strong><small>reps</small></div>
          <button type="button" className="d-btn white" disabled={!!feedback} onClick={() => setCount(c => c + 1)} aria-label="Más uno">+</button>
        </div>
        {!feedback && item.target > 0 && <button type="button" className="d-link" onClick={() => setAdjust(false)}>Volver</button>}
      </>}
      {item.kind === 'seconds' && prepUntil !== null && <button type="button" className="d-dial gold-solid tap live" onClick={() => setPrepUntil(Date.now())} aria-label="Ya estoy, empezar">
        <Ring total={PREP} left={prepLeft} />
        <strong>{prepLeft}</strong><small>acomódate</small>
      </button>}
      {item.kind === 'seconds' && prepUntil === null && fase && <button type="button" className={`d-dial ${fase.fase === 'arriba' ? 'blue' : 'gold-solid'} tap ${running ? 'live' : ''}`} disabled={!!feedback} onClick={hold} aria-label={running ? 'Pausar' : 'Empezar'}>
        <Ring total={fase.dura} left={fase.quedan} />
        <strong>{Math.ceil(fase.quedan)}</strong><small>{!running && elapsed > 0 ? 'en pausa' : fase.fase === 'arriba' ? 'arriba' : 'descansa'}</small>
      </button>}
      {item.kind === 'seconds' && prepUntil === null && !fase && <button type="button" className={`d-dial blue tap ${running ? 'live' : ''}`} disabled={!!feedback} onClick={hold} aria-label={running ? 'Pausar' : 'Empezar'}>
        <Ring total={item.target} left={left} />
        <strong>{Math.ceil(left)}</strong><small>{running || elapsed === 0 ? 'segundos' : 'en pausa'}</small>
      </button>}
      {item.kind === 'free' && <div className="d-dial gold"><DuoIcon name="estrella" size={96} /></div>}
      {item.kind !== 'free' && !iv && !feedback && !running && prepUntil === null && <BotonCamara ej={item.name} kind={item.kind} onClick={() => setCam(true)} />}
      {cam && <CamaraValor ej={item.name} kind={item.kind} sinMinutos meta={item.target > 0 ? item.target : undefined} paraEnMeta onCerrar={() => setCam(false)} onValor={v => { setCam(false); save(v, true) }} />}
    </div>
    if (!feedback) footer = item.kind === 'reps'
      ? <button type="button" className="d-btn green wide" disabled={(adjust || item.target === 0) && count === 0} onClick={() => save(adjust || item.target === 0 ? count : item.target)}>{adjust || item.target === 0 ? `Guardar ${count}` : `Hice las ${item.target}${step.side ? ' de este lado' : ''}`}</button>
      : item.kind === 'seconds'
        ? prepUntil !== null ? <div className="d-row2">
          <button type="button" className="d-btn white" onClick={() => setPrepUntil(null)}>Cancelar</button>
          <button type="button" className="d-btn green wide" onClick={() => setPrepUntil(Date.now())}>Ya estoy</button>
        </div> : <div className="d-row2">
          {elapsed > 0 && !running && <button type="button" className="d-btn white" onClick={() => save(elapsed)}>Terminé</button>}
          <button type="button" className={`d-btn ${running ? 'white' : 'blue'} wide`} onClick={hold}>{running ? 'Pausar' : elapsed > 0 ? 'Seguir' : 'Empezar'}</button>
        </div>
        : <button type="button" className="d-btn green wide" onClick={() => save(1)}>¡Hecho!</button>
  }

  return <div className="d-runner" role="dialog" aria-label="Rutina en curso">
    <header className="d-run-top">
      <button type="button" className="d-x" onClick={() => { if (prog.done > 0 && prog.done < prog.total && !window.confirm('¿Salir de la rutina? Lo que hiciste ya está guardado y puedes seguir después.')) return; onClose() }} aria-label="Cerrar">×</button>
      <div className="d-bar green thick"><span style={{ width: `${prog.total ? prog.done / prog.total * 100 : 0}%` }} /></div>
      <span className="d-run-count">{prog.done}/{prog.total}</span>
    </header>
    {body}
    {feedback ? <footer className="d-feedback">
      <div className="d-feedback-row">
        <span className="d-feedback-icon"><DuoIcon name="check" size={30} /></span>
        <div><b>{feedback.side === 1 ? '¡Lado izquierdo listo!' : feedback.side === 2 ? '¡Los dos lados listos!' : '¡Bien hecho!'}</b><span>{feedback.name}, {feedback.value} · +{feedback.xp} XP</span>{feedback.side === 1 && <em className="d-next-side">Cambia de lado: sigue el derecho</em>}</div>
        <button type="button" className="d-link" onClick={undo}>Deshacer</button>
      </div>
      <button type="button" className="d-btn green wide" onClick={next}>{feedback.side === 1 ? 'Continuar: lado derecho' : 'Continuar'}</button>
    </footer> : <footer className="d-run-foot">{footer}</footer>}
    {hecho && <Completado {...hecho} onFin={() => setHecho(null)} />}
    {guia && <Sheet title={guia} onClose={() => setGuia(null)}>
      <ol className="d-guia">{(guiaDe(guia) ?? []).map((t, i) => <li key={i}>{t}</li>)}</ol>
      <button type="button" className="d-btn green wide" onClick={() => setGuia(null)}>Entendido</button>
    </Sheet>}
  </div>
}

function Editor({ plan, day, onSave, onCancel }: { plan: TrainPlan; day: number; onSave: (p: TrainPlan) => void; onCancel: () => void }) {
  const [rt, setRt] = useState<Routine | null>(plan.week[day] ? structuredClone(plan.week[day]) : null)
  const [pick, setPick] = useState('')
  const [own, setOwn] = useState('')
  const groups = [...new Set(CATALOG.map(c => c[3]))]
  const setItem = (i: number, patch: Partial<RoutineItem>) => setRt(r => r && { ...r, items: r.items.map((it, j) => j === i ? { ...it, ...patch } : it) })
  const move = (i: number, by: number) => setRt(r => { if (!r) return r; const items = [...r.items]; const j = i + by; if (j < 0 || j >= items.length) return r; [items[i], items[j]] = [items[j], items[i]]; return { ...r, items } })
  const add = (it: RoutineItem) => setRt(r => r && { ...r, items: [...r.items.filter(x => x.when !== 'after'), it, ...r.items.filter(x => x.when === 'after')] })

  return <div className="d-card d-editor">
    <div className="d-card-head"><h2>{WEEK_DAYS[day]}</h2><button type="button" className="d-link" onClick={() => setRt(rt ? null : { title: 'Rutina', rounds: 3, items: [] })}>{rt ? 'Hacerlo descanso' : 'Poner rutina'}</button></div>
    {!rt ? <p className="d-hint left">Día de descanso.</p> : <>
      <label className="d-field">Nombre<input className="d-input" value={rt.title} maxLength={80} onChange={e => setRt({ ...rt, title: e.target.value })} /></label>
      <label className="d-field">Rondas</label>
      <div className="d-seg">{[1, 2, 3, 4, 5].map(n => <button key={n} type="button" className={rt.rounds === n ? 'on' : ''} onClick={() => setRt({ ...rt, rounds: n })}>{n}</button>)}</div>
      <ul className="d-ed-list">{rt.items.map((it, i) => <li key={it.id}>
        <input className="d-input" value={it.name} maxLength={80} onChange={e => setItem(i, { name: e.target.value })} aria-label="Ejercicio" />
        <div className="d-ed-row">
          <select className="d-input" value={it.kind} onChange={e => setItem(i, { kind: e.target.value as RoutineKind })} aria-label="Tipo">
            <option value="reps">Reps</option><option value="seconds">Segundos</option><option value="free">Solo marcar</option>
          </select>
          {it.kind !== 'free' && <input className="d-input num" type="number" inputMode="numeric" min={0} max={3600} value={it.target} onChange={e => setItem(i, { target: Math.max(0, Math.min(3600, Number(e.target.value) || 0)) })} aria-label="Objetivo" />}
          <select className="d-input" value={it.when ?? ''} onChange={e => setItem(i, { when: (e.target.value || undefined) as RoutineItem['when'] })} aria-label="Cuándo">
            <option value="">En las rondas</option><option value="before">Antes</option><option value="after">Al final</option>
          </select>
          <select className="d-input" value={it.rounds ?? ''} onChange={e => setItem(i, { rounds: e.target.value ? Number(e.target.value) : undefined })} aria-label="Veces">
            <option value="">{it.when ? '1 vez' : `${rt.rounds} rondas`}</option>{[1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n} {n === 1 ? 'vez' : 'veces'}</option>)}
          </select>
        </div>
        <div className="d-ed-tools">
          <button type="button" onClick={() => move(i, -1)} aria-label="Subir">↑</button>
          <button type="button" onClick={() => move(i, 1)} aria-label="Bajar">↓</button>
          <button type="button" className={`side ${it.sides ? 'on' : ''}`} onClick={() => setItem(i, { sides: it.sides ? undefined : true })} aria-pressed={!!it.sides}>Por lado</button>
          <button type="button" className="del" onClick={() => setRt({ ...rt, items: rt.items.filter((_, j) => j !== i) })} aria-label="Quitar">×</button>
        </div>
      </li>)}</ul>
      <div className="d-inline">
        <select className="d-input" value={pick} onChange={e => setPick(e.target.value)} aria-label="Del catálogo">
          <option value="">Agregar del catálogo</option>
          {groups.map(g => <optgroup key={g} label={g}>{CATALOG.filter(c => c[3] === g).map(c => <option key={c[0]} value={c[0]}>{c[0]}</option>)}</optgroup>)}
        </select>
        <button type="button" className="d-btn blue" disabled={!pick} onClick={() => { const c = CATALOG.find(x => x[0] === pick); if (c) add({ ...newItem(c[0], c[1], c[2]), ...(c[4] ? { sides: true } : {}), ...(c[3] === 'Obligatorio' || c[3] === 'Cardio intenso' ? { when: 'after' as const } : {}) }); setPick('') }}>+</button>
      </div>
      <div className="d-inline">
        <input className="d-input" value={own} maxLength={80} onChange={e => setOwn(e.target.value)} placeholder="O escribe uno tuyo" />
        <button type="button" className="d-btn blue" disabled={!own.trim()} onClick={() => { add(newItem(own.trim(), 'reps', 10)); setOwn('') }}>+</button>
      </div>
      <label className="d-field">Copiar de otro día<select className="d-input" value="" onChange={e => { const src = plan.week[Number(e.target.value)]; if (src) setRt(structuredClone({ ...src, items: src.items.map(it => ({ ...it, id: newItem(it.name, it.kind, it.target).id })) })) }}>
        <option value="">Elegir día</option>{WEEK_DAYS.map((d, i) => i !== day && plan.week[i] ? <option key={i} value={i}>{d}: {plan.week[i]!.title}</option> : null)}
      </select></label>
    </>}
    <div className="d-row2">
      <button type="button" className="d-btn white" onClick={onCancel}>Cancelar</button>
      <button type="button" className="d-btn green wide" onClick={() => onSave({ ...plan, week: plan.week.map((x, i) => i === day ? (rt && rt.items.length ? { ...rt, title: rt.title.trim() || 'Rutina' } : null) : x) })}>Guardar</button>
    </div>
  </div>
}

type Modo = 'rutina' | 'libre' | 'redes' | 'duelos'
const MODOS: Modo[] = ['rutina', 'libre', 'redes', 'duelos']
const PESTANAS: Modo[] = ['rutina', 'libre', 'redes']
const MODO_NOMBRE: Record<Modo, string> = { rutina: 'Rutina', libre: 'Libre', redes: 'Redes', duelos: 'Retos' }

export function MiRutina({ data, commit, onMessage, onIr }: { data: AppData; commit: Commit; onMessage: Msg; onIr?: (a: 'Amigos' | 'Ajustes') => void }) {
  const today = dateKey()
  const todayIdx = weekIndex(today)
  const [view, setView] = useState(todayIdx)
  const [editing, setEditing] = useState(false)
  const [mode, setModeState] = useState<Modo>(() => { try { const v = localStorage.getItem('bambu.entreno.modo'); if (v === 'duelos') localStorage.setItem('bambu.entreno.modo', 'libre'); return v === 'aventura' ? 'libre' : MODOS.includes(v as Modo) ? v as Modo : 'rutina' } catch { return 'rutina' } })
  const toca = useDuelosToca()
  const setMode = (m: Modo) => { try { localStorage.setItem('bambu.entreno.modo', m === 'duelos' ? 'libre' : m) } catch { /* solo recuerda la pestaña */ } setModeState(m) }
  const [run, setRunState] = useState<{ start: string | null } | null>(() => runSaved(today) ? { start: null } : null)
  const setRun = (v: { start: string | null } | null) => { try { if (v) localStorage.setItem(RUN_KEY, today); else localStorage.removeItem(RUN_KEY) } catch { /* solo recuerda la rutina abierta */ } setRunState(v) }
  const plan = planOf(data)
  const isToday = view === todayIdx
  const rtBase = plan.week[view]
  const rt = isToday && rtBase && rtBase.items.length ? routineFor(data, today) : rtBase
  const fueraHoy = isToday ? hoyNoDe(data, today) : []
  const bloquesFuera = bloquesDe(rtBase).filter(b => b.nombres.every(n => fueraHoy.includes(n)))
  const sueltosFuera = fueraHoy.filter(n => !bloquesFuera.some(b => b.nombres.includes(n)))
  const bloquesHoy = bloquesDe(rt)
  const hoyDeportes = isToday ? deportesOn(data, today) : []
  const aj = isToday ? ajusteDe(data, today) : null
  const [deporte, setDeporte] = useState(false)
  const [editarDep, setEditarDep] = useState<string | null>(null)
  const depEditar = editarDep ? data.activities.find(a => a.id === editarDep) : undefined
  const fijo = data.settings.deporteFijo
  const fijoHoy = isToday && fijo && fijo.dias.includes(new Date().getDay()) && !hoyDeportes.some(a => a.deporte === fijo.id) ? deportePorId(fijo.id) : null
  const borrarDeporte = (id: string) => { const a = data.activities.find(x => x.id === id); commit(d => ({ ...d, activities: d.activities.filter(x => x.id !== id) })); if (a) onMessage(`${nombreDeporte(a)} borrado.`, () => commit(d => d.activities.some(x => x.id === a.id) ? d : { ...d, activities: [...d.activities, a] })) }
  const sinCambiar = () => { haptic(8); commit(d => ({ ...d, activities: d.activities.map(x => x.day === today && x.deporte ? { ...x, sinAjuste: true } : x) })); onMessage('Listo: tu rutina de hoy se queda igual.') }
  const prog = rt && isToday ? routineProgress(data, today, rt) : null
  const next = rt && isToday ? nextStep(data, today, rt) : null
  const locked = lockActive(data, today, clockOf(Date.now()))
  const ideas = bumps(data, today)
  const savePlan = (p: TrainPlan) => commit(d => ({ ...d, settings: { ...d.settings, train: p } }))

  const [aventura, setAventura] = useState(false)
  const [elegir, setElegir] = useState(false)
  const [manual, setManual] = useState(false)
  const [armar, setArmar] = useState(false)
  const [cambiar, setCambiar] = useState<{ name: string; kind: 'reps' | 'seconds' | 'free' } | null>(null)
  const vacia = !plan.week.some(x => x && x.items.length)
  const [sub, setSub] = useState<'hoy' | 'progreso'>('hoy')
  const avance = rt && isToday ? avanceRutina(data, today, rt) : null
  const cortaHoy = rt && isToday ? data.settings.cortas?.[today] : undefined
  const cortaLista = !!avance?.hecha && avance.corta > 0
  const [tiempoSel, setTiempo] = useState<Tiempo | null>(null)
  const rec = rt && isToday && recortable(rt) ? recomendacion(data, today) : null
  const tiempo: Tiempo = rt && isToday && recortable(rt) ? tiempoSel ?? (cortaHoy && !avance?.hecha ? cortaHoy.m : rec?.min ?? 0) : 0
  const rtSesion = rt ? (tiempo && cortaHoy?.m === tiempo ? cortaDe(data, today, rt) : null) ?? recortar(rt, tiempo) : null
  const progSesion = rtSesion && tiempo ? routineProgress(data, today, rtSesion) : prog
  const faltan = prog ? prog.total - prog.done : 0
  const empezar = () => {
    if (tiempo && rtSesion) commit(d => conCorta(d, today, tiempo, rtSesion))
    else if (cortaHoy && !cortaLista) commit(d => conCorta(d, today, 0, null))
    setRun({ start: null })
  }
  const subBar = <div className="d-subtabs" role="tablist" aria-label="Secciones de rutina">{([['hoy', 'Hoy'], ['progreso', 'Progreso']] as const).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={sub === k} className={sub === k ? 'on' : ''} onClick={() => setSub(k)}>{l}</button>)}</div>
  const enPestana = (m: Modo) => mode === m || (m === 'libre' && mode === 'duelos')
  const modeBar = <div className="d-mode con-aviso" role="tablist" aria-label="Tipo de entreno">
    {PESTANAS.map(m => <button key={m} type="button" role="tab" aria-selected={enPestana(m)} className={enPestana(m) ? 'on' : ''} onClick={() => { setMode(m); setAventura(false) }}>{MODO_NOMBRE[m]}{m === 'libre' && toca > 0 && <i className="d-mode-badge" aria-label={`${toca} retos te esperan`}>{toca}</i>}</button>)}
  </div>
  if (mode === 'libre' && aventura) return <div className="d-page">{modeBar}<button type="button" className="d-back-link" onClick={() => setAventura(false)}>‹ Libre</button><AventuraPage data={data} commit={commit} /></div>
  if (mode === 'libre') return <div className="d-page">{modeBar}<AventuraCard data={data} commit={commit} onAbrir={() => setAventura(true)} /><LibrePage data={data} commit={commit} onAmigos={onIr ? () => onIr('Amigos') : undefined} onRetos={() => setMode('duelos')} retosToca={toca} /></div>
  if (mode === 'duelos') return <div className="d-page">{modeBar}<button type="button" className="d-back-link" onClick={() => setMode('libre')}>‹ Libre</button><DuelosPage data={data} commit={commit} onMessage={onMessage} onAmigos={onIr ? () => onIr('Amigos') : undefined} /></div>
  if (mode === 'redes') return <div className="d-page">{modeBar}<RedesPage data={data} commit={commit} onAjustes={onIr ? () => onIr('Ajustes') : undefined} /></div>
  const sheets = <>
    {depEditar && <EditarDeporte act={depEditar} commit={commit} onClose={() => setEditarDep(null)} onMessage={onMessage} />}
    {deporte && <DeporteSheet data={data} commit={commit} onClose={() => setDeporte(false)} onMessage={onMessage} inicial={fijoHoy?.id} />}
    {armar && <ArmarSheet data={data} reemplaza={!vacia} onClose={() => setArmar(false)} onUsar={(week, r) => { commit(d => ({ ...d, settings: { ...d.settings, equipment: r.equipo, train: { ...planOf(d), week } } })); setArmar(false); setElegir(false); onMessage('Tu rutina está lista. Si un ejercicio no te gusta o no puedes, toca Cambiar.') }} />}
    {cambiar && <CambiarSheet data={data} nombre={cambiar.name} kind={cambiar.kind} onClose={() => setCambiar(null)} onCambiar={o => { savePlan(cambiarEnSemana(plan, cambiar.name, o)); onMessage(`${cambiar.name} cambió por ${o.name} en todos tus días.`); setCambiar(null) }} onQuitar={() => { savePlan(quitarDeSemana(plan, cambiar.name)); onMessage(`${cambiar.name} ya no está en tu rutina.`); setCambiar(null) }} />}
  </>
  if ((vacia && !manual && !editing) || elegir) return <section className="d-page">
    {modeBar}
    <ElegirRutina onBambu={() => setArmar(true)} onYo={() => { setElegir(false); setManual(true); setEditing(true) }} onCancelar={vacia ? undefined : () => setElegir(false)} />
    {sheets}
  </section>
  if (sub !== 'hoy') return <section className="d-page">
    {modeBar}
    {subBar}
    <Progreso data={data} commit={commit} onMessage={onMessage} />
  </section>
  return <section className="d-page dos-col">
    {modeBar}
    {subBar}
    <div className="d-days" role="tablist" aria-label="Días">{WEEK_SHORT.map((d, i) => <button key={i} type="button" role="tab" aria-selected={view === i} className={`${view === i ? 'on' : ''} ${i === todayIdx ? 'today' : ''} ${plan.week[i] ? '' : 'rest'}`} onClick={() => { setView(i); setEditing(false) }}>{d}</button>)}</div>

    <div className={`d-hero ${locked && isToday ? 'red' : 'green'}`}>
      <div className="d-hero-text">
        <p>{isToday ? 'Hoy toca' : WEEK_DAYS[view]}</p>
        <h1>{rt ? rt.title : 'Descanso'}</h1>
        {rt ? <span>{rt.rounds} rondas · {rt.items.length} ejercicios</span> : isToday && aj && rtBase?.items.length ? <span>Por {lista(aj.nombres.map(n => n.toLowerCase()))}: ya cumpliste</span> : null}
      </div>
      <DuoIcon name={locked && isToday ? 'candado' : 'pesa'} size={64} />
    </div>

    {isToday && !editing && <div className="d-deporte-hoy">
      <RelojPendientes data={data} commit={commit} onMessage={onMessage} />
      {hoyDeportes.length > 0 && <div className="d-card">
        <div className="d-card-head"><h2>Deportes de hoy</h2><DuoIcon name="trofeo" size={34} /></div>
        <ul className="d-deporte-hechos">{hoyDeportes.map(a => <li key={a.id}>
          <button type="button" className="d-dep-info" onClick={() => { haptic(6); setEditarDep(a.id) }} aria-label={`Editar ${tituloDeporte(a)}`}>
            <span><b>{tituloDeporte(a)}</b><small>{detalleDeporte(a)}{a.id.startsWith('reloj-') ? ' · desde tu reloj' : ''}{a.privada ? ' · solo para ti' : ''}{a.sinAjuste && !a.id.startsWith('reloj-') ? ' · no cambia tu rutina' : ''}</small>{a.nota && <i>{a.nota}</i>}</span>
            <em>Editar</em>
          </button>
          <button type="button" className="d-x" aria-label={`Borrar ${nombreDeporte(a)}`} onClick={() => borrarDeporte(a.id)}>×</button>
        </li>)}</ul>
        {aj && aj.nivel !== 'nada' && !!rtBase?.items.length && <p className="d-deporte-dice">{decision(aj, rtBase)}</p>}
        {aj && aj.nivel !== 'nada' && !!rtBase?.items.length && <button type="button" className="d-btn white wide small" onClick={sinCambiar}>Que no cambie mi rutina</button>}
      </div>}
      <button type="button" className="d-btn white wide" onClick={() => { haptic(8); setDeporte(true) }}><DuoIcon name="trofeo" size={24} />{fijoHoy ? `${fijoHoy.name}: ya lo hice` : 'Hice otro deporte'}</button>
    </div>}

    {editing ? <Editor plan={plan} day={view} onCancel={() => setEditing(false)} onSave={p => { savePlan(p); setEditing(false); onMessage(`Rutina del ${WEEK_DAYS[view].toLowerCase()} guardada.`) }} /> : <>
      {isToday && rt && prog && progSesion && <div className="d-card d-now">
        {cortaLista ? <div className="d-now-top"><b>Sesión de {avance!.corta} min completa</b><DuoIcon name="check" size={26} /></div>
          : <div className="d-now-top"><b>{progSesion.done} de {progSesion.total} series{tiempo ? ` · sesión de ${tiempo} min` : ''}</b><span>+{XP.routine} XP al terminar</span></div>}
        <div className="d-bar green thick"><span style={{ width: `${cortaLista ? 100 : progSesion.total ? progSesion.done / progSesion.total * 100 : 0}%` }} /></div>
        {plan.lock && !prog.done && <p className={`d-hint left ${locked ? 'red' : ''}`}>{locked ? 'Tus redes están bloqueadas hasta que entrenes.' : `Antes de las ${plan.deadline} o se bloquean tus redes.`}</p>}
        {next && !prog.done && recortable(rt) && <div className="d-tiempo">
          <span>¿Cuánto tiempo tienes?</span>
          {rec && <p className="d-tiempo-rec">{tituloDeporte(rec.por)}{rec.por.km ? ` ${distanciaTexto(rec.por.km)}` : ''} hoy: te recomiendo {rec.min ? `la de ${rec.min} min` : 'la completa'}.</p>}
          <div className="d-tiempo-ops">{([[15, '15 min'], [30, '30 min'], [0, 'Completa']] as const).map(([t, l]) => <button key={t} type="button" className={`${tiempo === t ? 'on' : ''} ${rec?.min === t ? 'rec' : ''}`} aria-pressed={tiempo === t} onClick={() => setTiempo(t)}>{l}{rec?.min === t && <small>Recomendada</small>}</button>)}</div>
          <small>{rtSesion ? tiempo ? `Unos ${minutosDe(rtSesion, plan.restSeconds)} min · ${rtSesion.rounds} rondas de ${lista(rtSesion.items.map(i => i.name))}. Cuenta como tu rutina de hoy.` : `Unos ${minutosDe(rtSesion, plan.restSeconds)} min · ${rtSesion.items.length} ejercicios, ${rtSesion.rounds} rondas.` : ''}</small>
        </div>}
        {!next ? <p className="d-done-line"><DuoIcon name="check" size={26} />¡Rutina completa! Toca el piso para cerrarla.</p>
          : cortaLista ? <>
            <p className="d-hint left">Ya cuenta como tu rutina de hoy. Si quieres, completa las {faltan} {faltan === 1 ? 'serie que falta' : 'series que faltan'}.</p>
            <button type="button" className="d-btn white wide" onClick={() => { setTiempo(0); setRun({ start: null }) }}>Hacer lo que falta</button>
          </>
            : <button type="button" className="d-btn green wide" onClick={empezar}>{progSesion.done ? 'Seguir' : tiempo ? `Empezar sesión de ${tiempo} min` : 'Empezar rutina'}</button>}
        {next && tiempo > 0 && prog.done > 0 && !cortaLista && <button type="button" className="d-link" onClick={() => { haptic(8); setTiempo(0); commit(d => conCorta(d, today, 0, null)) }}>Mejor hacer la rutina completa</button>}
      </div>}

      {ideas.length > 0 && <div className="d-card d-bumps">
        <div className="d-card-head"><h2>¡Ya puedes subir!</h2><DuoIcon name="estrella" size={34} /></div>
        <p className="d-hint left">Te salieron completas 2 veces seguidas.</p>
        {ideas.map(b => <div className="d-bump" key={b.item.name}>
          <b>{b.text}</b>
          <div className="d-row2">
            <button type="button" className="d-btn white small" onClick={() => savePlan(quietBump(plan, b.item.name, today))}>Todavía no</button>
            <button type="button" className="d-btn gold small" onClick={() => { savePlan(applyBump(plan, b.item.name, b.to)); onMessage(`${b.item.name} sube a ${b.to}.`) }}>Subir</button>
          </div>
        </div>)}
      </div>}

      {fueraHoy.length > 0 && <div className="d-hoyno">{bloquesFuera.map(b => <p key={`b-${b.bloque}`}><span>Hoy sin <b>{b.bloque.toLowerCase()}</b></span><button type="button" className="d-link" onClick={() => { haptic(8); commit(d => conHoyNoVarios(d, today, b.nombres, false)) }}>Regresar</button></p>)}{sueltosFuera.map(n => <p key={n}><span>Hoy sin <b>{n}</b></span><button type="button" className="d-link" onClick={() => { haptic(8); commit(d => conHoyNo(d, today, n, false)) }}>Regresar</button></p>)}</div>}
      {rt ? <div className="d-card">
        <div className="d-card-head"><h2>Ejercicios</h2><button type="button" className="d-link" onClick={() => setEditing(true)}>Editar</button></div>
        <ul className="d-ex">{rt.items.map((it, k) => {
          const n = setsNeeded(rt, it), d = isToday ? Math.min(n, doneCount(data, today, it)) : 0
          const full = isToday && d >= n
          const bq = it.bloque && rt.items.findIndex(x => x.bloque === it.bloque) === k ? bloquesHoy.find(b => b.bloque === it.bloque) : undefined
          return <Fragment key={it.id}>{bq && <li className="d-ex-bloque">
            <span><b>{bq.bloque}</b><small>{bq.nombres.length} ejercicios. Si no tienes espacio, se puede saltar.</small></span>
            {isToday && !bloqueEmpezado(data, today, bq.nombres) && <button type="button" className="d-link gris" onClick={() => { haptic(10); commit(d => conHoyNoVarios(d, today, bq.nombres)) }}>Hoy sin {bq.bloque.toLowerCase()}</button>}
          </li>}<li className={`con-cambiar${it.bloque ? ' en-bloque' : ''}`}>
            <button type="button" className={`d-ex-row ${full ? 'done' : ''}`} disabled={!isToday || full} onClick={() => { if (cortaLista) setTiempo(0); setRun({ start: it.id }) }}>
              <span className={`d-ex-icon ${it.kind}`}><DuoIcon name={full ? 'check' : it.kind === 'seconds' ? 'reloj' : it.kind === 'free' ? 'estrella' : 'pesa'} size={30} /></span>
              <span className="d-ex-text"><b>{it.name}</b><small>{label(it)}{it.when === 'before' ? ' · antes' : it.when === 'after' ? ' · al final' : roundsOf(rt, it) !== rt.rounds ? ` · ${roundsOf(rt, it)} veces` : ''}</small></span>
              <span className="d-dots">{Array.from({ length: n }, (_, k) => <i key={k} className={k < d ? 'on' : ''} />)}</span>
            </button>
            <button type="button" className="d-ex-cambiar" aria-label={`Cambiar ${it.name}`} title="Cambiar" onClick={() => setCambiar({ name: it.name, kind: it.kind })}><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h13l-4-4M20 16H7l4 4" /></svg></button>
          </li></Fragment>
        })}</ul>
        <button type="button" className="d-link d-rehacer" onClick={() => setElegir(true)}>Rehacer mi rutina</button>
      </div> : <div className="d-card"><p className="d-hint left">Día de descanso.</p><button type="button" className="d-btn blue wide" onClick={() => setEditing(true)}>Poner rutina</button></div>}
    </>}
    {sheets}
    {run && rt && isToday && <Runner data={data} commit={commit} rt={tiempo && rtSesion ? rtSesion : rt} today={today} start={run.start} rest={plan.restSeconds} onClose={() => setRun(null)} corta={tiempo} faltan={faltan} contada={cortaLista} onFalta={() => setTiempo(0)} />}
  </section>
}
