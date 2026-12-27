# CHRONOSx for Android

## Get the APK (no computer setup needed)
1. Create a **private** GitHub repository.
2. Push this folder to its `main` branch with GitHub Desktop or git, including the hidden `.github` folder.
3. Open the **Actions** tab, open the finished "Build APK" run, and download `CHRONOSx-apk`.
4. Unzip it, open `app-debug.apk` on the phone and allow installing from that source.

Local build (Android Studio and Node 22 or later): `npm ci`, then `npm run apk`.

## Move your data from the desktop app
Desktop: menu > Backup. Send the JSON file to the phone. Phone: ⚙ > Import backup.

## What changed from desktop
- Bottom tabs: Today and Mirror. Settings is behind ⚙.
- Pick an activity and slide across hours to fill them (start on that activity to erase). Tap for one hour, hold for split and clear.
- Turn on Start-End, then tap the first and last hour to fill everything between.
- Hour grid is 4x6 (or 6x4) to fit a phone.
- Tasks, blocks and notes are removed. Data imported for them stays in your backups.
- The timer is removed. Old timer history stays in your backups.
- Export opens the share sheet. A copy is saved to `Documents/CHRONOSx` when you leave the app.
- Removed: keyboard shortcuts, floating clock, system tray, popup overlay, backup folder picker, UI size.

`android/app/sideload.keystore` signs the app so updates install over the old version. Keep the repository private.

## Not included
`analysisEngine.js` was referenced by the desktop `index.html` but was not among the supplied files.
