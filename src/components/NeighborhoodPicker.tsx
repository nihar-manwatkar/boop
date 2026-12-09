import { useEffect, useId, useRef, useState } from 'react';
import {
  MUMBAI_CENTER,
  MUMBAI_NEIGHBORHOODS,
  hasGoogleMapsKey,
  loadGoogleMaps,
  type PlaceResult,
} from '../lib/places';

export type NeighborhoodValue = PlaceResult | { label: string; fromSuggestion?: boolean };

interface NeighborhoodPickerProps {
  value: string;
  onChange: (place: NeighborhoodValue) => void;
  required?: boolean;
}

export default function NeighborhoodPicker({ value, onChange, required }: NeighborhoodPickerProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [query, setQuery] = useState(value);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [mapsReady, setMapsReady] = useState(false);
  const [mapsError, setMapsError] = useState<string | null>(null);
  const [picked, setPicked] = useState(Boolean(value));
  const useGoogle = hasGoogleMapsKey();

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    if (!useGoogle || !inputRef.current) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let autocomplete: any = null;
    let cancelled = false;

    loadGoogleMaps()
      .then(() => {
        if (cancelled || !inputRef.current) return;
        const w = window as Window & {
          google?: {
            maps: {
              LatLngBounds: new (sw: { lat: number; lng: number }, ne: { lat: number; lng: number }) => unknown;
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
        };
        if (!w.google) return;
        setMapsReady(true);
        const g = w.google.maps;
        const bounds = new g.LatLngBounds({ lat: 18.85, lng: 72.75 }, { lat: 19.35, lng: 73.15 });
        autocomplete = new g.places.Autocomplete(inputRef.current, {
          fields: ['formatted_address', 'name', 'geometry', 'place_id'],
          componentRestrictions: { country: 'in' },
          types: ['geocode'],
          bounds,
          strictBounds: false,
        });
        autocomplete.addListener('place_changed', () => {
          const place = autocomplete?.getPlace();
          if (!place?.geometry?.location) return;
          const label = place.formatted_address || place.name || inputRef.current?.value || 'Mumbai';
          const result: PlaceResult = {
            label,
            latitude: place.geometry.location.lat(),
            longitude: place.geometry.location.lng(),
            placeId: place.place_id,
          };
          setQuery(label);
          setPicked(true);
          setSuggestions([]);
          onChangeRef.current(result);
        });
      })
      .catch((e: unknown) => {
        setMapsError(e instanceof Error ? e.message : 'Maps unavailable');
      });

    return () => {
      cancelled = true;
      const w = window as { google?: { maps: { event: { clearInstanceListeners: (i: unknown) => void } } } };
      if (autocomplete && w.google) {
        w.google.maps.event.clearInstanceListeners(autocomplete);
      }
    };
  }, [useGoogle]);

  const pickLocal = (label: string) => {
    setQuery(label);
    setPicked(true);
    setSuggestions([]);
    onChangeRef.current({
      label,
      fromSuggestion: true,
      latitude: MUMBAI_CENTER.lat,
      longitude: MUMBAI_CENTER.lng,
    });
  };

  return (
    <div className="form-group neighborhood-picker">
      <label className="form-label" htmlFor={inputId}>
        Neighborhood
      </label>
      <input
        id={inputId}
        ref={inputRef}
        className="form-input"
        value={query}
        required={required}
        autoComplete="off"
        placeholder={useGoogle ? 'Start typing — pick from Google suggestions' : 'e.g. Bandra West, Mumbai'}
        onChange={(e) => {
          const next = e.target.value;
          setQuery(next);
          setPicked(false);
          onChangeRef.current({ label: next });
          if (!useGoogle) {
            const q = next.trim().toLowerCase();
            setSuggestions(
              q
                ? MUMBAI_NEIGHBORHOODS.filter((n) => n.toLowerCase().includes(q)).slice(0, 8)
                : MUMBAI_NEIGHBORHOODS.slice(0, 8)
            );
          }
        }}
        onFocus={() => {
          if (!useGoogle) {
            const q = query.trim().toLowerCase();
            setSuggestions(
              q
                ? MUMBAI_NEIGHBORHOODS.filter((n) => n.toLowerCase().includes(q)).slice(0, 8)
                : MUMBAI_NEIGHBORHOODS.slice(0, 8)
            );
          }
        }}
        onBlur={() => {
          setTimeout(() => setSuggestions([]), 150);
        }}
      />
      {!useGoogle && suggestions.length > 0 && (
        <ul className="place-suggestions">
          {suggestions.map((s) => (
            <li key={s}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pickLocal(s)}>
                {s}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="field-hint">
        {useGoogle
          ? mapsReady
            ? 'Powered by Google Maps · pick a suggestion for an accurate pin'
            : mapsError
              ? `Maps: ${mapsError}`
              : 'Loading Google Maps…'
          : 'Add VITE_GOOGLE_MAPS_API_KEY for live Google suggestions · showing Mumbai list for now'}
      </p>
      {required && query.trim() && !picked && useGoogle && (
        <p className="field-error">Please select a neighborhood from the Google suggestions list.</p>
      )}
    </div>
  );
}
