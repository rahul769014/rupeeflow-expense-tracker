import { randomUUID } from 'node:crypto';
import User from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { processProfileImage } from './profileImageService.js';
import { deletePhoto, readPhoto, storePhoto } from './cloudinaryPhotoStore.js';
import { toUserDto } from './userService.js';

const RESERVATION_MS = 15 * 60 * 1000;
const conflict = () => new AppError('Your profile changed. Please try again.', 409);

export async function uploadProfilePhoto(userId, buffer) {
  const bytes = await processProfileImage(buffer);
  const publicId = 'rupeeflow/profile-photos/' + randomUUID();
  // Reserve cleanup before contacting the provider, including on process crashes.
  const user = await User.findOneAndUpdate(
    { _id: userId, isDemoSession: { $ne: true }, 'photoCleanup.19': { $exists: false } },
    { $push: { photoCleanup: { publicId, notBefore: new Date(Date.now() + RESERVATION_MS) } } },
    { returnDocument: 'after' }
  ).select('+photoCleanup');
  if (!user) throw conflict();
  const previous = user.profilePhoto?.publicId || null;
  const photo = { ...await storePhoto(publicId, bytes), revision: randomUUID() };
  const update = { $set: { profilePhoto: photo } };
  if (previous) update.$push = { photoCleanup: { publicId: previous, notBefore: new Date() } };
  const updated = await User.findOneAndUpdate({
    _id: userId, isDemoSession: { $ne: true }, 'profilePhoto.publicId': previous,
    photoCleanup: { $elemMatch: { publicId, notBefore: { $gt: new Date() } } },
  }, update, { returnDocument: 'after' });
  if (!updated) throw conflict();
  // The reservation is safe to remove after promotion. A crash leaves it for the sweeper.
  await User.updateOne({ _id: userId }, { $pull: { photoCleanup: { publicId } } }).catch(() => {});
  return toUserDto(updated);
}

export async function removeProfilePhoto(userId) {
  const user = await User.findOne({ _id: userId, isDemoSession: { $ne: true } });
  if (!user) throw conflict();
  if (!user.profilePhoto?.publicId) return toUserDto(user);
  const publicId = user.profilePhoto.publicId;
  const updated = await User.findOneAndUpdate(
    { _id: userId, 'profilePhoto.publicId': publicId, isDemoSession: { $ne: true } },
    { $set: { profilePhoto: null }, $push: { photoCleanup: { publicId, notBefore: new Date() } } },
    { returnDocument: 'after' }
  );
  if (!updated) throw conflict();
  return toUserDto(updated);
}

export async function getProfilePhoto(userId) {
  const user = await User.findOne({ _id: userId }).select('profilePhoto');
  if (!user?.profilePhoto?.publicId) throw new AppError('Profile photo not found.', 404);
  return readPhoto(user.profilePhoto);
}

// Deletion is retried on later passes. Never delete the current photo.
export async function cleanProfilePhotos() {
  const now = new Date();
  const users = await User.find({ 'photoCleanup.notBefore': { $lte: now } })
    .select('_id profilePhoto +photoCleanup').limit(25);
  for (const user of users) {
    for (const item of user.photoCleanup.filter(entry => entry.notBefore <= now)) {
      try {
        const current = await User.findOne({ _id: user._id }).select('profilePhoto');
        if (!current) continue;
        if (current.profilePhoto?.publicId !== item.publicId) await deletePhoto(item.publicId);
        await User.updateOne({ _id: user._id }, { $pull: { photoCleanup: { publicId: item.publicId } } });
      } catch { /* Retain the entry for the next pass. */ }
    }
  }
}
