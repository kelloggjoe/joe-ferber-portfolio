# Posture Trainer reminders

Sends the workout reminders for `/posture-trainer/` when the page is closed, on
phones (from the Home Screen) and computers. Until it is deployed, the page only
reminds you while it is open in a tab. Folders starting with `_` are not
published by GitHub Pages.

## Going live

Needs Node and the Cloudflare account that already serves joeferber.com.

```bash
cd _posture-push
npx wrangler@latest deploy
```

It asks you to sign in to Cloudflare, then makes the storage, the address
`posture-push.joeferber.com` and the two-minute timer. There are no keys to copy:
the worker makes its own the first time it runs.

To check it, open https://posture-push.joeferber.com/key. A long line of letters
means it is running. Then press **Remind me** on the Week tab of each device.

On iPhone, first use Share, Add to Home Screen, and open it from there.

## What it stores

For each device: the push address its browser gave out, the reminder times and
the time zone. A device is forgotten when reminders are turned off, or after 60
days without a visit.

Test: `node _tests/posture-push.test.mjs`
