import React from 'react';
import HubLoginModal from '@apps/hub/frontend/src/components/hub/HubLoginModal.jsx';
import '@apps/hub/frontend/src/components/hub/HubLoginModal.css';

/**
 * Same hub login as the rest of the site (Google OAuth + email/password + sign up).
 * After Google redirect, return to Play Pool.
 */
export default function PlayPoolSignInModal({ open, onClose, onSuccess }) {
  if (!open) return null;

  return (
    <HubLoginModal
      oauthReturnTo="/play-pool"
      onClose={onClose}
      onLoginSuccess={(nameOrUser, email, pin, userType) => {
        try {
          onSuccess?.(nameOrUser, email, pin, userType);
        } catch {
          /* isolate */
        }
        onClose?.();
      }}
    />
  );
}
