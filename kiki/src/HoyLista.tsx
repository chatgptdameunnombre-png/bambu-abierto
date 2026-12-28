import { localStorage } from './lib/almacen'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Sheet } from './Sheet'
import { dateKey, makeId, modulesOf, type AppData } from './lib/model'
import type { PersonalTask } from './lib/personal'
import { dayScore, firstDay, GOOD, shiftDay } from './lib/jardin'
import { routineFor } from './lib/rutina'
import { broteLine, DAILY_GOAL, xpOn, XP } from './lib/xp'
import { haptic } from './lib/haptic'
import { reward } from './juice'
import { celebrate, useNow } from './ui'
import { readingSeconds } from './lib/readingSession'
import { BroteVivo } from './BroteVivo'
import { DuoIcon } from './DuoIcons'
import { ReadSheet } from './LeerSheet'
import { MorningSheet } from './Manana'
import { setupMorning } from './lib/manana'
import { preguntasDe } from './lib/sueno'
import { contestada } from './lib/manana'
import { alternarTarea } from './lib/tareas'
import { removeWalkFromRoutine } from './lib/cardio'
import { CardioSheet } from './Cardio'
import { RelojPendientes } from './RelojPendientes'
import type { Section } from './secciones'
import { cuenta, dayNodes, listItems, type Item, type PathNode } from './lib/camino'

type Commit = (update: (d: AppData) => AppData) => void

export function newTask(text: string, dueDate?: string): PersonalTask {
  return { id: `t-${makeId()}`, text: text.trim().slice(0, 200), status: 'pending', minutes: 25, level: null, updatedAt: Date.now(), notes: '', project: '', subtasks: [], ...(dueDate ? { dueDate } : {}) }
}
export function toggleTask(commit: Commit, id: string, day = dateKey()) {
  haptic()
  commit(d => alternarTarea(d, id, day))
}
export function removeTask(commit: Commit, id: string) {
  commit(d => ({ ...d, tasks: d.tasks.map(t => t.id === id ? { ...t, status: 'archived', updatedAt: Date.now() } : t) }))
}

export { Sheet }

const DAY_NAME = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const MONTH = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
function dayTitle(day: string): string {
  const d = new Date(`${day}T12:00:00`)
  return `${DAY_NAME[d.getDay()]} ${d.getDate()} ${MONTH[d.getMonth()]}`
}

function Node({ n, onTap, dice }: { n: PathNode; onTap: () => void; dice?: ReactNode }) {
  return <button type="button" className={`d-step2 ${n.state}`} onClick={onTap} aria-label={`${n.label}${n.sub ? `, ${n.sub}` : ''}`}>
    <span className={`d-node2 ${n.state} ${n.live ? 'live' : ''}`}>
      {n.partial !== undefined && n.partial > 0 && n.state !== 'done' && n.state !== 'locked' && <svg className="d-node-ring" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - n.partial * 100} /></svg>}
      <DuoIcon name={n.state === 'done' ? 'check' : n.state === 'locked' ? 'candado' : n.icon} size={40} />
    </span>
    <span className="d-step2-label">{n.state === 'now' && <em>TE TOCA</em>}<b>{n.label}</b>{n.sub && <small>{n.sub}</small>}</span>
    {dice}
  </button>
}

export function HoyLista({ data, commit, go, onMessage }: { data: AppData; commit: Commit; go: (s: Section) => void; onMessage: (t: string) => void }) {
  const today = dateKey()
  const [sheet, setSheet] = useState<'list' | 'read' | 'bible' | 'manana' | 'walk' | null>(null)
  const [text, setText] = useState('')
  const [daily, setDaily] = useState(false)
  const [edit, setEdit] = useState(false)
  const scrolled = useRef(false)
  const live = !!data.activeReading
  const now = useNow(live, 1000)
  const xpToday = xpOn(data, today)
  const line = broteLine(data)
  const started = firstDay(data, today)
  const past = [shiftDay(today, -2), shiftDay(today, -1)].filter(d => d >= started && d < today)
  const todayNodes = dayNodes(data, today, today).map(n => n.kind === 'read' && data.activeReading ? { ...n, live: true, sub: `Leyendo ${Math.floor(readingSeconds(data.activeReading, now) / 60)} min` } : n)
  const cuentan = todayNodes.filter(cuenta)
  const score = dayScore(data, today), conCofre = cuentan.length > 0 || score.total > 0
  const allDone = cuentan.length ? cuentan.every(n => n.state === 'done') : score.total > 0 && score.pct >= GOOD
  const items = listItems(data, today, today)

  useEffect(() => {
    if (!data.settings.morningSetup) commit(d => d.settings.morningSetup ? d : setupMorning(d))
    if (!data.settings.cardioSetup) commit(d => d.settings.cardioSetup ? d : removeWalkFromRoutine(d))
  }, [data.settings.morningSetup, data.settings.cardioSetup]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const flag = `bambu.manana.abierta.${today}`
    try {
      if (new Date().getHours() >= 13 || localStorage.getItem(flag)) return
      const preguntas = preguntasDe(data, today)
      if (!preguntas.length || preguntas.some(h => contestada(data, today, h.id))) return
      localStorage.setItem(flag, '1')
      setSheet('manana')
    } catch { return }
  }, [data.settings.morningSetup]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (scrolled.current) return
    scrolled.current = true
    window.setTimeout(() => (document.querySelector('.d-road > .d-reloj-pend') ?? document.querySelector('.d-unit2.today'))?.scrollIntoView({ block: 'start', behavior: 'auto' }), 60)
  }, [])

  function tap(n: PathNode, day: string) {
    haptic(10)
    if (n.state === 'locked') { onMessage(`Se abre el ${dayTitle(day).toLowerCase()}.`); return }
    if (day !== today) { onMessage(n.state === 'done' ? 'Ese día lo cumpliste.' : 'Ese día ya pasó. Hoy cuenta más.'); return }
    if (n.kind === 'train') go('Entrenar')
    else if (n.kind === 'food') go('Comida')
    else setSheet(n.kind)
  }
  function toggleHabit(id: string, el: HTMLElement) {
    const on = (data.habits[today] ?? []).includes(id)
    if (!on) reward(el, `+${XP.habit} XP`)
    haptic(on ? 8 : [12, 30, 12])
    commit(d => { const cur = d.habits[today] ?? []; return { ...d, habits: { ...d.habits, [today]: cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id] } } })
  }
  function toggleItem(it: Item, el: HTMLElement) {
    if (it.auto) return
    if (it.kind === 'habit') { toggleHabit(it.id, el); return }
    if (!it.done) reward(el, `+${XP.task} XP`)
    toggleTask(commit, it.id, today)
  }
  function removeItem(it: Item) {
    if (it.kind === 'habit') commit(d => ({ ...d, settings: { ...d.settings, habits: d.settings.habits.map(x => x.id === it.id ? { ...x, archived: true } : x) } }))
    else removeTask(commit, it.id)
  }
  function add() {
    const label = text.trim()
    if (!label) return
    haptic(12)
    if (daily) commit(d => ({ ...d, settings: { ...d.settings, habits: [...d.settings.habits, { id: `h-${makeId().slice(0, 8)}`, label: label.slice(0, 60), mark: label.charAt(0).toUpperCase() }] } }))
    else commit(d => ({ ...d, tasks: [newTask(label, today), ...d.tasks] }))
    setText('')
  }

  const unit = (day: string, kind: 'past' | 'today', nodes: PathNode[]) => {
    const valen = nodes.filter(cuenta), done = valen.filter(n => n.state === 'done').length
    return <section className={`d-unit2 ${kind}`} key={day}>
      <header className="d-unit2-head">
        <div><b>{kind === 'today' ? 'Hoy' : dayTitle(day)}</b>
          <span>{kind === 'today' ? `${dayTitle(day)}${valen.length ? ` · ${done} de ${valen.length}` : ''}` : valen.length ? `${done} de ${valen.length} hechos` : 'Sin pendientes'}</span></div>
        {kind === 'today' ? <span className="d-unit2-xp"><DuoIcon name="rayo" size={20} /><b>{Math.min(xpToday, DAILY_GOAL)}/{DAILY_GOAL} XP</b></span>
          : <DuoIcon name={done === valen.length && valen.length ? 'check' : 'casa'} size={36} />}
        {kind === 'today' && <div className="d-unit2-bar" role="progressbar" aria-label="Meta diaria de XP" aria-valuenow={Math.min(xpToday, DAILY_GOAL)} aria-valuemax={DAILY_GOAL}><span style={{ width: `${Math.min(100, xpToday / DAILY_GOAL * 100)}%` }} /></div>}
      </header>
      {nodes.map(n => <Node key={n.kind} n={n} onTap={() => tap(n, day)}
        dice={kind === 'today' && n.state === 'now' ? <span className="d-dice"><span className="d-mascot-say">{line.text}</span><span className="d-mascot"><BroteVivo mood={line.mood} size={84} xp={xpToday} /></span></span> : undefined} />)}
      {kind === 'today' && conCofre && <button type="button" className={`d-step2 chest ${allDone ? 'done' : ''}`} onClick={() => allDone ? celebrate({ kind: 'day', title: '¡Día completo!', text: `Ganaste ${xpToday} XP hoy. Tu bambú está en flor.` }) : onMessage(cuentan.length ? `Te faltan ${cuentan.filter(n => n.state !== 'done').length} para abrir el cofre.` : 'Se abre cuando cumplas tu hora de dormir.')} aria-label="Cofre del día">
        <span className={`d-chest ${allDone ? 'open' : ''}`}><DuoIcon name="cofre" size={56} off={!allDone} /></span>
        <span className="d-step2-label"><b>{allDone ? '¡Cofre abierto!' : 'Cofre del día'}</b><small>+{XP.goodDay} XP al 80%</small></span>
      </button>}
      {kind === 'today' && !nodes.length && <p className="d-empty">Agrega algo a tu lista para empezar tu camino.</p>}
    </section>
  }

  const manana = shiftDay(today, 1), sigue = dayNodes(data, manana, today), entrena = modulesOf(data.settings).training
  const blocks: ReactNode[] = [
    ...past.map(d => unit(d, 'past', dayNodes(data, d, today))),
    <RelojPendientes key="reloj-pend" data={data} commit={commit} onMessage={onMessage} />,
    unit(today, 'today', todayNodes),
    ...(sigue.length || entrena ? [<section className="d-sigue" key={manana} aria-label="Mañana">
      <header><b>Mañana</b>{entrena && !routineFor(data, manana) && <span>Día de descanso</span>}</header>
      <ul>{sigue.map(n => <li key={n.kind}><DuoIcon name={n.icon} size={24} off />{n.kind === 'read' ? 'Lectura' : n.label}</li>)}</ul>
    </section>] : []),
  ]
  const doneItems = items.filter(i => i.done).length

  return <section className="d-page d-home">
    <div className="d-road">{blocks}</div>

    {sheet === 'list' && <Sheet title="Tu lista de hoy" tall onClose={() => { setSheet(null); setEdit(false) }}>
      <div className="d-goal-top"><b>{doneItems} de {items.length} hechas</b><button type="button" className="d-link" onClick={() => setEdit(!edit)}>{edit ? 'Listo' : 'Editar'}</button></div>
      <div className="d-bar green"><span style={{ width: `${items.length ? doneItems / items.length * 100 : 0}%` }} /></div>
      <ul className="d-tasks">
        {items.map(it => <li key={it.id} className={`${it.done ? 'done' : ''} ${it.late ? 'late' : ''}`}>
          <button type="button" className="d-task" disabled={it.auto} onClick={e => toggleItem(it, e.currentTarget)}>
            <span className={`d-box ${it.done ? 'on' : ''}`}>{it.done && <DuoIcon name="check" size={22} />}</span>
            <span className="d-task-text"><b>{it.label}</b><small>{it.kind === 'habit' ? 'Diario' : 'Solo hoy'}{it.auto ? ' · se marcó solo' : ''}</small></span>
          </button>
          {edit && <button type="button" className="d-x small" aria-label={`Quitar ${it.label}`} onClick={() => removeItem(it)}>×</button>}
        </li>)}
        {!items.length && <li className="d-empty">Tu lista está vacía. Agrega algo abajo.</li>}
      </ul>
      <form className="d-form" onSubmit={e => { e.preventDefault(); add() }}>
        <input className="d-input" value={text} onChange={e => setText(e.target.value)} maxLength={60} placeholder="Agregar algo por hacer" />
        <div className="d-seg">
          <button type="button" className={!daily ? 'on' : ''} onClick={() => setDaily(false)}>Solo hoy</button>
          <button type="button" className={daily ? 'on' : ''} onClick={() => setDaily(true)}>Todos los días</button>
        </div>
        <button type="submit" className="d-btn green wide" disabled={!text.trim()}>Agregar</button>
      </form>
    </Sheet>}
    {sheet === 'walk' && <CardioSheet data={data} commit={commit} onClose={() => setSheet(null)} onMessage={onMessage} />}
    {sheet === 'manana' && <MorningSheet data={data} commit={commit} onClose={() => setSheet(null)} />}
    {(sheet === 'read' || sheet === 'bible') && <ReadSheet data={data} commit={commit} biblia={sheet === 'bible'} onVer={() => { setSheet(null); go('Lectura') }} onClose={() => setSheet(null)} onMessage={onMessage} />}
  </section>
}
