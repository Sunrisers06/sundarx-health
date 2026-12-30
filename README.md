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
- **Review:** one page a week with what you planned and did, one thing to fix, and a change to next week you can accept or refuse.
- **Tracking:** shoes and their distance, a weight goal, nights recorded, and pain you wrote down.
- **Plan:** Week, Month, Season and Adjust. Each run has steps with minutes, heart rate and pace. Add a race and the weeks around it get lighter. Adjust also saves the plan as a calendar file, with an alarm before each run if you want one.
- **Activities:** a map of the whole year, then runs, football, walks, rides and gym. Only runs count towards running targets.
- **Statistics > Routes:** routes you run often, first runs against the latest ones.
- **Phone:** the main pages sit in a bar at the bottom. Once the app is online, "Add to Home Screen" gives it an icon.
- **Look:** light, dark, or the same as your device, in Settings.

The logo is `public/sundarx-health.svg` and the icon is `public/icon.svg`.

| Command | What it does |
|---|---|
| `npm run dev` | Start the app |
| `npm test` | Test the plan, rewards, reminders and storage rules |
| `npm run check` | Check types |
| `npm run build`, then `npm start` | Build and run the production version |

## Where it runs

| Where | Who can open it | What it shows |
|---|---|---|
| Your computer, `LOCAL_OPEN=1` and a key | Only that computer | Your data, stored in `data` |
| Your computer, without a key | Only that computer | Made-up data |
| GitHub Pages | Anyone sees the login page, only your accounts get past it | Your data, from the private storage |

## Publish it on GitHub

GitHub Pages can only show files, and it cannot keep them private. So three parts work together:

- **GitHub Pages** shows the app. Before sign-in it shows only the login page.
- **A GitHub job** (`.github/workflows/update.yml`) reads Garmin about every 15 minutes with the key from your GitHub secrets.
- **Firebase** (free plan) signs you in with Google and keeps your data. Its rules let in only the accounts in your secrets. The job sets those rules itself, before it writes any data.

### Set it up once

1. **Garmin's terms:** check on the page where you made the key that you may use it in an online service.
2. **GitHub:** Settings > Pages > Source: **GitHub Actions**.
3. **Firebase:** on console.firebase.google.com create a project. Google Analytics is not needed.
   - Build > Authentication > Sign-in method: turn on **Google**, and nothing else.
   - Authentication > Settings > Authorized domains: add `YOUR-NAME.github.io`.
   - Build > Firestore Database: create one in **production mode**, with the name `(default)`.
   - Project settings > General: add a web app and copy its `apiKey`.
   - Project settings > Service accounts: **Generate new private key**. It downloads a file.
4. **GitHub:** Settings > Secrets and variables > Actions > New repository secret, for each of these:

| Secret | Value |
|---|---|
| `OWNER_EMAIL` | Your Google account |
| `OWNER_EMAIL_2` | Your second Google account, optional |
| `FIREBASE_API_KEY` | The `apiKey` of the web app |
| `FIREBASE_SERVICE_ACCOUNT` | Everything inside the downloaded file |
| `GARMIN_PERSONAL_API_KEY` | Your Garmin key |

5. **Delete the downloaded file.** It opens your whole Firebase project.
6. **GitHub > Actions:** run "Publish the page", then "Update from Garmin". The first update can take more than half an hour.
7. **Test it:** both accounts get in, and a third one does not.

### Good to know

- The sync button in the online app shows what the last job brought. It cannot call Garmin itself, because then the key would be in the page. GitHub sometimes starts the job late.
- GitHub turns off timed jobs after 60 days without changes in a public repository, and sends an email first. Turn it on again under Actions.
- The job's log is public. It never prints your data.
- The online copy has its own storage. Plan changes, shoes and rewards from your computer do not move over.

## Reminders on your phone

Turn them on in Settings > Reminders, on each device that should get them. A morning message has today's run, an evening one asks you to wear your watch, and Sunday evening says your review is ready.

- **On your computer** they work while the app is running.
- **On your phone** they come from the GitHub job, so up to half an hour late. On an iPhone, first use Share > Add to Home Screen and open the app from there.

The messages are encrypted on the way through Google, Apple, Mozilla or Microsoft, but they do show on your lock screen. The calendar file in Plan > Adjust can remind you too. Google Calendar may replace its alarm with your own default.

## When the Garmin key expires

Make a new key on Garmin's site, replace it in `.env` and in your GitHub secrets, and restart the app. Set the new expiry date in Settings to get a reminder two weeks before.

## How the numbers work

- **Ceiling:** 180 minus age, with Maffetone's adjustment. The band is the 10 beats below it.
- **Under:** at most 10% of the run was above the ceiling.
- **MAF pace:** running pace inside the band, after a 6-minute warm-up. Walking is left out.
- **Recovery** is this app's own estimate from sleep, HRV and resting heart rate, not a Garmin score.
- **Challenges:** a new set each month, in the style of Garmin Connect. They are this app's own: joining one here does not join it in Garmin Connect, and Garmin's own badges are not read.
- **Day picture:** drawn in your browser: 23 styles (`src/picture.ts`, `src/art.ts`), 55 backgrounds (`src/backdrops.ts`, `src/scenery.ts`, `src/camo.ts`) and 11 effects (`src/effects.ts`), all made from shapes in code. A photo can be mixed with a background, and most styles can be moved, resized and made see-through. The title is the activity's name in Garmin unless you write one. The Garmin tag is plain text, not the official logo. Your own tag starts as `OWN_TAG` in `src/picture.ts`.
- **Activities** lists every sport from the watch, football included. Targets, MAF numbers and Statistics still count runs only.
- **Photos:** Your photo is kept only there, never sent to the server. The app keeps the outline of a route, not its coordinates.
- **Statistics** are worked out in `shared/stats.ts` with published formulas, in the style of Runalyze. Training load is Banister's TRIMP, fitness and fatigue are its 42 and 7 day averages. Effective VO2max, marathon shape and race times are rough estimates. Runs slower than 10:00 per km are left out of VO2max.
- **Fastest stretches** come from the full recording, with pauses counted. Power, ground contact and bounce appear only for watches that measure them.
- **First sync** reads every run file, about one a second. If Garmin asks for a break, the app goes on by itself after twenty minutes.
- **Run score:** 60 points for staying under the ceiling (full marks up to 10% above it), 25 for the planned distance and 15 for time in the band. Without a plan that day it uses heart rate only. Races get no score.
- **Same route:** runs are matched by the shape of the outline, the distance and the place name. Heartbeats per km = average heart rate times minutes, divided by distance. Fewer is better, but heat, hills and tired legs change it too.
- **Shoes:** you choose the distance to change them at. 600 km is only a starting value.
- **Weight goal:** at most half a kilo a week, and at most a tenth of your weight per goal.
- **Distance guard:** no planned run is more than 10% longer than your longest in the past 30 days.

This is training guidance, not medical advice.
