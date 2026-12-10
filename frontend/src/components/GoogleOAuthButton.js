import API_BASE_URL from '../config';

// Random value checked when sign-in returns (pages/OAuthCallback.js), so a link
// from someone else can't log this browser into their account.
export const OAUTH_NONCE_KEY = 'oauthNonce';

const createNonce = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');

export default function GoogleOAuthButton({ style }) {
  const handleLogin = () => {
    const nonce = createNonce();
    sessionStorage.setItem(OAUTH_NONCE_KEY, nonce);
    window.location.href = `${API_BASE_URL}/api/auth/google-auth?nonce=${nonce}`;
  };

  return (
    <button
      type="button"
      onClick={handleLogin}
      style={{
        background: '#fff',
        color: '#444',
        border: '2px solid gold',
        borderRadius: 8,
        padding: '10px 0',
        fontSize: '1.1rem',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        width: '100%',
        fontWeight: 'bold',
        justifyContent: 'center',
        boxShadow: '0 0 8px 0 rgba(255, 215, 0, 0.3)',
        transition: 'box-shadow 0.2s, border-color 0.2s',
        ...style,
      }}
      onMouseOver={e => {
        e.currentTarget.style.boxShadow = '0 0 16px 4px gold';
        e.currentTarget.style.borderColor = '#FFD700';
      }}
      onMouseOut={e => {
        e.currentTarget.style.boxShadow = '0 0 8px 0 rgba(255, 215, 0, 0.3)';
        e.currentTarget.style.borderColor = 'gold';
      }}
    >
      <img
        src="https://developers.google.com/identity/images/g-logo.png"
        alt="Google"
        style={{ width: 20, height: 20 }}
      />
      Sign in with Google
    </button>
  );
}