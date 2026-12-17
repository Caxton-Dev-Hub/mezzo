'use client';

import { useRef, useState, type ChangeEvent } from 'react';
import { Camera, Loader2, UserRound } from 'lucide-react';
import type { AvatarMimeType } from '@mezzo/shared-types';
import { Button } from './ui/button';
import { Alert } from './ui/alert';
import { toast } from './ui/toast';
import { uploadProfilePhoto } from '@/lib/api-client';
import { errorMessage } from '@/lib/utils';

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];

interface ProfilePhotoUploadProps {
  currentPhotoUrl: string | null;
  onUploaded: (photoUrl: string) => void;
}

export function ProfilePhotoUpload({ currentPhotoUrl, onUploaded }: ProfilePhotoUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSelect = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      setError('Choose a JPEG, PNG or WebP image.');
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setError('The image must be smaller than 5 MB.');
      return;
    }
    setError(null);
    const localUrl = URL.createObjectURL(file);
    setPreview(localUrl);
    setUploading(true);
    try {
      const profile = await uploadProfilePhoto(file, file.type as AvatarMimeType);
      if (profile.avatarUrl) {
        onUploaded(profile.avatarUrl);
      }
      toast.success('Profile photo updated');
    } catch (err) {
      setError(errorMessage(err, 'Upload failed. Please try again.'));
    } finally {
      URL.revokeObjectURL(localUrl);
      setPreview(null);
      setUploading(false);
    }
  };

  const shown = preview ?? currentPhotoUrl;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-5">
        <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-full border border-line bg-ink-2 shadow-card">
          {shown ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={shown} alt="Your profile photo" className="h-full w-full animate-fade-in object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-fog">
              <UserRound className="h-10 w-10" />
            </div>
          )}
          {uploading ? (
            <div className="absolute inset-0 flex items-center justify-center bg-surface/70">
              <Loader2 className="h-6 w-6 animate-spin text-mint" />
            </div>
          ) : null}
        </div>
        <div>
          <input
            ref={inputRef}
            type="file"
            accept={ALLOWED_TYPES.join(',')}
            onChange={(event) => void handleSelect(event)}
            className="hidden"
          />
          <Button variant="secondary" size="sm" onClick={() => inputRef.current?.click()} loading={uploading}>
            <Camera className="h-4 w-4" />
            {currentPhotoUrl ? 'Change photo' : 'Upload photo'}
          </Button>
          <p className="mt-2 text-xs text-mute">JPEG, PNG or WebP, up to 5 MB.</p>
        </div>
      </div>
      {error ? <Alert tone="danger">{error}</Alert> : null}
    </div>
  );
}
