import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { dateKey, type AppData, type BodyLog, type Meal, type MealSlot, type NutritionGoal, type NutritionProfile } from './lib/model'
import { currentWeight, dayTotals, frequentMeals, mealTotals, PHASE_LABEL, planFor, SLOT_LABEL, slotFor, type AdultPlan, type GrowthPlan } from './lib/nutrition'
import { FoodLogger, saveMeal } from './FoodLogger'
import { FoodCheckin } from './FoodCheckin'
import { DuoIcon } from './DuoIcons'
import { reward } from './juice'
import { haptic } from './lib/haptic'
import { borrarFotoComida, fotoComida, prepararFoto } from './lib/fotosComida'
import { GRUPO_NOMBRE, gruposComida, serieComida, statsComida, type DiaComida, type Metas } from './lib/comidaStats'

type Commit = (update: (d: AppData) => AppData) => void
type Props = { data: AppData; commit: Commit; onMessage: (t: string, undo?: () => void) => void }

export const OPEN_MEAL_KEY = 'bambu.openMeal'
const SLOTS = Object.keys(SLOT_LABEL) as MealSlot[]

function Anillo({ label, value, meta, unidad, tope }: { label: string; value: number; meta?: number; unidad: string; tope?: boolean }) {
  const pct = meta ? Math.min(1, value / meta) : 0
  const R = 42, C = 2 * Math.PI * R
  const resta = meta ? meta - value : 0
  const [grande, chico] = !meta ? [value.toLocaleString('es-MX'), unidad] : resta > 0 ? [resta.toLocaleString('es-MX'), tope ? `${unidad} quedan` : `${unidad} faltan`] : tope && resta < 0 ? [`+${(-resta).toLocaleString('es-MX')}`, `${unidad} de más`] : ['✓', 'listo']
  return <div className={`d-comida-anillo ${meta && value >= meta ? tope && resta < 0 ? 'pasado' : 'llena' : ''}`}>
    <span className="d-comida-aro">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className="pista" cx="50" cy="50" r={R} />
        {meta ? <circle className="avance" cx="50" cy="50" r={R} strokeDasharray={`${(C * pct).toFixed(1)} ${C.toFixed(1)}`} transform="rotate(-90 50 50)" /> : null}
      </svg>
      <span className="d-comida-aro-txt"><b>{grande}</b><small>{chico}</small></span>
    </span>
    <p><b>{label}</b><span>{meta ? `${value.toLocaleString('es-MX')} de ${meta.toLocaleString('es-MX')} ${unidad}` : 'sin meta'}</span></p>
  </div>
}

const LETRA = ['D', 'L', 'M', 'X', 'J', 'V', 'S']
function SemanaDias({ data, hoy, dia, metas, onDia }: { data: AppData; hoy: string; dia: string; metas: Metas; onDia: (d: string) => void }) {
  const R = 15, C = 2 * Math.PI * R
  return <div className="d-comida-dias" role="group" aria-label="Elige un día de la semana">{serieComida(data, hoy, 7).map(r => {
    const pct = metas ? Math.min(1, r.kcal / metas.kcal) : r.meals ? 1 : 0
    const f = new Date(`${r.day}T12:00:00`)
    return <button key={r.day} type="button" className={`${r.day === dia ? 'on' : ''} ${r.day === hoy ? 'hoy' : ''}`} aria-pressed={r.day === dia} aria-label={`${fmtDia(r.day)}: ${r.meals ? `${r.kcal} kcal, ${Math.round(r.protein)} g de proteína` : 'sin registro'}`} onClick={() => { haptic(6); onDia(r.day) }}>
      <small>{LETRA[f.getDay()]}</small>
      <span className="d-comida-dia-aro">
        <svg viewBox="0 0 36 36" aria-hidden="true"><circle className="pista" cx="18" cy="18" r={R} />{pct > 0 && <circle className="avance" cx="18" cy="18" r={R} strokeDasharray={`${(C * pct).toFixed(1)} ${C.toFixed(1)}`} transform="rotate(-90 18 18)" />}</svg>
        <b>{f.getDate()}</b>
      </span>
    </button>
  })}</div>
}

type Rango = 7 | 30
type Medida = 'kcal' | 'protein'
const fmtDia = (d: string) => new Intl.DateTimeFormat('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${d}T12:00:00`))
function ComoVas({ data, metas }: { data: AppData; metas: Metas }) {
  const hoy = dateKey()
  const [rango, setRango] = useState<Rango>(7)
  const [medida, setMedida] = useState<Medida>('kcal')
  const [tip, setTip] = useState<number | null>(null)
  const filas = serieComida(data, hoy, rango)
  const val = (r: DiaComida) => medida === 'kcal' ? r.kcal : r.protein
  const meta = metas ? medida === 'kcal' ? metas.kcal : metas.protein : 0
  const paso = medida === 'kcal' ? 500 : 20
  const max = Math.ceil(Math.max(meta * 1.1, ...filas.map(val), paso) / paso) * paso
  const W = 340, H = 170, L = 36, B = 22, T = 10
  const bw = (W - L) / rango
  const y = (v: number) => T + (H - T - B) * (1 - v / max)
  const conDatos = filas.filter(r => r.meals > 0)
  const prom = conDatos.length ? Math.round(conDatos.reduce((s, r) => s + val(r), 0) / conDatos.length) : 0
  const u = medida === 'kcal' ? ' kcal' : ' g'
  const sel = tip !== null ? filas[tip] : null
  return <div className="d-card d-chart">
    <div className="d-card-head"><h2>¿Cómo vas?</h2></div>
    <div className="d-chart-controls">
      <div className="d-seg">{([[7, '7 días'], [30, '30 días']] as [Rango, string][]).map(([k, l]) => <button key={k} type="button" className={rango === k ? 'on' : ''} onClick={() => { setRango(k); setTip(null) }}>{l}</button>)}</div>
      <div className="d-seg">{([['kcal', 'Calorías'], ['protein', 'Proteína']] as [Medida, string][]).map(([k, l]) => <button key={k} type="button" className={medida === k ? 'on' : ''} onClick={() => setMedida(k)}>{l}</button>)}</div>
    </div>
    <p className="d-chart-sum">{sel ? <><b>{fmtDia(sel.day)}</b>: {val(sel)}{u} · {sel.meals} {sel.meals === 1 ? 'comida' : 'comidas'}</> : conDatos.length ? <>Promedio <b>{prom}{u}</b> en {conDatos.length} {conDatos.length === 1 ? 'día' : 'días'} con registro</> : 'Sin registros en estos días.'}</p>
    <svg className="d-chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${medida === 'kcal' ? 'Calorías' : 'Proteína'} por día, últimos ${rango} días`}>
      {[0, 0.5, 1].map(f => <g key={f}><line className="ch-grid" x1={L} x2={W} y1={y(max * f)} y2={y(max * f)} /><text className="ch-axis" x={L - 6} y={y(max * f) + 4} textAnchor="end">{Math.round(max * f)}</text></g>)}
      {meta > 0 && <><line className="ch-goal" x1={L} x2={W} y1={y(meta)} y2={y(meta)} /><text className="ch-goal-t" x={W} y={y(meta) - 5} textAnchor="end">meta {meta}{u}</text></>}
      {filas.map((r, i) => {
        const v = val(r), x = L + i * bw + Math.max(1, bw * 0.15), w = Math.max(3, bw * 0.7), top = y(v), h = Math.max(0, H - B - top)
        return <g key={r.day} onClick={() => setTip(tip === i ? null : i)} onMouseEnter={() => setTip(i)} onMouseLeave={() => setTip(null)}>
          <rect className="ch-hit" x={L + i * bw} y={T} width={bw} height={H - T - B} />
          {h > 0 && <path className={`ch-bar ${r.day === hoy ? 'today' : ''} ${tip === i ? 'on' : ''}`} d={`M${x} ${H - B} V${top + Math.min(4, h)} Q${x} ${top} ${x + Math.min(4, w / 2)} ${top} H${x + w - Math.min(4, w / 2)} Q${x + w} ${top} ${x + w} ${top + Math.min(4, h)} V${H - B}Z`} />}
          {(rango === 7 || i % 5 === 4 || r.day === hoy) && <text className={`ch-axis ${r.day === hoy ? 'today' : ''}`} x={r.day === hoy ? W : x + w / 2} y={H - 6} textAnchor={r.day === hoy ? 'end' : 'middle'}>{r.day === hoy ? 'hoy' : rango === 7 ? ['D', 'L', 'M', 'X', 'J', 'V', 'S'][new Date(`${r.day}T12:00:00`).getDay()] : String(Number(r.day.slice(8)))}</text>}
        </g>
      })}
      <line className="ch-base" x1={L} x2={W} y1={H - B} y2={H - B} />
    </svg>
    <details className="d-chart-table"><summary>Ver como tabla</summary>
      <table><thead><tr><th>Día</th><th>Calorías</th><th>Proteína</th></tr></thead><tbody>{[...filas].reverse().map(r => <tr key={r.day}><td>{fmtDia(r.day)}</td><td>{r.kcal}</td><td>{r.protein} g</td></tr>)}</tbody></table>
    </details>
  </div>
}

function Estadisticas({ data, metas }: { data: AppData; metas: Metas }) {
  const s = statsComida(data, dateKey(), metas)
  if (!s.dias) return null
  return <>
    <h2 className="d-section">Estadísticas</h2>
    <div className="d-stat-grid">
      <div className="d-statcard"><DuoIcon name="plato" size={32} /><div><b>{s.promKcal.toLocaleString('es-MX')}</b><span>kcal al día (promedio)</span></div></div>
      <div className="d-statcard"><DuoIcon name="pesa" size={32} /><div><b>{s.promProteina} g</b><span>Proteína al día</span></div></div>
      <div className="d-statcard"><DuoIcon name="check" size={32} /><div><b>{metas ? `${s.diasProteina}/7` : '—'}</b><span>Días con tu proteína</span></div></div>
      <div className="d-statcard"><DuoIcon name="fuego" size={32} off={!s.racha} /><div><b>{metas ? s.racha : '—'}</b><span>{s.racha === 1 ? 'Día seguido' : 'Días seguidos'} con proteína</span></div></div>
    </div>
  </>
}

function QueComes({ data }: { data: AppData }) {
  const partes = gruposComida(data, dateKey()).slice(0, 6)
  if (!partes.length) return null
  return <div className="d-card">
    <div className="d-card-head"><h2>Qué comes más</h2><span className="d-comida-cuenta">7 días</span></div>
    <ul className="d-comida-grupos" aria-label="Calorías por grupo de alimento, últimos 7 días">{partes.map(g => <li key={g.grupo}>
      <div><span>{GRUPO_NOMBRE[g.grupo]}</span><b>{Math.round(g.pct)}% <small>{g.kcal.toLocaleString('es-MX')} kcal</small></b></div>
      <em role="img" aria-label={`${GRUPO_NOMBRE[g.grupo]}: ${Math.round(g.pct)}%`}><u style={{ width: `${Math.max(2, g.pct)}%` }} /></em>
    </li>)}</ul>
  </div>
}

function nombreComida(m: Meal): string {
  const t = m.items.slice(0, 3).map(i => i.name.toLowerCase()).join(', ')
  const c = t.charAt(0).toUpperCase() + t.slice(1)
  return c.length > 42 ? `${c.slice(0, 40).trimEnd()}…` : c
}

function useFotos(meals: Meal[]): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({})
  const ids = meals.map(m => m.id).join(',')
  useEffect(() => {
    let vivo = true
    const hechas: string[] = []
    Promise.all(meals.map(async m => { const b = await fotoComida(m.id).catch(() => null); return [m.id, b] as const })).then(lista => {
      if (!vivo) return
      const out: Record<string, string> = {}
      for (const [id, b] of lista) if (b) { const u = URL.createObjectURL(b); hechas.push(u); out[id] = u }
      setUrls(out)
    })
    return () => { vivo = false; hechas.forEach(u => URL.revokeObjectURL(u)) }
  }, [ids]) // eslint-disable-line react-hooks/exhaustive-deps
  return urls
}

function Method() {
  return <details className="d-more"><summary>Cómo decide bambú</summary>
    <ol className="d-metodo">
      <li><b>Mide.</b> Lo que comes en segundos y tu peso de la mañana. El promedio de la semana manda, no el día.</li>
      <li><b>Decide.</b> La fase sale de tu cintura entre tu estatura, tus años entrenando y tu meta.</li>
      <li><b>Calibra.</b> Arranca con la fórmula de Mifflin-St Jeor. Con tres semanas de registros, tu gasto real sale de lo que comiste y lo que cambió tu peso.</li>
      <li><b>Ajusta.</b> Cada semana contra un ritmo con evidencia: definir 0.5 a 1% del peso por semana, ganar 0.25 a 0.5%, proteína de 1.6 a 2.2 g por kilo.</li>
    </ol>
    <p className="d-hint left">Fuentes: Helms 2014, Iraki 2019, Morton 2018, Frankenfield 2005, Barakat 2020, Ashwell 2012.</p>
  </details>
}

function Metas({ data, commit, growth, plan }: { data: AppData; commit: Commit; growth: boolean; plan: GrowthPlan | AdultPlan }) {
  const today = dateKey()
  const n = data.settings.nutrition ?? {}
  const last = (k: 'heightCm' | 'waistCm') => [...data.body].filter(b => b[k]).sort((a, b) => b.day.localeCompare(a.day))[0]?.[k]
  const weight = currentWeight(data, today)
  const [draft, setDraft] = useState({ weight: '', height: '', waist: '', age: '' })
  const setN = (patch: NutritionProfile) => commit(d => ({ ...d, settings: { ...d.settings, nutrition: { ...d.settings.nutrition, ...patch } } }))
  const save = () => {
    const w = Number(draft.weight), h = Number(draft.height), c = Number(draft.waist), a = Number(draft.age)
    if (Number.isInteger(a) && a >= 8 && a <= 99) commit(d => ({ ...d, settings: { ...d.settings, age: a, sinEdad: undefined } }))
    if (!draft.weight && !draft.height && !draft.waist) { setDraft({ weight: '', height: '', waist: '', age: '' }); return }
    commit(d => {
      const row: BodyLog = { ...(d.body.find(b => b.day === today) ?? { id: today, day: today }) }
      if (w >= 20 && w <= 250) row.weightKg = w
      if (h >= 100 && h <= 230) row.heightCm = h
      if (c >= 40 && c <= 200) row.waistCm = c
      return { ...d, body: [...d.body.filter(b => b.day !== today), row] }
    })
    setDraft({ weight: '', height: '', waist: '', age: '' })
  }
  const sinEdad = data.settings.sinEdad === true
  const chips = <T extends string | number>(label: string, value: T | undefined, ops: [T, string][], on: (v: T) => void) => <div className="d-field">{label}
    <div className="d-chips">{ops.map(([v, l]) => <button key={String(v)} type="button" className={value === v ? 'on' : ''} aria-pressed={value === v} onClick={() => on(v)}>{l}</button>)}</div></div>
  const rate = (v: number) => `${v > 0 ? '+' : ''}${(v * 100).toFixed(2).replace(/0$/, '')}%`
  const tieneMetas = growth ? !!(plan as GrowthPlan).floor : !!(plan as AdultPlan).tdee
  return <div className="d-card d-comida-metas" id="tus-metas">
    <div className="d-card-head"><h2>Tus metas</h2></div>
    {plan.mode === 'crecimiento' ? (plan.floor ? <ul className="d-comida-datos">
      <li><span>Tu gasto</span><b>{plan.floor.eer} kcal</b></li>
      <li><span>Tu piso</span><b>{plan.floor.kcal} kcal</b></li>
      <li><span>Proteína</span><b>{plan.floor.protein} g o más</b></li>
    </ul> : <p className="d-hint left">Pon tu peso y estatura y te calculo tu piso de energía para crecer.</p>)
      : plan.tdee ? <ul className="d-comida-datos">
        <li><span>{plan.phase ? PHASE_LABEL[plan.phase] : 'Tu plan'}</span><b>{plan.kcal} kcal</b></li>
        <li><span>Gasto diario</span><b>{plan.tdee.value} kcal</b></li>
        <li><span>Ritmo</span><b>{plan.rate.target === 0 ? 'Peso estable' : `${rate(plan.rate.target)} / semana`}</b></li>
      </ul> : <p className="d-hint left">Pon tu peso, estatura y cintura, y tu meta. Con eso te calculo calorías y proteína.</p>}
    {sinEdad && <p className="d-hint left">No pusiste tu edad. Mientras no la pongas, te cuido como a alguien que está creciendo: nunca te pongo tope de calorías.</p>}
    <details className="d-comida-editar" open={!tieneMetas}><summary>{tieneMetas ? 'Editar mis datos' : 'Mis datos'}</summary>
    <div className="d-comida-medidas">
      <label>Edad<input className="d-input" inputMode="numeric" placeholder={sinEdad ? 'Opcional' : String(data.settings.age)} value={draft.age} onChange={e => setDraft(x => ({ ...x, age: e.target.value.replace(/\D/g, '').slice(0, 2) }))} /></label>
      <label>Peso (kg)<input className="d-input" inputMode="decimal" placeholder={weight ? weight.toFixed(1) : '70'} value={draft.weight} onChange={e => setDraft(x => ({ ...x, weight: e.target.value.replace(/[^\d.]/g, '') }))} /></label>
      <label>Estatura (cm)<input className="d-input" inputMode="numeric" placeholder={last('heightCm') ? String(last('heightCm')) : '170'} value={draft.height} onChange={e => setDraft(x => ({ ...x, height: e.target.value.replace(/\D/g, '') }))} /></label>
      {!growth && <label>Cintura (cm)<input className="d-input" inputMode="numeric" placeholder={last('waistCm') ? String(last('waistCm')) : '80'} value={draft.waist} onChange={e => setDraft(x => ({ ...x, waist: e.target.value.replace(/\D/g, '') }))} /></label>}
    </div>
    <button type="button" className="d-btn green wide" disabled={!draft.weight && !draft.height && !draft.waist && !draft.age} onClick={save}>Guardar</button>
    {chips('Sexo (cambia la fórmula)', n.sex, [['h', 'Hombre'], ['m', 'Mujer']], v => setN({ sex: v }))}
    {growth ? chips('Tu meta', n.goal === 'musculo' || n.goal === 'ambos' ? 'musculo' : 'salud', [['musculo', 'Subir de peso y músculo'], ['salud', 'Crecer sano']], v => setN({ goal: v as NutritionGoal }))
      : <>{chips('Tu meta', n.goal, [['definir', 'Verme más marcado'], ['musculo', 'Más músculo'], ['ambos', 'Las dos'], ['salud', 'Salud y energía']], v => setN({ goal: v as NutritionGoal }))}
        {chips('Años entrenando fuerza', n.trainingYears, [[0, 'Menos de 1'], [1, '1 a 3'], [3, 'Más de 3']], v => setN({ trainingYears: v }))}</>}
    {growth && <details className="d-more"><summary>Cómo decide bambú</summary>
      <p className="d-hint left">Tu cuerpo necesita alimento para crecer, aprender y jugar. Las calorías son tu piso, nunca tu techo. bambú nunca te va a pedir comer menos; si quieres un plan más fino, que lo arme un nutriólogo.</p>
    </details>}
    {!growth && <Method />}
    </details>
  </div>
}

export function FoodPage({ data, commit, onMessage }: Props) {
  const plan = planFor(data)
  const growth = plan.mode === 'crecimiento'
  const today = dateKey()
  const [dia, setDia] = useState(today)
  const esHoy = dia === today
  const ahora = slotFor(new Date().getHours())
  const [slot, setSlot] = useState<MealSlot>(ahora)
  const [open, setOpen] = useState<MealSlot | null>(() => { try { if (sessionStorage.getItem(OPEN_MEAL_KEY)) { sessionStorage.removeItem(OPEN_MEAL_KEY); return ahora } } catch { /* sin sesión, abre cerrado */ } return null })
  const [foto, setFoto] = useState<Blob | null>(null)
  const archivo = useRef<HTMLInputElement>(null)
  const meals = data.meals.filter(m => m.day === dia).sort((a, b) => a.at - b.at)
  const fotos = useFotos(meals)
  const usual = useMemo(() => frequentMeals(data, 4, slot), [data, slot])
  const t = dayTotals(data, dia)
  const metas = growth ? ((plan as GrowthPlan).floor ? { kcal: (plan as GrowthPlan).floor!.kcal, protein: (plan as GrowthPlan).floor!.protein } : null)
    : ((plan as AdultPlan).kcal && (plan as AdultPlan).protein ? { kcal: (plan as AdultPlan).kcal!, protein: (plan as AdultPlan).protein! } : null)
  const dice = !esHoy ? (!meals.length ? 'No anotaste nada ese día. Si se te olvidó, agrégalo abajo.' : !metas ? `Ese día: ${t.kcal} kcal y ${Math.round(t.protein)} g de proteína.` : Math.round(t.protein) >= metas.protein * 0.9 ? 'Ese día llegaste a tu proteína.' : `Ese día te faltaron ${metas.protein - Math.round(t.protein)} g de proteína.`)
    : !metas ? 'Calcula tus metas y te digo cuánto te falta.'
    : growth ? (t.kcal >= metas.kcal ? 'Ya llegaste a tu piso. Lo extra también suma para crecer.' : `Te faltan ${metas.kcal - t.kcal} kcal para tu piso de hoy.`)
      : metas.kcal - t.kcal >= 0 ? `Te quedan ${metas.kcal - t.kcal} kcal y ${Math.max(0, metas.protein - Math.round(t.protein))} g de proteína.` : `Te pasaste ${t.kcal - metas.kcal} kcal. Un día no cambia nada; la semana sí.`
  const remove = (id: string) => {
    const meal = data.meals.find(m => m.id === id)
    commit(d => ({ ...d, meals: d.meals.filter(m => m.id !== id) }))
    if (meal) onMessage('Comida borrada.', () => commit(d => ({ ...d, meals: [...d.meals, meal] })))
    void borrarFotoComida(id).catch(() => undefined)
  }
  const deSiempre = (m: Meal, e: MouseEvent<HTMLButtonElement>) => { reward(e.currentTarget); saveMeal(commit, onMessage, slot, m.items, growth, dia) }
  const conFoto = async (f: File | undefined) => {
    if (!f) return
    try { setFoto(await prepararFoto(f)); setOpen(slot) } catch { onMessage('No se pudo leer la foto.') }
  }
  return <section className="d-page d-comida dos-col">
    <SemanaDias data={data} hoy={today} dia={dia} metas={metas} onDia={setDia} />
    <div className="d-comida-hero">
      <div className="d-comida-top">
        <div><p>{esHoy ? 'Comida de hoy' : fmtDia(dia)}</p><b>{meals.length ? `${meals.length} ${meals.length === 1 ? 'comida' : 'comidas'}` : 'Sin registrar'}</b></div>
        <span className="d-comida-plato"><DuoIcon name="plato" size={48} /></span>
      </div>
      <div className="d-comida-anillos">
        <Anillo label={growth ? 'Energía' : 'Calorías'} value={t.kcal} meta={metas?.kcal} unidad="kcal" tope={!growth} />
        <Anillo label="Proteína" value={Math.round(t.protein)} meta={metas?.protein} unidad="g" />
      </div>
      <p className="d-comida-dice">{dice}</p>
      {!esHoy && <button type="button" className="d-btn white small" onClick={() => setDia(today)}>Volver a hoy</button>}
      {!metas && <button type="button" className="d-btn white small" onClick={() => document.getElementById('tus-metas')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>Calcular mis metas</button>}
    </div>

    <div className="d-card">
      <div className="d-card-head"><h2>{esHoy ? '¿Qué comiste?' : `¿Qué comiste el ${new Intl.DateTimeFormat('es-MX', { weekday: 'long' }).format(new Date(`${dia}T12:00:00`))}?`}</h2></div>
      <div className="d-chips d-comida-slots">{SLOTS.map(s => <button key={s} type="button" className={slot === s ? 'on' : ''} aria-pressed={slot === s} onClick={() => { haptic(6); setSlot(s) }}>{SLOT_LABEL[s]}</button>)}</div>
      {usual.length > 0 && <>
        <p className="d-hint left">Lo de siempre, en un toque</p>
        <div className="d-comida-usual">{usual.map(m => { const x = mealTotals(m); return <button key={m.id} type="button" onClick={e => deSiempre(m, e)}>
          <b>{nombreComida(m)}</b><small>{growth ? `${Math.round(x.protein)} g de proteína` : `${x.kcal} kcal · ${Math.round(x.protein)} g`}</small><i aria-hidden="true"><DuoIcon name="mas" size={22} /></i>
        </button> })}</div>
      </>}
      <div className="d-comida-acciones">
        <button type="button" className="d-btn white d-comida-foto" aria-label="Con foto" onClick={() => archivo.current?.click()}><DuoIcon name="camara" size={26} /></button>
        <button type="button" className="d-btn green wide" onClick={() => { setFoto(null); setOpen(slot) }}>{usual.length ? 'Otra cosa' : `Registrar ${SLOT_LABEL[slot].toLowerCase()}`}</button>
      </div>
      <input ref={archivo} className="visually-hidden" type="file" accept="image/*" capture="environment" aria-label="Tomar foto de tu comida" onChange={e => { void conFoto(e.target.files?.[0]); e.target.value = '' }} />
    </div>

    {growth && esHoy && <FoodCheckin />}

    <div className="d-card">
      <div className="d-card-head"><h2>{esHoy ? 'Hoy por tiempos' : 'Ese día por tiempos'}</h2></div>
      <ol className="d-comida-tiempos">{SLOTS.map(s => { const ms = meals.filter(m => m.slot === s); return <li key={s} className={ms.length ? 'lleno' : 'vacio'}>
        <span className="d-comida-punto" aria-hidden="true" />
        <div className="d-comida-tiempo">
          <p>{SLOT_LABEL[s]}{ms.length > 0 && <span> · {ms.reduce((a, m) => a + mealTotals(m).kcal, 0).toLocaleString('es-MX')} kcal</span>}</p>
          {ms.length ? <ul className="d-comida-lista">{ms.map(m => { const x = mealTotals(m); return <li key={m.id}>
            {fotos[m.id] ? <img src={fotos[m.id]} alt="" /> : <span className="d-comida-ico"><DuoIcon name="plato" size={26} /></span>}
            <span className="d-comida-txt"><b>{nombreComida(m)}</b><small>{x.kcal} kcal · {Math.round(x.protein)} g</small></span>
            <button type="button" className="d-x" aria-label={`Borrar ${SLOT_LABEL[m.slot].toLowerCase()}`} onClick={() => remove(m.id)}>×</button>
          </li> })}</ul> : <button type="button" className="d-comida-agregar" onClick={() => { haptic(6); setSlot(s); setFoto(null); setOpen(s) }}><DuoIcon name="mas" size={20} />Agregar {SLOT_LABEL[s].toLowerCase()}</button>}
        </div>
      </li> })}</ol>
    </div>
    <Estadisticas data={data} metas={metas} />
    <ComoVas data={data} metas={metas} />
    <QueComes data={data} />

    <Metas data={data} commit={commit} growth={growth} plan={plan} />
    {open && <FoodLogger data={data} commit={commit} slot={open} foto={foto} growth={growth && !(plan as GrowthPlan).floor} onClose={() => { setOpen(null); setFoto(null) }} onMessage={onMessage} day={dia} />}
  </section>
}
