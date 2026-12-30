# Swole Panda

A red panda that grows the muscles you train, from your real Hevy log.

Independent companion app for Hevy. Not made or endorsed by Hevy.

| | | |
|---|---|---|
| ![](docs/1.png) | ![](docs/2.png) | ![](docs/3.png) |

[Watch the demo (no sound)](docs/demo.mp4)

## What it does
Swole Panda draws your past 7 days of training as a body. Each muscle grows with its sets, so a week of bench press and curls gives you huge arms on two little sticks.

- **It keeps your schedule.** You choose your training days and times. It waits at the door, and goes to bed if you have not trained two hours later. After some days without training, it gets sick. One workout cures it. It moves differently in every state: it waves, lifts, looks around, taps its foot, flexes, snores or shivers.
- **It wears your PRs.** A set that beats everything you logged before puts a medal around its neck and on the wall for 7 days.
- **It has a room to decorate.** Training days and PRs earn bamboo, which buys walls, rugs, lights, a duck and more. Five training days a week count at most, so rest days cost nothing. Bamboo cannot be bought.
- **You can share it** as a story or a post, with or without your numbers.
- **It writes to you**, if you let it: at training time, at bedtime, after a workout, and with a random thought now and then.
- **It trains when you ask.** Pull-ups, squats, curls, presses and jumping jacks. The more you train a muscle, the more reps it does. With a muscle you skipped, it shakes and gives up.
- **It has an album**, with the body you had at the end of each of the past 12 weeks.

It only reads from Hevy. Fixed rules, no AI, and nobody is compared with anybody else.

## Try it
You need [Node](https://nodejs.org) 22.13 or newer. There is nothing else to install.

```bash
npm start
```

Open http://localhost:4177 and choose **Try it with sample data**. No Hevy account is needed for that.

## Connect your Hevy account
1. Sign in at [developers.hevy.com/apps](https://developers.hevy.com/apps) and create an app.
2. Set the redirect address to `http://localhost:4177/oauth/callback`.
3. Give it these permissions: `read-workout`, `read-exercise`, `read-profile`. The last one is only for kilos or pounds.
4. Copy `.env.example` to `.env` and fill in the Client ID, the secret and a `DATA_KEY`. Never share that file.
5. Start it again, then press **Connect Hevy**.

[VERCEL.md](VERCEL.md) explains how to host it on Vercel, with the timer for the reminders.

## Subscriptions
Swole Panda is free. Check the current [developer terms](https://developers.hevy.com/terms) to see whether creating your own Hevy app needs Hevy Pro.

## Your data
Workouts are stored encrypted, without notes, descriptions or photos. The app has no permission to change anything in Hevy. Notifications never name an exercise, a weight or a number. "Disconnect and delete my data" in Profile removes everything. More in the [privacy page](public/privacy.html).

## Feedback
Found a problem or have an idea? Open an issue in this repository. Please leave out private workout data.

## How it is built
- `public/buddy.js`: how the panda grows, its moods, PRs, and when and what it writes
- `public/art.js`: the panda and its room, drawn in SVG from your numbers
- `public/muscles.js`: which muscles an exercise trains
- `server/push.mjs`: web notifications without a library
- `public/ui.js`, `server/`: shared parts for sign-in, sync, encrypted storage (SQLite, or Redis on Vercel) and sample data

Run the tests with `npm test`. They use a stand-in for Hevy, so they never touch a real account.

Bundled: Preact and htm (MIT, Apache 2.0), Figtree font (OFL). Their licences are in [licenses](licenses).
