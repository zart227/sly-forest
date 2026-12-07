import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const appPath = join(import.meta.dirname, '..', 'app.json');
const app = JSON.parse(readFileSync(appPath, 'utf8'));
const ios = app.expo.ios ?? {};
const android = app.expo.android ?? {};
ios.buildNumber = String(Number(ios.buildNumber ?? '0') + 1);
android.versionCode = Number(android.versionCode ?? 0) + 1;
app.expo.ios = ios;
app.expo.android = android;
writeFileSync(appPath, `${JSON.stringify(app, null, 2)}\n`);
console.log(`iOS ${ios.buildNumber}, Android ${android.versionCode}`);
