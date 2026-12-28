#!/usr/bin/env bash
# Builds the SkyHaze debug APK from a throwaway copy, so the project's android/ stays as it is until "APK GO".
#   bash resources/app-skyhaze/build.sh <empty work folder> [real|guest]     guest = no accounts, for the emulator
# android/ in this folder = what the SkyHaze app has on top: name, icons, splash, weather alerts.
set -euo pipefail
R="$(cd "$(dirname "$0")/../.." && pwd)"; W="$(mkdir -p "$1" && cd "$1" && pwd)"; M="${2:-real}"; S="$W/$M"
[ ! -e "$S" ] || { echo "$S already exists: give a new folder"; exit 1; }
mkdir -p "$S"; trap 'rm -f "$S/.env"' EXIT
cd "$R"; cp -r src src-old public server scripts index.html vite.config.js package.json capacitor.config.json .env "$S/"
tar --exclude=build --exclude=.gradle --exclude=.kotlin --exclude='*.jks' --exclude=keystore.properties --exclude=app/src/main/assets/public -cf - android | tar -xf - -C "$S"
cp -r resources/app-skyhaze/android "$S/"
cmd //c mklink //J "$(cygpath -w "$S/node_modules")" "$(cygpath -w "$R/node_modules")" >/dev/null
cd "$S"
if [ "$M" = guest ]; then sed -i -E 's/^(VITE_FIREBASE_[A-Z_]+)=.*/\1=/' .env; fi
sed -i "s/^const forced = .*/const forced = 'new'/" src/main.jsx
sed -i 's/"appName": "EUTOPIA"/"appName": "SkyHaze"/' capacitor.config.json
sed -i 's|<title>EUTOPIA</title>|<title>SkyHaze</title>|' index.html
sed -i 's|^\( *\)implementation project(.:capacitor-android.)|&\n\1implementation "com.google.firebase:firebase-messaging:25.0.1" // weather alerts|' android/app/build.gradle
sed -i 's|^\( *\)<provider$|        <service android:name=".SkyMessagingService" android:exported="false">\n            <intent-filter><action android:name="com.google.firebase.MESSAGING_EVENT" /></intent-filter>\n        </service>\n\n&|; s|^\( *\)<uses-permission android:name="android.permission.INTERNET" />|&\n\1<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />|' android/app/src/main/AndroidManifest.xml
grep -q "^const forced = 'new'" src/main.jsx; grep -q SkyHaze capacitor.config.json; grep -q firebase-messaging android/app/build.gradle
grep -q SkyMessagingService android/app/src/main/AndroidManifest.xml; grep -q POST_NOTIFICATIONS android/app/src/main/AndroidManifest.xml
# Google made one key per app (each accepts only its own package) but lists both in both places, and the build takes the first.
# The debug app's own key ends in HKRE; with the other one Google refuses push (#90).
node -e '
const fs = require("fs"), f = "android/app/google-services.json", g = JSON.parse(fs.readFileSync(f, "utf8"))
const c = g.client.find((x) => x.client_info.android_client_info.package_name === "app.eutopia.weather.debug")
const own = c.api_key.find((k) => k.current_key.endsWith("HKRE"))
if (!own) throw new Error("google-services.json: the debug app key (…HKRE) is missing")
c.api_key = [own]; fs.writeFileSync(f, JSON.stringify(g, null, 2))'
npx vite build
rm -f dist/water/*.mp4 # the app never plays the filmed water (#89)
# android/build.gradle compiles geolocation with Android Studio's Java 25, so an older JAVA_HOME (21) must not win.
JBR="C:/Program Files/Android/Android Studio/jbr"; [ ! -d "$JBR" ] || export JAVA_HOME="$JBR"
npx cap sync android; node scripts/build-apk.mjs
cp android/app/build/outputs/apk/debug/app-debug.apk "$W/$M.apk"; echo "OK $W/$M.apk"
