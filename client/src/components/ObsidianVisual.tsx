import { Suspense, lazy } from 'react';
import { ShieldCheck } from 'lucide-react';

const VaultWebGL = lazy(() => import('./VaultWebGL'));

export function ObsidianVisual() {
  return (
    <div className="obs-auth-showcase">
      <div className="obs-auth-grid-overlay" />

      <div className="obs-brand" style={{ position: 'relative', zIndex: 2, cursor: 'default' }}>
        <span className="obs-brand-mark">
          <ShieldCheck size={19} />
        </span>
        <div>
          <div className="obs-brand-name">TRUSTVAULT</div>
          <div className="obs-brand-sub">Obsidian Security Studio</div>
        </div>
      </div>

      <div className="obs-auth-visual-center">
        <div className="obs-auth-webgl">
          <Suspense fallback={null}>
            <VaultWebGL className="obs-webgl-canvas-wrap" />
          </Suspense>
        </div>

        <h1 className="obs-auth-headline">Zero-Trust Document Vault</h1>
        <p className="obs-auth-desc">
          Your documents. Your control. Zero-trust protection.
        </p>

        <div className="obs-auth-steps">
          <div className="obs-auth-step highlight">
            <span className="obs-step-num">1</span>
            <span>Private-by-default encrypted blob storage</span>
          </div>
          <div className="obs-auth-step">
            <span className="obs-step-num">2</span>
            <span>Server-enforced VIEW &amp; DOWNLOAD permissions</span>
          </div>
          <div className="obs-auth-step">
            <span className="obs-step-num">3</span>
            <span>Immediate revocation &amp; SHA-256 audit chain</span>
          </div>
        </div>
      </div>

      <div
        className="obs-muted obs-mono"
        style={{ position: 'relative', zIndex: 2, fontSize: '0.73rem', textAlign: 'center' }}
      >
        SERVER-SIDE RBAC · NO-STORE STREAMING · APPEND-ONLY LOGS
      </div>
    </div>
  );
}
