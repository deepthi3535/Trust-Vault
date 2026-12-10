import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown,
  ChevronRight,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { User } from '../api';

export type NavRoute = 'overview' | 'documents' | 'shared' | 'audit' | 'profile' | 'settings';

export const ROUTE_LABELS: Record<NavRoute, string> = {
  overview: 'Overview',
  documents: 'My Documents',
  shared: 'Shared With Me',
  audit: 'Audit Trail',
  profile: 'Profile',
  settings: 'Settings',
};

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function AppSidebar({
  user,
  activeRoute,
  mobileOpen,
  onCloseMobile,
  onNavigate,
  onLogout,
}: {
  user: User;
  activeRoute: NavRoute;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onNavigate: (route: NavRoute) => void;
  onLogout: () => void;
}) {
  const navItems: Array<{ id: NavRoute; label: string; icon: JSX.Element }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard size={17} /> },
    { id: 'documents', label: 'My Documents', icon: <FileText size={17} /> },
    { id: 'shared', label: 'Shared With Me', icon: <Share2 size={17} /> },
    { id: 'audit', label: 'Audit Trail', icon: <History size={17} /> },
    { id: 'profile', label: 'Profile', icon: <UserIcon size={17} /> },
    { id: 'settings', label: 'Settings', icon: <Settings size={17} /> },
  ];

  return (
    <>
      <div
        className={`obs-backdrop ${mobileOpen ? 'open' : ''}`}
        onClick={onCloseMobile}
      />

      <aside className={`obs-sidebar ${mobileOpen ? 'open' : ''}`} aria-label="Primary navigation">
        <div>
          <div className="obs-sidebar-top">
            <button type="button" className="obs-brand" onClick={() => onNavigate('overview')}>
              <span className="obs-brand-mark">
                <ShieldCheck size={18} />
              </span>
              <div>
                <div className="obs-brand-name">TrustVault</div>
                <div className="obs-brand-sub">Obsidian Studio</div>
              </div>
            </button>
          </div>

          <nav className="obs-nav-group">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`obs-nav-item ${activeRoute === item.id ? 'active' : ''}`}
                aria-current={activeRoute === item.id ? 'page' : undefined}
                onClick={() => onNavigate(item.id)}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="obs-sidebar-footer">
          <div className="obs-user-tile">
            <span className="obs-avatar">{getInitials(user.name)}</span>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div
                style={{
                  fontSize: '0.83rem',
                  fontWeight: 600,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {user.name}
              </div>
              <div
                className="obs-muted"
                style={{
                  fontSize: '0.72rem',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {user.email}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="obs-nav-item"
            style={{ color: '#fca5a5' }}
            onClick={onLogout}
          >
            <LogOut size={16} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>
    </>
  );
}

export function AppHeader({
  user,
  breadcrumbLabel,
  mobileOpen,
  onToggleMobile,
  onSearchSubmit,
  onNavigate,
  onLogout,
}: {
  user: User;
  breadcrumbLabel: string;
  mobileOpen: boolean;
  onToggleMobile: () => void;
  onSearchSubmit: (query: string) => void;
  onNavigate: (route: NavRoute) => void;
  onLogout: () => void;
}) {
  const [searchValue, setSearchValue] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    onSearchSubmit(searchValue.trim());
  }

  return (
    <header className="obs-header">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button
          type="button"
          className="obs-btn obs-btn-sm obs-mobile-btn"
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          onClick={onToggleMobile}
        >
          {mobileOpen ? <X size={16} /> : <Menu size={16} />}
        </button>

        <nav className="obs-breadcrumbs" aria-label="Breadcrumb">
          <span>TrustVault</span>
          <ChevronRight size={14} />
          <strong>{breadcrumbLabel}</strong>
        </nav>
      </div>

      <div className="obs-header-right" ref={dropdownRef}>
        <form onSubmit={handleSearch} className="obs-header-search">
          <div className="obs-input-icon-wrap">
            <Search size={14} className="obs-input-leading" />
            <input
              aria-label="Quick search vault documents"
              className="obs-input"
              style={{ paddingTop: 7, paddingBottom: 7, fontSize: '0.82rem' }}
              type="search"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder="Search documents..."
            />
          </div>
        </form>

        <button
          type="button"
          className="obs-btn obs-btn-sm"
          style={{ borderRadius: 999, padding: '4px 10px 4px 5px' }}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          onClick={() => setMenuOpen((v) => !v)}
        >
          <span className="obs-avatar" style={{ width: 26, height: 26, fontSize: '0.7rem' }}>
            {getInitials(user.name)}
          </span>
          <span
            style={{
              maxWidth: 110,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {user.name}
          </span>
          <ChevronDown size={13} />
        </button>

        <AnimatePresence>
          {menuOpen && (
            <motion.div
              className="obs-dropdown"
              role="menu"
              initial={{ opacity: 0, y: -6, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.97 }}
              transition={{ duration: 0.14 }}
            >
              <div style={{ padding: '8px 10px', borderBottom: '1px solid var(--border)', marginBottom: 4 }}>
                <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>{user.name}</div>
                <div className="obs-muted" style={{ fontSize: '0.73rem' }}>
                  {user.email}
                </div>
              </div>
              <button
                type="button"
                className="obs-nav-item"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onNavigate('profile');
                }}
              >
                <UserIcon size={15} />
                Profile
              </button>
              <button
                type="button"
                className="obs-nav-item"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onNavigate('settings');
                }}
              >
                <Settings size={15} />
                Settings
              </button>
              <button
                type="button"
                className="obs-nav-item"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onNavigate('audit');
                }}
              >
                <History size={15} />
                Security Audit
              </button>
              <button
                type="button"
                className="obs-nav-item"
                role="menuitem"
                style={{ color: '#fca5a5' }}
                onClick={() => {
                  setMenuOpen(false);
                  onLogout();
                }}
              >
                <LogOut size={15} />
                Sign Out
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </header>
  );
}
