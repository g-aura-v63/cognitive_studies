# Visual Perception Through Dynamic Color Wheel

This Next.js study uses Firebase Authentication, Firestore participant profiles and a single private Google spreadsheet. The wheel runs from 55 to 550 RPM over 60 active seconds at 8.25 RPM/s, then freezes at the final angle. Only manual pauses count as white points.

## Set up Firebase

1. Register a web app in [Firebase Console](https://console.firebase.google.com/). Enable **Email/Password** and **Google** in Authentication and authorize the site hostname and localhost for testing.
2. Create the default Firestore database. Publish [firestore.rules](firestore.rules) in the Firestore Rules editor. Review existing rules first if the project hosts other apps. Each participant can create and read only their own profile under `users/{uid}`. Existing reading documents are left intact. New observations go to Sheets.
3. Copy `.env.example` to `.env.local` and fill in the four Firebase web config values. The server uses the same web API key for Identity Toolkit account lookup and the participant’s ID token for Firestore requests. Ensure API restrictions permit those calls.

## Deploy Google Apps Script

1. Create a blank **private** spreadsheet. Go to **Extensions → Apps Script** and paste [Code.gs](Code.gs) into the editor. Add **Google Sheets API** via **Services → +**. If using a standard Cloud project, enable the Sheets API there too.
2. Generate a random secret, for example with `openssl rand -hex 32`. In **Project Settings → Script properties**, add `SHEETS_SECRET` with that value. Set the same server variable in `.env.local`. Keep the secret out of Git and all public variables.
3. Save and run **setup** once in the editor, authorizing access. It stores the spreadsheet ID and creates the two tabs. Keep their headers and timestamp notes intact. The notes contain the Firebase UID, event type and unique retry ID.
4. Select **Deploy → New deployment → Web app**. Execute as **Me** and allow **Anyone** so the Next.js server can POST without an interactive Google login. Script writes require the shared secret. Keep access to the spreadsheet and script editor restricted to authorized study staff.
5. Copy the deployment URL ending in `/exec` to `SHEETS_WEB_APP_URL`. After script changes, update the deployment to a new version.
6. Run `npm ci` and `npm run dev`. For production use a Next.js server such as Vercel, set all six environment variables and rebuild. Use HTTPS. Static export cannot run the server route. If Sheets fails, the app attempts to save consent in Firestore under `users/{uid}/consents/{id}`. Publish the updated rules before rollout. The wheel requires a confirmed save. Pending consent is retried in the active session before recordings can be saved to Sheets.

## Verify before recruitment

- Run `npm test`, `npm run typecheck` and `npm run build`. Automated tests include the timing model and Apps Script with simulated Google services.
- Use a test account. Check registration with an optional name, age group (15–19 through 60+), sex, valid email and password. New Google users complete the profile after authentication. Sign out and log back in to verify profile reuse. Firebase authentication lasts for the tab session. Reloading requires fresh consent.
- Check that Escape and backdrop clicks leave the instructions open. Reach the end and select **I Consent**. Check for a UTC consent timestamp and TRUE in `All_Data` with blank measurement cells.
- Start and press **Pause** or Space. Check that the wheel freezes and shows **Saved**. Verify one new master row with numeric RPM and active elapsed seconds and one formatted row in `Recordings_Summary`. The master preserves unrounded measurements. Summary and paused results use three decimals. Each participant may have multiple rows.
- Resume or restart for another observation. Switching tabs pauses without creating an observation. Automatic completion also creates no observation. On failure, retry from the session list before reloading or signing out. Retries reuse the original event ID and timestamp. The script checks timestamp notes under a lock and writes both tabs in one Sheets batch.
- Review [the participant text](src/components/consent.json) before recruitment. It includes the source document’s “Changes to check” editorial notes. The document mentions reporting no white point. This version records only explicit white points and consent. Agree on a separate no-white reporting procedure before collecting data.

## Acceptance Checkpoints

| Active time | RPM |
|---|---|
| 0 s | 55 |
| 15 s | 178.75 |
| 30 s | 302.5 |
| 45 s | 426.25 |
| 60 s | 550 |

The wheel draws seven equal, solid sectors. Angular position follows the integral of speed over active time. A full run covers 302.5 revolutions. Display refresh rate and pixel response can affect perceived motion and color.

## Display timing and interpretation

The canvas holds one seven-sector image. A Web Animations transform rotates it through 108,900° using a quadratic displacement curve. The animation and response timer use the same time origin. The numeric readout updates at 0.1 s intervals. A manual response samples the input timestamp independently of that readout.

After a pause or finish, the session panel estimates browser cadence from the median of up to 120 recent animation-frame intervals (minimum 12). The angle per frame is the instantaneous speed in degrees per second divided by this estimated rate. Browser callbacks alone cannot verify which frames a display presented.

| Commanded speed | 60 Hz | 120 Hz | 144 Hz | 240 Hz |
|---|---:|---:|---:|---:|
| 279 RPM | 27.9° | 14.0° | 11.6° | 7.0° |
| 550 RPM | 55.0° | 27.5° | 22.9° | 13.8° |

Each sector spans 51.43°. At 550 RPM on a 60 Hz display a point can skip a color between updates. A camera exposure spanning several refreshes may show extra boundaries. For comparable sessions use the same display, fixed refresh rate and brightness, and disable adaptive color processing. At least 144 Hz gives more than two updates per sector at peak speed. For calibrated measurements, verify the actual emitted sequence with a photodiode or a high-speed camera with short exposures. A manual response measures the participant's report. The palette and speed range do not guarantee a white percept.
