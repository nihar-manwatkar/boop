import { useRef, useState } from 'react';
import { Camera, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import PhotoImg from './PhotoImg';
import { friendlyPhotoError } from '../lib/imageOptimize';

interface PhotoUploadProps {
  photos: string[];
  max: number;
  onChange: (photos: string[]) => void;
  label?: string;
}

export default function PhotoUpload({ photos, max, onChange, label }: PhotoUploadProps) {
  const { uploadPhoto } = useApp();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    setUploading(true);
    try {
      const remaining = max - photos.length;
      const selected = Array.from(files).slice(0, remaining);
      const urls: string[] = [];
      for (const file of selected) {
        if (!file.type.startsWith('image/')) continue;
        const url = await uploadPhoto(file);
        urls.push(url);
      }
      onChange([...photos, ...urls].slice(0, max));
    } catch (e) {
      setError(friendlyPhotoError(e));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const remove = (idx: number) => onChange(photos.filter((_, i) => i !== idx));

  return (
    <div className="photo-upload-grid">
      {label && <label className="form-label">{label}</label>}
      <div className="photo-slots">
        {photos.map((src, i) => (
          <div key={src + i} className="photo-slot filled">
            <PhotoImg src={src} alt={`Photo ${i + 1}`} />
            <button type="button" className="photo-remove" onClick={() => remove(i)} aria-label="Remove photo">
              <X size={14} />
            </button>
          </div>
        ))}
        {photos.length < max && (
          <button
            type="button"
            className="photo-slot add"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
          >
            <Camera size={22} />
            <span>{uploading ? 'Uploading…' : 'Add'}</span>
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple={max > 1}
        hidden
        onChange={(e) => handleFiles(e.target.files)}
      />
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}
