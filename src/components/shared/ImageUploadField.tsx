import React, { useEffect, useId, useRef, useState } from 'react';
import { ImageIcon, Trash2, Upload, Utensils } from 'lucide-react';
import { compressImageFileToDataUrl, type ImageUploadPreset } from '../../lib/imageUpload';

interface ImageUploadFieldProps {
  label: string;
  value: string;
  onChange: (nextUrl: string) => void;
  preset: ImageUploadPreset;
  hint?: string;
  disabled?: boolean;
}

export const ImageUploadField: React.FC<ImageUploadFieldProps> = ({
  label,
  value,
  onChange,
  preset,
  hint,
  disabled = false,
}) => {
  const inputId = useId();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [processing, setProcessing] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const trimmedValue = value.trim();
  const isDataUrl = trimmedValue.startsWith('data:image/');

  useEffect(() => {
    setImgError(false);
  }, [trimmedValue]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;

    setLocalError(null);
    setProcessing(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, preset);
      setImgError(false);
      onChange(dataUrl);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      input.value = '';
      setProcessing(false);
    }
  };

  const handleClear = () => {
    setLocalError(null);
    setImgError(false);
    onChange('');
  };

  const previewShapeClass = preset === 'logo' ? 'rounded-full' : 'rounded-[6px]';

  return (
    <div className="space-y-2">
      <label htmlFor={inputId} className="block text-xs font-medium text-muted">
        {label}
      </label>

      <div className="border border-hairline bg-cream/60 rounded-[6px] p-3 flex flex-col sm:flex-row sm:items-center gap-3">
        <div
          className={`w-16 h-16 shrink-0 border border-hairline bg-card flex items-center justify-center overflow-hidden ${previewShapeClass}`}
        >
          {trimmedValue && !imgError ? (
            <img
              src={trimmedValue}
              alt={label}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : preset === 'logo' ? (
            <Utensils className="w-5 h-5 text-muted" aria-hidden="true" />
          ) : (
            <ImageIcon className="w-5 h-5 text-muted" aria-hidden="true" />
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileChange}
              disabled={disabled || processing}
              className="sr-only"
              aria-label={preset === 'logo' ? 'Upload logo file' : preset === 'payment-qr' ? 'Upload payment QR image' : 'Upload dish photo file'}
            />
            <button
              type="button"
              disabled={disabled || processing}
              onClick={() => fileRef.current?.click()}
              className="btn-secondary text-xs"
            >
              <Upload className="w-4 h-4 shrink-0" />
              {processing
                ? 'Optimizing...'
                : trimmedValue
                ? preset === 'logo'
                  ? 'Change logo'
                  : preset === 'payment-qr' ? 'Change QR code' : 'Change photo'
                 : preset === 'logo'
                ? 'Upload logo'
                : preset === 'payment-qr' ? 'Upload QR code' : 'Upload photo'}
            </button>

            {trimmedValue && (
              <button
                type="button"
                disabled={disabled || processing}
                onClick={handleClear}
                className="btn-ghost text-xs text-tomato hover:underline"
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                Remove
              </button>
            )}
          </div>

          {isDataUrl ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted bg-card border border-hairline rounded-[6px] px-3 py-2">
              <span className="text-forest dark:text-kiwi font-medium">
                Uploaded image ready ({Math.max(1, Math.round(trimmedValue.length / 1024))} KB)
              </span>
              <button
                type="button"
                disabled={disabled}
                onClick={handleClear}
                className="text-xs underline underline-offset-4 hover:text-ink"
              >
                Use URL instead
              </button>
            </div>
          ) : (
            <input
              id={inputId}
              type="url"
              disabled={disabled}
              placeholder="Or paste image URL (https://...)"
              value={value}
              onChange={(e) => {
                setLocalError(null);
                onChange(e.target.value);
              }}
              className="input-field bg-card"
            />
          )}

          {hint && !localError && <p className="text-[11px] text-muted">{hint}</p>}
          {imgError && trimmedValue && !localError && (
            <p className="text-xs text-tomato">Preview could not load this image URL.</p>
          )}
          {localError && <p className="text-xs text-tomato">{localError}</p>}
        </div>
      </div>
    </div>
  );
};
