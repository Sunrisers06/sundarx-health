import type { AppState } from './types.ts'
export const MONTH_KM = [85, 90, 95, 100, 105, 105, 100, 105, 105, 110, 105, 95]
export const defaultState = (): AppState => ({
  rev: 0,
  settings: {
    name: '', age: 37, adj: 0, started: '2026-12-30', year: 2027, yearTarget: 1200, monthKm: MONTH_KM,
    offDays: [1], longDay: 0, sleepGoal: 7, route: 'himalaya',
    gym: false, gymDays: [2, 4], keyExpires: '', theme: 'light',
  },
  plan: { overrides: {}, pauses: [], spreads: [], settled: 0 },
  gym: [],
  treats: [
    { id: 't1', name: 'Favourite meal out', cost: 500, icon: 'meal' },
    { id: 't2', name: 'Sports massage', cost: 1500, icon: 'massage' },
    { id: 't3', name: 'New running shoes', cost: 4000, icon: 'shoe' },
  ],
  claims: [],
})
