import { useId, useState, useEffect, type CSSProperties } from 'react'
import { pedirMovimiento, useGiro } from './Brote'

export type TalloImagen = 'flex' | 'ok' | 'silbato' | 'festeja' | 'descansa' | 'estira'
type Pieza = { x: number; y: number; w: number; h: number; o: [number, number] }
type Ojo = { cx: number; cy: number; rx: number; ry: number; a: string; b: string }
type Capa = { brote: Pieza; izq?: Pieza; der?: Pieza; ojos: Ojo[] }
const CAPAS: Record<TalloImagen, Capa> = {
  flex: { brote: { x: 231, y: 37, w: 127, h: 65, o: [295, 96] }, izq: { x: 85, y: 170, w: 144, h: 188, o: [214, 292] }, der: { x: 365, y: 170, w: 150, h: 188, o: [386, 292] }, ojos: [{ cx: 296, cy: 173, rx: 19, ry: 9, a: '#acd349', b: '#b3d74d' }, { cx: 344.5, cy: 173, rx: 13.5, ry: 9, a: '#c7df6f', b: '#73a52e' }] },
  ok: { brote: { x: 215, y: 36, w: 128, h: 66, o: [278, 96] }, izq: { x: 183, y: 187, w: 45, h: 58, o: [204, 242] }, ojos: [{ cx: 284, cy: 172.5, rx: 19, ry: 9.5, a: '#b4d752', b: '#b5d951' }, { cx: 333.5, cy: 173, rx: 13.5, ry: 9, a: '#c4db6d', b: '#79a927' }] },
  silbato: { brote: { x: 195, y: 42, w: 123, h: 62, o: [255, 98] }, der: { x: 343, y: 234, w: 116, h: 94, o: [342, 290] }, ojos: [{ cx: 257, cy: 182, rx: 19, ry: 9, a: '#afd850', b: '#b8d952' }, { cx: 304.5, cy: 182, rx: 14.5, ry: 9, a: '#c8e368', b: '#84b72a' }] },
  festeja: { brote: { x: 227, y: 29, w: 126, h: 59, o: [285, 82] }, izq: { x: 109, y: 57, w: 82, h: 96, o: [156, 150] }, der: { x: 406, y: 45, w: 85, h: 98, o: [446, 140] }, ojos: [] },
  descansa: { brote: { x: 259, y: 80, w: 125, h: 62, o: [322, 137] }, ojos: [{ cx: 299.5, cy: 218, rx: 19.5, ry: 11, a: '#b0d74f', b: '#9ec345' }, { cx: 350.5, cy: 230.5, rx: 14.5, ry: 8.5, a: '#c4e062', b: '#618f2a' }] },
  estira: { brote: { x: 160, y: 12, w: 137, h: 70, o: [222, 76] }, ojos: [{ cx: 248, cy: 157.5, rx: 19, ry: 10.5, a: '#93b949', b: '#b4d94e' }, { cx: 297.5, cy: 151, rx: 13.5, ry: 10, a: '#b3ca62', b: '#82b233' }] },
}
const NOMBRE: Record<TalloImagen, string> = { flex: 'presumiendo el bíceps', ok: 'con el pulgar arriba', silbato: 'dando indicaciones con su silbato', festeja: 'festejando', descansa: 'descansando con su toalla', estira: 'estirando' }
const origen = (o: [number, number]) => ({ transformOrigin: `${o[0]}px ${o[1]}px` })
type Clave = 'brote' | 'izq' | 'der'
const CLASE: Record<Clave, string> = { brote: 'bv-brote', izq: 'bv-agita-i', der: 'bv-agita-d' }

/** Tallo, el entrenador, en 3D y en capas como Brote: el brote de la cabeza se mece, los brazos se mueven según la pose, parpadea, respira, se inclina con el teléfono y brinca al tocarlo. */
export function TalloArt({ pose, size = 120, salta = true }: { pose: TalloImagen; size?: number; salta?: boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '')
  const [brinco, setBrinco] = useState(0)
  useGiro()
  useEffect(() => { if (!brinco) return; const t = window.setTimeout(() => setBrinco(0), 700); return () => window.clearTimeout(t) }, [brinco])
  const capa = CAPAS[pose]
  const pieza = (k: Clave) => { const pz = capa[k]; if (!pz) return null; const g = <g key={k} className={CLASE[k]} style={origen(pz.o)}><image href={`img/tallo/capas/${pose}-${k}.webp`} x={pz.x} y={pz.y} width={pz.w} height={pz.h} /></g>; return g }
  return <span className={`brote-v tallo-v pose-${pose}${brinco ? ' bv-salta' : ''}`} style={{ '--b-size': `${Math.round(size)}px` } as CSSProperties} role="img" aria-label={`Tallo, tu entrenador, ${NOMBRE[pose]}`} onClick={() => { if (salta) setBrinco(n => n + 1); pedirMovimiento() }}>
    <svg key={pose} viewBox="0 0 600 600" aria-hidden="true">
      <defs>{capa.ojos.length > 0 && <filter id={`f${id}`} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.4" /></filter>}{capa.ojos.map((o, i) => <linearGradient key={i} id={`p${i}${id}`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor={o.a} /><stop offset="1" stopColor={o.b} /></linearGradient>)}</defs>
      <ellipse className="bv-sombra" cx="300" cy="590" rx="150" ry="12" fill="#000" opacity=".26" />
      <g className="bv-todo">
        <g className="bv-respira">
          {pieza('izq')}{pieza('der')}{pieza('brote')}
          <image href={`img/tallo/capas/${pose}.webp`} width="600" height="600" />
          {capa.ojos.map((o, i) => <g key={i} className="bv-parpado" style={origen([o.cx, o.cy - o.ry])}>
            <ellipse cx={o.cx} cy={o.cy + 1} rx={o.rx + 3} ry={o.ry + 3} fill={`url(#p${i}${id})`} filter={`url(#f${id})`} />
            <path d={`M${o.cx - o.rx * .9} ${o.cy}Q${o.cx} ${o.cy + o.ry * .5} ${o.cx + o.rx * .9} ${o.cy}`} stroke="#1c2a12" strokeWidth="4" strokeLinecap="round" fill="none" />
          </g>)}
        </g>
      </g>
    </svg>
  </span>
}
