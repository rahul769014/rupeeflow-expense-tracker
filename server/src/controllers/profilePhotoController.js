import { asyncHandler } from '../utils/asyncHandler.js';
import { getProfilePhoto, removeProfilePhoto, uploadProfilePhoto } from '../services/profilePhotoService.js';

export const uploadPhoto = asyncHandler(async (req, res) => {
  const user = await uploadProfilePhoto(req.user.id, req.file.buffer);
  res.json({ success: true, data: { user } });
});

export const removePhoto = asyncHandler(async (req, res) => {
  const user = await removeProfilePhoto(req.user.id);
  res.json({ success: true, data: { user } });
});

export const downloadPhoto = asyncHandler(async (req, res) => {
  const bytes = await getProfilePhoto(req.user.id);
  res.set({ 'Content-Type': 'image/webp', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  res.send(bytes);
});
