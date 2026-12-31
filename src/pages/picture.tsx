import { useEffect, useMemo, useRef, useState, type DragEvent, type PointerEvent } from 'react'
import { ArrowCounterClockwise, Barbell, BatteryMedium, Bed, Camera, Copy, DownloadSimple, Footprints, Heartbeat, ImageSquare, Lightning, PersonSimpleBike, PersonSimpleRun, PersonSimpleWalk, Pulse, ShareNetwork, SoccerBall, TextAa, Trash, WaveSine } from '@phosphor-icons/react'
import type { Activity, Day } from '../../shared/types.ts'
import { MONTHS_LONG, monthOf } from '../../shared/dates.ts'
import { useApp } from '../store.tsx'
import { Btn, Card, cx, IconBtn, Switch, Tabs } from '../ui.tsx'
import { km } from '../format.ts'
import { useTracks } from '../tracks.ts'
import { BACK_GROUPS, canBack, paintBack, type Back, type Own } from '../backdrops.ts'
import { EFFECTS, paintFx, type Fx } from '../effects.ts'
import { backOf, BLENDS, byWeight, canFade, caption, drawPicture, FILTERS, FORMATS, frameOf, hit, keep, kept, lead, nameOf, OWN_TAG, ownOf, PAINTS, readLook, readPhoto, SIZE, spotOf, STATS, statOf, STYLE_GROUPS, stylesFor, TAGS, TILES, tileOf, titleOf, type Box, type Format, type Icons, type Look, type Scene, type Spot, type Style, type Tag } from '../picture.ts'

export const SPORT_ICON = { run: PersonSimpleRun, ride: PersonSimpleBike, walk: PersonSimpleWalk, gym: Barbell, football: SoccerBall, other: Lightning }
const GLYPHS = { ...SPORT_ICON, steps: Footprints, sleep: Bed, battery: BatteryMedium, rhr: Heartbeat, hrv: Pulse, stress: WaveSine }
export const longDate = (d: string) => `${Number(d.slice(8))} ${MONTHS_LONG[monthOf(d)]} ${d.slice(0, 4)}`
const OBJ = 99, HOME = { artAt: { x: 0, y: 0 }, artSize: 1, artSee: 1 }
const LAST = 'maf-year-picture-look'
/** A new day starts with the look you used last, without that day's own words and positions. */
const lastLook = (): Look => { try { return readLook({ ...JSON.parse(localStorage.getItem(LAST) ?? '{}'), title: '', zoom: 1, pan: { x: 0, y: 0 }, spots: {}, artAt: { x: 0, y: 0 } }) } catch { return readLook(null) } }

function Thumb({ s, style }: { s: Scene; style: Style }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => { const t = setTimeout(() => drawPicture(ref.current!, { ...s, look: { ...s.look, format: 'post' } }, style, 0.2), 120); return () => clearTimeout(t) })
  return <canvas ref={ref} aria-hidden="true" />
}

function BackThumb({ back, own }: { back: Back; own: Own }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => { const g = ref.current!.getContext('2d')!; g.setTransform(0.2, 0, 0, 0.2, 0, 0); g.clearRect(0, 0, 1080, 700); paintBack(g, 1080, 700, back, own) }, [back, own])
  return <canvas ref={ref} width="216" height="140" aria-hidden="true" />
}
function FxThumb({ fx, s }: { fx: Fx; s: Scene }) {
  const ref = useRef<HTMLCanvasElement>(null), { photo, look } = s, back = backOf(s), pan = `${look.zoom} ${look.pan.x} ${look.pan.y}`
  useEffect(() => { const g = ref.current!.getContext('2d')!; g.setTransform(0.2, 0, 0, 0.2, 0, 0); g.clearRect(0, 0, 1080, 700); if (photo) { const b = frameOf(photo, { ...look, format: 'post' }); g.drawImage(photo, b.x, b.y - 190, b.w, b.h) } else paintBack(g, 1080, 700, back === 'clear' ? 'dawn' : back, ownOf(s)); paintFx(g, 1080, 700, fx, 0.8) }, [fx, photo, back, pan, look.colors]) // eslint-disable-line
  return <canvas ref={ref} width="216" height="140" aria-hidden="true" />
}
function Slide({ label, value, min, max = 1, onChange }: { label: string; value: number; min: number; max?: number; onChange: (v: number) => void }) {
  return <label className="zoom"><b>{label}</b><input type="range" min={min} max={max} step="0.02" value={value} onChange={e => onChange(Number(e.target.value))} /><span>{Math.round(value * 100)}%</span></label>
}
/** A picture of one day to share: a photo or a drawn background, a style, and the numbers you choose. */
export function DayPicture({ d, day, activities }: { d: string; day?: Day; activities: Activity[] }) {
  const { ceil, say } = useApp()
  const all = useMemo(() => [...activities].sort(byWeight).slice(0, 4), [activities]), tracks = useTracks(all)
  const [look, setLook] = useState<Look>(lastLook), [off, setOff] = useState<number[]>([]), [photo, setPhoto] = useState<ImageBitmap | null>(null), [blob, setBlob] = useState<Blob | null>(null), [ready, setReady] = useState(false)
  const [tab, setTab] = useState<'style' | 'back' | 'fx' | 'words'>('style'), [icons, setIcons] = useState<Icons | null>(null), [fonts, setFonts] = useState(false), [busy, setBusy] = useState(false), [over, setOver] = useState(false)
  const cv = useRef<HTMLCanvasElement>(null), glyphs = useRef<HTMLSpanElement>(null), file = useRef<HTMLInputElement>(null), cam = useRef<HTMLInputElement>(null), drag = useRef<{ i: number; from: Spot; base: Spot } | null>(null), touched = useRef(false), box = useRef<Box | null>(null)
  const acts = all.filter(a => !off.includes(a.id)), ids = acts.map(a => a.id), scene = { acts, tracks, day, photo, look, icons: icons ?? {}, date: longDate(d), ceil }
  const main0 = lead(acts), can = stylesFor(scene), style = can.includes(look.style) ? look.style : can[0], [W, H] = SIZE[look.format], back = backOf(scene), trackKey = main0 && tracks.get(main0.id), own = useMemo(() => ownOf({ acts, tracks, look }), [main0?.id, trackKey, look.colors]), clear = !photo && look.back === 'clear'
  const edit = (p: Partial<Look> | ((l: Look) => Look)) => { touched.current = true; setLook(l => (typeof p === 'function' ? p(l) : { ...l, ...p })) }

  useEffect(() => { setIcons(Object.fromEntries([...glyphs.current!.querySelectorAll('svg')].map(s => [s.dataset.k, [...s.querySelectorAll('path')].map(p => p.getAttribute('d')!)]))); void Promise.all(['500 20px', '800 20px', 'italic 800 20px'].map(f => document.fonts.load(`${f} "Urbanist Variable"`))).finally(() => setFonts(true)) }, [])
  useEffect(() => {
    let live = true
    kept(d).catch(() => undefined).then(async k => {
      const p = k?.photo ? await createImageBitmap(k.photo).catch(() => null) : null
      if (!live) return
      if (k) { setLook(readLook(k.look)); setOff(k.off ?? []) }
      setBlob(k?.photo ?? null); setPhoto(p); setReady(true)
    })
    return () => { live = false }
  }, [d])
  useEffect(() => { if (!ready || !touched.current) return; const t = setTimeout(() => { keep(d, { photo: blob, look, off }).catch(() => {}); try { localStorage.setItem(LAST, JSON.stringify(look)) } catch { /* private window */ } }, 300); return () => clearTimeout(t) }, [look, off, blob, ready, d])
  useEffect(() => { if (icons && fonts && ready && style) box.current = drawPicture(cv.current!, scene, style) })

  const point = (e: { clientX: number; clientY: number }): Spot => { const r = cv.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H } }
  /** A card number, OBJ for the movable style, or -1. */
  const under = (e: { clientX: number; clientY: number }) => { const p = point(e), b = box.current; return style === 'cards' ? hit(look, ids, p) : b && p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h ? OBJ : -1 }
  const grab = useRef<(e: { clientX: number; clientY: number }) => boolean>(() => false); grab.current = e => !!photo || under(e) >= 0
  // A touch on a card or photo moves it; anywhere else it still scrolls the page.
  useEffect(() => { const c = cv.current; if (!c) return; const f = (e: TouchEvent) => { if (e.touches.length === 1 && grab.current(e.touches[0])) e.preventDefault() }; c.addEventListener('touchstart', f, { passive: false }); return () => c.removeEventListener('touchstart', f) }, [!style]) // eslint-disable-line
  const down = (e: PointerEvent<HTMLCanvasElement>) => { const p = point(e), i = under(e); if (i < 0 && !photo) return; drag.current = { i, from: p, base: i === OBJ ? look.artAt : i < 0 ? look.pan : spotOf(look, ids[i], i) }; e.currentTarget.setPointerCapture(e.pointerId) }
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const g = drag.current, p = point(e)
    if (!g) { e.currentTarget.style.cursor = under(e) >= 0 ? 'grab' : photo ? 'move' : ''; return }
    const to = { x: g.base.x + p.x - g.from.x, y: g.base.y + p.y - g.from.y }
    edit(l => (g.i === OBJ ? { ...l, artAt: { x: Math.min(W, Math.max(-W, to.x)), y: Math.min(H, Math.max(-H, to.y)) } } : g.i < 0 ? { ...l, pan: to } : { ...l, spots: { ...l.spots, [ids[g.i]]: { x: Math.min(W, Math.max(0, to.x)), y: Math.min(H, Math.max(0, to.y)) } } }))
  }
  const choose = async (f?: File | null) => {
    if (!f) return
    setBusy(true)
    try { const b = await readPhoto(f); setPhoto(await createImageBitmap(b)); setBlob(b); edit({ zoom: 1, pan: { x: 0, y: 0 } }) }
    catch { say('This photo could not be opened. Try again, or save it as JPG or PNG first.') }
    setBusy(false)
  }
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); void choose(e.dataTransfer.files[0]) }

  const out = (type: 'image/png' | 'image/jpeg') => new Promise<Blob>((ok, no) => cv.current!.toBlob(b => (b ? ok(b) : no(new Error('no image'))), type, 0.93))
  const canShare = useMemo(() => { try { return !!navigator.canShare?.({ files: [new File(['x'], 'a.png', { type: 'image/png' })] }) } catch { return false } }, [])
  const words = () => caption(scene, look, style)
  const share = async () => { try { await navigator.share({ files: [new File([await out(clear ? 'image/png' : 'image/jpeg')], `my-day-${d}.${clear ? 'png' : 'jpg'}`, { type: clear ? 'image/png' : 'image/jpeg' })] }) } catch (e) { if ((e as Error).name !== 'AbortError') say('Sharing did not open. Save the picture instead.') } }
  const copy = async () => { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': out('image/png') })]); say('Picture copied') } catch { say('Copying is blocked here. Save the picture instead.') } }
  const copyWords = async () => { try { await navigator.clipboard.writeText(words()); say('Caption copied') } catch { say('Copying is blocked here.') } }
  const save = async (ext: 'png' | 'jpg') => { const u = URL.createObjectURL(await out(ext === 'png' ? 'image/png' : 'image/jpeg')), a = document.createElement('a'); a.href = u; a.download = `my-day-${d}.${ext}`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); say(`${ext.toUpperCase()} saved to your downloads`) }
  const flip = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter(v => v !== x) : [...xs, x])
  const main = lead(acts), touch = matchMedia('(pointer: coarse)').matches, statKeys = STATS.filter(([k]) => acts.some(a => statOf(a, k, ceil))), tileKeys = TILES.filter(([k]) => tileOf(day, k))

  return <Card title="Share your day" className="piccard">
    <span ref={glyphs} hidden>{Object.entries(GLYPHS).map(([k, I]) => <I key={k} data-k={k} weight="fill" />)}</span>
    {!style ? <div className="empty small"><p>Nothing was recorded on this day, so there is nothing to put in a picture.</p></div> : <div className="pic">
      <div className={cx('pic-view', clear && 'clear', over && 'over')} onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={drop}>
        <canvas ref={cv} style={{ aspectRatio: `${W} / ${H}`, width: `min(100%, ${Math.round((640 * W) / H)}px)` }} role="img" aria-label={words()} onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }} /></div>
      <div className="pic-side">
        <Tabs label="Picture options" value={tab} onChange={setTab} options={[['style', 'Style'], ['back', 'Background'], ['fx', 'Effects'], ['words', 'Details']]} />
        {tab === 'style' && <>
          <Tabs label="Size" value={look.format} onChange={(format: Format) => edit({ format, spots: {}, pan: { x: 0, y: 0 }, artAt: { x: 0, y: 0 } })} options={FORMATS} />
          {style === 'cards' && <div className="field col"><b>Card look</b><Tabs label="Card look" value={look.paint} onChange={paint => edit({ paint })} options={PAINTS} /></div>}
          {canFade(style) && <div className="field col adjust"><b>Adjust the style</b>
            {style !== 'cutout' && <Slide label="Size" min={0.4} max={1.6} value={look.artSize} onChange={artSize => edit({ artSize })} />}
            <Slide label="Strength" min={0.2} value={look.artSee} onChange={artSee => edit({ artSee })} />
            <div className="row">{style !== 'cutout' && <p className="small muted">{style === 'cards' ? 'Drag a card to move it.' : 'Drag it on the picture to move it.'}</p>}{(look.artSize !== 1 || look.artSee !== 1 || !!look.artAt.x || !!look.artAt.y || Object.keys(look.spots).length > 0) && <Btn onClick={() => edit({ ...HOME, spots: {} })}><ArrowCounterClockwise weight="bold" />Put back</Btn>}</div></div>}
          {STYLE_GROUPS.map(([title, xs]) => { const ok = xs.filter(([k]) => can.includes(k)); return ok.length > 0 && <div key={title} className="field col"><b>{title}</b><div className="thumbs" role="group" aria-label={title}>{ok.map(([k, name]) => <button type="button" key={k} aria-pressed={k === style} onClick={() => edit({ style: k, ...(k === style ? {} : HOME) })}>{icons && fonts ? <Thumb s={{ ...scene, look: { ...look, ...HOME } }} style={k} /> : <i />}{name}</button>)}</div></div> })}</>}
        {tab === 'back' && <>
          <div className="row"><Btn onClick={() => file.current!.click()} disabled={busy}><ImageSquare />{busy ? 'Opening' : photo ? 'Change photo' : 'Add your photo'}</Btn>{touch && <Btn onClick={() => cam.current!.click()} disabled={busy}><Camera />Take a photo</Btn>}{photo && <IconBtn label="Remove photo" onClick={() => { touched.current = true; setPhoto(null); setBlob(null) }}><Trash /></IconBtn>}</div>
          {photo && <><Slide label="Zoom" min={1} max={3} value={look.zoom} onChange={zoom => edit({ zoom })} />
            <div className="chips" role="group" aria-label="Photo colours">{FILTERS.map(([k, name]) => <button type="button" key={k} aria-pressed={k === look.filter} onClick={() => edit({ filter: k })}>{name}</button>)}</div>
            <div className="field col adjust"><b>Mix your photo with a background</b><Slide label="Background" min={0} value={look.mix} onChange={mix => edit({ mix, ...(back === 'clear' ? { back: 'aurora' as Back } : {}) })} />
              {look.mix > 0 ? <div className="chips" role="group" aria-label="How they mix">{BLENDS.map(([k, name]) => <button type="button" key={k} aria-pressed={k === look.blend} onClick={() => edit({ blend: k })}>{name}</button>)}</div> : <p className="small muted">Move the slider or pick a background below.</p>}</div></>}
          {BACK_GROUPS.map(([title, xs]) => { const ok = xs.filter(([k]) => canBack(k, own) && !(photo && k === 'clear')); return ok.length > 0 && <div key={title} className="field col"><b>{title}</b><div className="backs" role="group" aria-label={title}>{ok.map(([k, name]) => <button type="button" key={k} aria-pressed={k === back && (!photo || look.mix > 0)} onClick={() => edit({ back: k, ...(photo && !look.mix ? { mix: 0.5 } : {}) })}>{k === 'clear' ? <i className="clear" /> : <BackThumb back={k} own={own} />}{name}</button>)}</div></div> })}
            {back === 'own' && <div className="swatches">{(['First colour', 'Second colour'] as const).map((name, i) => <label key={name}><input type="color" value={look.colors[i]} onChange={e => { const v = e.target.value; edit(l => ({ ...l, colors: i ? [l.colors[0], v] : [v, l.colors[1]] })) }} />{name}</label>)}</div>}
          <p className="small muted">{photo ? 'Drag the photo to move it. ' : clear ? 'Save as PNG and lay it over any photo or story. ' : 'You can also drop a photo on the picture. '}Your photo stays in this browser until you share it.</p></>}
        {tab === 'fx' && <>
          <div className="backs" role="group" aria-label="Effects">{EFFECTS.map(([k, name]) => <button type="button" key={k} aria-pressed={k === look.fx} onClick={() => edit({ fx: k })}><FxThumb fx={k} s={scene} />{name}</button>)}</div>
          {look.fx !== 'none' && <Slide label="Amount" min={0.1} value={look.fxMix} onChange={fxMix => edit({ fxMix })} />}</>}
        {tab === 'words' && <>
          <label className="field col"><b>Title</b><input className="input" maxLength={40} placeholder={style === 'day' ? 'My day' : main ? nameOf(main) : ''} value={look.title} onChange={e => edit({ title: e.target.value })} /></label>
          {all.length > 1 && <div className="field col"><b>Activities</b><div className="chips">{all.map(a => <button type="button" key={a.id} aria-pressed={!off.includes(a.id)} disabled={acts.length === 1 && !off.includes(a.id)} onClick={() => { touched.current = true; setOff(flip(off, a.id)) }}>{titleOf(a)}{a.km >= 0.1 && ` ${km(a.km)} km`}</button>)}</div></div>}
          <div className="field col"><b>Numbers</b><div className="chips">{style === 'day' ? tileKeys.map(([k, name]) => <button type="button" key={k} aria-pressed={look.tiles.includes(k)} onClick={() => edit({ tiles: TILES.map(t => t[0]).filter(t => flip(look.tiles, k).includes(t)) })}>{name}</button>) : statKeys.map(([k, name]) => <button type="button" key={k} aria-pressed={look.stats.includes(k)} onClick={() => edit({ stats: flip(look.stats, k) })}>{name}</button>)}</div></div>
          <div className="field col"><b>Tag</b><Tabs label="Tag" value={look.tag} onChange={tag => edit({ tag })} options={TAGS.map(([k, name]): [Tag, string] => [k, k === 'own' ? look.tagText.trim() || name : name])} />{look.tag === 'own' && <input className="input" aria-label="Your tag" maxLength={20} placeholder={OWN_TAG} value={look.tagText} onChange={e => edit({ tagText: e.target.value })} />}</div>
          <div className="switches">{!['clean', 'poster', 'cutout', 'day', 'route', 'heart', 'ring', 'splits', 'watch', 'bib', 'cover', 'receipt', 'comic', 'board', 'dogtag'].includes(style) && <label><Switch label="Route shape" on={look.route} onChange={route => edit({ route })} />Route shape</label>}<label><Switch label="Date" on={look.date} onChange={date => edit({ date })} />Date</label></div></>}
        <div className="row pic-go">{canShare && <Btn kind="main" onClick={share}><ShareNetwork />Share</Btn>}<Btn onClick={copy}><Copy />Copy picture</Btn><Btn onClick={copyWords}><TextAa />Copy caption</Btn><Btn onClick={() => save('png')}><DownloadSimple />PNG</Btn><Btn onClick={() => save('jpg')} disabled={clear} data-tip={clear ? 'JPG cannot be see-through' : undefined}><DownloadSimple />JPG</Btn></div>
        <input ref={file} type="file" accept="image/*,.heic,.heif" hidden aria-label="Photo" onChange={e => { void choose(e.target.files?.[0]); e.target.value = '' }} /><input ref={cam} type="file" accept="image/*" capture="environment" hidden aria-label="Camera" onChange={e => { void choose(e.target.files?.[0]); e.target.value = '' }} />
      </div></div>}
  </Card>
}
