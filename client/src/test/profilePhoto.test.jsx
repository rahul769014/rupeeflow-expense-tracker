import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProfileAvatar } from '../components/common/ProfileAvatar.jsx';
import { ProfilePhotoEditor } from '../components/common/ProfilePhotoEditor.jsx';
import { createAppStore } from '../store/store.js';
import { removeProfilePhotoApi, uploadProfilePhotoApi } from '../services/userService.js';

vi.mock('../services/userService.js', async importOriginal => ({
  ...await importOriginal(),
  uploadProfilePhotoApi: vi.fn(),
  removeProfilePhotoApi: vi.fn(),
}));

const user = { name: 'Test Student', email: 'student@example.test', hasProfilePhoto: false };
function mount(account = user) {
  const store = createAppStore();
  render(<Provider store={store}><MemoryRouter><ProfilePhotoEditor user={account} /></MemoryRouter></Provider>);
  return store;
}
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('profile photo UI', () => {
  it('shows a read-only notice for demo accounts', () => {
    mount({ ...user, isDemoSession: true });
    expect(screen.getByText(/demo accounts cannot change/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create your own account' })).toHaveAttribute('href', '/register');
    expect(screen.queryByLabelText('Upload photo')).not.toBeInTheDocument();
  });
  it('rejects unsupported files before preview', () => {
    mount();
    fireEvent.change(screen.getByLabelText('Upload photo'), {
      target: { files: [new File(['bad'], 'bad.svg', { type: 'image/svg+xml' })] },
    });
    expect(screen.getByRole('alert')).toHaveTextContent('JPEG, PNG or WebP');
  });
  it('previews, crops and saves a selected image', async () => {
    const create = vi.fn(() => 'blob:test');
    const revoke = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }));
    vi.stubGlobal('Image', class {
      naturalWidth = 400;
      naturalHeight = 300;
      set src(value) { if (value) queueMicrotask(() => this.onload?.()); }
    });
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ clearRect: vi.fn(), drawImage });
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(callback => callback(new Blob(['webp'], { type: 'image/webp' })));
    uploadProfilePhotoApi.mockResolvedValue({ ...user, hasProfilePhoto: true, profilePhotoRevision: 'revision' });
    const store = mount();
    fireEvent.change(screen.getByLabelText('Upload photo'), {
      target: { files: [new File(['image'], 'photo.png', { type: 'image/png' })] },
    });
    await waitFor(() => expect(drawImage).toHaveBeenCalled());
    fireEvent.change(screen.getByLabelText('Zoom'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save photo' }));
    expect(await screen.findByText('Profile photo saved.')).toBeInTheDocument();
    expect(store.getState().auth.user.hasProfilePhoto).toBe(true);
    await waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:test'));
  });
  it('confirms removal and falls back to initials if delivery fails', async () => {
    const withPhoto = { ...user, hasProfilePhoto: true, profilePhotoRevision: 'revision' };
    removeProfilePhotoApi.mockResolvedValue(user);
    mount(withPhoto);
    fireEvent.click(screen.getByRole('button', { name: 'Remove photo' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove photo' }));
    await waitFor(() => expect(removeProfilePhotoApi).toHaveBeenCalled());
    const { container } = render(<ProfileAvatar user={withPhoto} />);
    fireEvent.error(container.querySelector('img'));
    expect(container).toHaveTextContent('TS');
  });
});
