import { Edit3 } from 'lucide-react';
import type { ProfileData } from '../api';
import { getInitials } from './AppShell';

export function ProfileCard({
  profile,
  editing,
  onToggleEdit,
}: {
  profile: ProfileData;
  editing: boolean;
  onToggleEdit: () => void;
}) {
  return (
    <div className="obs-command-hero">
      <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
        <span className="obs-avatar obs-avatar-lg">{getInitials(profile.user.name)}</span>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0, fontSize: '1.25rem' }}>{profile.user.name}</h2>
            <span className="obs-badge obs-badge-violet">{profile.user.role}</span>
            <span className="obs-badge obs-badge-success">{profile.user.status}</span>
          </div>
          <div className="obs-muted" style={{ marginTop: 4 }}>
            {profile.user.email}
          </div>
          <div className="obs-muted obs-mono" style={{ fontSize: '0.75rem', marginTop: 4 }}>
            Account ID: {profile.user.id.slice(0, 12)}... · Joined{' '}
            {new Date(profile.user.created_at).toLocaleDateString()}
          </div>
        </div>
      </div>

      <button type="button" className="obs-btn obs-btn-primary" onClick={onToggleEdit}>
        <Edit3 size={15} />
        {editing ? 'Cancel Edit' : 'Edit Profile'}
      </button>
    </div>
  );
}
