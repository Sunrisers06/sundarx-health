import type { ReactNode } from 'react'
import { MONTHS_LONG } from '../shared/dates.ts'
import { cx } from './ui.tsx'

/* Small pieces shared by the tabs of the Statistics page. */
export const monthName = (d: string) => `${MONTHS_LONG[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`
export const Key = ({ items }: { items: [string, string][] }) => <ul className="legend inline">{items.map(([hue, name]) => <li key={name}><u className={cx('k', hue)} />{name}</li>)}</ul>
export const None = ({ children }: { children: ReactNode }) => <div className="empty small"><p>{children}</p></div>
export const Tile = ({ name, value, unit, word, tip, hue }: { name: string; value: string; unit?: string; word?: string; tip: string; hue?: string }) =>
  <section className="card sttile" data-tip={tip} tabIndex={0}><span>{hue && <u className={cx('k', hue)} />}{name}</span><b>{value}{unit && <small>{unit}</small>}</b><i>{word ?? ''}</i></section>
