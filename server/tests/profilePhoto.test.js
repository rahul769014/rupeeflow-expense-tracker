import { loginTestUser } from './authTestSession.js';
import mongoose from 'mongoose';
import request from 'supertest';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import app from '../src/app.js';
import User from '../src/models/User.js';
import { processProfileImage } from '../src/services/profileImageService.js';
import { cleanProfilePhotos } from '../src/services/profilePhotoService.js';
import { deletePhoto, readPhoto, storePhoto } from '../src/services/cloudinaryPhotoStore.js';
import { DEMO_USER_CREDENTIALS } from '../src/seeds/seedCategories.js';

vi.mock('../src/services/cloudinaryPhotoStore.js', () => ({
  storePhoto: vi.fn(async publicId => ({ publicId, version: 123 })),
  readPhoto: vi.fn(async () => Buffer.from('test-webp')),
  deletePhoto: vi.fn(async () => {}),
}));

const png = () => sharp({ create: { width: 400, height: 300, channels: 3, background: '#6832da' } }).png().toBuffer();
const isolated = process.env.NODE_ENV === 'test' &&
  process.env.PAYMENT_TEST_MONGO_URI === 'mongodb://127.0.0.1:27028/rupeeflow_test?replicaSet=paymentTest';

describe('profile image validation', () => {
  it('re-encodes supported content as a metadata-free square WebP', async () => {
    const output = await processProfileImage(await png());
    const metadata = await sharp(output).metadata();
    expect(metadata).toMatchObject({ format: 'webp', width: 256, height: 256 });
    expect(metadata.exif).toBeUndefined();
  });
  it('rejects invalid, oversized and excessive-dimension images', async () => {
    await expect(processProfileImage(Buffer.from('<svg/>'))).rejects.toMatchObject({ statusCode: 400 });
    await expect(processProfileImage(Buffer.alloc(5 * 1024 * 1024 + 1))).rejects.toMatchObject({ statusCode: 400 });
    const wide = await sharp({ create: { width: 4097, height: 1, channels: 3, background: 'red' } }).png().toBuffer();
    await expect(processProfileImage(wide)).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe.skipIf(!isolated)('isolated profile photo API', () => {
  const ids = [];
  let first, second, token;
  async function csrf(agent) {
    return (await agent.get('/api/auth/csrf-token').expect(200)).body.data.csrfToken;
  }
  async function register() {
    const agent = request.agent(app);
    const t = await csrf(agent);
    const email = 'photo-' + crypto.randomUUID() + '@example.com';
    const response = await agent.post('/api/auth/register').set('X-CSRF-Token', t).send({
      name: 'Photo Tester', email,
      password: 'Password123', confirmPassword: 'Password123',
    }).expect(201);
    ids.push(response.body.data.user.id);
    await loginTestUser(agent, email, 'Password123', t);
    return agent;
  }
  beforeAll(async () => {
    await mongoose.connect('mongodb://127.0.0.1:27028/rupeeflow_profile_test?replicaSet=paymentTest');
    if (mongoose.connection.name !== 'rupeeflow_profile_test') throw Error('Invalid test database');
    first = await register(); second = await register(); token = await csrf(first);
  });
  afterAll(async () => {
    if (mongoose.connection.name === 'rupeeflow_profile_test') await User.deleteMany({ _id: { $in: ids } });
    await mongoose.disconnect();
  });
  it('requires authentication and CSRF and rejects disguised files', async () => {
    await request(app).post('/api/users/profile-photo').attach('photo', await png(), 'p.png').expect(401);
    await first.post('/api/users/profile-photo').attach('photo', await png(), 'p.png').expect(403);
    await first.post('/api/users/profile-photo').set('X-CSRF-Token', token)
      .attach('photo', Buffer.from('<svg/>'), { filename: 'p.png', contentType: 'image/png' }).expect(400);
    await first.post('/api/users/profile-photo').set('X-CSRF-Token', token)
      .attach('photo', Buffer.alloc(5 * 1024 * 1024 + 1), 'p.png').expect(400);
  });
  it('uploads, isolates retrieval, replaces and removes with durable cleanup', async () => {
    const uploaded = await first.post('/api/users/profile-photo').set('X-CSRF-Token', token)
      .attach('photo', await png(), 'p.png').expect(200);
    expect(uploaded.body.data.user).toMatchObject({ hasProfilePhoto: true });
    expect(JSON.stringify(uploaded.body)).not.toContain('rupeeflow/profile-photos/');
    await first.get('/api/users/profile-photo').expect('Content-Type', /image\/webp/).expect(200);
    await second.get('/api/users/profile-photo').expect(404);
    const replaced = await first.post('/api/users/profile-photo').set('X-CSRF-Token', token)
      .attach('photo', await png(), 'p.png').expect(200);
    expect(replaced.body.data.user.profilePhotoRevision).not.toBe(uploaded.body.data.user.profilePhotoRevision);
    await cleanProfilePhotos();
    expect(deletePhoto).toHaveBeenCalled();
    await first.delete('/api/users/profile-photo').set('X-CSRF-Token', token).expect(200);
    await first.get('/api/users/profile-photo').expect(404);
    await cleanProfilePhotos();
  });
  it('retains cleanup work after provider failures', async () => {
    vi.mocked(storePhoto).mockRejectedValueOnce(Error('provider failure'));
    await first.post('/api/users/profile-photo').set('X-CSRF-Token', token)
      .attach('photo', await png(), 'p.png').expect(500);
    expect(await User.countDocuments({ 'photoCleanup.0': { $exists: true } })).toBeGreaterThan(0);
  });
  it('blocks demo mutations', async () => {
    const demo = request.agent(app);
    const t = await csrf(demo);
    const login = await demo.post('/api/auth/login').set('X-CSRF-Token', t)
      .send({ email: DEMO_USER_CREDENTIALS.email, password: DEMO_USER_CREDENTIALS.password }).expect(200);
    const dt = login.body.data.csrfToken;
    await demo.post('/api/users/profile-photo').set('X-CSRF-Token', dt).attach('photo', await png(), 'p.png').expect(403);
    await demo.delete('/api/users/profile-photo').set('X-CSRF-Token', dt).expect(403);
    ids.push(login.body.data.user.id);
  });
});
