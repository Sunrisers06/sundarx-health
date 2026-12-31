import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { DIR, git, linked, mirror } from './mirror.ts'
import { localStore } from './store.ts'
import { cronAt } from '../shared/remind.ts'

/* npm run online: connects this computer to your private data repository and fills it. Safe to run again. */
const code = /github\.com[/:](.+?)(?:\.git)?$/.exec(execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim())?.[1]
if (!code) throw new Error('This folder is not connected to a GitHub repository yet.')
const repo = `${code}-data`, url = `https://github.com/${repo}.git`
const seen = await fetch(`https://api.github.com/repos/${repo}`)
if (seen.status !== 404) throw new Error(seen.ok ? `${repo} is public. Make it private first.` : `GitHub answered ${seen.status}. Try again later.`)

if (!linked()) {
  fs.mkdirSync(DIR, { recursive: true })
  await git('init', '-q', '-b', 'main'); await git('remote', 'add', 'origin', url)
}
const mine = (k: string) => { try { return execFileSync('git', ['config', k], { encoding: 'utf8' }).trim() } catch { return '' } }
for (const [k, v] of [['user.name', mine('user.name') || 'SundarX Health'], ['user.email', mine('user.email') || 'sundarx-health@users.noreply.github.com'], ['core.autocrlf', 'false']]) await git('config', k, v)
try { await git('fetch', '-q', 'origin') } catch { throw new Error(`Could not open ${repo}. Create it on GitHub as a private repository first.`) }
if (await git('ls-remote', '--heads', 'origin', 'main')) await git('reset', '-q', '--hard', 'origin/main')

const put = (f: string, text: string) => { const to = path.join(DIR, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, text) }
const at = path.join(DIR, 'data/zone.json')
if (!fs.existsSync(at)) put('data/zone.json', JSON.stringify(Intl.DateTimeFormat().resolvedOptions().timeZone))
const zone = JSON.parse(fs.readFileSync(at, 'utf8')) as string
put('.github/workflows/update.yml', fs.readFileSync('online/.github/workflows/update.yml', 'utf8').replaceAll('\r\n', '\n').replace('CODE_REPO', code).replace('DAILY', cronAt(zone, '07:00')))
put('.gitattributes', '* -text\n')
put('README.md', `# My running and health data\n\nKeep this repository private. The app in \`${code}\` reads and fills it.\n`)
await git('add', '-A')
if (await git('status', '--porcelain')) { await git('commit', '-qm', 'Set up'); await git('push', '-q', '-u', 'origin', 'main') }
await mirror(await localStore())
console.log(`Your data is on this computer and in ${repo}. GitHub reads Garmin once a day at 7:00, ${zone} time.`)
