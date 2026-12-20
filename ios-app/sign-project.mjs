// For the TestFlight workflow (.github/workflows/testflight.yml): switches the Xcode project to signing by hand with this
// run's certificate and profiles, the app with PROFILE_NAME and its home-screen widgets (ShiWidgets) with WPROFILE_NAME.
// Only the two targets' own settings change: the Capacitor packages build as they are. Stops unless it found exactly the
// four blocks it expects (app and widgets, Debug and Release), so a changed project fails here and not halfway through.
//   TEAM_ID=… PROFILE_NAME=… WPROFILE_NAME=… node sign-project.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const { TEAM_ID, PROFILE_NAME, WPROFILE_NAME } = process.env;
if (!TEAM_ID || !PROFILE_NAME || !WPROFILE_NAME) throw new Error('TEAM_ID, PROFILE_NAME and WPROFILE_NAME are needed');
const file = new URL('./ios/App/App.xcodeproj/project.pbxproj', import.meta.url);
let n = 0;
const out = readFileSync(file, 'utf8').replace(/(isa = XCBuildConfiguration;\s*buildSettings = \{)([\s\S]*?)(\n\t\t\t\};)/g, (all, head, body, tail) => {
  if (!body.includes('CODE_SIGN_STYLE = Automatic;')) return all;
  const widgets = body.includes('PRODUCT_BUNDLE_IDENTIFIER = app.shikanji.ios.widgets;');
  if (!widgets && !body.includes('PRODUCT_BUNDLE_IDENTIFIER = app.shikanji.ios;')) throw new Error('a block signs something unknown');
  n++;
  return head + body.replace('CODE_SIGN_STYLE = Automatic;', `CODE_SIGN_STYLE = Manual; DEVELOPMENT_TEAM = ${TEAM_ID}; ` +
    `PROVISIONING_PROFILE_SPECIFIER = "${widgets ? WPROFILE_NAME : PROFILE_NAME}"; "CODE_SIGN_IDENTITY[sdk=iphoneos*]" = "Apple Distribution";`) + tail;
});
if (n !== 4) throw new Error(`${n} blocks to sign, not 4 (app and widgets, Debug and Release)`);
writeFileSync(file, out);
console.log('Signing by hand: app and widgets, Debug and Release.');
