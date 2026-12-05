// Packages the synced web app into an APK (#71):
//   node scripts/build-apk.mjs          → debug   android/app/build/outputs/apk/debug/app-debug.apk (EUTOPIA Debug, app.eutopia.weather.debug)
//   node scripts/build-apk.mjs release  → signed  android/app/build/outputs/apk/release/app-release.apk (EUTOPIA, app.eutopia.weather)
// Gradle needs Java 17+; if JAVA_HOME is missing or older, use the Java bundled with Android Studio.
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const win = process.platform === 'win32'
const javaExe = (home) => join(home, 'bin', win ? 'java.exe' : 'java')

function javaMajor(home) {
  try {
    // `java -version` prints to stderr, e.g. `openjdk version "21.0.3"` or `java version "1.8.0_401"`.
    const r = spawnSync(javaExe(home), ['-version'], { encoding: 'utf8' })
    const m = /version "(\d+)(?:\.(\d+))?/.exec(r.stderr || '')
    if (!m) return 0
    return m[1] === '1' ? Number(m[2]) : Number(m[1])
  } catch { return 0 }
}

const studioJava = [
  'C:\\Program Files\\Android\\Android Studio\\jbr',
  join(process.env.LOCALAPPDATA || '', 'Programs', 'Android Studio', 'jbr'),
  '/Applications/Android Studio.app/Contents/jbr/Contents/Home',
  '/opt/android-studio/jbr',
]

const env = { ...process.env }
if (!(env.JAVA_HOME && javaMajor(env.JAVA_HOME) >= 17)) {
  const home = studioJava.find((h) => existsSync(javaExe(h)) && javaMajor(h) >= 17)
  if (!home) {
    console.error('Gradle needs Java 17 or newer. Install Android Studio, or set JAVA_HOME to a JDK 17+.')
    process.exit(1)
  }
  env.JAVA_HOME = home
  console.log(`Using Java from ${home}`)
}

const release = process.argv[2] === 'release'
const cwd = join(process.cwd(), 'android')
if (release && !existsSync(join(cwd, 'keystore.properties'))) {
  console.error('Release needs android/keystore.properties and the .jks key it names (signing key, not in git).')
  process.exit(1)
}
const task = release ? 'assembleRelease' : 'assembleDebug'
// Full, quoted path: Windows may not search the current folder, and the user folder can contain spaces.
// A .bat file needs a shell to run.
const gradlew = join(cwd, win ? 'gradlew.bat' : 'gradlew')
const r = spawnSync(win ? `"${gradlew}" ${task}` : gradlew, win ? [] : [task], { cwd, env, stdio: 'inherit', shell: win })
if (r.status !== 0) process.exit(1)
if (release) {
  // #72: the website's 'Download our app' button serves this copy (deploy the site to publish it).
  mkdirSync(join(process.cwd(), 'public', 'download'), { recursive: true })
  copyFileSync(join(cwd, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk'), join(process.cwd(), 'public', 'download', 'EUTOPIA.apk'))
  console.log('Website download updated: public/download/EUTOPIA.apk')
}
console.log(release ? 'Signed APK: android/app/build/outputs/apk/release/app-release.apk' : 'APK: android/app/build/outputs/apk/debug/app-debug.apk')
