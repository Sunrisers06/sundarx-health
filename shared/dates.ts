// All dates are local calendar days as "YYYY-MM-DD"; maths runs in UTC so daylight saving never shifts a day.
const DAY = 86400000
const ms = (d: string) => Date.parse(d + 'T00:00:00Z')
const memo = new Map<string, string>() // the planner asks for the same few hundred days many times
export function addDays(d: string, n: number) {
  const k = d + n
  let v = memo.get(k)
  if (!v) memo.set(k, (v = new Date(ms(d) + n * DAY).toISOString().slice(0, 10)))
  return v
}
export const diffDays = (a: string, b: string) => Math.round((ms(b) - ms(a)) / DAY)
export const weekday = (d: string) => new Date(ms(d)).getUTCDay()
export const weekStart = (d: string) => addDays(d, -((weekday(d) + 6) % 7))
export const monthOf = (d: string) => Number(d.slice(5, 7)) - 1
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
export const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10)
export const localToday = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
export function range(from: string, to: string) {
  const out: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
  return out
}
export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const short = (d: string) => `${Number(d.slice(8))} ${MONTHS[monthOf(d)]}`
