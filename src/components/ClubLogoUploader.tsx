import React, { useRef, useState } from 'react';
import { ImagePlus, RotateCcw, Upload } from 'lucide-react';
import {
  processClubLogoFile,
  saveClubLogoToBucket,
} from '../services/localLogoBucket';

interface ClubLogoUploaderProps {
  /** Current crest URL or Base64 Data URL */
  value: string;
  /** Key in localStorage logo bucket (e.g. clubId or 'draft-new-club') */
  bucketKey: string;
  /** Human-readable club name/label */
  clubLabel: string;
  /** Called with the new Base64 Data URL once saved locally */
  onChange: (dataUrl: string) => void | Promise<void>;
  /** Optional preset path to allow resetting back to a default SVG */
  defaultAsset?: string;
  /** Compact inline mode for match cards vs full preview mode for forms */
  compact?: boolean;
  disabled?: boolean;
}

export const ClubLogoUploader: React.FC<ClubLogoUploaderProps> = ({
  value,
  bucketKey,
  clubLabel,
  onChange,
  defaultAsset,
  compact = false,
  disabled = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isCustomDataUrl = value.startsWith('data:image/');

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setUploading(true);
    try {
      const processed = await processClubLogoFile(file);
      saveClubLogoToBucket(
        bucketKey,
        clubLabel || file.name,
        processed.dataUrl,
        processed.mimeType
      );
      await onChange(processed.dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload crest.');
    } finally {
      setUploading(false);
    }
  };

  if (compact) {
    return (
      <div className="inline-flex items-center gap-1.5">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          disabled={disabled || uploading}
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          disabled={disabled || uploading}
          onClick={() => inputRef.current?.click()}
          title={`Upload local logo for ${clubLabel}`}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:border-emerald-300 dark:hover:border-emerald-700 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 disabled:opacity-50 transition"
        >
          <ImagePlus className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
          <span>{uploading ? 'Saving...' : 'Logo'}</span>
        </button>
        {error && (
          <span className="text-[10px] text-rose-600 dark:text-rose-400">{error}</span>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-700/70 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-2">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-12 w-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1 flex items-center justify-center shrink-0 overflow-hidden">
            <img
              src={value || '/assets/brand-crest.svg'}
              alt={clubLabel || 'Club crest preview'}
              className="h-full w-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
              {isCustomDataUrl ? 'Local Uploaded Crest (Saved)' : 'Local Crest Bucket'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              PNG, JPG, SVG or WebP stored in browser localStorage
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            disabled={disabled || uploading}
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={disabled || uploading}
            onClick={() => inputRef.current?.click()}
            className="rounded-xl bg-slate-900 dark:bg-emerald-600 hover:opacity-95 disabled:opacity-50 text-white px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 transition"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{uploading ? 'Uploading...' : 'Upload Logo'}</span>
          </button>
          {defaultAsset && value !== defaultAsset && (
            <button
              type="button"
              disabled={disabled || uploading}
              onClick={() => void onChange(defaultAsset)}
              title="Revert to preset crest"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {error && (
        <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
    </div>
  );
};
