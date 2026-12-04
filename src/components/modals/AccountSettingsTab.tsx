'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Camera,
  Check,
  Eye,
  EyeOff,
  Hash,
  KeyRound,
  Link2,
  Loader2,
  Mail,
  Shield,
  Sparkles,
  Trash2,
  Unlink,
  UploadCloud,
  User,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { UserAvatar } from '@/components/ui/user-avatar';
import { AvatarCropDialog } from '@/components/modals/AvatarCropDialog';
import {
  removeFileByPublicUrl,
  uploadFileToBucket,
  validateFileForBucket,
} from '@/lib/storage';
import { cn, getErrorMessage } from '@/lib/utils';
import { passwordChangeSchema } from '@/lib/validations';
import {
  changeMyPasswordAction,
  getMyGoogleLinkStatusAction,
  unlinkGoogleAccountAction,
} from '@/app/actions/auth';

function GoogleLogoIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </svg>
  );
}

interface AccountSettingsTabProps {
  onCloseDialog?: () => void;
}

export function AccountSettingsTab({ onCloseDialog }: AccountSettingsTabProps) {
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

  // Quick Profile & Avatar state
  const [fullName, setFullName] = useState(initialName);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialAvatarUrl);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [cropTargetFile, setCropTargetFile] = useState<File | null>(null);
  const [isCropOpen, setIsCropOpen] = useState(false);

  useEffect(() => {
    setFullName(initialName);
    setAvatarUrl(initialAvatarUrl);
  }, [initialName, initialAvatarUrl]);

  // Password Change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // Google Link state
  const [googleStatusLoading, setGoogleStatusLoading] = useState(true);
  const [isGoogleLinked, setIsGoogleLinked] = useState(false);
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [hasEmailPassword, setHasEmailPassword] = useState(true);
  const [isGoogleBusy, setIsGoogleBusy] = useState(false);

  const loadGoogleStatus = useCallback(async () => {
    setGoogleStatusLoading(true);
    try {
      const status = await getMyGoogleLinkStatusAction();
      setIsGoogleLinked(status.linked);
      setGoogleEmail(status.googleEmail);
      setHasEmailPassword(status.hasEmailPassword);
    } catch {
      // Ignore transient errors
    } finally {
      setGoogleStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGoogleStatus();
  }, [loadGoogleStatus]);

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

      if (avatarUrl && avatarUrl !== initialAvatarUrl) {
        removeFileByPublicUrl(supabase, 'avatars', avatarUrl);
      }

      setAvatarUrl(publicUrl);
      toast.success('Photo uploaded! Click Save Profile to apply changes.');
    } catch (err: unknown) {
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

    setIsSavingProfile(true);
    try {
      const { data: updatedRows, error: profileError } = await supabase
        .from('profiles')
        .update({
          full_name: trimmedName,
          avatar_url: avatarUrl,
        })
        .eq('id', userId)
        .select('id');

      if (profileError) throw profileError;
      if (!updatedRows || updatedRows.length === 0) {
        throw new Error('Could not update profile record.');
      }

      await supabase.auth.updateUser({
        data: {
          full_name: trimmedName,
          avatar_url: avatarUrl,
        },
      });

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
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to save profile.'));
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = passwordChangeSchema.safeParse({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || 'Check your password entries.');
      return;
    }

    setIsChangingPassword(true);
    try {
      const res = await changeMyPasswordAction(parsed.data);
      if (res.error) {
        toast.error(res.error);
        return;
      }

      await logClientAction(supabase, {
        actionType: 'auth.password_change',
        category: 'auth',
        description: `${initialName} updated their account password`,
      });

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password updated successfully!');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to change password.'));
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleLinkGoogle = async () => {
    setIsGoogleBusy(true);
    try {
      const redirectTo = `${window.location.origin}/auth/callback?intent=link`;
      const { error } = await supabase.auth.linkIdentity({
        provider: 'google',
        options: {
          redirectTo,
          queryParams: { prompt: 'select_account' },
        },
      });
      if (error) {
        toast.error(error.message || 'Could not start Google account linking.');
        setIsGoogleBusy(false);
      }
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to initiate Google account linking.'));
      setIsGoogleBusy(false);
    }
  };

  const handleUnlinkGoogle = async () => {
    if (!hasEmailPassword) {
      toast.error('Set an account password before unlinking Google.');
      return;
    }

    setIsGoogleBusy(true);
    try {
      const { data: userIdentities, error: identitiesErr } =
        await supabase.auth.getUserIdentities();
      if (identitiesErr) {
        throw identitiesErr;
      }

      const googleIdentity = userIdentities?.identities?.find(
        (id) => id.provider === 'google'
      );

      if (googleIdentity) {
        const { error: unlinkErr } = await supabase.auth.unlinkIdentity(googleIdentity);
        if (unlinkErr) {
          throw unlinkErr;
        }
      }

      const res = await unlinkGoogleAccountAction();
      if (res.error) {
        throw new Error(res.error);
      }

      await logClientAction(supabase, {
        actionType: 'account.google_unlink',
        category: 'account',
        description: `${initialName} unlinked their Google account`,
      });

      await refreshProfile();
      await loadGoogleStatus();
      toast.success('Google account unlinked from your campus profile.');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to unlink Google account.'));
    } finally {
      setIsGoogleBusy(false);
    }
  };

  const roleLabel = user?.system_role
    ? user.system_role.replace('_', ' ').replace(/\b\w/g, (l) => l.toUpperCase())
    : 'Student';

  return (
    <div className="space-y-6">
      {/* Section 1: Quick Avatar & Display Name */}
      <form
        onSubmit={handleSaveProfile}
        className="p-4 sm:p-5 rounded-2xl bg-surface-container-low/50 border border-outline-variant/50 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-sans font-bold text-sm text-on-surface flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" />
              <span>Quick Profile &amp; Avatar</span>
            </h3>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Customize your avatar photo and campus display name.
            </p>
          </div>
          <Link
            href="/profile"
            onClick={() => onCloseDialog?.()}
            className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Full Autofill Profile</span>
          </Link>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-5">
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
              'relative group cursor-pointer rounded-full p-1 bg-surface-container-lowest shadow-md border-2 transition-all shrink-0',
              isDragging
                ? 'border-primary scale-105 ring-4 ring-primary/20'
                : 'border-surface-container-lowest hover:border-primary/40'
            )}
          >
            <div className="w-20 h-20 rounded-full overflow-hidden relative flex items-center justify-center bg-surface-container">
              <UserAvatar
                name={fullName || initialName}
                avatarUrl={avatarUrl}
                size="lg"
                className="w-20 h-20 text-xl"
              />
              <div
                className={cn(
                  'absolute inset-0 bg-black/55 flex flex-col items-center justify-center text-white transition-opacity',
                  isUploadingAvatar ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                )}
              >
                {isUploadingAvatar ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Camera className="w-5 h-5" />
                )}
              </div>
            </div>
            <span className="absolute bottom-0.5 right-0.5 w-6 h-6 rounded-full bg-primary text-on-primary shadow-sm border-2 border-surface-container-lowest flex items-center justify-center">
              <Camera className="w-3 h-3" />
            </span>
          </div>

          <div className="flex-1 w-full space-y-3">
            <div className="flex items-center gap-2 flex-wrap">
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
              <span className="text-[11px] text-on-surface-variant">
                JPG, PNG, WebP (max 5 MB)
              </span>
            </div>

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

            <div className="space-y-1">
              <Label className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-primary" />
                <span>Display Name</span>
              </Label>
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your full name"
                  required
                  className="rounded-xl text-xs border-outline-variant bg-surface-container-lowest flex-1"
                />
                <Button
                  type="submit"
                  disabled={isSavingProfile || isUploadingAvatar}
                  className="rounded-xl text-xs bg-primary text-on-primary font-semibold gap-1.5 shrink-0"
                >
                  {isSavingProfile ? (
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
              </div>
            </div>
          </div>
        </div>

        {/* Read-only Verified Identity Grid */}
        <div className="p-3 rounded-xl bg-surface-container/60 border border-outline-variant/40 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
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
              {user?.section && user.section !== 'none' ? ` • Sec ${user.section}` : ''}
            </p>
          </div>
          <div className="space-y-0.5 min-w-0">
            <span className="text-[10px] font-mono uppercase text-on-surface-variant flex items-center gap-1">
              <Mail className="w-3 h-3" />
              Campus Email
            </span>
            <p className="font-mono text-[11px] text-on-surface truncate">
              {authUser?.email || user?.email || '—'}
            </p>
          </div>
        </div>
      </form>

      {/* Section 2: Google Account Linking */}
      <div className="p-4 sm:p-5 rounded-2xl bg-surface-container-low/50 border border-outline-variant/50 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h3 className="font-sans font-bold text-sm text-on-surface flex items-center gap-2">
              <GoogleLogoIcon className="w-4 h-4 shrink-0" />
              <span>Connected Google Account</span>
            </h3>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              Link your Google account to unlock 1-click &quot;Continue with Google&quot; on the sign-in screen. Unlinked Google accounts cannot sign up or access this portal.
            </p>
          </div>

          <div className="shrink-0">
            {googleStatusLoading ? (
              <Button type="button" variant="outline" disabled className="rounded-xl text-xs gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Checking...</span>
              </Button>
            ) : isGoogleLinked ? (
              <Button
                type="button"
                variant="outline"
                disabled={isGoogleBusy || !hasEmailPassword}
                onClick={handleUnlinkGoogle}
                className="rounded-xl text-xs font-semibold gap-1.5 border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                {isGoogleBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Unlink className="w-3.5 h-3.5" />
                )}
                <span>Unlink Google</span>
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                disabled={isGoogleBusy}
                onClick={handleLinkGoogle}
                className="rounded-xl text-xs font-semibold gap-1.5 bg-surface-container-lowest border-outline-variant hover:bg-surface-container"
              >
                {isGoogleBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Link2 className="w-3.5 h-3.5 text-primary" />
                )}
                <span>Link Google Account</span>
              </Button>
            )}
          </div>
        </div>

        {!googleStatusLoading && (
          <div
            className={cn(
              'px-3 py-2 rounded-xl border text-xs flex items-center gap-2',
              isGoogleLinked
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                : 'bg-surface-container-lowest border-outline-variant/40 text-on-surface-variant'
            )}
          >
            <span
              className={cn(
                'w-2 h-2 rounded-full shrink-0',
                isGoogleLinked ? 'bg-emerald-500' : 'bg-outline'
              )}
            />
            {isGoogleLinked ? (
              <span>
                Connected to Google{' '}
                {googleEmail ? <strong className="font-mono">({googleEmail})</strong> : ''}
              </span>
            ) : (
              <span>No Google account is linked to your campus profile yet.</span>
            )}
          </div>
        )}
      </div>

      {/* Section 3: Change Account Password (All Roles) */}
      <form
        onSubmit={handleChangePassword}
        className="p-4 sm:p-5 rounded-2xl bg-surface-container-low/50 border border-outline-variant/50 space-y-4"
      >
        <div>
          <h3 className="font-sans font-bold text-sm text-on-surface flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-primary" />
            <span>Change Password</span>
          </h3>
          <p className="text-xs text-on-surface-variant mt-0.5">
            Update your campus login password anytime. Passwords must be at least 8 characters.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="current-password" className="text-xs font-semibold text-on-surface">
              Current Password
            </Label>
            <div className="relative">
              <Input
                id="current-password"
                type={showCurrentPassword ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current"
                autoComplete="current-password"
                required
                className="rounded-xl text-xs pr-9 bg-surface-container-lowest border-outline-variant"
              />
              <button
                type="button"
                onClick={() => setShowCurrentPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface p-0.5"
                aria-label={showCurrentPassword ? 'Hide current password' : 'Show current password'}
              >
                {showCurrentPassword ? (
                  <EyeOff className="w-3.5 h-3.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="new-password" className="text-xs font-semibold text-on-surface">
              New Password
            </Label>
            <div className="relative">
              <Input
                id="new-password"
                type={showNewPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 characters"
                autoComplete="new-password"
                minLength={8}
                required
                className="rounded-xl text-xs pr-9 bg-surface-container-lowest border-outline-variant"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface p-0.5"
                aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
              >
                {showNewPassword ? (
                  <EyeOff className="w-3.5 h-3.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="confirm-password" className="text-xs font-semibold text-on-surface">
              Confirm Password
            </Label>
            <Input
              id="confirm-password"
              type={showNewPassword ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new"
              autoComplete="new-password"
              minLength={8}
              required
              className="rounded-xl text-xs bg-surface-container-lowest border-outline-variant"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <Button
            type="submit"
            disabled={isChangingPassword}
            className="rounded-xl text-xs font-semibold gap-1.5"
          >
            {isChangingPassword ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Updating Password...</span>
              </>
            ) : (
              <>
                <KeyRound className="w-3.5 h-3.5" />
                <span>Update Password</span>
              </>
            )}
          </Button>
        </div>
      </form>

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
    </div>
  );
}
