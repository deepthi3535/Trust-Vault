import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Download, ShieldAlert } from 'lucide-react';
import { api, ApiError, type OwnedDocument, type User } from './api';
import { AuditPage } from './AuditPage';
import { AuthPage } from './AuthPage';
import { AppHeader, AppSidebar, ROUTE_LABELS, type NavRoute } from './components/AppShell';
import { ToastNotification } from './components/ui';
import { DashboardPage } from './DashboardPage';
import { DocumentsPage } from './DocumentsPage';
import { ProfileSettingsPage } from './ProfileSettingsPage';

function extractShareTokenFromPath(): string | null {
  const match = window.location.pathname.match(/^\/share\/([a-f0-9]+)$/i);
  return match ? match[1] : null;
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
    return <div className="obs-card obs-muted">Verifying share authorization on server...</div>;
  }

  if (state.error || !state.doc) {
    return (
      <div className="obs-card">
        <div className="obs-alert obs-alert-error" role="alert">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShieldAlert size={18} />
            <div>
              <strong>Access Refused</strong>
              <div>{state.error || 'Document unavailable'}</div>
            </div>
          </div>
        </div>
        <button type="button" className="obs-btn" onClick={onBack}>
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
    <div className="obs-card">
      <div className="obs-section-head">
        <div>
          <h2>{state.doc.title}</h2>
          <div className="obs-muted">
            Shared access: <strong>{state.access === 'download' ? 'DOWNLOAD' : 'VIEW ONLY'}</strong>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {state.access === 'download' && (
            <a
              className="obs-btn obs-btn-primary obs-btn-sm"
              href={`/api/shares/${encodeURIComponent(token)}/download`}
            >
              <Download size={14} />
              Download
            </a>
          )}
          <button type="button" className="obs-btn obs-btn-sm" onClick={onBack}>
            Back
          </button>
        </div>
      </div>

      {inlinePreviewable ? (
        <iframe
          title={state.doc.title}
          src={`/api/shares/${encodeURIComponent(token)}/view`}
          className="obs-viewer-frame"
          style={{ height: '70vh' }}
        />
      ) : (
        <div className="obs-muted" style={{ padding: '24px 0' }}>
          Binary format ({state.doc.mime_type}) cannot be rendered inline without downloading.{' '}
          {state.access === 'download'
            ? 'Use the Download button above.'
            : 'Ask the owner for DOWNLOAD permission to save it locally.'}
        </div>
      )}
    </div>
  );
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [route, setRoute] = useState<NavRoute>('overview');
  const [auditDocId, setAuditDocId] = useState<string | null>(null);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [openUploadSignal, setOpenUploadSignal] = useState(0);
  const [shareToken, setShareToken] = useState<string | null>(() => extractShareTokenFromPath());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);

  useEffect(() => {
    api
      .me()
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setCheckingAuth(false));
  }, []);

  function notify(message: string, tone: 'success' | 'error' = 'success') {
    setToast({ message, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3600);
  }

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
  }

  async function handleLogout() {
    await api.logout().catch(() => undefined);
    setUser(null);
    setRoute('overview');
    setMobileMenuOpen(false);
  }

  if (checkingAuth) {
    return (
      <div className="obs-auth-right" style={{ minHeight: '100vh' }}>
        <div className="obs-muted">Verifying secure session...</div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage onAuthenticated={(u) => setUser(u)} />;
  }

  const breadcrumbLabel = shareToken ? 'Shared Link' : ROUTE_LABELS[route];

  return (
    <div className="obs-shell">
      <AppSidebar
        user={user}
        activeRoute={route}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onNavigate={(next) => navigate(next)}
        onLogout={handleLogout}
      />

      <div className="obs-workspace">
        <AppHeader
          user={user}
          breadcrumbLabel={breadcrumbLabel}
          mobileOpen={mobileMenuOpen}
          onToggleMobile={() => setMobileMenuOpen((v) => !v)}
          onSearchSubmit={(query) => {
            setGlobalSearchQuery(query);
            navigate('documents');
          }}
          onNavigate={(next) => navigate(next)}
          onLogout={handleLogout}
        />

        <main className="obs-main">
          <AnimatePresence mode="wait">
            <motion.div
              key={shareToken ? `share-${shareToken}` : route}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
            >
              {shareToken ? (
                <ShareLinkPage token={shareToken} onBack={() => navigate('shared')} />
              ) : route === 'overview' ? (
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
                  onNotify={notify}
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
                  onNotify={notify}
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
                  onNotify={notify}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <ToastNotification
        message={toast?.message ?? null}
        tone={toast?.tone ?? 'success'}
        onClose={() => setToast(null)}
      />
    </div>
  );
}
