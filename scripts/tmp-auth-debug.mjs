const BASE = 'http://localhost:5000';
const body = JSON.stringify({ name: 'Stock Check', email: 'stock-check@medidrop.dev', password: 'Test1234!' });

const attempt = async (label, headers) => {
  const res = await fetch(BASE + '/api/auth/sign-up/email', { method: 'POST', headers, body });
  console.log(label, res.status, [...res.headers.entries()].filter(([k]) => k === 'set-cookie'));
  console.log('  body:', (await res.text()).slice(0, 300));
};

await attempt('no-origin', { 'content-type': 'application/json' });
await attempt('origin-local', { 'content-type': 'application/json', origin: 'http://localhost:3000' });
