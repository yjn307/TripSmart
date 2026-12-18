// Load the prebuilt browser (UMD) bundle; it sets window.Parse. This avoids CommonJS interop problems in Vite.
import 'parse/dist/parse.min.js';
import type ParseType from 'parse';

const Parse = (window as unknown as { Parse: typeof ParseType }).Parse;

Parse.initialize(import.meta.env.VITE_PARSE_APP_ID || 'missing', import.meta.env.VITE_PARSE_JS_KEY || 'missing');
Parse.serverURL = import.meta.env.VITE_PARSE_SERVER_URL || 'https://parseapi.back4app.com/';

export { Parse };

/** Every admin call is a Cloud Function that re-checks the admin role on the server. */
export async function call<T = any>(name: string, params: Record<string, unknown> = {}): Promise<T> {
  try {
    return (await Parse.Cloud.run(name, params)) as T;
  } catch (e: any) {
    if (e?.code === 209) {
      await Parse.User.logOut().catch(() => {});
      window.location.hash = '#/login';
    }
    throw new Error(e?.message || 'Request failed');
  }
}

export const fmt = (iso?: string | null) => (iso ? new Date(iso).toLocaleString() : '—');
