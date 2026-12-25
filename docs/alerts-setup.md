# Turning on weather alerts

The website shows "Not available yet" until the three values in steps 1 to 3 are set on Vercel.

1. **Push key.** Firebase console → Project settings → Cloud Messaging → Web Push certificates → Generate key pair. Copy it to `FCM_VAPID_KEY`. It is public.
2. **Service account for the server.** Google Cloud console → IAM → Service accounts → Create. Give it only these roles: *Cloud Datastore User* and *Firebase Cloud Messaging API Admin*. Create a JSON key and turn it into one line:
   PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\private\skyhaze-server.json"))`
   Copy the result to `FIREBASE_SERVICE_ACCOUNT`. This is a secret: never put the file in the project folder.
   Use a different account (role *Cloud Datastore Viewer*) for the listening export.
3. **Scheduler secret.** Make a long random text and save it as `ALERTS_SECRET`:
   `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`
4. **Second forecast.** Set `WEATHERAPI_KEY` (free plan). Without it, alerts still work but always say "chance of", because only one forecast is asked. Setting it also makes WeatherAPI the main source on the website itself.
5. **Publish `firestore.rules`** in the Firebase console, then redeploy the site.
6. **Scheduler.** On a free service such as cron-job.org, add a job every 15 minutes:
   `POST https://<your site>/api/alerts/run` with the header `Authorization: Bearer <ALERTS_SECRET>` and a timeout of 60 seconds (or the longest it allows). Preview addresses protected by Vercel login can't be called by a scheduler.
7. **Try it.** Settings → Alerts → Turn on alerts. Run the job once by hand; the answer looks like `{"looked":1,"areas":1,"sent":0,"removed":0,"failed":0}`.

## What it costs
- Each person is looked at about once an hour in quiet weather and every 15 minutes when rain is building: roughly 24 to 96 reads and writes a day. Firestore's free plan allows 50,000 reads and 20,000 writes a day, so expect it to carry a few hundred people.
- People within the same 11 km share one weather request.
- One round handles up to 400 people and 80 areas. Anyone left over goes first in the next round.

## Limits to know
- Rain timing in India isn't exact to the minute. The site says "around 5 PM", never "at 5:10".
- These alerts come from forecasts. They don't replace warnings from the India Meteorological Department.
- iPhones only allow web alerts after the site is added to the Home Screen (iOS 16.4 or later).
