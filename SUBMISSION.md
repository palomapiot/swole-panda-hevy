# Submit Swole Panda to Hevy Labs

Entries close on 17 January 2027 at 08:59 Spanish time. Entries are judged as submitted, so send the form when everything works.

## Before the form
- [ ] Hevy confirmed that you can enter more than one app
- [ ] The site is online ([VERCEL.md](VERCEL.md)) and tested with your own account and phone
- [ ] The repository is public, without `.env` or `data`, and has Issues turned on for feedback
- [ ] Fewer than 10 people are connected, so the judges can connect too

## Copy these answers
**Form:** https://form.typeform.com/to/CEbSAyiA

**Project name:** Swole Panda

**One-line pitch (max 100 characters):**
A red panda that grows the muscles you train, from your real Hevy log.

**What does it do, and who is it for?**
Swole Panda turns your past 7 days in Hevy into a body. Each muscle of a red panda grows with your sets, so you see at a glance what you trained and what you skipped: huge arms on two little sticks means it is time for legs. You choose your training days and times. The panda waits for you at the door, goes to bed if you do not come, and gets sick after too many days without training. One workout cures it. PRs from the week become medals around its neck and on its wall, and an album shows its body week by week. Training days and PRs also earn bamboo, which decorates its room. Only five training days a week count, so nobody loses anything by resting. Press a button and it does a set of pull-ups or squats: many reps with the muscles you trained, a shaky failure with the ones you skipped. You can share your panda as a story or a post, with or without your numbers. If you allow notifications, it sends you short, silly messages. It is for people who log in Hevy and would rather look at a panda than at a bar chart.

**How does it use the Hevy API?**
People sign in with Hevy (OAuth). The app reads workouts and exercise templates, custom ones included, to count sets per muscle from the past 7 days and to find PRs against the full history. It uses workout events to stay up to date, and the workout.created webhook to wake the panda and send a message after training. It reads the profile only to show kilos or pounds. It cannot write anything to Hevy. Permissions: read-workout, read-exercise, read-profile.

**Category:** Data visualization

**New or existing project:** New, built for Hevy Labs

**Built with:** JavaScript, Node, Preact, SVG, Web Push, Vercel, Upstash Redis and QStash

**Does it store user data?** Yes. Workouts are stored encrypted, without notes, descriptions or photos, together with the panda's name, its room, the training times and, if the person turns on notifications, their time zone and the address of the device. Notifications never name an exercise, a weight or a number. Disconnecting deletes everything.

**Screenshots:** `docs/1.png` (after training), `docs/2.png` (medals and muscles), `docs/3.png` (asleep)

**Video (max 2 minutes):** `docs/demo.mp4`, no sound, sample data only

## Only you can fill in
- Your name, email, country and Hevy username
- The app name in the Hevy portal and its public Client ID (never the secret)
- The live link, `https://swole-panda-hevy.vercel.app`, and the privacy link, `https://swole-panda-hevy.vercel.app/privacy`
- The confirmations at the end
