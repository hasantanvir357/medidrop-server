// TEMPORARY verification script — deleted after the check.
import 'dotenv/config';
import mongoose from 'mongoose';
import connectDB, { authDb, mongoClient } from '../db.js';
import Medicine from '../models/Medicine.js';
import Order from '../models/Order.js';

await connectDB();

const BASE = 'http://localhost:5000';
const EMAIL = 'stock-check@medidrop.dev';
const PASSWORD = 'Test1234!';
const results = [];
const check = (label, cond, extra = '') => {
  results.push(`${cond ? 'PASS' : 'FAIL'}  ${label}${extra ? ' — ' + extra : ''}`);
};

const post = async (path, body, cookie = '') => {
  const res = await fetch(BASE + path, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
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

// --- auth: sign up (or sign in) a throwaway user -------------------------
let cookie = '';
let signup = await post('/api/auth/sign-up/email', { name: 'Stock Check', email: EMAIL, password: PASSWORD });
cookie = signup.cookie;
if (signup.status >= 400) {
  const signin = await post('/api/auth/sign-in/email', { email: EMAIL, password: PASSWORD });
  cookie = signin.cookie;
  check('auth session obtained', signin.status < 400 && !!cookie, `signin ${signin.status}`);
} else {
  check('auth session obtained', signup.status < 400 && !!cookie, `signup ${signup.status}`);
}

const unauth = await post('/api/orders', { items: [], deliveryAddress: 'x' });
check('unauthenticated order rejected', unauth.status === 401, `got ${unauth.status}`);

// --- pick a medicine with stock ----------------------------------------
const list = await get('/api/medicines?search=ace');
const med = (list.json || []).find((m) => m.stock >= 5);
if (!med) { console.log('No medicine with stock >= 5 found'); process.exit(1); }
const before = med.stock;

// --- valid order: qty 2 --------------------------------------------------
const order1 = await post(
  '/api/orders',
  { items: [{ medicineId: med._id, quantity: 2 }], deliveryAddress: '12 Test St' },
  cookie
);
check('valid order -> 201', order1.status === 201, `got ${order1.status} ${JSON.stringify(order1.json)}`);
check('response has order + stocks', !!(order1.json?.order?._id && Array.isArray(order1.json?.stocks)));
check('stocks reflect after-deduction value', order1.json?.stocks?.[0]?.stock === before - 2,
  `expected ${before - 2}, got ${order1.json?.stocks?.[0]?.stock}`);
check('order total = price * 2', order1.json?.order?.totalAmount === med.price * 2,
  `expected ${med.price * 2}, got ${order1.json?.order?.totalAmount}`);

const after1 = await get(`/api/medicines/${med._id}`);
check('DB stock decremented by 2', after1.json?.stock === before - 2, `got ${after1.json?.stock}`);

// --- duplicate line items collapse --------------------------------------
const orderDup = await post(
  '/api/orders',
  { items: [
      { medicineId: med._id, quantity: 1 },
      { medicineId: med._id, quantity: 1 },
    ],
    deliveryAddress: '12 Test St' },
  cookie
);
check('duplicate items -> 201 with combined qty', orderDup.status === 201 && orderDup.json?.order?.items?.[0]?.quantity === 2,
  `got ${orderDup.status} qty=${orderDup.json?.order?.items?.[0]?.quantity}`);
const after2 = await get(`/api/medicines/${med._id}`);
check('DB stock decremented by 2 more', after2.json?.stock === before - 4, `got ${after2.json?.stock}`);

// --- oversell rejected, stock untouched ---------------------------------
const order3 = await post(
  '/api/orders',
  { items: [{ medicineId: med._id, quantity: 999999 }], deliveryAddress: '12 Test St' },
  cookie
);
check('oversell -> 400', order3.status === 400, `got ${order3.status} ${JSON.stringify(order3.json)}`);
check('oversell message mentions stock', /Insufficient stock/i.test(order3.json?.message || ''), order3.json?.message);
const after3 = await get(`/api/medicines/${med._id}`);
check('stock unchanged after oversell', after3.json?.stock === before - 4, `got ${after3.json?.stock}`);

// --- concurrent orders never drive stock negative ------------------------
const concurrency = await Promise.all(
  Array.from({ length: 6 }, () =>
    post('/api/orders', { items: [{ medicineId: med._id, quantity: 3 }], deliveryAddress: '12 Test St' }, cookie)
  )
);
const okCount = concurrency.filter((r) => r.status === 201).length;
const after4 = await get(`/api/medicines/${med._id}`);
check('concurrent orders keep stock >= 0', after4.json?.stock >= 0, `stock=${after4.json?.stock}`);
check('only stock-backed orders succeeded', after4.json?.stock === before - 4 - okCount * 3,
  `stock=${after4.json?.stock}, 201s=${okCount}`);

// --- bad requests --------------------------------------------------------
check('empty items -> 400', (await post('/api/orders', { items: [], deliveryAddress: 'x' }, cookie)).status === 400);
check('bad medicineId -> 400', (await post('/api/orders', { items: [{ medicineId: 'nope', quantity: 1 }], deliveryAddress: 'x' }, cookie)).status === 400);
check('missing address -> 400', (await post('/api/orders', { items: [{ medicineId: med._id, quantity: 1 }] }, cookie)).status === 400);
const notFound = await post('/api/orders', { items: [{ medicineId: 'aaaaaaaaaaaaaaaaaaaaaaaa', quantity: 1 }], deliveryAddress: 'x' }, cookie);
check('unknown medicine -> 404', notFound.status === 404, `got ${notFound.status}`);

// --- cleanup: restore stock, remove test data ---------------------------
await Medicine.updateOne({ _id: med._id }, { $set: { stock: before } });
const cleaned = await Order.deleteMany({ userEmail: EMAIL });
const users = await authDb.collection('user').find({ email: EMAIL }).toArray();
const userIds = users.map((u) => u._id);
if (userIds.length) {
  await authDb.collection('session').deleteMany({ userId: { $in: userIds } }).catch(() => {});
  await authDb.collection('account').deleteMany({ userId: { $in: userIds } }).catch(() => {});
}
await authDb.collection('user').deleteMany({ email: EMAIL }).catch(() => {});
check('cleanup restored stock', (await get(`/api/medicines/${med._id}`)).json?.stock === before);
console.log(`cleanup: removed ${cleaned.deletedCount} test orders`);

console.log('\n' + results.join('\n'));
console.log(`\n${results.filter((r) => r.startsWith('PASS')).length}/${results.length} passed`);
await mongoose.disconnect();
await mongoClient.close();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
