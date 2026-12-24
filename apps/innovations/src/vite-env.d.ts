/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Web3Forms access key (public by design): form messages arrive in the inbox of the email registered with it. */
  readonly VITE_WEB3FORMS_KEY?: string;
  /** POST endpoint for the contact form (JSON). Without it the form opens the visitor's email app. */
  readonly VITE_CONTACT_ENDPOINT?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
