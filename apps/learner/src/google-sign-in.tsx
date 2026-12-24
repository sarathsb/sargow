import { useEffect, useRef, useState } from 'react';

type GoogleIdentity = {
  initialize(settings: { client_id: string; callback: (response: { credential: string }) => void }): void;
  renderButton(element: HTMLElement, settings: { theme: 'outline'; size: 'large'; text: 'continue_with' }): void;
};

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();
let identity: Promise<GoogleIdentity> | undefined;
let receiveCredential: ((credential: string) => void) | undefined;

function loadGoogle() {
  identity ??= new Promise<GoogleIdentity>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    const failed = () => {
      script.remove();
      reject(new Error('Google sign-in could not load.'));
    };
    script.onerror = failed;
    script.onload = () => {
      const google = (window as Window & { google?: { accounts?: { id?: GoogleIdentity } } }).google?.accounts?.id;
      if (!google) return failed();
      google.initialize({ client_id: clientId!, callback: ({ credential }) => receiveCredential?.(credential) });
      resolve(google);
    };
    document.head.append(script);
  }).catch((error: unknown) => {
    identity = undefined;
    throw error;
  });
  return identity;
}

export function GoogleSignIn({ disabled, onToken }: { disabled: boolean; onToken: (token: string) => void }) {
  const button = useRef<HTMLDivElement>(null);
  const callback = useRef(onToken);
  const [error, setError] = useState(false);
  useEffect(() => { callback.current = onToken; }, [onToken]);
  useEffect(() => {
    if (!clientId || !button.current) return;
    const element = button.current;
    let active = true;
    const receive = (token: string) => { if (token) callback.current(token); };
    void loadGoogle().then((google) => {
      if (!active) return;
      receiveCredential = receive;
      google.renderButton(element, { theme: 'outline', size: 'large', text: 'continue_with' });
    }).catch(() => { if (active) setError(true); });
    return () => {
      active = false;
      if (receiveCredential === receive) receiveCredential = undefined;
      element.replaceChildren();
    };
  }, []);
  if (!clientId) return null;
  return error ? <p className="muted">Google sign-in is temporarily unavailable.</p>
    : <div ref={button} inert={disabled} />;
}
