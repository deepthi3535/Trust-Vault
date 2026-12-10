import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown,
  Download,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  Share2,
  ShieldAlert,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { api, ApiError, type OwnedDocument, type User } from './api';
import { AuditPage } from './AuditPage';
import { AuthPage } from './AuthPage';
import { DashboardPage, type NavRoute } from './DashboardPage';
import { DocumentsPage } from './DocumentsPage';
import { ProfileSettingsPage } from './ProfileSettingsPage';

function extractShareTokenFromPath(): string | null {
  const match = window.location.pathname.match(/^\/share\/([a-f0-9]+)$/i);
  return match ? match[1] : null;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function ShareLinkPage({ token, onBack }: { token: string; onBack: () => void }) {
  const [state, setState] = useState<{
    loading: boolean;
    error: string | null;
    doc: OwnedDocument | null;
    access: 'view' | 'download' | null;
  }>({ loading: true, error: null, doc: null, access: null });

  useEffect(() => {
    let active = true;
    api
      .resolveShareToken(token)
      .then((res) => {
        if (!active) return;
        setState({ loading: false, error: null, doc: res.document, access: res.access });
      })
      .catch((err) => {
        if (!active) return;
        setState({
          loading: false,
          error: err instanceof ApiError ? err.message : 'Unable to open share link',
          doc: null,
          access: null,
        });
      });
    return () => {
      active = false;
    };
  }, [token]);

  if (state.loading) {
    return <div className="tv-card tv-muted">Verifying share authorization on server...</div>;
  }

  if (state.error || !state.doc) {
    return (
      <div className="tv-card">
        <div className="tv-alert tv-alert-error" role="alert">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShieldAlert size={18} />
            <div>
              <strong>Access Refused</strong>
              <div>{state.error || 'Document unavailable'}</div>
            </div>
          </div>
        </div>
        <button type="button" className="tv-btn" onClick={onBack}>
          Return to Shared With Me
        </button>
      </div>
    );
  }

  const inlinePreviewable =
    state.doc.mime_type === 'application/pdf' ||
    state.doc.mime_type.startsWith('image/') ||
    state.doc.mime_type.startsWith('text/') ||
    state.doc.mime_type === 'application/json';

  return (
    <div className="tv-card">
      <div className="tv-section-header">
        <div>
          <h2>{state.doc.title}</h2>
          <div className="tv-muted">
            Shared access: <strong>{state.access === 'download' ? 'Can download' : 'View only'}</strong>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {state.access === 'download' && (
            <a
              className="tv-btn tv-btn-primary tv-btn-sm"
              href={`/api/shares/${encodeURIComponent(token)}/download`}
            >
              <Download size={14} />
              Download
            </a>
          )}
          <button type="button" className="tv-btn tv-btn-sm" onClick={onBack}>
            Back
          </button>
        </div>
      </div>

      {inlinePreviewable ? (
        <iframe
          title={state.doc.title}
          src={`/api/shares/${encodeURIComponent(token)}/view`}
          className="tv-viewer-frame"
          style={{ height: '70vh' }}
        />
      ) : (
        <div className="tv-muted" style={{ padding: '24px 0' }}>
          Binary format ({state.doc.mime_type}) cannot be rendered inline without downloading.{' '}
          {state.access === 'download'
            ? 'Use the Download button above.'
            : 'Ask the owner for Download permission to open it locally.'}
        </div>
      )}
    </div>
  );
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [route, setRoute] = useState<NavRoute>('dashboard');
  const [auditDocId, setAuditDocId] = useState<string | null>(null);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [headerSearchInput, setHeaderSearchInput] = useState('');
  const [openUploadSignal, setOpenUploadSignal] = useState(0);
  const [shareToken, setShareToken] = useState<string | null>(() => extractShareTokenFromPath());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    api
      .me()
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setCheckingAuth(false));
  }, []);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  function navigate(nextRoute: NavRoute, options?: { openUpload?: boolean }) {
    setShareToken(null);
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
    if (nextRoute !== 'audit') {
      setAuditDocId(null);
    }
    if (options?.openUpload) {
      setOpenUploadSignal((c) => c + 1);
    }
    setRoute(nextRoute);
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
  }

  function handleHeaderSearch(e: FormEvent) {
    e.preventDefault();
    setGlobalSearchQuery(headerSearchInput.trim());
    navigate('documents');
  }

  async function handleLogout() {
    await api.logout().catch(() => undefined);
    setUser(null);
    setRoute('dashboard');
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
  }

  if (checkingAuth) {
    return (
      <div className="tv-auth-right" style={{ minHeight: '100vh' }}>
        <div className="tv-muted">Verifying secure session...</div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage onAuthenticated={(u) => setUser(u)} />;
  }

  const navItems: Array<{ id: NavRoute; label: string; icon: JSX.Element }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={17} /> },
    { id: 'documents', label: 'My Documents', icon: <FileText size={17} /> },
    { id: 'shared', label: 'Shared With Me', icon: <Share2 size={17} /> },
    { id: 'audit', label: 'Audit Trail', icon: <History size={17} /> },
    { id: 'profile', label: 'Profile', icon: <UserIcon size={17} /> },
    { id: 'settings', label: 'Settings', icon: <Settings size={17} /> },
  ];

  return (
    <div className="tv-app-shell">
      <div
        className={`tv-drawer-backdrop ${mobileMenuOpen ? 'open' : ''}`}
        onClick={() => setMobileMenuOpen(false)}
      />

      {/* Refined Left Sidebar */}
      <aside className={`tv-sidebar ${mobileMenuOpen ? 'open' : ''}`} aria-label="Main navigation">
        <div>
          <div className="tv-sidebar-header">
            <button type="button" className="tv-brand" onClick={() => navigate('dashboard')}>
              <span className="tv-brand-icon">
                <ShieldCheck size={20} />
              </span>
              <div>
                <div className="tv-brand-text">
                  Trust<span className="tv-brand-accent">Vault</span>
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--muted)', fontWeight: 600 }}>
                  Security Studio
                </div>
              </div>
            </button>
          </div>

          <nav className="tv-nav-list">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`tv-nav-btn ${!shareToken && route === item.id ? 'active' : ''}`}
                aria-current={!shareToken && route === item.id ? 'page' : undefined}
                onClick={() => navigate(item.id)}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="tv-sidebar-footer">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 6px' }}>
            <span className="tv-avatar">{getInitials(user.name)}</span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.84rem', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user.name}
              </div>
              <div className="tv-muted" style={{ fontSize: '0.73rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user.email}
              </div>
            </div>
          </div>

          <button type="button" className="tv-nav-btn" onClick={handleLogout} style={{ color: 'var(--danger)' }}>
            <LogOut size={17} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="tv-workspace-main">
        <header className="tv-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              type="button"
              className="tv-btn tv-btn-sm tv-mobile-trigger"
              aria-label={mobileMenuOpen ? 'Close navigation' : 'Open navigation'}
              onClick={() => setMobileMenuOpen((v) => !v)}
            >
              {mobileMenuOpen ? <X size={16} /> : <Menu size={16} />}
            </button>

            <form onSubmit={handleHeaderSearch} className="tv-topbar-search">
              <div className="tv-input-icon-wrap">
                <Search size={15} className="tv-input-icon" />
                <input
                  aria-label="Search documents across vault"
                  className="tv-input"
                  type="search"
                  value={headerSearchInput}
                  onChange={(e) => setHeaderSearchInput(e.target.value)}
                  placeholder="Search vault documents..."
                />
              </div>
            </form>
          </div>

          <div className="tv-topbar-right" ref={dropdownRef}>
            <span className="tv-badge tv-badge-violet" style={{ display: 'inline-flex' }}>
              <ShieldCheck size={12} />
              Zero-Trust Active
            </span>

            <button
              type="button"
              className="tv-btn tv-btn-sm"
              style={{ borderRadius: 999, padding: '4px 10px 4px 5px' }}
              aria-expanded={profileMenuOpen}
              aria-haspopup="menu"
              onClick={() => setProfileMenuOpen((v) => !v)}
            >
              <span className="tv-avatar" style={{ width: 28, height: 28, fontSize: '0.72rem' }}>
                {getInitials(user.name)}
              </span>
              <span style={{ maxWidth: 110, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user.name}
              </span>
              <ChevronDown size={14} />
            </button>

            <AnimatePresence>
              {profileMenuOpen && (
                <motion.div
                  className="tv-dropdown-menu"
                  role="menu"
                  initial={{ opacity: 0, y: -6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.97 }}
                  transition={{ duration: 0.15 }}
                >
                  <div style={{ padding: '8px 10px', borderBottom: '1px solid var(--border)', marginBottom: 4 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{user.name}</div>
                    <div className="tv-muted" style={{ fontSize: '0.74rem' }}>{user.email}</div>
                  </div>
                  <button type="button" className="tv-nav-btn" role="menuitem" onClick={() => navigate('profile')}>
                    <UserIcon size={15} />
                    Profile
                  </button>
                  <button type="button" className="tv-nav-btn" role="menuitem" onClick={() => navigate('settings')}>
                    <Settings size={15} />
                    Settings
                  </button>
                  <button type="button" className="tv-nav-btn" role="menuitem" onClick={() => navigate('audit')}>
                    <History size={15} />
                    Audit Trail
                  </button>
                  <button
                    type="button"
                    className="tv-nav-btn"
                    role="menuitem"
                    style={{ color: 'var(--danger)' }}
                    onClick={handleLogout}
                  >
                    <LogOut size={15} />
                    Sign Out
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </header>

        <main className="tv-main-content">
          <AnimatePresence mode="wait">
            <motion.div
              key={shareToken ? `share-${shareToken}` : route}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
            >
              {shareToken ? (
                <ShareLinkPage token={shareToken} onBack={() => navigate('shared')} />
              ) : route === 'dashboard' ? (
                <DashboardPage user={user} onNavigate={navigate} />
              ) : route === 'documents' ? (
                <DocumentsPage
                  mode="owned"
                  initialSearch={globalSearchQuery}
                  openUploadSignal={openUploadSignal}
                  onOpenDocAudit={(docId) => {
                    setAuditDocId(docId);
                    setRoute('audit');
                  }}
                />
              ) : route === 'shared' ? (
                <DocumentsPage
                  mode="shared"
                  initialSearch=""
                  openUploadSignal={0}
                  onOpenDocAudit={(docId) => {
                    setAuditDocId(docId);
                    setRoute('audit');
                  }}
                />
              ) : route === 'audit' ? (
                <AuditPage
                  initialDocumentId={auditDocId}
                  onClearDocumentFilter={() => setAuditDocId(null)}
                />
              ) : (
                <ProfileSettingsPage
                  mode={route === 'profile' ? 'profile' : 'settings'}
                  user={user}
                  onUserUpdated={(updated) => setUser(updated)}
                  onLogout={handleLogout}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
