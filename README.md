# Sign to Sentence

A browser-based ASL sign trainer, fingerspelling reader, and translator. MediaPipe detects hand landmarks locally in the browser; video frames are never sent to Firestore. Only the English labels and normalized landmark vectors are shared.

## Run locally

1. Install Node.js 20.19+ or 22.12+, then run `npm install`.
2. Copy `.env.example` to `.env`.
3. Create a Firebase project, add a Web app, and paste its web configuration into the matching `VITE_FIREBASE_*` fields in `.env`.
4. Enable **Cloud Firestore** and **Firebase Authentication → Email/Password** in Firebase Console. Create one admin user in Authentication and copy its UID into `VITE_ADMIN_UID` in `.env`.
5. Replace both `REPLACE_WITH_ADMIN_UID` strings in `firestore.rules` with that same UID. Publish these rules in Firebase Console → Firestore Database → Rules. The public can read signs; only this UID can create or delete them. Do not use Firestore test-mode rules on a deployed site.
6. Run `npm run dev` and open the displayed localhost URL. Sign into **Admin studio** to train the first sign.

The Firebase web app configuration and admin UID identify the project but are not secrets. Firestore rules enforce write access. Keep the admin account password private. `.env` is gitignored.

## Train and translate

Open the admin studio at `https://eloistraub-droid.github.io/asl-translator/#admin` and sign in with the designated Firebase admin account. The public navigation does not show the admin link; Firestore rules enforce write access by admin UID even if someone opens the direct URL. Choose **Still sign** or **Moving sign** before recording. For still signs, hold the hand shape steady; for moving signs, start the motion when recording begins and complete it within about one second. The app collects 15 frames, about 70 ms apart. Enter an English word or short phrase and save it. Both types use the existing 15-sample Firestore rule. Public users automatically receive the shared dictionary and can start their own camera. Pause between signs; the caption shows recognized words and a locally polished English sentence after a two-second pause.

**Fingerspell** uses a pretrained local neural network for 24 static ASL letters without Admin training. It does not recognize J or Z, which require motion. The model weights are downloaded from the MIT-licensed [Real-Time-Sign-Language-Recognition project](https://huggingface.co/spaces/salam0z/Real-Time-Sign-Language-Recognition) at a pinned revision; only the weights are downloaded, never camera images. The saved-sign translator uses three-nearest-example matching for still signs and sequence matching for moving signs. These features support a limited vocabulary and isolated signs. Facial grammar and full continuous ASL sentence translation are not supported; the local grammar rules cannot guarantee fluent translation. Camera access requires HTTPS or localhost. MediaPipe and its WebAssembly runtime are downloaded from Google's model host and jsDelivr, while inference stays in the browser.

## Verify and deploy

Run `npm test` and `npm run build`. The repository deploys to GitHub Pages on each push to `main`. In GitHub, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**. The site URL is `https://eloistraub-droid.github.io/asl-translator/` after a successful deployment.

The Firebase web app configuration and admin UID for GitHub Pages are in `.env.production`. Those values are public by design; do not put passwords or service account keys there. Add `eloistraub-droid.github.io` to Firebase Authentication → Settings → Authorized domains and publish `firestore.rules` in Firebase Console. Firestore rules control who can write. No server function is required.

If the app shows a setup banner, check `.env` and restart the dev server. If sign-in works but saving fails, check that `VITE_ADMIN_UID` and both UIDs in the published Firestore rules match the Authentication user's UID.
