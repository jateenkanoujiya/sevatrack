'use client';

export const GOOGLE_MAPS_AUTH_ERROR = 'sevatrack:google-maps-auth-error';
export const googleMapsKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() || '';
export const googleMapsMapId = process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID?.trim() || '';
const loadError = 'Google Maps could not load. Check your connection and retry.';
export const authError = 'Google Maps is unavailable for this website. Contact the platform owner to check the map configuration.';
type MapsWindow = Window & {google?: typeof google; gm_authFailure?: () => void; sevaGoogleMapsReady?: () => void};
let pending: Promise<typeof google.maps> | null = null;
let authFailed = false;
let authInstalled = false;

/** One script per page. Failed network loads are retryable; credentials never enter logs. */
export function loadGoogleMaps(): Promise<typeof google.maps> {
  if (!googleMapsKey || !googleMapsMapId) return Promise.reject(new Error('Google Maps setup is pending. Ask the platform owner to enable the event map.'));
  if (authFailed) return Promise.reject(new Error(authError));
  if (pending) return pending;
  const host = window as MapsWindow;
  if (!authInstalled) {
    const previous = host.gm_authFailure;
    host.gm_authFailure = () => {
      authFailed = true;
      window.dispatchEvent(new Event(GOOGLE_MAPS_AUTH_ERROR));
      previous?.();
    };
    authInstalled = true;
  }
  if (host.google?.maps?.importLibrary) return Promise.resolve(host.google.maps);
  pending = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      window.removeEventListener(GOOGLE_MAPS_AUTH_ERROR, failAuth);
      host.sevaGoogleMapsReady = () => {};
      if (error) {script.remove(); pending = null; reject(error);}
      else resolve(host.google!.maps);
    };
    const failAuth = () => finish(new Error(authError));
    const timer = setTimeout(() => finish(new Error(loadError)), 20000);
    window.addEventListener(GOOGLE_MAPS_AUTH_ERROR, failAuth);
    host.sevaGoogleMapsReady = () => host.google?.maps?.importLibrary ? finish() : finish(new Error(loadError));
    const params = new URLSearchParams({key: googleMapsKey, v: 'weekly', loading: 'async', callback: 'sevaGoogleMapsReady', libraries: 'maps,marker,places', region: 'IN'});
    script.src = 'https://maps.googleapis.com/maps/api/js?' + params;
    script.async = true;
    script.onerror = () => finish(new Error(loadError));
    document.head.append(script);
  });
  return pending;
}
