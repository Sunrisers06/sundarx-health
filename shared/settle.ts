import type { AppState, Bank, Settings } from './types.ts'
import { addDays, iso, monthOf, range, weekStart } from './dates.ts'
import { monthGoal, monthTargets } from './plan.ts'
import { gameStart, monthPoints, points, streakWeek, type Ctx } from './game.ts'

const KEYS: (keyof Settings)[] = ['age', 'adj', 'yearTarget', 'offDays', 'longDay', 'sleepGoal', 'gym', 'gymDays', 'year']

/**
 * A changed setting shapes only the days ahead. Before it applies, the plan for days behind you,
 * the points from finished weeks, and the goals of finished months are written down as they were.
 */
export function settle(c: Ctx, next: AppState): AppState {
  const s = c.state.settings, n = next.settings
  if (KEYS.every(k => JSON.stringify(s[k]) === JSON.stringify(n[k]))) return next
  const out = structuredClone(next), first = `${s.year}-01-01`, last = `${s.year}-12-31`
  if (c.today > s.started) {
    const frozen = { ...out.plan.frozen }
    for (const d of range(s.started, addDays(c.today, -1))) { const x = c.plan.byDate.get(d); if (x && !frozen[d]) frozen[d] = { kind: x.base.kind, km: x.base.km } }
    out.plan.frozen = frozen
  }

  const through = addDays(weekStart(c.today), -1)
  if (through >= s.started && through > (c.state.bank?.through ?? '')) {
    const old = c.state.bank, p = points({ ...c, today: through, state: { ...c.state, claims: [] } })
    const bank: Bank = { through, band: p.band, rest: p.rest, sleep: p.sleep, tasks: 0, weeks: { ...old?.weeks }, goals: { ...old?.goals } }
    // Tasks are counted without the unfinished month, which stays live.
    bank.tasks = p.tasks - (through >= first && iso(s.year, monthOf(through) + 1, 0) > through ? monthPoints({ ...c, today: through }, monthOf(through)) : 0)
    for (let w = gameStart(s.year); w <= through; w = addDays(w, 7)) bank.weeks[w] ??= streakWeek(c, w)
    for (let m = 0; m < 12; m++) if (iso(s.year, m + 1, 0) <= through) bank.goals[m] ??= monthGoal(c.plan, s, m, c.state.plan.rate)
    out.bank = bank
  }

  if (s.yearTarget !== n.yearTarget) {
    if (c.today <= first) delete out.plan.rate
    else {
      const old = monthTargets(s, c.state.plan.rate), day = (xs: number[], d: string) => xs[monthOf(d)] / Number(iso(s.year, monthOf(d) + 1, 0).slice(8))
      let behind = 0, share = 0
      for (const d of range(first, addDays(c.today, -1))) { const x = c.plan.byDate.get(d); behind += !x ? 0 : x.paused ? day(old, d) : x.base.km }
      // Distance spread in from missed runs was already counted once.
      for (const sp of c.state.plan.spreads) for (let i = 0; i < sp.weeks; i++) if (addDays(weekStart(sp.from), i * 7 + 6) < c.today) behind -= sp.km / sp.weeks
      const unit = monthTargets(s, 1)
      if (c.today <= last) for (const d of range(c.today, last)) share += day(unit, d)
      if (share > 0) out.plan.rate = Math.max(0, n.yearTarget - behind) / share
    }
  }
  return out
}
