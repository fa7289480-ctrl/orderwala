export type AuthErrorContext = 'owner' | 'staff' | 'signin';

/**
 * Extracts a Firebase Auth error code (e.g. `auth/email-already-in-use`) from an error object or message.
 */
export function getFirebaseAuthErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    const rawCode = (err as { code?: unknown }).code;
    if (typeof rawCode === 'string' && rawCode.startsWith('auth/')) {
      return rawCode;
    }
  }
  const message = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const match = message.match(/\b(auth\/[a-z0-9-]+)\b/i);
  return match ? match[1].toLowerCase() : '';
}

/**
 * Converts a Firebase Auth error into a user-friendly message.
 * Returns `null` when the error is NOT a Firebase Auth error (e.g. Firestore permission errors),
 * allowing callers to route real Firestore failures to `handleFirestoreError`.
 */
export function formatFirebaseAuthError(
  err: unknown,
  context: AuthErrorContext = 'signin'
): string | null {
  const code = getFirebaseAuthErrorCode(err);
  if (!code) return null;

  switch (code) {
    case 'auth/email-already-in-use':
      if (context === 'owner') {
        return 'This owner email is already registered in Firebase Authentication. Use a different email address for this branch owner.';
      }
      if (context === 'staff') {
        return 'This staff email is already registered in Firebase Authentication. Use a different email address.';
      }
      return 'This email address is already registered.';
    case 'auth/invalid-email':
      return 'Enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/operation-not-allowed':
    case 'auth/admin-restricted-operation':
      return 'Email/Password sign-in is disabled in Firebase Console. Enable it under Authentication -> Sign-in method.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password.';
    case 'auth/user-disabled':
      return 'This account has been disabled in Firebase Authentication.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error contacting Firebase Authentication. Check your internet connection and try again.';
    default:
      return err instanceof Error && err.message
        ? err.message
        : `Authentication failed (${code}).`;
  }
}
