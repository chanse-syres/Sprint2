const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomBytes } = require('node:crypto');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const nodemailer = require('nodemailer');
const sharp = require('sharp');
const { MongoMemoryServer } = require('mongodb-memory-server-core');
const User = require('../models/User');

test('sessions, verification and profile media agree on account ownership', async t => {
  const mongo = await MongoMemoryServer.create({ instance: { ip: '127.0.0.1' },
    binary: { downloadDir: process.env.MONGOMS_DOWNLOAD_DIR || path.resolve('node_modules/.cache/mongodb-binaries') } });
  t.after(async () => { await mongoose.disconnect(); await mongo.stop(); });
  await mongoose.connect(mongo.getUri());
  await User.init();
  process.env.SESSION_SECRET = randomBytes(32).toString('hex');
  process.env.MAIL_USER = 'local@example.test';
  const codes = [];
  t.mock.method(nodemailer, 'createTransport', () => ({ sendMail: async message => {
    codes.push(message.text.match(/\d{6}$/)[0]);
  } }));
  const app = require('../app');
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  let cookie = '';
  async function request(path, body) {
    const response = await fetch(base + path, { method: body ? 'POST' : 'GET',
      redirect: 'manual', headers: cookie ? { cookie } : {}, body });
    const update = response.headers.getSetCookie()[0];
    if (update) cookie = update.split(';')[0];
    return response;
  }
  const post = (route, fields) => request(route, new URLSearchParams(fields));
  function upload(route, field, bytes, name) {
    const form = new FormData();
    form.append(field, new Blob([bytes], {type: 'image/png'}), name);
    return request(route, form);
  }
  const image = await sharp({create: {width: 3, height: 3, channels: 3, background: 'black'}}).png().toBuffer();
  assert.equal((await upload('/upload-profile-pic', 'profilePic', image, 'test.png')).status, 401);
  const account = {username: "O'Brien", password: 'local-test-password'};
  const register = await post('/register', {...account, email: 'reader@example.test', confirmPassword: account.password});
  assert.equal(register.headers.get('location'), '/verify.html');
  assert.equal(codes.length, 1);
  assert.equal((await upload('/upload-profile-pic', 'profilePic', image, 'test.png')).status, 401);
  assert.equal((await post('/login', account)).headers.get('location'), '/verify.html');
  assert.equal(codes.length, 1);

  const wrong = codes[0] === '123456' ? '654321' : '123456';
  for (let i = 0; i < 5; i++) assert.equal((await post('/verify', {code: wrong})).status, 400);
  assert.equal((await post('/verify', {code: codes[0]})).status, 400);
  await User.updateOne({username: account.username}, {$set: {verificationSentAt: new Date(0)}});
  await post('/login', account);
  assert.equal(codes.length, 2);
  await User.updateOne({username: account.username}, {$set: {verificationExpiresAt: new Date(0), verificationSentAt: new Date(0)}});
  assert.equal((await post('/verify', {code: codes[1]})).status, 400);
  await post('/login', account);
  assert.equal((await post('/verify', {code: codes.at(-1)})).headers.get('location'), '/success.html');
  assert.equal((await post('/verify', {code: codes.at(-1)})).status, 400);
  const login = await post('/login', account);
  assert.equal(login.status, 302);
  const rendered = await request('/users/' + encodeURIComponent(account.username));
  assert.equal(rendered.status, 200);
  const html = await rendered.text();
  for (const script of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)) {
    assert.doesNotMatch(script[1], /O(?:&#39;|'|%27)Brien/);
  }
  assert.notEqual(login.headers.get('location'), '/verify.html');
  const user = await User.findOne({username: account.username});
  assert.ok(user.emailVerifiedAt instanceof Date);
  assert.equal((await upload('/upload-profile-pic', 'profilePic', Buffer.from('ordinary text'), 'test.png')).status, 415);
  assert.equal((await upload('/upload-profile-pic', 'profilePic', Buffer.alloc(4*1024*1024+1), 'test.png')).status, 413);
  const types = [['/upload-profile-pic','profilePic','profilePicture'], ['/upload-banner-image','bannerImage','bannerImage']];
  for (const [route, field, property] of types) {
    assert.equal((await upload(route, field, image, 'untrusted-name.txt')).status, 302);
    const updated = await User.findById(user._id);
    const media = await request(updated[property]);
    assert.equal(media.headers.get('content-type'), 'image/webp');
    assert.equal(media.headers.get('x-content-type-options'), 'nosniff');
    assert.equal((await sharp(Buffer.from(await media.arrayBuffer())).metadata()).format, 'webp');
    const remover = field === 'profilePic' ? '/remove-profile-pic' : '/remove-banner-image';
    assert.equal((await request(remover)).status, 404);
    assert.equal((await post(remover, {})).status, 302);
    assert.equal((await request(updated[property])).status, 404);
  }
  assert.equal((await request('/uploads/desktop.ini')).status, 404);
  assert.equal((await request('/%75ploads/desktop.ini')).status, 404);
  const legacy = require('node:fs').readdirSync(path.join(__dirname,'../public/uploads')).find(n=>/\.jpg$/i.test(n));
  assert.equal((await request('/uploads/'+legacy)).headers.get('content-type'), 'image/webp');
  await User.collection.insertOne({username: 'older', email: 'older@example.test', password: await bcrypt.hash(account.password, 4)});
  const unchanged = {username: 'older', password: account.password};
  assert.equal((await post('/login', unchanged)).headers.get('location'), '/verify.html');
  assert.equal((await upload('/upload-profile-pic', 'profilePic', image, 'test.png')).status, 401);
  assert.equal((await post('/verify', {code: codes.at(-1)})).headers.get('location'), '/success.html');
  assert.equal((await post('/login', unchanged)).status, 302);
});
