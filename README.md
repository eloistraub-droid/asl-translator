# Sign to Sentence

A browser-based static ASL sign trainer and translator. MediaPipe detects hand landmarks locally in the browser; video frames are never sent to Firestore. Only the English labels and normalized landmark vectors are shared.

## Run locally

1. Install Node.js 20.19+ or 22.12+, then run `npm install`.
2. Copy `.env.example` to `.env`.
3. Create a Firebase project, add a Web app, and paste its web configuration into the matching `VITE_FIREBASE_*` fields in `.env`.
4. Enable **Cloud Firestore** and **Firebase Authentication → Email/Password** in Firebase Console. Create one admin user in Authentication and copy its UID into `VITE_ADMIN_UID` in `.env`.
5. Replace both `REPLACE_WITH_ADMIN_UID` strings in `firestore.rules` with that same UID. Publish these rules in Firebase Console → Firestore Database → Rules. The public can read signs; only this UID can create or delete them. Do not use Firestore test-mode rules on a deployed site.
6. Run `npm run dev` and open the displayed localhost URL. Sign into **Admin studio** to train the first sign.

The Firebase web app configuration and admin UID identify the project but are not secrets. Firestore rules enforce write access. Keep the admin account password private. `.env` is gitignored.

## Train and translate

Open the admin studio at `https://eloistraub-droid.github.io/asl-translator/#admin` and sign in with the designated Firebase admin account. The public navigation does not show the admin link; Firestore rules enforce write access by admin UID even if someone opens the direct URL. In Admin studio, start the camera, hold a static sign with one or two hands, and click **Record sign**. The app collects 10 valid frames about 120 ms apart. Enter an English word or short phrase and save it. Existing 15-frame signs remain usable. Public users automatically receive the shared dictionary and can start their own camera. Hold a sign steady for nine classified frames; move hands away before repeating the same sign. The bottom caption shows raw words and a locally polished English sentence after a two-second pause.

Recognition covers trained **static** signs. Moving signs, facial grammar, and full ASL translation are not supported. The local grammar rules improve a few common gloss patterns and otherwise apply basic capitalization and punctuation; they cannot guarantee a fluent translation. Camera access requires HTTPS or localhost. The MediaPipe model and WebAssembly runtime are downloaded from Google's model host and jsDelivr, while inference stays in the browser.

## Verify and deploy

Run `npm test` and `npm run build`. The repository deploys to GitHub Pages on each push to `main`. In GitHub, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**. The site URL is `https://eloistraub-droid.github.io/asl-translator/` after a successful deployment.

The Firebase web app configuration and admin UID for GitHub Pages are in `.env.production`. Those values are public by design; do not put passwords or service account keys there. Add `eloistraub-droid.github.io` to Firebase Authentication → Settings → Authorized domains and publish `firestore.rules` in Firebase Console. Firestore rules control who can write. No server function is required.

If the app shows a setup banner, check `.env` and restart the dev server. If sign-in works but saving fails, check that `VITE_ADMIN_UID` and both UIDs in the published Firestore rules match the Authentication user's UID.
