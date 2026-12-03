'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Camera,
  UploadCloud,
  Trash2,
  Loader2,
  User,
  Shield,
  Mail,
  Hash,
  Check,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { UserAvatar } from '@/components/ui/user-avatar';
import { AvatarCropDialog } from '@/components/modals/AvatarCropDialog';
import {
  validateFileForBucket,
  uploadFileToBucket,
  removeFileByPublicUrl,
} from '@/lib/storage';
import { cn, getErrorMessage } from '@/lib/utils';
import { toast } from 'sonner';

interface EditProfileDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

export function EditProfileDialog({ isOpen, onClose }: EditProfileDialogProps) {
  const { user, authUser, refreshProfile } = useAuth();
  const [supabase] = useState(() => createClient());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const userId = user?.id || authUser?.id || '';
  const initialName =
    user?.full_name ||
    (authUser?.user_metadata?.full_name as string) ||
    'Campus User';
  const initialAvatarUrl =
    user?.avatar_url ||
    (authUser?.user_metadata?.avatar_url as string) ||
    null;

  const [fullName, setFullName] = useState(initialName);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialAvatarUrl);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Pending file to frame inside AvatarCropDialog
  const [cropTargetFile, setCropTargetFile] = useState<File | null>(null);
  const [isCropOpen, setIsCropOpen] = useState(false);

  // Sync state when dialog opens
  useEffect(() => {
    if (isOpen) {
      setFullName(initialName);
      setAvatarUrl(initialAvatarUrl);
      setIsDragging(false);
      setCropTargetFile(null);
      setIsCropOpen(false);
    }
  }, [isOpen, initialName, initialAvatarUrl]);

  const handleFileCandidate = (file: File) => {
    const error = validateFileForBucket(file, 'avatars');
    if (error) {
      toast.error(error);
      return;
    }
    setCropTargetFile(file);
    setIsCropOpen(true);
  };

  const handleCropComplete = async (croppedFile: File) => {
    setIsCropOpen(false);
    setCropTargetFile(null);

    if (!userId) {
      toast.error('Please sign in again to upload a profile picture.');
      return;
    }

    setIsUploadingAvatar(true);
    try {
      const { publicUrl } = await uploadFileToBucket({
        supabase,
        bucket: 'avatars',
        file: croppedFile,
        folder: userId,
      });

      // If user uploaded multiple times before clicking Save, clean up the transient draft
      if (avatarUrl && avatarUrl !== initialAvatarUrl) {
        removeFileByPublicUrl(supabase, 'avatars', avatarUrl);
      }

      setAvatarUrl(publicUrl);
      toast.success('Profile photo ready! Click Save Profile to apply.');
    } catch (err: unknown) {
      console.error('Avatar upload failed:', err);
      toast.error(getErrorMessage(err, 'Failed to upload profile photo.'));
    } finally {
      setIsUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveAvatar = () => {
    if (avatarUrl && avatarUrl !== initialAvatarUrl) {
      removeFileByPublicUrl(supabase, 'avatars', avatarUrl);
    }
    setAvatarUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;

    const trimmedName = fullName.trim();
    if (!trimmedName) {
      toast.error('Display name cannot be empty.');
      return;
    }

    setIsSaving(true);
    try {
      const { error: profileError } = await supabase
        .from('profiles')
        .update({
          full_name: trimmedName,
          avatar_url: avatarUrl,
        })
        .eq('id', userId);

      if (profileError) throw profileError;

      // Sync Supabase Auth metadata so fallback profile always reflects latest photo & name
      await supabase.auth.updateUser({
        data: {
          full_name: trimmedName,
          avatar_url: avatarUrl,
        },
      });

      // Clean up replaced initial avatar in storage after DB update succeeds
      if (initialAvatarUrl && initialAvatarUrl !== avatarUrl) {
        removeFileByPublicUrl(supabase, 'avatars', initialAvatarUrl);
      }

      await logClientAction(supabase, {
        actionType: 'profile.update',
        category: 'account',
        description: `${trimmedName} updated their profile details${
          avatarUrl !== initialAvatarUrl ? ' and profile picture' : ''
        }`,
      });

      await refreshProfile();
      toast.success('Profile updated successfully!');
      onClose();
    } catch (err: unknown) {
      console.error('Profile save failed:', err);
      toast.error(getErrorMessage(err, 'Failed to save profile.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    // Clean up abandoned draft upload if user closes without saving
    if (avatarUrl && avatarUrl !== initialAvatarUrl) {
      removeFileByPublicUrl(supabase, 'avatars', avatarUrl);
    }
    onClose();
  };

  const roleLabel = user?.system_role
    ? user.system_role.replace('_', ' ').replace(/\b\w/g, (l) => l.toUpperCase())
    : 'Student';

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => !open && handleCancel()}>
        <DialogContent className="max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-2xl p-0 overflow-hidden">
          {/* Top Accent Cover */}
          <div className="h-20 bg-gradient-to-r from-primary/20 via-secondary/15 to-primary/10 border-b border-outline-variant/40 relative">
            <div className="absolute top-3 left-5 flex items-center gap-1.5 text-xs font-mono font-bold text-primary">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Campus Identity Studio</span>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="px-6 pb-6 -mt-10 space-y-5">
            <DialogHeader className="sr-only">
              <DialogTitle>Edit Profile</DialogTitle>
              <DialogDescription>
                Customize your profile picture and display name.
              </DialogDescription>
            </DialogHeader>

            {/* Interactive Portrait Drop Stage */}
            <div className="flex flex-col items-center text-center space-y-3">
              <div
                onDragEnter={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDragging(true);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDragging(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDragging(false);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleFileCandidate(file);
                }}
                onClick={() => !isUploadingAvatar && fileInputRef.current?.click()}
                className={cn(
                  'relative group cursor-pointer rounded-full p-1 bg-surface-container-lowest shadow-lg border-2 transition-all',
                  isDragging
                    ? 'border-primary scale-105 ring-4 ring-primary/20'
                    : 'border-surface-container-lowest hover:border-primary/40'
                )}
              >
                <div className="w-24 h-24 rounded-full overflow-hidden relative flex items-center justify-center bg-surface-container">
                  <UserAvatar
                    name={fullName || initialName}
                    avatarUrl={avatarUrl}
                    size="lg"
                    className="w-24 h-24 text-2xl"
                  />

                  {/* Hover Camera Overlay */}
                  <div
                    className={cn(
                      'absolute inset-0 bg-black/55 flex flex-col items-center justify-center text-white transition-opacity',
                      isUploadingAvatar ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                    )}
                  >
                    {isUploadingAvatar ? (
                      <Loader2 className="w-6 h-6 animate-spin" />
                    ) : (
                      <>
                        <Camera className="w-5 h-5 mb-0.5" />
                        <span className="text-[10px] font-semibold">Edit Photo</span>
                      </>
                    )}
                  </div>
                </div>

                {/* Floating Corner Camera Pill */}
                <span className="absolute bottom-0.5 right-0.5 w-7 h-7 rounded-full bg-primary text-on-primary shadow-md border-2 border-surface-container-lowest flex items-center justify-center">
                  <Camera className="w-3.5 h-3.5" />
                </span>
              </div>

              <div className="flex items-center gap-2 flex-wrap justify-center">
                <button
                  type="button"
                  disabled={isUploadingAvatar}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>{avatarUrl ? 'Change Photo' : 'Upload Photo'}</span>
                </button>

                {avatarUrl && (
                  <button
                    type="button"
                    disabled={isUploadingAvatar}
                    onClick={handleRemoveAvatar}
                    className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 text-rose-600 dark:text-rose-400 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                )}
              </div>

              <p className="text-[11px] text-on-surface-variant">
                Drag &amp; drop a portrait or click above to crop • JPG, PNG, WebP (max 5 MB)
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileCandidate(file);
                }}
                className="hidden"
              />
            </div>

            {/* Editable Full Name */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-primary" />
                <span>Display Name</span>
              </Label>
              <Input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your full name"
                required
                className="rounded-xl text-xs border-outline-variant"
              />
            </div>

            {/* Read-only Verified Identity Grid */}
            <div className="p-3.5 rounded-2xl bg-surface-container/50 border border-outline-variant/40 grid grid-cols-2 gap-3 text-xs">
              <div className="space-y-0.5 min-w-0">
                <span className="text-[10px] font-mono uppercase text-on-surface-variant flex items-center gap-1">
                  <Hash className="w-3 h-3" />
                  Roll Number
                </span>
                <p className="font-mono font-semibold text-on-surface truncate">
                  {user?.roll_no || '—'}
                </p>
              </div>

              <div className="space-y-0.5 min-w-0">
                <span className="text-[10px] font-mono uppercase text-on-surface-variant flex items-center gap-1">
                  <Shield className="w-3 h-3" />
                  Role &amp; Section
                </span>
                <p className="font-sans font-semibold text-on-surface truncate">
                  {roleLabel}
                  {user?.section && (user.section as string) !== 'none'
                    ? ` • Sec ${user.section}`
                    : ''}
                </p>
              </div>

              <div className="col-span-2 space-y-0.5 min-w-0 pt-1 border-t border-outline-variant/30 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-mono uppercase text-on-surface-variant flex items-center gap-1">
                    <Mail className="w-3 h-3" />
                    Campus Email
                  </span>
                  <p className="font-mono text-[11px] text-on-surface truncate">
                    {authUser?.email || user?.email || '—'}
                  </p>
                </div>
                <a
                  href="/profile"
                  onClick={handleCancel}
                  className="text-[11px] font-semibold text-primary hover:underline flex items-center gap-1 shrink-0"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Full Autofill Profile</span>
                </a>
              </div>
            </div>

            <DialogFooter className="gap-2 sm:gap-0 pt-1">
              <Button
                type="button"
                variant="outline"
                onClick={handleCancel}
                disabled={isSaving || isUploadingAvatar}
                className="rounded-xl text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSaving || isUploadingAvatar}
                className="rounded-xl text-xs bg-primary text-on-primary font-semibold gap-1.5"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Save Profile</span>
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Circular Avatar Crop & Zoom Studio */}
      <AvatarCropDialog
        isOpen={isCropOpen}
        imageFile={cropTargetFile}
        onClose={() => {
          setIsCropOpen(false);
          setCropTargetFile(null);
          if (fileInputRef.current) fileInputRef.current.value = '';
        }}
        onCropComplete={handleCropComplete}
      />
    </>
  );
}
