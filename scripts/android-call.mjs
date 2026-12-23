// Занги воридшаванда дар APK: сервиси FCM-и худамон, экрани занг, иҷозатҳо ва вобастагии firebase-messaging.
import fs from 'fs';
const M = 'android/app/src/main/AndroidManifest.xml', G = 'android/app/build.gradle';
let m = fs.readFileSync(M, 'utf8');
if (!m.includes('QarzMessaging')) {
  if (!m.includes('xmlns:tools')) m = m.replace('<manifest ', '<manifest xmlns:tools="http://schemas.android.com/tools" ');
  m = m.replace('</application>', `    <service android:name="com.capacitorjs.plugins.pushnotifications.MessagingService" tools:node="remove" />
        <service android:name=".QarzMessaging" android:exported="false"><intent-filter><action android:name="com.google.firebase.MESSAGING_EVENT" /></intent-filter></service>
        <receiver android:name=".QarzCallReceiver" android:exported="false" />
        <activity android:name=".QarzCallActivity" android:exported="false" android:launchMode="singleInstance" android:excludeFromRecents="true" android:taskAffinity="" android:showWhenLocked="true" android:turnScreenOn="true" android:screenOrientation="portrait" android:theme="@android:style/Theme.Material.NoActionBar" />
    </application>
    <uses-permission android:name="android.permission.USE_FULL_SCREEN_INTENT" />
    <uses-permission android:name="android.permission.VIBRATE" />`);
  fs.writeFileSync(M, m);
}
let g = fs.readFileSync(G, 'utf8');
if (!g.includes('firebase-messaging')) {
  const p = fs.readFileSync('node_modules/@capacitor/push-notifications/android/build.gradle', 'utf8').match(/firebaseMessagingVersion[^\n]*'([\d.]+)'/);
  if (!p) throw new Error('firebaseMessagingVersion');
  g = g.replace(/\ndependencies \{/, `\ndependencies {\n    implementation "com.google.firebase:firebase-messaging:${p[1]}"`);
  if (!g.includes('firebase-messaging')) throw new Error('build.gradle');
  fs.writeFileSync(G, g);
}
console.log('android-call: ok');
