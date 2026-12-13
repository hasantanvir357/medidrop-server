// TEMPORARY verification script — deleted after the check.
import 'dotenv/config';
import mongoose from 'mongoose';
import connectDB, { authDb, mongoClient } from '../db.js';
import Medicine from '../models/Medicine.js';
import Order from '../models/Order.js';

await connectDB();

const BASE = 'http://localhost:5000';
const AUTH_ORIGIN = process.env.CLIENT_URL || 'http://localhost:3000';
const EMAIL = 'strip-check@medidrop.dev';
const PASSWORD = 'Test1234!';
const results = [];
const check = (label, cond, extra = '') => {
  results.push(`${cond ? 'PASS' : 'FAIL'}  ${label}${extra ? ' — ' + extra : ''}`);
};

const post = async (path, body, cookie = '', withOrigin = false) => {
  const res = await fetch(BASE + path, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(withOrigin ? { origin: AUTH_ORIGIN } : {}),
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  });
  const setCookie = res.headers.getSetCookie?.() || [];
  const cookieJar = setCookie.map((c) => c.split(';')[0]).join('; ');
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, json, cookie: cookieJar };
};

const get = async (path, cookie = '') => {
  const res = await fetch(BASE + path, { headers: cookie ? { cookie } : {} });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, json };
};

const stockOf = async (id) => (await get(`/api/medicines/${id}`)).json?.stock;

// --- 1. search -----------------------------------------------------------
const up = await get('/api/medicines?search=PAR');
const byGeneric = up.json || [];
check('search matches genericName partially, case-insensitive', byGeneric.length > 0 && byGeneric.every((m) => (m.name + m.genericName).toLowerCase().includes('par')),
  `count=${byGeneric.length}`);
check('search=PAR behaves like search=par', byGeneric.length === (await get('/api/medicines?search=par')).json?.length,
  `${byGeneric.length} vs ${(await get('/api/medicines?search=par')).json?.length}`);
const byName = (await get('/api/medicines?search=ace')).json || [];
check('search matches name partially', byName.some((m) => m.name.toLowerCase().includes('ace')), `count=${byName.length}`);
const nap = (await get('/api/medicines?search=Nap')).json || [];
check('related generic medicines returned together', nap.some((m) => m.genericName === 'Paracetamol') && nap.some((m) => m.name.startsWith('Napa')),
  nap.map((m) => m.name).slice(0, 4).join(', '));
check('no match -> empty array', (await get('/api/medicines?search=zzznope')).json?.length === 0);

// --- auth ---------------------------------------------------------------
let cookie = '';
let signup = await post('/api/auth/sign-up/email', { name: 'Strip Check', email: EMAIL, password: PASSWORD }, '', true);
cookie = signup.cookie;
if (signup.status >= 400) {
  const signin = await post('/api/auth/sign-in/email', { email: EMAIL, password: PASSWORD }, '', true);
  cookie = signin.cookie;
  check('auth session obtained', signin.status < 400 && !!cookie, `signin ${signin.status}`);
} else {
  check('auth session obtained', signup.status < 400 && !!cookie, `signup ${signup.status}`);
}

// --- pick medicine ------------------------------------------------------
const med = (await get('/api/medicines?search=ace')).json.find((m) => m.stock >= 200) ||
  (await get('/api/medicines?search=ace')).json[0];
const start = await stockOf(med._id);
const price = med.price;
const addr = { deliveryAddress: '12 Test St' };

// --- 2a. unit mode (default) -------------------------------------------
let r = await post('/api/orders', { items: [{ medicineId: med._id, quantity: 3 }], ...addr }, cookie);
check('unit mode -> 201', r.status === 201, `got ${r.status} ${JSON.stringify(r.json)}`);
check('unit mode: stock -3', (await stockOf(med._id)) === start - 3, `got ${await stockOf(med._id)}`);
check('unit mode: item quantity=3, units=3, mode=unit', r.json?.order?.items?.[0]?.quantity === 3 && r.json?.order?.items?.[0]?.units === 3 && r.json?.order?.items?.[0]?.mode === 'unit',
  JSON.stringify(r.json?.order?.items?.[0]));
check('unit mode: total = price * 3', r.json?.order?.totalAmount === price * 3, `got ${r.json?.order?.totalAmount}`);
check('unit mode: stocks[] reflects after-deduction stock', r.json?.stocks?.[0]?.stock === start - 3, `got ${r.json?.stocks?.[0]?.stock}`);

// --- 2b. strip mode, default unitsPerStrip = 10 ------------------------
r = await post('/api/orders', { items: [{ medicineId: med._id, quantity: 2, mode: 'strip' }], ...addr }, cookie);
check('strip mode (default ups) -> 201', r.status === 201, `got ${r.status}`);
check('strip mode: unitsPerStrip defaults to 10', r.json?.order?.items?.[0]?.unitsPerStrip === 10, `got ${r.json?.order?.items?.[0]?.unitsPerStrip}`);
check('strip mode: units = 2 * 10 = 20', r.json?.order?.items?.[0]?.units === 20, `got ${r.json?.order?.items?.[0]?.units}`);
check('strip mode: stock -20', (await stockOf(med._id)) === start - 23, `got ${await stockOf(med._id)} (expected ${start - 23})`);
check('strip mode: total = price * 20', r.json?.order?.totalAmount === price * 20, `got ${r.json?.order?.totalAmount}`);

// --- 2c. strip mode, explicit unitsPerStrip ----------------------------
r = await post('/api/orders', { items: [{ medicineId: med._id, quantity: 3, mode: 'strip', unitsPerStrip: 4 }], ...addr }, cookie);
check('strip mode (ups=4) -> 201', r.status === 201, `got ${r.status}`);
check('strip mode: units = 3 * 4 = 12', r.json?.order?.items?.[0]?.units === 12 && r.json?.order?.items?.[0]?.unitsPerStrip === 4,
  JSON.stringify(r.json?.order?.items?.[0]));
check('strip mode: stock -12', (await stockOf(med._id)) === start - 35, `got ${await stockOf(med._id)} (expected ${start - 35})`);

// --- 2d. invalid unitsPerStrip falls back to 10 ------------------------
r = await post('/api/orders', { items: [{ medicineId: med._id, quantity: 1, mode: 'strip', unitsPerStrip: 0 }], ...addr }, cookie);
check('unitsPerStrip=0 falls back to 10', r.status === 201 && r.json?.order?.items?.[0]?.units === 10,
  `status=${r.status} units=${r.json?.order?.items?.[0]?.units}`);
check('fallback deducted 10 units', (await stockOf(med._id)) === start - 45, `got ${await stockOf(med._id)} (expected ${start - 45})`);

// --- 2e. mixed strip + unit in one order (different medicines) ---------
const med2 = (await get('/api/medicines?search=nap')).json[0];
const start2 = await stockOf(med2._id);
r = await post('/api/orders', { items: [
    { medicineId: med._id, quantity: 1, mode: 'strip', unitsPerStrip: 5 },
    { medicineId: med2._id, quantity: 4 },
  ], ...addr }, cookie);
check('mixed strip+unit order -> 201', r.status === 201, `got ${r.status}`);
check('mixed: strip line deducted 5, unit line 4',
  (await stockOf(med._id)) === start - 50 && (await stockOf(med2._id)) === start2 - 4,
  `med=${await stockOf(med._id)} med2=${await stockOf(med2._id)}`);
check('mixed: both lines stored', r.json?.order?.items?.length === 2 &&
  r.json?.order?.items?.[0]?.units === 5 && r.json?.order?.items?.[1]?.units === 4,
  JSON.stringify(r.json?.order?.items));

// --- 2f. oversell rejected, stock untouched ---------------------------
const beforeOversell = await stockOf(med._id);
r = await post('/api/orders', { items: [{ medicineId: med._id, quantity: 9999, mode: 'strip' }], ...addr }, cookie);
check('oversell strip -> 400', r.status === 400, `got ${r.status}`);
check('oversell message reports available stock', /Insufficient stock/i.test(r.json?.message || ''), r.json?.message);
check('stock unchanged after oversell', (await stockOf(med._id)) === beforeOversell, `got ${await stockOf(med._id)}`);

// --- 2g. rollback: first line ok, second line short -------------------
const beforeRollback = await stockOf(med._id);
r = await post('/api/orders', { items: [
    { medicineId: med._id, quantity: 2, mode: 'strip' },
    { medicineId: med2._id, quantity: 999999 },
  ], ...addr }, cookie);
check('partially-failing order -> 400', r.status === 400, `got ${r.status}`);
check('rolled back the first line deduction', (await stockOf(med._id)) === beforeRollback, `got ${await stockOf(med._id)} expected ${beforeRollback}`);

// --- 2h. invalid mode --------------------------------------------------
r = await post('/api/orders', { items: [{ medicineId: med._id, quantity: 1, mode: 'box' }], ...addr }, cookie);
check('invalid mode -> 400', r.status === 400, `got ${r.status} ${r.json?.message}`);

// --- 2i. concurrency: stock never negative -----------------------------
const beforeConc = await stockOf(med._id);
const conc = await Promise.all(Array.from({ length: 4 }, () =>
  post('/api/orders', { items: [{ medicineId: med._id, quantity: 5, mode: 'strip' }], ...addr }, cookie)));
const ok = conc.filter((x) => x.status === 201).length;
const afterConc = await stockOf(med._id);
check('concurrent strip orders keep stock >= 0', afterConc >= 0, `stock=${afterConc}`);
check('concurrent strip orders deduct exactly 50 per success', afterConc === beforeConc - ok * 50,
  `stock=${afterConc}, 201s=${ok}, expected ${beforeConc - ok * 50}`);

// --- cleanup -----------------------------------------------------------
await Medicine.updateOne({ _id: med._id }, { $set: { stock: start } });
await Medicine.updateOne({ _id: med2._id }, { $set: { stock: start2 } });
const cleaned = await Order.deleteMany({ userEmail: EMAIL });
const users = await authDb.collection('user').find({ email: EMAIL }).toArray();
const userIds = users.map((u) => u._id);
if (userIds.length) {
  await authDb.collection('session').deleteMany({ userId: { $in: userIds } }).catch(() => {});
  await authDb.collection('account').deleteMany({ userId: { $in: userIds } }).catch(() => {});
}
await authDb.collection('user').deleteMany({ email: EMAIL }).catch(() => {});
check('cleanup restored both stocks', (await stockOf(med._id)) === start && (await stockOf(med2._id)) === start2,
  `med=${await stockOf(med._id)} med2=${await stockOf(med2._id)}`);
console.log(`cleanup: removed ${cleaned.deletedCount} test orders`);

console.log('\n' + results.join('\n'));
console.log(`\n${results.filter((x) => x.startsWith('PASS')).length}/${results.length} passed`);
await mongoose.disconnect();
await mongoClient.close();
process.exit(results.some((x) => x.startsWith('FAIL')) ? 1 : 0);
