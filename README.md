# Seven-Colour Newton's Wheel

An interactive web app that simulates a seven-colour Newton's wheel using **Next.js (App Router)**, **TypeScript**, **HTML Canvas**, **CSS Modules**, and **Firebase** (Anonymous Authentication + Cloud Firestore).

## Features

- **Seven-colour wheel** sized to `min(92vw, 68vh, 720px)` with crisp `devicePixelRatio` scaling, responsive resizing, a neutral rim, and a dark centre hub.
- **Exact 120-second linear ramp-up / ramp-down speed profile**:
  - `0 s ≤ t ≤ 60 s` (Ramp up): `rpm = 8 + ((550 - 8) * t) / 60` (`≈ +9.033 RPM/s`)
  - `60 s < t ≤ 120 s` (Ramp down): `rpm = 550 - (550 * (t - 60)) / 60` (`≈ -9.167 RPM/s`)
  - Runs from `8` RPM to `550` RPM at `60 s`, then reduces linearly back to `0` RPM at `120 s` and stops automatically, while displaying elapsed time (`Time: X.X s / 120 s`).
  - Rotation uses unrounded RPM; readout displays `Math.round(rpm)`.
- **Left-side menu drawer with Google sign-in**: 3-line menu button opens a slide-out drawer with Firebase Google Authentication (`signInWithPopup` + `signOut`), displaying account details when signed in and refreshing Firestore readings.
- **Strict colour blending**: progressively blends each sector toward white up to a maximum whiteness of `0.55`, with 8 equal-weight rotated copies (`globalAlpha = 1 / (i + 1)`) across `Math.min(rpm * 0.1, 30)` degrees so all seven hues stay distinguishable at 550 RPM.
- **Drift-free timing & accessibility**: uses `requestAnimationFrame` + `performance.now()`, pauses automatically when the tab is hidden (without auto-resuming), supports **Spacebar** to pause/resume without double-triggering focused buttons, and displays a flashing-light notice near **Start**.
- **Offline-safe Firebase readings**: anonymously signs visitors in, saves every pause (manual or automatic) and completion to `users/{uid}/readings/{readingId}`, displays the 10 most recent readings, and keeps the wheel fully functional if Firebase is offline or unconfigured (showing `"Not saved"` if a write fails).

---

## Project Setup & Deployment

### 1. Create a Firebase project

1. Open the [Firebase Console](https://console.firebase.google.com/) and click **Add project**.
2. Enter a project name (for example, `newtons-wheel`), optionally disable Google Analytics, and click **Create project**.
3. On the project overview page, click the **Web (`</>`)** icon to register a web app.
4. Enter a nickname (for example, `newtons-wheel-web`) and click **Register app**.
5. Copy the four config values from `firebaseConfig`:
   - `apiKey`
   - `authDomain`
   - `projectId`
   - `appId`

### 2. Enable Anonymous and Google sign-in

1. In the Firebase Console sidebar, go to **Build → Authentication**.
2. Click **Get started**.
3. Open the **Sign-in method** tab.
4. Select **Anonymous**, toggle **Enable**, and click **Save**.
5. Select **Google**, toggle **Enable**, choose a support email, and click **Save**.

### 3. Create Cloud Firestore

1. In the Firebase Console sidebar, go to **Build → Firestore Database**.
2. Click **Create database**.
3. Choose a database location close to your users.
4. Start in **production mode** and click **Create**.

### 4. Deploy the Firestore security rules

The rules in `firestore.rules` enforce:
- Visitors can read and create **only** their own documents under `users/{uid}/readings/{readingId}`.
- Every document must contain **exactly** the four required fields: `rpm` (integer `0–550`), `elapsedSeconds` (number `0–120`), `event` (`"pause"` or `"complete"`), and `createdAt` (`request.time`).
- Updates, deletes, and all other paths are denied.

Deploy them with the Firebase CLI:

```bash
npm install -g firebase-tools
firebase login
firebase use --add   # select your Firebase project
firebase deploy --only firestore:rules,firestore:indexes
```

*(Alternatively, paste the contents of `firestore.rules` into **Firestore Database → Rules** in the Firebase Console and click **Publish**.)*

### 5. Run locally

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and fill in your Firebase web config values:

   ```bash
   cp .env.example .env.local
   ```

   On Windows PowerShell:

   ```powershell
   Copy-Item .env.example .env.local
   ```

   Fill in:

   ```env
   NEXT_PUBLIC_FIREBASE_API_KEY=your_api_key
   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your_project_id.firebaseapp.com
   NEXT_PUBLIC_FIREBASE_PROJECT_ID=your_project_id
   NEXT_PUBLIC_FIREBASE_APP_ID=your_app_id
   ```

   Never commit `.env.local` (it is listed in `.gitignore`). Do not add a Firebase Admin service account.

   *(The wheel simulation still works fully without `.env.local`; pause/complete events will simply show `"Not saved"`.)*

3. Run the unit tests, type check, and development server:

   ```bash
   npm test
   npm run typecheck
   npm run dev
   ```

4. Open `http://localhost:3000`.

### 6. Build check

```bash
npm run build
npm start
```

### 7. Push to GitHub

```bash
git init
git add .
git commit -m "Initial commit: seven-colour Newton's wheel"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

### 8. Import into Vercel and add environment variables

1. Sign in to [Vercel](https://vercel.com/) and click **Add New → Project**.
2. Import your GitHub repository.
3. Vercel automatically detects **Next.js** (keep the default build command `next build` and output directory).
4. Expand **Environment Variables** and add all four variables for Production, Preview, and Development:
   - `NEXT_PUBLIC_FIREBASE_API_KEY`
   - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
   - `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
   - `NEXT_PUBLIC_FIREBASE_APP_ID`
5. Click **Deploy**.
6. *(Optional but recommended)* Once deployed, in the Firebase Console go to **Authentication → Settings → Authorized domains** and add your Vercel domain (e.g. `your-app.vercel.app`).

---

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
