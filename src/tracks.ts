import { useEffect, useState } from 'react'
import type { Activity, Stream } from '../shared/types.ts'
import { useApp } from './store.tsx'

const got = new Map<number, Stream | null>(), asked = new Map<number, Promise<void>>()
/** Route outline and heart-rate trace of these activities. Each file is asked for once; a failed one is tried again next time. */
export function useTracks(acts: Activity[]) {
  const { getTrack } = useApp(), [, tick] = useState(0), key = acts.map(a => a.id).join()
  useEffect(() => {
    let live = true
    for (const { id } of acts) {
      if (got.has(id)) continue
      if (!asked.has(id)) asked.set(id, getTrack(id).then(s => { got.set(id, s) }, () => { asked.delete(id) }))
      void asked.get(id)!.then(() => { if (live) tick(n => n + 1) })
    }
    return () => { live = false }
  }, [key, getTrack]) // eslint-disable-line
  return new Map(acts.filter(a => got.has(a.id)).map(a => [a.id, got.get(a.id)!]))
}
