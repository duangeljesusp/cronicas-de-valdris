export interface PlayerAccountProfile {
  accountId: string;
  displayName: string;
  provider: 'local_offline' | 'firebase_auth';
  authenticated: boolean;
}

export interface AuthServiceContract {
  getModeLabel(): string;
  getCurrentAccount(): PlayerAccountProfile;
  isRemoteConnected(): boolean;
}

const LOCAL_ACCOUNT_KEY = 'aetherion_local_account_v1';

/**
 * Local authentication adapter prepared for seamless migration to Firebase Authentication.
 * Honest offline mode: never fabricates a remote session when Firebase Auth is not configured.
 */
export class LocalAuthProvider implements AuthServiceContract {
  getModeLabel(): string {
    return 'Perfil Local (Sin conexión a Firebase Auth)';
  }

  isRemoteConnected(): boolean {
    return false;
  }

  getCurrentAccount(): PlayerAccountProfile {
    if (typeof window === 'undefined') {
      return {
        accountId: 'local_guest',
        displayName: 'Aventurero Local',
        provider: 'local_offline',
        authenticated: true,
      };
    }

    try {
      const raw = window.localStorage.getItem(LOCAL_ACCOUNT_KEY);
      if (raw) {
        return JSON.parse(raw) as PlayerAccountProfile;
      }
    } catch {
      // Fallback to generating a local profile
    }

    const profile: PlayerAccountProfile = {
      accountId: `local_${Math.random().toString(36).slice(2, 10)}`,
      displayName: 'Aventurero Local',
      provider: 'local_offline',
      authenticated: true,
    };
    try {
      window.localStorage.setItem(LOCAL_ACCOUNT_KEY, JSON.stringify(profile));
    } catch {
      // Storage unavailable
    }
    return profile;
  }
}

export const authService: AuthServiceContract = new LocalAuthProvider();
