import { useEffect, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Link } from 'react-router-dom';
import { uploadProfilePhotoApi, removeProfilePhotoApi } from '../../services/userService.js';
import { setAuthenticatedUser } from '../../store/slices/authSlice.js';
import { Button } from './Button.jsx';
import { Modal } from './Modal.jsx';
import { ProfileAvatar } from './ProfileAvatar.jsx';
import { StatusBanner } from './StatusBanner.jsx';

export function ProfilePhotoEditor({ user }) {
  const dispatch = useDispatch();
  const canvas = useRef(null);
  const [file, setFile] = useState(null);
  const [image, setImage] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [horizontal, setHorizontal] = useState(50);
  const [vertical, setVertical] = useState(50);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [previewError, setPreviewError] = useState(false);

  useEffect(() => {
    if (!file) return undefined;
    const url = URL.createObjectURL(file);
    const picture = new Image();
    picture.onload = () => {
      if (!picture.naturalWidth || !picture.naturalHeight || picture.naturalWidth > 4096 || picture.naturalHeight > 4096) {
        setPreviewError(true);
        return;
      }
      setImage(picture);
    };
    picture.onerror = () => { setPreviewError(true); setImage(null); };
    picture.src = url;
    return () => { picture.onload = null; picture.onerror = null; URL.revokeObjectURL(url); };
  }, [file]);

  useEffect(() => {
    if (!image || !canvas.current) return;
    const context = canvas.current.getContext('2d');
    if (!context) { setPreviewError(true); return; }
    const size = Math.min(image.naturalWidth, image.naturalHeight) / zoom;
    const x = (image.naturalWidth - size) * horizontal / 100;
    const y = (image.naturalHeight - size) * vertical / 100;
    context.clearRect(0, 0, 256, 256);
    context.drawImage(image, x, y, size, size, 0, 0, 256, 256);
  }, [image, zoom, horizontal, vertical]);

  function choose(event) {
    const selected = event.target.files?.[0];
    event.target.value = '';
    if (!selected) return;
    setStatus(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(selected.type) || selected.size > 5 * 1024 * 1024) {
      setStatus({ variant: 'error', message: 'Choose a JPEG, PNG or WebP image up to 5 MB.' });
      return;
    }
    setImage(null); setPreviewError(false); setZoom(1); setHorizontal(50); setVertical(50); setFile(selected);
  }

  function cancel() { setFile(null); setImage(null); setPreviewError(false); }
  async function save() {
    if (!image || !canvas.current || busy) return;
    setBusy(true); setStatus(null);
    try {
      const blob = await new Promise(resolve => canvas.current.toBlob(resolve, 'image/webp', 0.9));
      if (!blob) throw new Error('Unable to prepare this image.');
      const updated = await uploadProfilePhotoApi(blob);
      dispatch(setAuthenticatedUser(updated));
      cancel();
      setStatus({ variant: 'success', message: 'Profile photo saved.' });
    } catch (error) {
      setStatus({ variant: 'error', message: error.message || 'Unable to save profile photo.' });
    } finally { setBusy(false); }
  }
  async function remove() {
    setBusy(true); setStatus(null);
    try {
      const updated = await removeProfilePhotoApi();
      dispatch(setAuthenticatedUser(updated));
      setConfirmRemove(false);
      setStatus({ variant: 'success', message: 'Profile photo removed.' });
    } catch (error) {
      setConfirmRemove(false);
      setStatus({ variant: 'error', message: error.message || 'Unable to remove profile photo.' });
    } finally { setBusy(false); }
  }

  return <section aria-label="Profile photo" className="rounded-2xl bg-primary p-5 text-white shadow-card sm:p-7">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <ProfileAvatar user={user} className="h-20 w-20 text-headline-lg ring-4 ring-white/30" />
      <div className="min-w-0 flex-1">
        <h3 className="break-words font-headline text-headline-lg">{user?.name || 'Your profile'}</h3>
        <p className="break-all font-body text-body-md text-white/90">{user?.isDemoSession ? 'Temporary demo account' : user?.email}</p>
        <span className="mt-2 inline-flex rounded-full bg-white/20 px-3 py-1 font-label text-label-md">
          {user?.isPro ? 'Pro Member' : user?.isProExpired ? 'Pro Expired' : 'Free Plan'}
        </span>
      </div>
      {!user?.isDemoSession && !file && <div className="flex flex-wrap gap-2">
        <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl bg-white px-4 font-label text-label-lg text-primary focus-within:ring-2 focus-within:ring-white">
          {user?.hasProfilePhoto ? 'Replace photo' : 'Upload photo'}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={choose} disabled={busy} />
        </label>
        {user?.hasProfilePhoto && <button type="button" disabled={busy} onClick={() => setConfirmRemove(true)}
          className="min-h-11 rounded-xl border border-white/50 px-4 font-label text-label-lg hover:bg-white/10">Remove photo</button>}
      </div>}
    </div>
    {user?.isDemoSession && <p className="mt-4 rounded-xl bg-white/15 p-3 font-body text-body-sm">
      Demo accounts cannot change profile details, photos or passwords.{' '}
      <Link to="/register" className="font-label text-white underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">Create your own account</Link>
    </p>}
    {!user?.isDemoSession && !file && <p className="mt-3 font-body text-body-sm text-white/90">JPEG, PNG or WebP up to 5 MB.</p>}
    {file && <div className="mt-5 rounded-xl bg-surface-card p-4 text-on-surface">
      <h4 className="font-headline text-title-lg">Crop your photo</h4>
      <p className="mb-3 font-body text-body-sm text-on-surface-variant">Adjust the square preview before saving.</p>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <canvas ref={canvas} width="256" height="256" role="img" aria-label="Cropped photo preview"
          className="h-40 w-40 rounded-xl bg-surface-subtle object-cover" />
        <div className="flex flex-1 flex-col gap-2">
          {[[ 'Zoom', zoom, setZoom, 1, 3, 0.1 ], [ 'Horizontal position', horizontal, setHorizontal, 0, 100, 1 ], [ 'Vertical position', vertical, setVertical, 0, 100, 1 ]].map(([label, value, setter, min, max, step]) =>
            <label key={label} className="flex flex-col font-label text-label-md">{label}
              <input type="range" min={min} max={max} step={step} value={value} disabled={busy}
                onChange={event => setter(Number(event.target.value))} className="accent-primary" />
            </label>)}
        </div>
      </div>
      {previewError && <p role="alert" className="mt-2 text-on-expense-container">Unable to preview this image. Choose another file.</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={save} loading={busy} disabled={!image || previewError}>Save photo</Button>
        <Button variant="secondary" onClick={cancel} disabled={busy}>Cancel</Button>
      </div>
    </div>}
    <StatusBanner variant={status?.variant} message={status?.message} className="mt-3" />
    <Modal isOpen={confirmRemove} onClose={() => { if (!busy) setConfirmRemove(false); }} title="Remove profile photo?"
      footer={<><Button variant="secondary" disabled={busy} onClick={() => setConfirmRemove(false)}>Cancel</Button>
        <Button variant="danger" loading={busy} onClick={remove}>Remove photo</Button></>}>
      <p className="p-6 text-on-surface-variant">Your initials will appear in the header instead.</p>
    </Modal>
  </section>;
}
