const MUMBAI_CENTER = { lat: 19.076, lng: 72.8777 };

/** Curated fallback when Google Maps key is missing — still Mumbai-accurate. */
export const MUMBAI_NEIGHBORHOODS = [
  'Bandra West, Mumbai',
  'Bandra East, Mumbai',
  'Juhu, Mumbai',
  'Andheri West, Mumbai',
  'Andheri East, Mumbai',
  'Powai, Mumbai',
  'Worli, Mumbai',
  'Lower Parel, Mumbai',
  'Colaba, Mumbai',
  'Dadar, Mumbai',
  'Khar, Mumbai',
  'Santacruz West, Mumbai',
  'Santacruz East, Mumbai',
  'Versova, Mumbai',
  'Goregaon West, Mumbai',
  'Goregaon East, Mumbai',
  'Malad West, Mumbai',
  'Chembur, Mumbai',
  'Sion, Mumbai',
  'Thane West',
  'Navi Mumbai',
  'Powai Hiranandani, Mumbai',
  'Peddar Road, Mumbai',
  'Marine Lines, Mumbai',
  'Fort, Mumbai',
  'Lokhandwala, Andheri West, Mumbai',
  'Oshiwara, Mumbai',
  'Vile Parle West, Mumbai',
  'Vile Parle East, Mumbai',
  'Kurla, Mumbai',
  'Ghatkopar, Mumbai',
  'Mulund, Mumbai',
  'Borivali West, Mumbai',
  'Kandivali West, Mumbai',
  'Bhandup, Mumbai',
  'Mazgaon, Mumbai',
  'Byculla, Mumbai',
  'Parel, Mumbai',
  'Mahim, Mumbai',
  'Matunga, Mumbai',
];

type GoogleMapsWindow = Window & {
  google?: {
    maps: {
      LatLngBounds: new (
        sw: { lat: number; lng: number },
        ne: { lat: number; lng: number }
      ) => unknown;
      places: {
        Autocomplete: new (
          input: HTMLInputElement,
          opts: Record<string, unknown>
        ) => {
          addListener: (event: string, handler: () => void) => void;
          getPlace: () => {
            formatted_address?: string;
            name?: string;
            place_id?: string;
            geometry?: { location: { lat: () => number; lng: () => number } };
          };
        };
      };
      event: { clearInstanceListeners: (instance: unknown) => void };
    };
  };
  __boopMapsLoading?: Promise<void>;
};

export type PlaceResult = {
  label: string;
  latitude: number;
  longitude: number;
  placeId?: string;
  fromSuggestion?: boolean;
};

function getMapsKey(): string | undefined {
  const key = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim();
  return key || undefined;
}

export function hasGoogleMapsKey(): boolean {
  return Boolean(getMapsKey());
}

export function loadGoogleMaps(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  const w = window as GoogleMapsWindow;
  if (w.google?.maps?.places) return Promise.resolve();
  if (w.__boopMapsLoading) return w.__boopMapsLoading;

  const key = getMapsKey();
  if (!key) return Promise.reject(new Error('Missing VITE_GOOGLE_MAPS_API_KEY'));

  w.__boopMapsLoading = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&libraries=places&v=weekly`;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Google Maps'));
    document.head.appendChild(script);
  });

  return w.__boopMapsLoading;
}

export { MUMBAI_CENTER };
