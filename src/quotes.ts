import { diffDays } from '../shared/dates.ts'

/** Short lines by athletes on hard work and consistency. Each was read in the named interview or report before it went in. */
export interface Quote { text: string; who: string; what: string; from: string }
export const QUOTES: Quote[] = [
  { text: 'Consistency is the key. If you miss today, you wake up tomorrow.', who: 'Eliud Kipchoge', what: 'Marathon', from: 'Men’s Health' },
  { text: 'Hard work never fails.', who: 'Milkha Singh', what: '400 metres', from: 'Sportskeeda interview' },
  { text: 'Keep showing up.', who: 'Des Linden', what: 'Marathon', from: 'Canadian Running, 2018' },
  { text: 'Set a goal, train hard and make your goal a result.', who: 'Dennis Kimetto', what: 'Marathon', from: 'London Marathon training tips' },
  { text: 'Talent is not enough anymore.', who: 'Cristiano Ronaldo', what: 'Football', from: 'ITV, 2019' },
  { text: 'I don’t have any big training secrets. Just consistency.', who: 'Meb Keflezighi', what: 'Marathon', from: 'Outside' },
  { text: 'Work hard! This is what my father always told me.', who: 'Haile Gebrselassie', what: '10,000 metres', from: 'London Marathon training tips' },
  { text: 'Only the disciplined ones are free in life.', who: 'Eliud Kipchoge', what: 'Marathon', from: 'Oxford Union speech' },
  { text: 'I think I am somebody who worked hard, I think that’s the legacy.', who: 'Sunil Chhetri', what: 'Football', from: 'Indian Super League, 2020' },
  { text: 'To run well and be a good sportsperson, you have to work hard.', who: 'Tirunesh Dibaba', what: '10,000 metres', from: 'London Marathon training tips' },
  { text: 'Trust yourself and even when you’re down, keep on trying.', who: 'Wilson Kipsang', what: 'Marathon', from: 'London Marathon training tips' },
  { text: 'There are no shortcuts in life, do the work wholeheartedly.', who: 'Eliud Kipchoge', what: 'Marathon', from: 'Coros' },
]
/** One for every day, in order. `more` steps on when you ask for another. */
export const quoteFor = (d: string, more = 0) => QUOTES[(((diffDays('2026-01-01', d) + more) % QUOTES.length) + QUOTES.length) % QUOTES.length]
