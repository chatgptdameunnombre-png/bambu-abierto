import { useEffect, useRef, useState } from 'react'
import { BroteArt } from './Brote'
import type { Mood } from './lib/brote'

type Gesto = 'llega' | 'quieto' | 'saluda' | 'salta' | 'baila'
const DURA: Record<Gesto, number> = { llega: 950, quieto: 1500, saluda: 1800, salta: 1500, baila: 2000 }
const TURNO: Gesto[] = ['saluda', 'quieto', 'salta', 'quieto', 'baila', 'quieto']

export function BroteVivo({ mood, size, xp }: { mood: Mood; size: number; xp: number }) {
  const [gesto, setGesto] = useState<Gesto>('llega')
  const turno = useRef(0), antes = useRef(xp)
  useEffect(() => { for (const n of ['orgulloso', 'orgulloso-brote', 'orgulloso-izq', 'orgulloso-der']) new Image().src = `img/brote/${n}.webp` }, [])
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const t = window.setTimeout(() => setGesto(TURNO[turno.current++ % TURNO.length]), DURA[gesto])
    return () => window.clearTimeout(t)
  }, [gesto])
  useEffect(() => {
    if (xp > antes.current) { turno.current = 3; setGesto('salta') }
    antes.current = xp
  }, [xp])
  return <span className={`d-vivo g-${gesto}`}><BroteArt mood={gesto === 'salta' && mood !== 'susto' ? 'orgulloso' : mood} size={size} /></span>
}
