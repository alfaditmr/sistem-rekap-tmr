/**
 * roleHelper.js
 * Pengaturan peran akses (RBAC) berbasis email akun Firebase Authentication.
 *
 * Catatan Keamanan:
 *  - Password TIDAK pernah disimpan di kode frontend; autentikasi sepenuhnya melalui Firebase Auth.
 *  - Akun Bagian Keuangan bersifat 100% READ-ONLY baik di sisi UI/App maupun di sisi server (firestore.rules).
 */

export const FINANCE_VIEWER_EMAILS = ['usertmr@ragunanzoo.com'];

export const normalizeUserEmail = (userOrEmail) => {
  if (!userOrEmail) return '';
  if (typeof userOrEmail === 'string') return userOrEmail.trim().toLowerCase();
  return String(userOrEmail.email || '').trim().toLowerCase();
};

export const isFinanceViewerUser = (userOrEmail) => {
  const email = normalizeUserEmail(userOrEmail);
  return Boolean(email && FINANCE_VIEWER_EMAILS.includes(email));
};

export const getUserRole = (userOrEmail) => {
  if (isFinanceViewerUser(userOrEmail)) return 'finance_viewer';
  return 'admin';
};
