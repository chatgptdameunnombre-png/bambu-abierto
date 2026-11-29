import { useEffect, useId, useMemo, useState, type CSSProperties } from 'react'
import type { AppData } from './lib/model'
import { broteSays, type Mood } from './lib/brote'
import type { Look } from './lib/companion'
import { game } from './lib/gamification'
import { haptic } from './lib/haptic'

const NOMBRE: Record<Mood, string> = { feliz: 'contento', orgulloso: 'orgulloso', sueno: 'con sueño', animo: 'animándote', calma: 'tranquilo', susto: 'sorprendido', sinSenal: 'buscando señal' }
let vivos = 0
/** Mientras haya un personaje en pantalla, la página escucha el mouse o el giro del teléfono una sola vez. */
export function useGiro() {
  useEffect(() => { vivos++; if (vivos === 1) prenderGiro(); return () => { vivos--; if (!vivos) { quitar?.(); quitar = null } } }, [])
}
let quitar: (() => void) | null = null
function prenderGiro() {
  if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  const raiz = document.documentElement
  let x = 0, y = 0, cuadro = 0
  const pinta = () => { cuadro = 0; raiz.style.setProperty('--b-tx', x.toFixed(3)); raiz.style.setProperty('--b-ty', y.toFixed(3)) }
  const pide = () => { if (!cuadro) cuadro = requestAnimationFrame(pinta) }
  const lim = (v: number) => Math.max(-1, Math.min(1, v))
  const puntero = (e: PointerEvent) => { x = lim((e.clientX / window.innerWidth) * 2 - 1); y = lim((e.clientY / window.innerHeight) * 2 - 1); pide() }
  const movimiento = (e: DeviceOrientationEvent) => { if (e.gamma == null || e.beta == null) return; x = lim(e.gamma / 25); y = lim((e.beta - 40) / 25); pide() }
  window.addEventListener('pointermove', puntero, { passive: true })
  window.addEventListener('deviceorientation', movimiento, { passive: true })
  quitar = () => { window.removeEventListener('pointermove', puntero); window.removeEventListener('deviceorientation', movimiento); if (cuadro) cancelAnimationFrame(cuadro); raiz.style.removeProperty('--b-tx'); raiz.style.removeProperty('--b-ty') }
}
export function pedirMovimiento() {
  const D = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent
  if (typeof D?.requestPermission !== 'function') return
  try { if (localStorage.getItem('bambu.brote.mov')) return; localStorage.setItem('bambu.brote.mov', '1') } catch { return }
  void D.requestPermission().catch(() => undefined)
}

type Pieza = { x: number; y: number; w: number; h: number; o: [number, number] }
type Ojo = { cx: number; cy: number; rx: number; ry: number; a: string; b: string }
type Capa = { brote: Pieza; cola?: Pieza; izq?: Pieza; der?: Pieza; ojos?: Ojo[] }
type Imagen = 'feliz' | 'orgulloso' | 'sueno' | 'animo' | 'calma' | 'susto'
const IMAGEN: Record<Mood, Imagen> = { feliz: 'feliz', orgulloso: 'orgulloso', sueno: 'sueno', animo: 'animo', calma: 'calma', susto: 'susto', sinSenal: 'susto' }
const CAPAS: Record<Imagen, Capa> = {
  feliz: { brote: { x: 217, y: 26, w: 199, h: 127, o: [312, 150] }, cola: { x: 132, y: 192, w: 94, h: 112, o: [213, 229] }, izq: { x: 141, y: 286, w: 72, h: 119, o: [209, 392] }, der: { x: 420, y: 283, w: 61, h: 118, o: [422, 392] }, ojos: [{ cx: 268.5, cy: 305.5, rx: 22, ry: 25, a: '#82f496', b: '#6aee8a' }, { cx: 360, cy: 303, rx: 21.5, ry: 24.5, a: '#56e57c', b: '#2dc153' }] },
  orgulloso: { brote: { x: 201, y: 28, w: 191, h: 125, o: [295, 150] }, izq: { x: 132, y: 294, w: 80, h: 115, o: [208, 398] }, der: { x: 414, y: 278, w: 69, h: 122, o: [415, 398] } },
  sueno: { brote: { x: 212, y: 31, w: 194, h: 122, o: [308, 150] }, cola: { x: 122, y: 190, w: 104, h: 119, o: [209, 229] } },
  animo: { brote: { x: 238, y: 21, w: 214, h: 122, o: [338, 140] }, cola: { x: 143, y: 165, w: 101, h: 107, o: [229, 206] }, izq: { x: 135, y: 264, w: 82, h: 116, o: [209, 368] }, der: { x: 396, y: 330, w: 75, h: 131, o: [404, 398] }, ojos: [{ cx: 284, cy: 283, rx: 21.5, ry: 24.5, a: '#80f497', b: '#68ee89' }, { cx: 378, cy: 294, rx: 20.5, ry: 24.5, a: '#50e378', b: '#2ec255' }] },
  calma: { brote: { x: 213, y: 17, w: 205, h: 126, o: [318, 138] }, cola: { x: 136, y: 175, w: 94, h: 114, o: [214, 206] }, izq: { x: 156, y: 340, w: 80, h: 171, o: [220, 360] }, der: { x: 403, y: 340, w: 75, h: 167, o: [406, 360] } },
  susto: { brote: { x: 224, y: 23, w: 190, h: 130, o: [315, 150] }, cola: { x: 145, y: 180, w: 103, h: 113, o: [230, 214] }, ojos: [{ cx: 284, cy: 312.5, rx: 20.5, ry: 25, a: '#76f18d', b: '#6eef8f' }, { cx: 372.5, cy: 311.5, rx: 20, ry: 25, a: '#58e57f', b: '#30c857' }] },
}
const GRANDE = 1.35
const origen = (o: [number, number]) => ({ transformOrigin: `${o[0]}px ${o[1]}px` })
type Clave = 'brote' | 'cola' | 'izq' | 'der'
const CLASE: Record<Clave, string> = { brote: 'bv-brote', cola: 'bv-cola1', izq: 'bv-agita-i', der: 'bv-agita-d' }

/** Brote de ChatGPT tal cual, en capas (como Duolingo). Cada pieza (brote, puntas de la bandita, brazos) es su propia imagen y va detrás del cuerpo, así el cuerpo y el nudo siempre quedan enteros. Parpadea, respira con su sombra, se inclina con el teléfono y brinca al tocarlo. */
export function BroteArt({ mood, size = 120, salta = true }: { mood: Mood; size?: number; look?: Look; salta?: boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '')
  const [brinco, setBrinco] = useState(0)
  useGiro()
  useEffect(() => { if (!brinco) return; const t = window.setTimeout(() => setBrinco(0), 700); return () => window.clearTimeout(t) }, [brinco])
  const nombre = IMAGEN[mood], capa = CAPAS[nombre]
  const pieza = (k: Clave) => { const pz = capa[k]; if (!pz) return null; const g = <g key={k} className={CLASE[k]} style={origen(pz.o)}><image href={`img/brote/${nombre}-${k}.webp`} x={pz.x} y={pz.y} width={pz.w} height={pz.h} /></g>; return k === 'brote' ? <g key={k} className="bv-fondo">{g}</g> : g }
  return <span className={`brote-art brote-v mood-${mood}${brinco ? ' bv-salta' : ''}`} style={{ '--b-size': `${Math.round(size * GRANDE)}px` } as CSSProperties} role="img" aria-label={`Brote, ${NOMBRE[mood]}`} onClick={() => { if (salta) setBrinco(n => n + 1); pedirMovimiento() }}>
    <svg key={nombre} viewBox="0 0 600 600" aria-hidden="true">
      <defs>{capa.ojos && <filter id={`f${id}`} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.6" /></filter>}{capa.ojos?.map((o, i) => <linearGradient key={i} id={`p${i}${id}`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor={o.a} /><stop offset="1" stopColor={o.b} /></linearGradient>)}</defs>
      <ellipse className="bv-sombra" cx="300" cy="584" rx="118" ry="14" fill="#000" opacity=".26" />
      <g className="bv-todo">
        <g className="bv-respira">
          {pieza('cola')}{pieza('izq')}{pieza('der')}{pieza('brote')}
          <image href={`img/brote/${nombre}.webp`} width="600" height="600" />
          {capa.ojos?.map((o, i) => <g key={i} className="bv-parpado" style={origen([o.cx, o.cy - o.ry - 3.5])}>
            <ellipse cx={o.cx} cy={o.cy + 3} rx={o.rx + 6} ry={o.ry + 5.5} fill={`url(#p${i}${id})`} filter={`url(#f${id})`} />
            <path d={`M${o.cx - o.rx * .95} ${o.cy + 2}Q${o.cx} ${o.cy + o.ry * .55} ${o.cx + o.rx * .95} ${o.cy + 2}`} stroke="#12301b" strokeWidth="6.5" strokeLinecap="round" fill="none" />
          </g>)}
        </g>
      </g>
    </svg>
  </span>
}

type WeekDay = { day: string; good: boolean; future: boolean }
/** Tu bambú de la semana: un tramo por día, lleno si fue sólido. Con el bono, la hoja se pone dorada. */
export function LiveBamboo({ days, bonus, complete }: { days: WeekDay[]; bonus: boolean; complete: boolean }) {
  const h = 19, base = 162
  const topGood = days.reduce((m, d, i) => d.good ? i : m, -1)
  const topY = base - (topGood + 1) * h
  return <svg className={`live-bamboo ${complete ? 'sway' : ''}`} viewBox="0 0 90 176" width="72" height="140" role="img" aria-label={`Tu bambú de la semana: ${days.filter(d => d.good).length} de 7 días sólidos`}>
    <path d="M10 164h70" stroke="currentColor" strokeOpacity=".2" strokeWidth="3" strokeLinecap="round" />
    <g className="bamboo-body">
      {days.map((d, i) => <rect key={d.day} x="35" y={base - (i + 1) * h + 1} width="20" height={h - 2} rx="6" className={`seg ${d.good ? 'on' : d.future ? 'future' : 'off'}`} style={{ transitionDelay: `${i * 60}ms` }} />)}
      {days.map((d, i) => i > 0 && <path key={`n${d.day}`} d={`M34 ${base - i * h}h22`} stroke="#1f3c34" strokeOpacity={d.good || days[i - 1].good ? '.35' : '.12'} strokeWidth="2" strokeLinecap="round" />)}
      <g transform={`translate(45 ${topGood < 0 ? base : topY})`} className="bamboo-leaves">
        <path d="M0 0C-24 -2 -26 -22 -26 -22c16 2 24 12 26 22Z" fill={bonus ? '#e9b949' : '#598852'} />
        <path d="M0 0C2 -22 22 -30 22 -30c2 18-14 26-22 30Z" fill={bonus ? '#d49b1a' : '#225b46'} />
      </g>
    </g>
  </svg>
}

export function BroteCard({ data, now }: { data: AppData; now: number }) {
  const minuteBucket = Math.floor(now / 60000)
  const say = useMemo(() => broteSays(data, now), [data, minuteBucket]) // eslint-disable-line react-hooks/exhaustive-deps
  const g = useMemo(() => game(data), [data])
  const [i, setI] = useState(0)
  const line = say.lines[i % say.lines.length]
  return <section className={`card brote-card mood-${say.mood}`} aria-label="Brote, tu compañero">
    <button className="brote-btn" onClick={() => { setI(n => n + 1); haptic() }} aria-label="Tocar a Brote para otro consejo"><BroteArt mood={say.mood} /></button>
    <div className="bubble" aria-live="polite">
      <p key={line}>{line}</p>
      <small>{say.lines.length > 1 ? 'Toca a Brote para otro consejo.' : ''}</small>
    </div>
    <div className="bamboo-week"><LiveBamboo days={g.week.days} bonus={g.week.bonus} complete={g.dayComplete} /><small>{g.week.good} de {g.week.goal} días sólidos</small></div>
  </section>
}
