// Talks to App Store Connect for the TestFlight workflow (.github/workflows/testflight.yml), with the API key in the
// repository secrets ASC_KEY_P8, ASC_KEY_ID, ASC_ISSUER_ID. No packages: Node's own crypto and fetch.
//
//   node asc.mjs check                        app ID registered with Sign in with Apple, and the app exists; registers
//                                             the widgets' ID (app.shikanji.ios.widgets) when it is not there yet
//   node asc.mjs cert <csr.pem> <out.cer>     a new Apple Distribution certificate for this run; prints its id
//   node asc.mjs profile <certId> <name> <out.mobileprovision> [widgets]   an App Store profile for it, for the app or
//                                             (with "widgets") its home-screen widgets; prints its id
//   node asc.mjs cleanup <certId> [profileId...] revokes this run's certificate and deletes its profiles
//
// Each run makes its own certificate and revokes it at the end, so no signing key is ever stored and Apple's limit
// on distribution certificates never fills. Revoking does not touch builds already sent to Apple: Apple signs those
// again itself for TestFlight and the App Store.
import { sign } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const BUNDLE = 'app.shikanji.ios';  // iPhone only: com.shihanzi.app was taken on Apple's side (Android keeps it)
const WIDGETS = BUNDLE + '.widgets';  // the home-screen widgets (ios/App/ShiWidgets), signed on their own; no capability needed
const { ASC_KEY_P8, ASC_KEY_ID, ASC_ISSUER_ID } = process.env;
if (!ASC_KEY_P8 || !ASC_KEY_ID || !ASC_ISSUER_ID) {
  console.error('Missing ASC_KEY_P8, ASC_KEY_ID or ASC_ISSUER_ID: run ~/.shicards/apple-setup.sh first.');
  process.exit(1);
}

const b64u = (b) => Buffer.from(b).toString('base64url');
function token() {
  const now = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: 'ES256', kid: ASC_KEY_ID.trim(), typ: 'JWT' }));
  const body = b64u(JSON.stringify({ iss: ASC_ISSUER_ID.trim(), iat: now, exp: now + 1200, aud: 'appstoreconnect-v1' }));
  const sig = sign('sha256', Buffer.from(`${head}.${body}`), { key: ASC_KEY_P8, dsaEncoding: 'ieee-p1363' });
  return `${head}.${body}.${b64u(sig)}`;
}

async function api(method, path, data) {
  const res = await fetch(`https://api.appstoreconnect.apple.com${path}`, {
    method,
    headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
    body: data ? JSON.stringify({ data }) : undefined,
  });
  if (res.status === 204) return null;
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const why = (json.errors || []).map((e) => `${e.title}: ${e.detail}`).join('; ') || res.statusText;
    throw new Error(`${method} ${path.split('?')[0]} failed (${res.status}): ${why}`);
  }
  return json;
}

async function bundleId(ident = BUNDLE) {
  const r = await api('GET', `/v1/bundleIds?filter[identifier]=${ident}&include=bundleIdCapabilities&limit=20`);
  const b = r.data.find((d) => d.attributes.identifier === ident);
  if (!b && ident === WIDGETS) return null;
  if (!b) throw new Error(`The app ID ${ident} is not registered: do step 3 of ~/.shicards/apple-setup.sh.`);
  const caps = (r.included || []).filter((c) => b.relationships?.bundleIdCapabilities?.data?.some((x) => x.id === c.id));
  return { id: b.id, siwa: caps.some((c) => c.attributes.capabilityType === 'APPLE_ID_AUTH') };
}

const [cmd, ...args] = process.argv.slice(2);
try {
  if (cmd === 'check') {
    const b = await bundleId();
    if (!b.siwa) throw new Error(`${BUNDLE} has no Sign In with Apple: tick it on the app ID at developer.apple.com.`);
    const apps = await api('GET', `/v1/apps?filter[bundleId]=${BUNDLE}`);
    const app = apps.data.find((a) => a.attributes.bundleId === BUNDLE);
    if (!app) throw new Error(`No app for ${BUNDLE} in App Store Connect: do step 6 of ~/.shicards/apple-setup.sh.`);
    console.log(`App ID ${BUNDLE} with Sign in with Apple; app "${app.attributes.name}" (${app.id}).`);
    if (await bundleId(WIDGETS)) console.log(`Widgets ID ${WIDGETS} registered.`);
    else {
      await api('POST', '/v1/bundleIds', { type: 'bundleIds', attributes: { identifier: WIDGETS, name: 'ShiKanji Widgets', platform: 'IOS' } });
      console.log(`Widgets ID ${WIDGETS} registered now.`);
    }
  } else if (cmd === 'cert') {
    const [csr, out] = args;
    const r = await api('POST', '/v1/certificates', {
      type: 'certificates',
      attributes: { certificateType: 'DISTRIBUTION', csrContent: readFileSync(csr, 'utf8') },
    });
    writeFileSync(out, Buffer.from(r.data.attributes.certificateContent, 'base64'));
    console.log(r.data.id);
  } else if (cmd === 'profile') {
    const [certId, name, out, which] = args;
    const b = await bundleId(which === 'widgets' ? WIDGETS : BUNDLE);
    if (!b) throw new Error(`${WIDGETS} is not registered: run "node asc.mjs check" first.`);
    const r = await api('POST', '/v1/profiles', {
      type: 'profiles',
      attributes: { name, profileType: 'IOS_APP_STORE' },
      relationships: {
        bundleId: { data: { type: 'bundleIds', id: b.id } },
        certificates: { data: [{ type: 'certificates', id: certId }] },
      },
    });
    writeFileSync(out, Buffer.from(r.data.attributes.profileContent, 'base64'));
    console.log(r.data.id);
  } else if (cmd === 'cleanup') {
    const [certId, ...profileIds] = args;
    for (const profileId of profileIds.filter(Boolean)) await api('DELETE', `/v1/profiles/${profileId}`).then(() => console.log('Profile deleted.'), (e) => console.error(e.message));
    if (certId) await api('DELETE', `/v1/certificates/${certId}`).then(() => console.log('Certificate revoked.'), (e) => console.error(e.message));
  } else {
    throw new Error('Use: check | cert | profile | cleanup');
  }
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
