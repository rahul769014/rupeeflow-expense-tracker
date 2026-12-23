import { useState } from 'react';
import { profilePhotoUrl } from '../../services/userService.js';

function initials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'U';
  return (parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts.at(-1)[0]).toUpperCase();
}

function AvatarImage({ user, className }) {
  const [failed, setFailed] = useState(false);
  return <span aria-hidden="true" className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-primary-container font-label text-on-primary-container ${className}`}>
    {user?.hasProfilePhoto && user?.profilePhotoRevision && !failed
      ? <img src={profilePhotoUrl(user.profilePhotoRevision)} alt="" className="h-full w-full object-cover" onError={() => setFailed(true)} />
      : initials(user?.name)}
  </span>;
}

export function ProfileAvatar({ user, className = 'h-11 w-11 text-label-lg' }) {
  return <AvatarImage key={user?.profilePhotoRevision || 'initials'} user={user} className={className} />;
}
