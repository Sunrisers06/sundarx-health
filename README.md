# SundarX Health

A private running and health dashboard. It reads your Garmin data, plans a year of running under your MAF heart-rate ceiling, and gives weekly tasks, monthly quests, monthly challenges with badges, and rewards.

## Run it on your computer

Needs Node 22.13 or newer.

1. `npm install`
2. Copy `.env.example` to `.env` and put your Garmin key in `GARMIN_PERSONAL_API_KEY`. Keep `LOCAL_OPEN=1`.
3. `npm run dev`, then open http://localhost:3000

On Windows you can double-click `Start SundarX Health.cmd` instead: it starts the app and opens the browser. Keep its window open while you use the app.

Without a key the app shows sample data. Your data is stored in the `data` folder on your computer. To back it up, stop the app and copy the whole folder. Settings > Export saves a readable copy.

The app asks Garmin for new data each time you open or reload the page, and when you press the sync button. Your watch must sync with Garmin Connect first.

## What is inside

- **Today:** a checked quote from an athlete, today's session, health numbers and a picture to share. After a run it shows your run score and asks how it felt. The sliders button lets you hide and move the blocks.
- **MAF progress:** is your pace at the MAF heart rate getting faster, and what is missing. Goals in place and missed with twelve weeks at a glance, every fitness number of the watch against the weeks before and a year ago, the next four weeks worked out from what you really ran, pace over the years, time in and over the band with easy starts and drift, and every run judged.
- **One plan for runs, gym and rest:** in Plan > Adjust, pick a distance for the year. Full weeks grow by at most 10%, every fourth week is lighter, and the gym program runs along. The day after leg training and the day after the long run have no run.
- **Fixed run distances instead:** choose how far most runs, recovery runs and the long run are, for example 5, 3 and 7 to 8 km. The plan sets the days and the lighter weeks, and the year target follows.
- **Longer long runs, surprise runs, busy days:** in Plan, let the long run grow to 10, 15 or 21 km and keep it weekly, every two weeks or monthly; let one easy run a week or a month become a small game; and tick the days you cannot run, so the week moves around them.
- **Your scores:** three circles on the Today page for the past four weeks: fitness, VO₂ max and sleep.
- **Review:** one page a week with what you planned and did, one thing to fix, and a change to next week you can accept or refuse.
- **Tracking:** shoes and their distance, a weight goal, nights recorded, and pain you wrote down.
- **Add sleep:** write down sleep your watch missed, by day or by night, on Tracking, Health or the Today page. It counts wherever sleep time counts, but has no sleep score or stages. If the watch sends the same sleep later, the watch's time is used.
- **Plan:** Week, Month, Season and Adjust. Each run has steps with minutes, heart rate and pace. Add a race and the weeks around it get lighter. Adjust also saves the plan as a calendar file, with an alarm before each run if you want one.
- **Gym:** an upper body and a lower body workout each week. Two plans take turns, plan 1 one week and plan 2 the next. Exercises, sets and repetitions follow [PureGym's upper lower split](https://www.puregym.com/blog/upper-lower-split/), with fewer sets at the start and a toe raise added for the shins. A body map shows what each exercise and each day trains, what repairs and what rests. Every exercise, warm-up move and stretch has an animated figure that shows the working muscles, and you can stop the movement. **Start workout** goes through all of it step by step, from the warm-up to the cool-down, with rest times, sides and a log at the end. The rest day has easy stretches of its own. Four steps lead from two light sets to the full plan and then to heavier lifts, and every muscle group gets work each week. Log your sets, and the next workout asks for one more rep, or for 2.5 kg more once every set reaches the top number. Workouts show in Plan, on Today, in the reminders and in the calendar file, and get lighter in lighter weeks.
- **Activities:** a map of the whole year, then runs, football, walks, rides and gym. Only runs count towards running targets.
- **Statistics > Body, Sleep and Movement:** every daily number Garmin gives, for 30 days, 3 months, a year or all your years: resting heart rate, HRV, VO₂ max, fitness age, Body Battery, stress, breathing, blood oxygen, weight, sleep and its stages, bedtime, steps, floors, calories and intensity minutes. **Training** has Garmin’s training readiness, training load, race times and lactate threshold, which come only from Garmin’s export (see below). Table > Health has them all by day, week, month and year.
- **Statistics > Routes:** routes you run often, first runs against the latest ones.
- **Phone:** the main pages sit in a bar at the bottom. Once the app is online, "Add to Home Screen" gives it an icon.
- **Look:** light, dark, or the same as your device, in Settings.

The logo is `public/sundarx-health.svg` and the icon is `public/icon.svg`.

| Command | What it does |
|---|---|
| `npm run dev` | Start the app |
| `npm test` | Test the plan, rewards, reminders and storage rules |
| `npm run check` | Check types |
| `npm run online` | Connect this computer to the private data repository |
| `npm run backup` | Add training readiness, load, race times and lactate threshold from the newest Garmin export in `data/` |
| `npm run build`, then `npm start` | Build and run the production version |

## Where it runs

| Where | Who can open it | What it shows |
|---|---|---|
| Your computer, `LOCAL_OPEN=1` and a key | Only that computer | Your data, stored in `data` |
| Your computer, without a key | Only that computer | Made-up data |
| GitHub Pages | Anyone sees the login page, only your key opens it | Your data, from a private repository |

## Publish it on GitHub

Two repositories work together:

- **This one** has the code and shows the app on GitHub Pages. Before login there is only the login page.
- **A private one**, with the same name and `-data` behind it, has your data. A job there reads Garmin once a day at 7:00 your time, and each time you open the app or press the sync button.

Your computer keeps its own copy. It meets the private repository at every sync and after every change, so the plan, shoes and rewards are the same on the phone and on the computer.

### Set it up once

1. **Garmin's terms:** check on the page where you made the key that you may use it in an online service.
2. **This repository:** Settings > Pages > Source: **GitHub Actions**.
3. **Make the second repository** on GitHub: the same name with `-data` behind it, **Private**, without a README.
4. **On your computer:** `npm run online`. It puts the job and your data there, and sets the daily time. It refuses a public repository.
5. **In the second repository:** Settings > Secrets and variables > Actions > New repository secret, with the name `GARMIN_PERSONAL_API_KEY` and your Garmin key.
6. **Make your login key:** press "Make a key on GitHub" on the login page. Choose **Only select repositories** and only the `-data` one. Permissions: Contents and Actions, both **Read and write**. Copy the key.
7. **Log in** with it, once on each device. Let your password manager keep it.

### Good to know

- Anyone with your login key can read your data. If a phone gets lost, delete the key on GitHub: Settings > Developer settings > Fine-grained tokens.
- The key works for a year at most. Then make a new one.
- A sync online takes about a minute, because GitHub has to start the job.
- GitHub gives private repositories 2,000 free minutes a month. The daily job uses about 30 to 60, and each sync about one more.
- The daily job can start some minutes late, because GitHub runs it when it has room. Last night's sleep is in it only if your watch has synced with Garmin Connect by then. If your clocks change in summer or you move, run `npm run online` again to set the time.

## Reminders on your phone

Turn them on in Settings > Reminders, on each device that should get them. A morning message has today's run, an evening one asks you to wear your watch, and Sunday evening says your review is ready.

- **On your computer** they work while the app is running.
- **On your phone** they come from the GitHub job, which runs once a day at about 7:00: a morning reminder set between 5:00 and 7:00 arrives then, an evening one comes only while the app runs on your computer. On an iPhone, first use Share > Add to Home Screen and open the app from there.

The messages are encrypted on the way through Google, Apple, Mozilla or Microsoft, but they do show on your lock screen. The calendar file in Plan > Adjust can remind you too. Google Calendar may replace its alarm with your own default.

## When the Garmin key expires

Make a new key on Garmin's site, replace it in `.env` and in the secrets of the private repository, and restart the app. Set the new expiry date in Settings to get a reminder two weeks before.

## How the numbers work

- **Ceiling:** 180 minus age, with Maffetone's adjustment. The band is the 10 beats below it.
- **Under:** at most 10% of the run was above the ceiling.
- **MAF pace:** running pace inside the band, after a 6-minute warm-up. Walking is left out.
- **Recovery** is this app's own estimate from sleep, HRV and resting heart rate, not a Garmin score.
- **Challenges:** a new set each month, in the style of Garmin Connect. They are this app's own: joining one here does not join it in Garmin Connect, and Garmin's own badges are not read.
- **Day picture:** drawn in your browser: 23 styles (`src/picture.ts`, `src/art.ts`), 55 backgrounds (`src/backdrops.ts`, `src/scenery.ts`, `src/camo.ts`) and 11 effects (`src/effects.ts`), all made from shapes in code. A photo can be mixed with a background, and most styles can be moved, resized and made see-through. The title is the activity's name in Garmin unless you write one. The Garmin tag is plain text, not the official logo. Your own tag starts as `OWN_TAG` in `src/picture.ts`.
- **Activities** lists every sport from the watch, football included. Targets, MAF numbers and the running tabs of Statistics still count runs only.
- **Photos:** JPG, PNG, WebP and HEIC/HEIF, the format of Samsung and Apple phones. HEIC is opened in the browser with `heic-to` (LGPL-3.0), which is loaded only when it is needed. Your photo is kept only in the browser, never sent to the server. The app keeps the outline of a route, not its coordinates.
- **Statistics** are worked out in `shared/stats.ts` with published formulas, in the style of Runalyze. Training load is Banister's TRIMP, fitness and fatigue are its 42 and 7 day averages. Effective VO2max, marathon shape and race times are rough estimates. Runs slower than 10:00 per km are left out of VO2max.
- **Health numbers** in Statistics are Garmin's own values, averaged per day in `shared/body.ts`. A week needs 2 days with a reading, a month 5 and a year 20. Today is left out of what is only known at the end of the day, such as steps. Training readiness, training load, race predictions and lactate threshold are not given to a personal key. Ask Garmin for the export of all your data, put the zip into `data/` and run `npm run backup`; run it again with a newer zip to bring them up to date. Readiness is the score you wake up with, the others are the last of the day. Nothing else in the zip is read.
- **Older health days** back to your first activity are read once, after the run files, twelve weeks at a time. If Garmin asks for a break, the app goes on from there the next time you open it after twenty minutes. Fitness age is read for every 14th day, and for each day you sync from then on.
- **MAF progress** is worked out in `shared/mafview.ts`. A MAF run stays under the ceiling for 90% of the time and inside the band for 40%. Pace is measured in the band when there are 30 minutes of it, or else estimated from running at every heart rate. Tested on 15 months of one runner's history, using only running over the ceiling: the middle month was 1.5% slower than the measured pace, and half of the months lay between 2% faster and 7% slower. Heart-rate drift and the first 15 minutes come from recordings already stored, so nothing is asked from Garmin again.
- **Aerobic minutes** on that page count running from 23 beats under the ceiling up to it, 120 to 143 bpm for a ceiling of 143. The weekly tasks and challenges still count the band itself.
- **The fitness score** is this app's own: 40 points for VO₂ max against your best month, 40 for runs a week, aerobic minutes and time under the ceiling against their goals, 20 for sleep. A part without data is left out. See `shared/fitness.ts`.
- **Fixed run distances** repeat four weeks: three build, one is lighter. The day after the long run is a recovery run. A week is at most about 15% bigger than the one before, or 70% of the fullest of the past eight weeks, so after a quiet time it starts with more recovery runs.
- **A long-run goal** grows by at most 10% over the longest run of the 30 days before, with a shorter run in every lighter week, and keeps each distance for four weeks before the next. The week grows so that the long run stays near 60% of it or less. Missed runs make the next steps smaller. **Busy days** move runs to free days, the long run first; what does not fit is left out. See `shared/plan.ts` and `shared/surprise.ts`.
- **The next four weeks** start at 60% of your fullest four weeks of the past three months, or 10% above the past four weeks if that is more, grow by 10% a week and stay at or under the yearly plan, apart from rounding. No run is more than 10% longer than the longest of the 30 days before. The first week is 15% lighter when HRV, resting heart rate or sleep show strain. Races, tests and days you set yourself stay. Using it writes ordinary day changes, which can be taken back.
- **Fastest stretches** come from the full recording, with pauses counted. Power, ground contact and bounce appear only for watches that measure them.
- **First sync** reads every run file, about one a second. If Garmin asks for a break, the app goes on by itself after twenty minutes.
- **Run score:** 60 points for staying under the ceiling (full marks up to 10% above it), 25 for the planned distance and 15 for time in the band. Without a plan that day it uses heart rate only. Races get no score.
- **Same route:** runs are matched by the shape of the outline, the distance and the place name. Heartbeats per km = average heart rate times minutes, divided by distance. Fewer is better, but heat, hills and tired legs change it too.
- **Shoes:** you choose the distance to change them at. 600 km is only a starting value.
- **Weight goal:** at most half a kilo a week, and at most a tenth of your weight per goal.
- **Distance guard:** no planned run is more than 10% longer than your longest in the past 30 days. In the one plan, runs under 5 km may always grow by half a kilometre.
- **Exercise figures** are poses of one jointed figure in `src/moveposes.ts`; knees and elbows follow from the bones. A new exercise in `shared/gym.ts` needs its poses there, and `tests/moves.test.ts` checks that hands and feet reach their places.
- **One plan:** a week is at most 10% bigger than the last full one. After quiet weeks it starts at 75% of the fullest of the past four. What you miss is shared out over the weeks left, inside the same limits. See `shared/plan.ts` and `shared/gym.ts`.

This is training guidance, not medical advice.
