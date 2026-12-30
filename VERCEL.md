# Put Swole Panda on Vercel

Do the steps in order. Passwords, secrets and tokens go straight into the websites or your own terminal, never into a chat or into the code.

## 1. Create the project
1. The code must be on GitHub first, as `swole-panda-hevy`.
2. On [vercel.com/new](https://vercel.com/new), find `swole-panda-hevy` in the list under **Import Git Repository** and press **Import**.
3. Framework preset: **Other**. Leave the build settings empty and press **Deploy**.
4. Note your address. This guide uses `https://swole-panda-hevy.vercel.app`. If yours is different, use yours everywhere below.

The page opens, but its buttons cannot work until step 4 is done.

## 2. Connect the database
In the project, open **Storage** and connect the Upstash for Redis database you already have. Leave the prefix empty. Each app labels its own data and encrypts it with its own `DATA_KEY`.

## 3. Create the Hevy app
At [developers.hevy.com/apps](https://developers.hevy.com/apps), create a new app:

| Field | Value |
|---|---|
| Name | Swole Panda |
| Redirect address | `https://swole-panda-hevy.vercel.app/oauth/callback` |
| Webhook | `https://swole-panda-hevy.vercel.app/hevy-webhook` |
| Permissions | `read-workout`, `read-exercise`, `read-profile` |

`read-profile` is only used to show kilos or pounds.

## 4. Add the settings
In Vercel, **Settings, Environment Variables**, for Production:

| Name | Value |
|---|---|
| `BASE_URL` | `https://swole-panda-hevy.vercel.app` |
| `HEVY_CLIENT_ID` | from the new Hevy app |
| `HEVY_CLIENT_SECRET` | from the new Hevy app. Mark it as sensitive. |
| `DATA_KEY` | a new random key, not the one from another app. Mark it as sensitive and keep a copy in your password manager. Without it, stored data cannot be read. If it changes, everyone has to turn notifications on again. |
| `CRON_SECRET` | another random key. It protects the daily check and the reminders. Keep a copy for step 5. |

To make a random key, run this once for each:

```bash
openssl rand -hex 32
```

Then open **Deployments** and choose **Redeploy**. New settings only count after that.

## 5. Start the reminder timer
Vercel's free plan checks only once a day, so a free timer from Upstash (QStash) calls the app every 10 minutes. That is 144 calls a day, or up to 288 if every call has to be repeated. The free plan allows 1,000.

1. Sign in to the [Upstash console](https://console.upstash.com/qstash) and open **QStash**. If you made the database through Vercel, open Upstash from the database page in Vercel.
2. Find `QSTASH_URL` and `QSTASH_TOKEN` there.
3. In a terminal, in the folder of this project, run this and answer the four questions. What you paste for the token and the secret is not shown or saved.

```bash
npm run timer
```

It first checks that your app accepts the secret. To stop the reminders for everyone, delete the `swole-panda` schedule in Upstash.

Without this step everything else works, and only the message after a workout is sent.

## 6. Check it
- [ ] The address opens in a private window, without a Vercel login. If it asks for one, change that in **Settings, Deployment Protection**.
- [ ] "Try it with sample data" shows a panda with medals.
- [ ] "Connect Hevy" reads your workouts.
- [ ] On an iPhone, add it to the home screen and open it from there. On Android or a computer, the browser is enough.
- [ ] Notifications, **Turn on**, then **Send a test**: a message arrives.
- [ ] Set your training time to 10 minutes from now, on a day you have not trained. The reminder arrives within 10 minutes of that time.
- [ ] `/privacy` opens and shows the link to the issues page.
- [ ] "Disconnect and delete my data" works. Then connect again.

If something fails, open **Logs** in the project. The app never writes tokens or workouts there.
