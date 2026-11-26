import { describe, expect, it } from 'bun:test';
import { formatFirebaseAuthError, getFirebaseAuthErrorCode } from '../src/lib/authErrors';

describe('Firebase Auth Error Formatting', () => {
  it('extracts auth error codes from FirebaseError-like objects and message strings', () => {
    expect(getFirebaseAuthErrorCode({ code: 'auth/email-already-in-use' })).toBe(
      'auth/email-already-in-use'
    );
    expect(
      getFirebaseAuthErrorCode(new Error('Firebase: Error (auth/email-already-in-use).'))
    ).toBe('auth/email-already-in-use');
    expect(getFirebaseAuthErrorCode({ code: 'permission-denied' })).toBe('');
    expect(getFirebaseAuthErrorCode(new Error('Missing or insufficient permissions.'))).toBe('');
  });

  it('formats auth/email-already-in-use clearly by context without treating it as a Firestore error', () => {
    const ownerMsg = formatFirebaseAuthError(
      { code: 'auth/email-already-in-use', message: 'Firebase: Error (auth/email-already-in-use).' },
      'owner'
    );
    expect(ownerMsg).toContain('owner email is already registered');

    const staffMsg = formatFirebaseAuthError(
      new Error('Firebase: Error (auth/email-already-in-use).'),
      'staff'
    );
    expect(staffMsg).toContain('staff email is already registered');
  });

  it('formats common auth errors cleanly and returns null for non-auth errors', () => {
    expect(formatFirebaseAuthError({ code: 'auth/weak-password' }, 'owner')).toContain(
      'at least 6 characters'
    );
    expect(formatFirebaseAuthError({ code: 'auth/invalid-email' }, 'staff')).toContain(
      'valid email'
    );
    expect(formatFirebaseAuthError({ code: 'auth/operation-not-allowed' }, 'owner')).toContain(
      'Email/Password sign-in is disabled'
    );
    expect(formatFirebaseAuthError({ code: 'permission-denied' }, 'owner')).toBe(null);
    expect(formatFirebaseAuthError(new Error('Missing or insufficient permissions.'), 'owner')).toBe(
      null
    );
  });
});
