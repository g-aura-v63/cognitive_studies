# Seven-Colour Newton’s Wheel

This Next.js study uses Firebase Authentication, Firestore participant profiles and a single private Google spreadsheet. The wheel runs from 8 to 550 RPM over 60 seconds, then down to 0 over the next 60 seconds. Only manual pauses count as white points.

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
- Use a test account. Check registration with an optional name, age group (5–9 through 60+), sex, valid email and password. New Google users complete the profile after authentication. Sign out and log back in to verify profile reuse. Firebase authentication lasts for the tab session. Reloading requires fresh consent.
- Check that Escape and backdrop clicks leave the instructions open. Reach the end and select **I Consent**. Check for a UTC consent timestamp and TRUE in `All_Data` with blank measurement cells.
- Start and press **Pause** or Space. Check that the wheel freezes and shows **Saved**. Verify one new master row with numeric RPM and active elapsed seconds and one formatted row in `Recordings_Summary`. The master preserves unrounded measurements. Summary and paused results use three decimals. Each participant may have multiple rows.
- Resume or restart for another observation. Switching tabs pauses without creating an observation. Automatic completion also creates no observation. On failure, retry from the session list before reloading or signing out. Retries reuse the original event ID and timestamp. The script checks timestamp notes under a lock and writes both tabs in one Sheets batch.
- Review [the participant text](src/components/consent.json) before recruitment. It includes the source document’s “Changes to check” editorial notes. The document mentions reporting no white point. This version records only explicit white points and consent. Agree on a separate no-white reporting procedure before collecting data.

## Acceptance Checkpoints

| Elapsed time | Expected RPM | Phase |
|---|---|---|
| `0.0 s` | `8` | Ramp up |
| `15.0 s` | `144` (`143.5`) | Ramp up |
| `30.0 s` | `279` | Ramp up |
| `45.0 s` | `415` (`414.5`) | Ramp up |
| `60.0 s` | `550` | Peak |
| `75.0 s` | `413` (`412.5`) | Ramp down |
| `90.0 s` | `275` | Ramp down |
| `105.0 s` | `138` (`137.5`) | Ramp down |
| `120.0 s` | `0` (stops) | Complete |
