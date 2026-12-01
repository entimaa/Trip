// API tests for registration, login and the full forgot-password flow.
// They need a THROW-AWAY database — never your real one. Run with:
//   TEST_MONGO_URI="mongodb://127.0.0.1:27017/tripstep_test" npm test
// Without TEST_MONGO_URI these tests are skipped.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-that-is-long-enough-for-jwt-signing';
const test = require('node:test');
const assert = require('node:assert/strict');

const uri = process.env.TEST_MONGO_URI;
const skip = !uri
  ? 'Set TEST_MONGO_URI to run API tests'
  : /tripstep$/i.test(uri)
    ? 'Refusing to run on a database named "tripstep" — use a separate test database'
    : false;

test('auth & password reset API', { skip }, async (t) => {
  const mongoose = require('mongoose');
  const app = require('../app');
  const User = require('../models/User');
  await mongoose.connect(uri);
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const call = async (method, path, body, token) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  };
  const email = `test.${Date.now()}@example.com`;

  t.after(async () => {
    await User.deleteOne({ email }); // remove only the user this test created
    server.close();
    await mongoose.disconnect();
  });

  await t.test('rejects a weak password on register', async () => {
    const r = await call('POST', '/auth/register', { name: 'Test User', email, password: 'abc' });
    assert.equal(r.status, 400);
  });

  let token;
  await t.test('registers and logs in', async () => {
    const r = await call('POST', '/auth/register', { name: 'Test User', email, password: 'Travel2026' });
    assert.equal(r.status, 201);
    const login = await call('POST', '/auth/login', { email, password: 'Travel2026' });
    assert.equal(login.status, 200);
    token = login.body.token;
    assert.ok(token);
  });

  await t.test('wrong password returns 401', async () => {
    const r = await call('POST', '/auth/login', { email, password: 'Wrong1234' });
    assert.equal(r.status, 401);
  });

  await t.test('forgot-password gives the same answer for unknown emails', async () => {
    const unknown = await call('POST', '/auth/forgot-password', { email: 'nobody.here@example.com' });
    assert.equal(unknown.status, 200);
    assert.equal(unknown.body.devCode, undefined);
  });

  let code;
  await t.test('forgot-password creates a code (shown in dev because email is skipped)', async () => {
    const r = await call('POST', '/auth/forgot-password', { email });
    assert.equal(r.status, 200);
    code = r.body.devCode;
    assert.match(code, /^\d{6}$/);
  });

  await t.test('wrong code counts attempts', async () => {
    const wrong = code === '000000' ? '111111' : '000000';
    const r = await call('POST', '/auth/verify-reset-code', { email, code: wrong });
    assert.equal(r.status, 400);
    assert.equal(r.body.attemptsLeft, 4);
  });

  await t.test('correct code verifies and resets the password', async () => {
    await new Promise((resolve) => setTimeout(resolve, 1100)); // token "iat" has 1-second precision
    const v = await call('POST', '/auth/verify-reset-code', { email, code });
    assert.equal(v.status, 200);
    const reset = await call('POST', '/auth/reset-password', { email, code, newPassword: 'NewTrip2027' });
    assert.equal(reset.status, 200);
  });

  await t.test('code cannot be reused', async () => {
    const r = await call('POST', '/auth/reset-password', { email, code, newPassword: 'Another2028' });
    assert.equal(r.status, 400);
  });

  await t.test('old session is signed out, new password works', async () => {
    const me = await call('GET', '/auth/me', null, token);
    assert.equal(me.status, 401);
    const oldLogin = await call('POST', '/auth/login', { email, password: 'Travel2026' });
    assert.equal(oldLogin.status, 401);
    const newLogin = await call('POST', '/auth/login', { email, password: 'NewTrip2027' });
    assert.equal(newLogin.status, 200);
  });

  await t.test('code is cancelled after 5 wrong attempts', async () => {
    await User.updateOne({ email }, { $unset: { resetPasswordRequestedAt: 1 } });
    const r = await call('POST', '/auth/forgot-password', { email });
    const good = r.body.devCode;
    const wrong = good === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i += 1) await call('POST', '/auth/verify-reset-code', { email, code: wrong });
    const after = await call('POST', '/auth/verify-reset-code', { email, code: good });
    assert.notEqual(after.status, 200);
  });
});
