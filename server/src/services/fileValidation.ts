import path from 'node:path';

const BLOCKED_EXTENSIONS = new Set([
  '.exe', '.dll', '.bat', '.cmd', '.sh', '.ps1', '.msi', '.vbs',
  '.vbe', '.jar', '.com', '.scr', '.pif', '.php', '.jsp', '.asp',
  '.aspx', '.cpl', '.hta', '.wsf',
]);

const EXTENSION_MIME_MAP: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.txt': 'text/plain',
  '.log': 'text/plain',
  '.md': 'text/markdown',
  '.csv': 'text/csv',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.rtf': 'application/rtf',
  '.xml': 'application/xml',
  '.html': 'text/html',
  '.htm': 'text/html',
  '.svg': 'image/svg+xml',
};

const MIME_TO_DEFAULT_EXT: Record<string, string> = {
  'application/pdf': '.pdf',
  'text/plain': '.txt',
  'text/markdown': '.md',
  'text/csv': '.csv',
  'application/json': '.json',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx',
  'text/html': '.html',
  'image/svg+xml': '.svg',
};

function hasPrefix(buf: Buffer, bytes: number[]): boolean {
  if (buf.length < bytes.length) return false;
  return bytes.every((b, i) => buf[i] === b);
}

function validateMagicBytes(ext: string, buffer: Buffer): string | null {
  if (ext === '.pdf' && !buffer.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
    return 'File content does not match PDF signature';
  }
  if (ext === '.png' && !hasPrefix(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return 'File content does not match PNG signature';
  }
  if ((ext === '.jpg' || ext === '.jpeg') && !hasPrefix(buffer, [0xff, 0xd8, 0xff])) {
    return 'File content does not match JPEG signature';
  }
  if (ext === '.gif' && !buffer.subarray(0, 4).equals(Buffer.from('GIF8'))) {
    return 'File content does not match GIF signature';
  }
  if (ext === '.webp') {
    const riff = buffer.subarray(0, 4).equals(Buffer.from('RIFF'));
    const webp = buffer.subarray(8, 12).equals(Buffer.from('WEBP'));
    if (!riff || !webp) return 'File content does not match WebP signature';
  }
  if ((ext === '.docx' || ext === '.xlsx' || ext === '.pptx') && !hasPrefix(buffer, [0x50, 0x4b, 0x03, 0x04])) {
    return 'File content does not match Office OpenXML archive signature';
  }
  // Reject executable PE/ELF headers disguised with a document extension
  if (hasPrefix(buffer, [0x4d, 0x5a]) || hasPrefix(buffer, [0x7f, 0x45, 0x4c, 0x46])) {
    return 'Executable binaries are not permitted';
  }
  return null;
}

export interface ValidatedUpload {
  safeOriginalName: string;
  extension: string;
  validatedMimeType: string;
  storageKey: string;
}

export function validateUploadedFile(
  docId: string,
  originalName: string,
  declaredMime: string,
  buffer: Buffer
): { ok: true; value: ValidatedUpload } | { ok: false; error: string } {
  if (!buffer || buffer.length === 0) {
    return { ok: false, error: 'Empty files cannot be uploaded' };
  }

  const baseName = path.basename(originalName || 'document').replace(/[\r\n\0"\\\/]/g, '_').trim();
  const safeOriginalName = baseName.length > 0 ? baseName.slice(0, 180) : 'document';

  let ext = path.extname(safeOriginalName).toLowerCase();
  if (BLOCKED_EXTENSIONS.has(ext)) {
    return { ok: false, error: `File extension "${ext}" is blocked for security reasons` };
  }

  const normalizedDeclaredMime = (declaredMime || '').split(';')[0].trim().toLowerCase();
  if (!ext && MIME_TO_DEFAULT_EXT[normalizedDeclaredMime]) {
    ext = MIME_TO_DEFAULT_EXT[normalizedDeclaredMime];
  }

  const mappedMime = EXTENSION_MIME_MAP[ext];
  if (!mappedMime) {
    return {
      ok: false,
      error: `Unsupported file type "${ext || normalizedDeclaredMime || 'unknown'}". Allowed formats: PDF, Office (DOCX/XLSX/PPTX), TXT, MD, CSV, JSON, PNG, JPG, GIF, WEBP.`,
    };
  }

  const signatureError = validateMagicBytes(ext, buffer);
  if (signatureError) {
    return { ok: false, error: signatureError };
  }

  return {
    ok: true,
    value: {
      safeOriginalName,
      extension: ext,
      validatedMimeType: mappedMime,
      storageKey: `${docId}${ext}`,
    },
  };
}
