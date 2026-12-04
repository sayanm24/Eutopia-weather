// Packages the synced web app into android/app/build/outputs/apk/debug/app-debug.apk.
// Gradle needs Java 17+; if JAVA_HOME is missing or older, use the Java bundled with Android Studio.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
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

const cwd = join(process.cwd(), 'android')
// Full, quoted path: Windows may not search the current folder, and the user folder can contain spaces.
// A .bat file needs a shell to run.
const gradlew = join(cwd, win ? 'gradlew.bat' : 'gradlew')
const r = spawnSync(win ? `"${gradlew}" assembleDebug` : gradlew, win ? [] : ['assembleDebug'], { cwd, env, stdio: 'inherit', shell: win })
if (r.status !== 0) process.exit(1)
console.log('APK: android/app/build/outputs/apk/debug/app-debug.apk')
