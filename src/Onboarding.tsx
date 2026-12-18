import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { makeId, type HabitDef, type Modules } from './lib/model'
import { BroteArt } from './Brote'
import { haptic } from './lib/haptic'
import { celebrate } from './ui'
import { burst } from './juice'
import type { Mood } from './lib/brote'
import { crearClave, MIN_CLAVE, type ClaveFin } from './lib/clave'
import { LogoGoogle } from './LogoGoogle'
import { DEPORTES, deportePorId } from './lib/deportes'
import { DEPORTES_INICIO, DIAS, METAS, diasTexto, habitosDe, modulosDe, pasosDe, type Meta, type Paso } from './lib/bienvenida'

export type FinanzasInicio = { proteger: 'clave' | 'google' | 'nada'; clave?: ClaveFin }
export type OnboardingResult = {
  name: string; modules: Modules; habits: HabitDef[]; firstVotes: string[]; competir: boolean; age?: number; finanzas?: FinanzasInicio
  wake?: string; deporteFijo?: { id: string; dias: number[] }; garmin?: boolean; garminModo?: 'solas' | 'no'; actividadPrivada?: boolean
}
type Props = { initialName: string; onComplete: (result: OnboardingResult) => void }

const CATALOG: { id: string; label: string; mark: string }[] = [
  { id: 'cama', label: 'Tender la cama', mark: 'T' }, { id: 'oracion', label: 'Oración o meditación', mark: 'O' }, { id: 'comida', label: 'Comer comida real', mark: 'C' },
  { id: 'dormir', label: 'Dormir a mi hora', mark: 'D' }, { id: 'estirar', label: 'Estirar', mark: 'E' },
  { id: 'agua', label: 'Tomar agua', mark: 'A' }, { id: 'pantallas', label: 'Sin pantallas antes de dormir', mark: 'P' },
  { id: 'gratitud', label: 'Escribir tres gratitudes', mark: 'G' }, { id: 'ayudar', label: 'Ayudar a alguien', mark: 'Y' },
  { id: 'aprender', label: 'Aprender algo nuevo', mark: 'N' },
]
const ESTRELLAS = [[12, 18, 0], [26, 9, 1.1], [41, 22, 2.3], [58, 12, .6], [73, 25, 1.7], [86, 10, 2.9], [92, 30, .3], [18, 34, 2.1], [64, 36, 1.4], [35, 40, 3.2]]
/** El cielo de la bienvenida: estrellas de noche y, con dia, el amanecer que sale cuando despiertas a Brote. */
export function Cielo({ dia = false }: { dia?: boolean }) {
  return <div className={`ob-sky ${dia ? 'dawn' : ''}`} aria-hidden="true">{ESTRELLAS.map(([x, y, d], i) => <i key={i} style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${d}s` }} />)}<b className="ob-sun" /></div>
}

export function Onboarding({ initialName, onComplete }: Props) {
  const [step, setStep] = useState<Paso>('wake')
  const [mood, setMood] = useState<Mood>('sueno')
  const [name, setName] = useState(initialName)
  const [metas, setMetas] = useState<Meta[]>([])
  const [cambios, setCambios] = useState<Record<string, boolean>>({})
  const [custom, setCustom] = useState('')
  const [anim, setAnim] = useState<'' | 'despierta'>('')
  const [competir, setCompetir] = useState(false)
  const [customId] = useState(() => `h-${makeId().slice(0, 8)}`)
  const [edad, setEdad] = useState('')
  const [deporte, setDeporte] = useState<'si' | 'no' | null>(null)
  const [depId, setDepId] = useState('')
  const [verTodos, setVerTodos] = useState(false)
  const [dias, setDias] = useState<number[]>([])
  const [garmin, setGarmin] = useState<'si' | 'no' | null>(null)
  const [quien, setQuien] = useState<'yo' | 'amigos' | null>(null)
  const [modoG, setModoG] = useState<'preguntar' | 'solas' | 'no' | null>(null)
  const [wake, setWake] = useState('06:30')
  const [proteger, setProteger] = useState<FinanzasInicio['proteger']>('clave')
  const [claveA, setClaveA] = useState('')
  const [claveB, setClaveB] = useState('')
  const [claveFin, setClaveFin] = useState<ClaveFin | undefined>()
  const [aviso, setAviso] = useState('')
  const [firme, setFirme] = useState(0)
  const firmeT = useRef<ReturnType<typeof setInterval> | undefined>(undefined)
  const firmeN = useRef(0)
  const hecho = useRef(false)
  const base = modulosDe(metas)
  const modules: Modules = competir ? { ...base, training: true } : base
  const flow = pasosDe(metas, competir)
  const index = flow.indexOf(step)
  const go = (next: Paso) => { haptic(10); setStep(next) }
  const forward = () => go(flow[index + 1] ?? 'final')
  const back = () => go(index > 0 ? flow[index - 1] : 'wake')
  const age = Number(edad)
  const edadOk = /^\d{1,2}$/.test(edad) && age >= 8 && age <= 99
  const dep = deportePorId(depId)
  const fijo = !competir && modules.training && deporte === 'si' && dep && dias.length ? { id: dep.id, dias: [...dias].sort() } : undefined
  const primero = name.trim().split(/\s+/)[0] || ''

  const sugeridos = habitosDe(metas)
  const picked = CATALOG.map(h => h.id).filter(id => cambios[id] ?? sugeridos.includes(id))
  const toggleMeta = (m: Meta) => setMetas(x => x.includes(m) ? x.filter(y => y !== m) : [...x, m])
  const despierto = mood !== 'sueno'
  function despertar(e?: MouseEvent) {
    if (despierto) return
    haptic([20, 30, 60])
    const art = (e?.currentTarget as Element | undefined)?.querySelector?.('.brote-art') ?? document.querySelector('.ob-mascot')
    setAnim('despierta')
    window.setTimeout(() => setMood('feliz'), 380)
    window.setTimeout(() => burst(art, 18), 760)
    window.setTimeout(() => setAnim(''), 1500)
  }
  const habits = (): HabitDef[] => [
    ...CATALOG.filter(h => picked.includes(h.id)).map(h => ({ id: h.id, label: h.label, mark: h.mark })),
    ...(custom.trim() ? [{ id: customId, label: custom.trim().slice(0, 60), mark: custom.trim().charAt(0).toUpperCase() }] : []),
  ]
  async function seguirFinanzas() {
    if (proteger === 'clave') {
      if (claveA.length < MIN_CLAVE) { setAviso(`La contraseña necesita al menos ${MIN_CLAVE} caracteres.`); return }
      if (claveA !== claveB) { setAviso('Las dos contraseñas no son iguales.'); return }
      setClaveFin(await crearClave(claveA))
    }
    forward()
  }
  function entrar() {
    if (hecho.current) return
    hecho.current = true
    if (competir) celebrate({ kind: 'rank', title: `¡A competir${name.trim() ? `, ${name.trim()}` : ''}!`, text: 'Agrega a tus amigos en Amigos y reta a quien quieras.', image: 'img/rango-02-brote.webp' })
    else celebrate({ kind: 'rank', title: `Ya echaste raíz${name.trim() ? `, ${name.trim()}` : ''}.`, text: 'Tu bambú ya está plantado. Lo que repites echa raíces.', image: 'img/rango-02-brote.webp' })
    onComplete({ name: name.trim(), modules, habits: competir ? [] : habits(), firstVotes: [], competir, age: modules.food && edadOk ? age : undefined,
      finanzas: modules.money ? { proteger, ...(proteger === 'clave' && claveFin ? { clave: claveFin } : {}) } : undefined,
      wake: !competir && metas.includes('dormir') ? wake : undefined, deporteFijo: fijo,
      ...(modules.training ? { garmin: garmin === 'si', actividadPrivada: quien === 'yo', ...(garmin === 'si' && (modoG === 'solas' || modoG === 'no') ? { garminModo: modoG } : {}) } : {}) })
  }
  function apretar() {
    clearInterval(firmeT.current)
    haptic(10)
    firmeT.current = setInterval(() => {
      const n = Math.min(100, firmeN.current + 5)
      firmeN.current = n
      setFirme(n)
      if (n % 25 === 0) haptic(12)
      if (n >= 100) { clearInterval(firmeT.current); window.setTimeout(entrar, 300) }
    }, 80)
  }
  function soltar() {
    clearInterval(firmeT.current)
    if (firmeN.current < 100) { firmeN.current = 0; setFirme(0) }
  }
  useEffect(() => () => clearInterval(firmeT.current), [])

  const lineaFin = !modules.money ? '' : proteger === 'clave' ? 'Finanzas con contraseña' : proteger === 'google' ? 'Finanzas: confirma con Google al entrar' : 'Finanzas lista'
  const lineaGarmin = garmin !== 'si' ? '' : modoG === 'solas' ? 'Tu Garmin pasa solo a Bambú' : modoG === 'no' ? 'Tu Garmin sin registrar actividades' : 'Te pregunto antes de registrar lo de tu Garmin'
  const propias = [
    !modules.training ? '' : fijo && dep ? `${dep.name} los ${diasTexto(fijo.dias)}` : 'Tu rutina la armas en Entrenar',
    metas.includes('dormir') ? `Despiertas a las ${wake}` : '',
    lineaFin,
    lineaGarmin,
  ].filter(Boolean)
  const resumen = competir ? ['Modo competir: sin racha obligatoria', 'Tu perfil para la liga: créalo en Amigos', lineaFin, lineaGarmin].filter(Boolean)
    : [...(propias.length < 3 && metas.length ? [`${metas.length} ${metas.length === 1 ? 'meta' : 'metas'} en marcha`] : []), ...propias]

  if (step === 'wake') return <main key="wake" className={`ob ob-wake ${despierto ? 'awake' : 'asleep'}`} onClick={despierto ? undefined : despertar}>
    <Cielo />
    <button type="button" className={`ob-mascot ${anim}`} onClick={despertar} aria-label={despierto ? 'Brote despierto' : 'Despertar a Brote'}><BroteArt mood={mood} size={176} salta={false} /></button>
    {!despierto ? <>
      <h1 className="ob-title">Toca para despertar</h1>
      <span className="ob-tap" aria-hidden="true" />
    </> : mood === 'susto' ? <h1 className="ob-title">¡Ay!</h1> : <div className="ob-hola">
      <h1 className="ob-title">¡Hola! Soy Brote.</h1>
      <p className="ob-copy">Te ayudo a ver qué haces con tus días, sin llenar formularios. ¿Cómo te llamas?</p>
      <input className="text-input ob-input" value={name} onChange={e => setName(e.target.value)} maxLength={40} placeholder="Tu nombre" aria-label="Tu nombre" onKeyDown={e => { if (e.key === 'Enter' && name.trim()) forward() }} />
      <button type="button" className="primary-button ob-cta" disabled={!name.trim()} onClick={forward}>Continuar <span>→</span></button>
      <p className="ob-note">Gratis. Tus respuestas se quedan en este teléfono.</p>
    </div>}
  </main>

  const puedeSeguir = step === 'metas' ? metas.length > 0 || competir : step === 'edad' ? edadOk : step === 'deporte' ? deporte === 'no' || (deporte === 'si' && !!dep && dias.length > 0) : step === 'reloj' ? !!garmin && !!quien && (garmin === 'no' || !!modoG) : true
  const listaDeportes = verTodos ? DEPORTES : DEPORTES_INICIO.flatMap(id => DEPORTES.filter(d => d.id === id))
  return <main key="pasos" className="ob ob-fondo">
    <Cielo dia />
    <header className="ob-top">
      <button type="button" className="ob-back" onClick={back} aria-label="Atrás">←</button>
      <div className="ob-progress" role="progressbar" aria-valuemin={0} aria-valuemax={flow.length} aria-valuenow={index + 1} aria-label={`Paso ${index + 1} de ${flow.length}`}><span style={{ width: `${(index + 1) / flow.length * 100}%` }} /></div>
    </header>
    <section className="ob-body" key={step}>
      {step === 'metas' && <>
        <span className="ob-mini"><BroteArt mood="feliz" size={84} /></span>
        <h1 className="ob-q">¿Qué quieres lograr?</h1>
        <p className="ob-copy">Elige todas las que quieras.</p>
        <div className="ob-options ob-metas">{METAS.map(m => <button key={m.id} type="button" className={`ob-option big ${metas.includes(m.id) ? 'on' : ''}`} aria-pressed={metas.includes(m.id)} onClick={() => { haptic(8); toggleMeta(m.id) }}>
          <strong>{m.label}</strong><small>{m.text}</small></button>)}</div>
        <button type="button" role="switch" aria-checked={competir} className={`ob-switch ${competir ? 'on' : ''}`} onClick={() => { haptic(10); setCompetir(c => !c) }}>
          <span><strong>Solo competir con mis amigos</strong><small>Sin racha ni objetivos diarios.</small></span><i aria-hidden="true" />
        </button>
      </>}
      {step === 'edad' && <>
        <span className="ob-mini"><BroteArt mood="calma" size={84} /></span>
        <h1 className="ob-q">¿Cuántos años tienes{primero ? `, ${primero}` : ''}?</h1>
        <p className="ob-copy">La uso solo para calcular tu comida. No sale de tu cuenta.</p>
        <input className="text-input ob-input ob-hora" inputMode="numeric" pattern="[0-9]*" value={edad} onChange={e => setEdad(e.target.value.replace(/\D/g, '').slice(0, 2))} placeholder="Tu edad" aria-label="Tu edad" autoFocus onKeyDown={e => { if (e.key === 'Enter' && edadOk) forward() }} />
      </>}
      {step === 'deporte' && <>
        <span className="ob-mini"><BroteArt mood="animo" size={84} /></span>
        <h1 className="ob-q">¿Haces algún otro deporte?</h1>
        {deporte !== 'si' && <p className="ob-copy">Fútbol, correr, nadar, el que sea. Ese día te pregunto si jugaste y ajusto tu rutina.</p>}
        <div className="ob-options ob-dos">
          <button type="button" className={`ob-option ${deporte === 'si' ? 'on' : ''}`} aria-pressed={deporte === 'si'} onClick={() => { haptic(8); setDeporte('si') }}><strong>Sí</strong></button>
          <button type="button" className={`ob-option ${deporte === 'no' ? 'on' : ''}`} aria-pressed={deporte === 'no'} onClick={() => { haptic(8); setDeporte('no') }}><strong>No</strong></button>
        </div>
        {deporte === 'si' && <>
          <h2 className="ob-sub">¿Cuál?</h2>
          <div className="ob-chicos" role="group" aria-label="Deporte">
            {listaDeportes.map(d => <button key={d.id} type="button" className={`chip ${depId === d.id ? 'on' : ''}`} aria-pressed={depId === d.id} onClick={() => { haptic(6); setDepId(d.id) }}>{d.name}</button>)}
            {!verTodos && <button type="button" className="chip" onClick={() => { haptic(6); setVerTodos(true) }}>Otro</button>}
          </div>
          <h2 className="ob-sub">¿Qué días?</h2>
          <div className="ob-chicos ob-semana" role="group" aria-label="Días de deporte">
            {DIAS.map(([d, l]) => <button key={d} type="button" className={`chip ${dias.includes(d) ? 'on' : ''}`} aria-pressed={dias.includes(d)} onClick={() => { haptic(6); setDias(x => x.includes(d) ? x.filter(y => y !== d) : [...x, d]) }}>{l}</button>)}
          </div>
        </>}
      </>}
      {step === 'reloj' && <>
        <span className="ob-mini"><BroteArt mood="animo" size={84} /></span>
        <h1 className="ob-q">¿Tienes reloj Garmin?</h1>
        <p className="ob-copy">{garmin === 'si' ? 'Al terminar de correr, caminar o andar en bici, llega a Bambú con tu tiempo, distancia y ritmo. Y te digo si ese día te conviene una rutina más corta.' : 'Si lo tienes, lo que hagas con él llega a Bambú.'}</p>
        <div className="ob-options ob-dos">
          <button type="button" className={`ob-option ${garmin === 'si' ? 'on' : ''}`} aria-pressed={garmin === 'si'} onClick={() => { haptic(8); setGarmin('si') }}><strong>Sí</strong></button>
          <button type="button" className={`ob-option ${garmin === 'no' ? 'on' : ''}`} aria-pressed={garmin === 'no'} onClick={() => { haptic(8); setGarmin('no') }}><strong>No</strong></button>
        </div>
        {garmin === 'si' && <>
          <h2 className="ob-sub">¿Registro tus actividades?</h2>
          <div className="ob-options">
            {([['preguntar', 'Pregúntame cada vez', 'Recomendada: así solo cuenta lo tuyo'], ['solas', 'Regístralas solas', 'Al terminar, sin preguntarte'], ['no', 'No las registres', 'Solo uso el reloj para mi rutina']] as const).map(([v, l, t]) => <button key={v} type="button" className={`ob-option ${modoG === v ? 'on' : ''}`} aria-pressed={modoG === v} onClick={() => { haptic(8); setModoG(v) }}><strong>{l}</strong><small>{t}</small></button>)}
          </div>
        </>}
        <h2 className="ob-sub">¿Quién ve tus actividades?</h2>
        <div className="ob-options ob-dos">
          <button type="button" className={`ob-option ${quien === 'yo' ? 'on' : ''}`} aria-pressed={quien === 'yo'} onClick={() => { haptic(8); setQuien('yo') }}><strong>Solo yo</strong><small>Nadie más las ve</small></button>
          <button type="button" className={`ob-option ${quien === 'amigos' ? 'on' : ''}`} aria-pressed={quien === 'amigos'} onClick={() => { haptic(8); setQuien('amigos') }}><strong>Mis amigos</strong><small>Tus km cuentan en la liga</small></button>
        </div>
      </>}
      {step === 'despertar' && <>
        <span className="ob-mini"><BroteArt mood="sueno" size={84} /></span>
        <h1 className="ob-q">¿A qué hora te quieres despertar?</h1>
        <p className="ob-copy">Tus avisos y tu hora de dormir se acomodan a esta hora.</p>
        <input className="text-input ob-input ob-hora" type="time" value={wake} onChange={e => e.target.value && setWake(e.target.value)} aria-label="Hora de despertar" />
      </>}
      {step === 'finanzas' && <>
        <span className="ob-mini"><BroteArt mood="calma" size={84} /></span>
        <h1 className="ob-q">Protege tus finanzas</h1>
        <p className="ob-copy">Solo tú ves tus cuentas y gastos. Bambú no se conecta a tu banco. Al continuar aceptas que se guarden tus datos financieros.</p>
        <div className="ob-options ob-tres">{([['clave', 'Con contraseña', 'Una solo para Finanzas'], ['google', 'Con Google', 'Confirmas con tu cuenta'], ['nada', 'Sin contraseña', 'Entras directo']] as [FinanzasInicio['proteger'], string, string][]).map(([v, l, t]) => <button key={v} type="button" className={`ob-option ${proteger === v ? 'on' : ''}`} aria-pressed={proteger === v} onClick={() => { haptic(6); setProteger(v); setAviso('') }}>{v === 'google' && <LogoGoogle size={22} />}<strong>{l}</strong><small>{t}</small></button>)}</div>
        {proteger === 'clave' && <div className="ob-claves">
          <input className="text-input" type="password" autoComplete="new-password" value={claveA} onChange={e => { setClaveA(e.target.value); setAviso('') }} placeholder={`Contraseña (mínimo ${MIN_CLAVE})`} />
          <input className="text-input" type="password" autoComplete="new-password" value={claveB} onChange={e => { setClaveB(e.target.value); setAviso('') }} placeholder="Repítela" />
        </div>}
        {proteger === 'google' && <p className="ob-copy">Al entrar a Finanzas por primera vez te pedimos confirmar con Google.</p>}
        {aviso && <p className="ob-aviso" role="alert">{aviso}</p>}
      </>}
      {step === 'final' && <>
        <span className="ob-mini"><BroteArt mood="orgulloso" size={60} /></span>
        <h1 className="ob-q">Así queda tu bambú{primero ? `, ${primero}` : ''}</h1>
        <ul className="ob-checklist ob-resumen">{resumen.map(c => <li key={c} className="done"><i aria-hidden="true">✓</i>{c}</li>)}</ul>
        {!competir && <>
          <h2 className="ob-sub">Tus hábitos de cada día <small>quita o agrega</small></h2>
          <div className="ob-chicos" role="group" aria-label="Hábitos">
            {CATALOG.map(h => <button key={h.id} type="button" className={`chip ${picked.includes(h.id) ? 'on' : ''}`} aria-pressed={picked.includes(h.id)} onClick={() => { haptic(6); setCambios(c => ({ ...c, [h.id]: !picked.includes(h.id) })) }}>{h.label}</button>)}
          </div>
          <input className="text-input ob-propio" value={custom} onChange={e => setCustom(e.target.value)} maxLength={60} placeholder="¿Alguno propio? Ej. Tocar guitarra" />
        </>}
      </>}
    </section>
    <footer className="ob-foot">
      {step === 'final'
        ? <button type="button" className={`ob-firma ${firme >= 100 ? 'listo' : ''}`} style={{ ['--firme' as string]: `${firme}%` }}
          onPointerDown={apretar} onPointerUp={soltar} onPointerLeave={soltar} onPointerCancel={soltar} onContextMenu={e => e.preventDefault()} onClick={e => { if (e.detail === 0) entrar() }}>
          <span>{firme >= 100 ? '¡Listo!' : firme > 0 ? 'Sigue presionando' : 'Mantén presionado para entrar'}</span>
        </button>
        : <button type="button" className="primary-button wide" disabled={!puedeSeguir} onClick={() => { if (step === 'finanzas') { void seguirFinanzas(); return } forward() }}>Continuar <span>→</span></button>}
    </footer>
  </main>
}
