import { Suspense, lazy } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

const VaultWebGL = lazy(() => import('./VaultWebGL'));

/**
 * A & C: 3D Isometric Vault + Glowing Lock Shield (with WebGL crystal overlay & SVG fallback)
 */
export function SecurityVault3D({ compact = false }: { compact?: boolean }) {
  const reduced = useReducedMotion();

  return (
    <div className={`tv-3d-stage ${compact ? 'tv-3d-stage-compact' : ''}`} aria-hidden="true">
      <div className="tv-ambient-orb tv-orb-violet" />
      <div className="tv-ambient-orb tv-orb-cyan" />

      <Suspense fallback={null}>
        <VaultWebGL className="tv-webgl-layer" />
      </Suspense>

      {/* Crisp 3D isometric floating document cards around the vault */}
      <motion.div
        className="tv-float-doc tv-float-doc-pdf"
        animate={reduced ? undefined : { y: [-6, 6, -6], rotateZ: [-2, 1, -2] }}
        transition={{ duration: 5.2, repeat: Infinity, ease: 'easeInOut' }}
      >
        <span className="tv-doc-chip tv-doc-chip-pdf">PDF</span>
        <div>
          <div className="tv-float-doc-title">Board_Report.pdf</div>
          <div className="tv-float-doc-sub">SHA-256 Locked</div>
        </div>
      </motion.div>

      <motion.div
        className="tv-float-doc tv-float-doc-docx"
        animate={reduced ? undefined : { y: [5, -7, 5], rotateZ: [2, -1, 2] }}
        transition={{ duration: 6.1, repeat: Infinity, ease: 'easeInOut' }}
      >
        <span className="tv-doc-chip tv-doc-chip-docx">DOCX</span>
        <div>
          <div className="tv-float-doc-title">M&amp;A_NDA.docx</div>
          <div className="tv-float-doc-sub">View-Only Active</div>
        </div>
      </motion.div>

      <motion.div
        className="tv-float-doc tv-float-doc-shield"
        animate={reduced ? undefined : { y: [-4, 5, -4] }}
        transition={{ duration: 4.6, repeat: Infinity, ease: 'easeInOut' }}
      >
        <span className="tv-pulse-dot" />
        <span>Zero-Trust Guard</span>
      </motion.div>

      {/* Static / SVG 3D Shield fallback base */}
      <svg className="tv-svg-fallback" viewBox="0 0 220 220" fill="none">
        <defs>
          <linearGradient id="tvVaultGrad" x1="25" y1="20" x2="195" y2="200" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7138E8" />
            <stop offset="55%" stopColor="#328BFF" />
            <stop offset="100%" stopColor="#53D8F5" />
          </linearGradient>
          <linearGradient id="tvVaultInner" x1="60" y1="50" x2="165" y2="175" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#EEF0FF" stopOpacity="0.82" />
          </linearGradient>
        </defs>
        <ellipse cx="110" cy="195" rx="64" ry="12" fill="rgba(113,56,232,0.16)" />
        <path
          d="M110 20L182 48V105C182 151 151 186 110 200C69 186 38 151 38 105V48L110 20Z"
          fill="url(#tvVaultGrad)"
          opacity="0.24"
        />
        <path
          d="M110 34L170 58V105C170 144 144 174 110 186C76 174 50 144 50 105V58L110 34Z"
          fill="url(#tvVaultInner)"
          stroke="url(#tvVaultGrad)"
          strokeWidth="3"
        />
        <rect x="86" y="100" width="48" height="38" rx="10" fill="url(#tvVaultGrad)" />
        <path
          d="M95 100V88C95 79.7 101.7 73 110 73C118.3 73 125 79.7 125 88V100"
          stroke="#7138E8"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <circle cx="110" cy="117" r="5" fill="#FFFFFF" />
      </svg>
    </div>
  );
}

/**
 * E: Glowing 3D Verification Shield for Audit Intelligence Center & Security Panel
 */
export function VerificationShield3D({ valid = true, size = 84 }: { valid?: boolean; size?: number }) {
  const reduced = useReducedMotion();
  const primary = valid ? '#16A36A' : '#E64F65';
  const secondary = valid ? '#53D8F5' : '#F2A63B';

  return (
    <motion.div
      style={{ width: size, height: size, position: 'relative', flexShrink: 0 }}
      animate={reduced ? undefined : { y: [-3, 3, -3] }}
      transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
      aria-hidden="true"
    >
      <div
        style={{
          position: 'absolute',
          inset: 6,
          borderRadius: '50%',
          background: valid
            ? 'radial-gradient(circle, rgba(83,216,245,0.34), rgba(22,163,106,0.12), transparent 72%)'
            : 'radial-gradient(circle, rgba(230,79,101,0.34), rgba(242,166,59,0.14), transparent 72%)',
          filter: 'blur(6px)',
        }}
      />
      <svg width={size} height={size} viewBox="0 0 96 96" fill="none">
        <defs>
          <linearGradient id={`shield3d-${valid}`} x1="16" y1="12" x2="80" y2="86" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={secondary} />
            <stop offset="100%" stopColor={primary} />
          </linearGradient>
        </defs>
        <path
          d="M48 10L80 22V47C80 67.5 66.2 82.8 48 89C29.8 82.8 16 67.5 16 47V22L48 10Z"
          fill={`url(#shield3d-${valid})`}
          opacity="0.18"
        />
        <path
          d="M48 16L74 26V47C74 64 62.6 77 48 82.5C33.4 77 22 64 22 47V26L48 16Z"
          fill="#FFFFFF"
          stroke={`url(#shield3d-${valid})`}
          strokeWidth="3"
        />
        {valid ? (
          <path
            d="M36 49L44 57L61 39"
            stroke="#16A36A"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <path
            d="M48 35V52M48 61H48.02"
            stroke="#E64F65"
            strokeWidth="5"
            strokeLinecap="round"
          />
        )}
      </svg>
    </motion.div>
  );
}

/**
 * B: 3D Confidential Folder Illustration for Empty States & Upload Modal
 */
export function FloatingFolder3D({ label = 'Encrypted Vault' }: { label?: string }) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}
      animate={reduced ? undefined : { y: [-4, 4, -4] }}
      transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
      aria-hidden="true"
    >
      <svg width="110" height="92" viewBox="0 0 110 92" fill="none">
        <defs>
          <linearGradient id="folderBack" x1="12" y1="14" x2="96" y2="82" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7138E8" />
            <stop offset="100%" stopColor="#328BFF" />
          </linearGradient>
          <linearGradient id="folderFront" x1="12" y1="30" x2="98" y2="84" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#925CFF" />
            <stop offset="100%" stopColor="#53D8F5" />
          </linearGradient>
        </defs>
        <ellipse cx="55" cy="84" rx="38" ry="6" fill="rgba(113,56,232,0.16)" />
        <path
          d="M14 22C14 17.6 17.6 14 22 14H42L49 22H88C92.4 22 96 25.6 96 30V70C96 74.4 92.4 78 88 78H22C17.6 78 14 74.4 14 70V22Z"
          fill="url(#folderBack)"
        />
        <rect x="24" y="25" width="62" height="22" rx="4" fill="#FFFFFF" opacity="0.92" />
        <rect x="30" y="31" width="32" height="4" rx="2" fill="#925CFF" opacity="0.5" />
        <path
          d="M10 35C10 31.7 12.7 29 16 29H94C97.3 29 100 31.7 100 35L95 72C94.5 75.4 91.6 78 88.1 78H21.9C18.4 78 15.5 75.4 15 72L10 35Z"
          fill="url(#folderFront)"
          opacity="0.92"
        />
        <rect x="46" y="48" width="18" height="15" rx="4" fill="#FFFFFF" />
        <path d="M50 48V44C50 41.2 52.2 39 55 39C57.8 39 60 41.2 60 44V48" stroke="#FFFFFF" strokeWidth="2.6" />
      </svg>
      <span className="tv-badge tv-badge-violet">{label}</span>
    </motion.div>
  );
}

/**
 * D: 3D Tilted Document Badge (PDF / DOCX / XLSX / IMG / TXT)
 */
export function FloatingFileBadge3D({ filename, mimeType }: { filename: string; mimeType: string }) {
  const ext = (filename.split('.').pop() || 'FILE').toUpperCase().slice(0, 4);
  const m = mimeType.toLowerCase();

  let grad = 'linear-gradient(135deg, #7138E8, #925CFF)';
  if (m === 'application/pdf' || ext === 'PDF') {
    grad = 'linear-gradient(135deg, #E64F65, #F2A63B)';
  } else if (m.includes('spreadsheet') || m.includes('excel') || ext === 'XLSX' || ext === 'CSV') {
    grad = 'linear-gradient(135deg, #16A36A, #53D8F5)';
  } else if (m.includes('wordprocessing') || ext === 'DOCX' || ext === 'DOC') {
    grad = 'linear-gradient(135deg, #328BFF, #53D8F5)';
  } else if (m.startsWith('image/')) {
    grad = 'linear-gradient(135deg, #925CFF, #328BFF)';
  }

  return (
    <div className="tv-file-3d-badge" style={{ background: grad }} aria-hidden="true">
      <span className="tv-file-3d-corner" />
      <span className="tv-file-3d-ext">{ext}</span>
    </div>
  );
}

/**
 * F & G: Abstract Interconnected Security Nodes + Data Flow
 */
export function SecurityNodesFlow3D() {
  const reduced = useReducedMotion();

  return (
    <div className="tv-nodes-strip" aria-hidden="true">
      <div className="tv-node-pill">
        <span className="tv-node-dot" style={{ background: '#7138E8' }} />
        Identity Verified
      </div>
      <motion.div
        className="tv-flow-line"
        animate={reduced ? undefined : { opacity: [0.4, 1, 0.4] }}
        transition={{ duration: 2.2, repeat: Infinity }}
      />
      <div className="tv-node-pill">
        <span className="tv-node-dot" style={{ background: '#328BFF' }} />
        DB Policy Check
      </div>
      <motion.div
        className="tv-flow-line"
        animate={reduced ? undefined : { opacity: [0.4, 1, 0.4] }}
        transition={{ duration: 2.2, repeat: Infinity, delay: 0.7 }}
      />
      <div className="tv-node-pill">
        <span className="tv-node-dot" style={{ background: '#16A36A' }} />
        SHA-256 Logged
      </div>
    </div>
  );
}

/**
 * H: Floating Profile & Account Security Halo
 */
export function ProfileSecurity3D({ initials }: { initials: string }) {
  const reduced = useReducedMotion();

  return (
    <div className="tv-profile-3d" aria-hidden="true">
      <motion.div
        className="tv-profile-ring"
        animate={reduced ? undefined : { rotate: 360 }}
        transition={{ duration: 22, repeat: Infinity, ease: 'linear' }}
      />
      <div className="tv-profile-avatar-core">{initials}</div>
    </div>
  );
}
