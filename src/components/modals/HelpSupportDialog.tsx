'use client';

import React, { useState, useEffect } from 'react';
import {
  LifeBuoy,
  Lightbulb,
  Loader2,
  Building2,
  Check,
  Send,
  X,
} from 'lucide-react';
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
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { createClient } from '@/lib/supabase/client';
import { dispatchTargetedPushNotification } from '@/app/actions/notifications';
import { helpSupportSchema } from '@/lib/validations';
import { cn, getErrorMessage } from '@/lib/utils';
import { toast } from 'sonner';

export type HelpSupportMode = 'support' | 'suggestion';

interface DynamicClubOption {
  id: string;
  name: string;
  slug: string;
}

export interface HelpSupportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: HelpSupportMode;
}

export function HelpSupportDialog({
  open,
  onOpenChange,
  mode,
}: HelpSupportDialogProps) {
  const [supabase] = useState(() => createClient());
  const [clubs, setClubs] = useState<DynamicClubOption[]>([]);
  const [isLoadingClubs, setIsLoadingClubs] = useState(false);

  // Support (single optional club) & Suggestion (zero or more optional clubs)
  const [supportClubId, setSupportClubId] = useState<string>('none');
  const [suggestionClubIds, setSuggestionClubIds] = useState<string[]>([]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;

    setSupportClubId('none');
    setSuggestionClubIds([]);
    setSubject('');
    setMessage('');
    setIsAnonymous(false);

    let active = true;
    async function fetchClubs() {
      setIsLoadingClubs(true);
      try {
        const { data, error } = await supabase
          .from('clubs')
          .select('id, name, slug')
          .order('name', { ascending: true });

        if (!error && active && data) {
          setClubs(data as DynamicClubOption[]);
        }
      } catch (err) {
        console.error('Failed to load clubs:', err);
      } finally {
        if (active) setIsLoadingClubs(false);
      }
    }

    fetchClubs();
    return () => {
      active = false;
    };
  }, [open, mode, supabase]);

  const toggleSuggestionClub = (clubId: string) => {
    setSuggestionClubIds((prev) =>
      prev.includes(clubId) ? prev.filter((id) => id !== clubId) : [...prev, clubId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const selectedClubIds =
      mode === 'support'
        ? supportClubId !== 'none'
          ? [supportClubId]
          : []
        : suggestionClubIds;

    const parsed = helpSupportSchema.safeParse({
      submissionType: mode,
      clubIds: selectedClubIds,
      subject: subject.trim() || null,
      message,
      isAnonymous,
    });

    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }

    setIsSubmitting(true);
    try {
      const { error } = await supabase.rpc('submit_help_support', {
        p_submission_type: mode,
        p_club_ids: parsed.data.clubIds,
        p_subject: parsed.data.subject || undefined,
        p_message: parsed.data.message,
        p_is_anonymous: parsed.data.isAnonymous,
      });

      if (error) {
        toast.error(error.message || 'Could not submit your message. Please try again.');
        return;
      }

      void dispatchTargetedPushNotification({
        category: 'reports',
        notifyStaff: true,
        title: isSupport ? 'New Support Request' : 'New Campus Suggestion',
        body: (parsed.data.subject || parsed.data.message).slice(0, 140),
        url: '/reports',
        tag: `support-${Date.now()}`,
      });

      toast.success(
        mode === 'support'
          ? 'Your support request has been sent.'
          : 'Thank you! Your suggestion has been submitted.'
      );
      onOpenChange(false);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Unexpected error while submitting.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const isSupport = mode === 'support';

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="max-w-2xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-2xl max-h-[90vh] overflow-y-auto p-6">
        <DialogHeader className="text-left space-y-1.5">
          <div className="flex items-center gap-2.5">
            <div
              className={cn(
                'w-9 h-9 rounded-xl flex items-center justify-center shrink-0',
                isSupport
                  ? 'bg-primary/10 text-primary'
                  : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
              )}
            >
              {isSupport ? <LifeBuoy className="w-5 h-5" /> : <Lightbulb className="w-5 h-5" />}
            </div>
            <div>
              <DialogTitle className="font-sans text-lg font-bold text-on-surface">
                {isSupport ? 'Contact Support' : 'Suggestion Box'}
              </DialogTitle>
              <DialogDescription className="text-xs text-on-surface-variant">
                {isSupport
                  ? 'Send a question or issue to staff.'
                  : 'Share feedback or ideas for clubs or campus.'}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          {/* Dynamic Club Selection */}
          {isSupport ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-primary" />
                  Specific Club
                </Label>
                <span className="text-[11px] font-mono text-on-surface-variant">Optional</span>
              </div>
              <Select
                value={supportClubId}
                onValueChange={setSupportClubId}
                disabled={isLoadingClubs || isSubmitting}
              >
                <SelectTrigger className="rounded-xl border-outline-variant bg-surface-container-lowest text-xs h-10">
                  <SelectValue
                    placeholder={isLoadingClubs ? 'Loading clubs...' : 'General Support (No specific club)'}
                  />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="none">General Support (No specific club)</SelectItem>
                  {clubs.map((club) => (
                    <SelectItem key={club.id} value={club.id}>
                      {club.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-primary" />
                  Select Club(s)
                </Label>
                <div className="flex items-center gap-2">
                  {suggestionClubIds.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setSuggestionClubIds([])}
                      className="text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:underline inline-flex items-center gap-0.5"
                    >
                      <X className="w-3 h-3" />
                      Clear ({suggestionClubIds.length})
                    </button>
                  ) : (
                    <span className="text-[11px] font-mono text-on-surface-variant">
                      Optional · leave unselected for general
                    </span>
                  )}
                </div>
              </div>

              {isLoadingClubs ? (
                <div className="py-4 flex items-center justify-center gap-2 text-xs text-on-surface-variant rounded-xl border border-outline-variant/40 bg-surface-container-low/50">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                  <span>Loading clubs...</span>
                </div>
              ) : clubs.length === 0 ? (
                <div className="py-3 px-3 text-xs text-on-surface-variant rounded-xl border border-dashed border-outline-variant/50">
                  No clubs available right now.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto p-2 rounded-xl border border-outline-variant/50 bg-surface-container-low/50">
                  {clubs.map((club) => {
                    const checked = suggestionClubIds.includes(club.id);
                    return (
                      <button
                        key={club.id}
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => toggleSuggestionClub(club.id)}
                        className={cn(
                          'flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-xs transition-all border',
                          checked
                            ? 'bg-primary/10 border-primary/40 text-primary font-semibold'
                            : 'bg-surface-container-lowest border-outline-variant/40 text-on-surface hover:bg-surface-container'
                        )}
                      >
                        <span className="truncate">{club.name}</span>
                        <span
                          className={cn(
                            'w-4 h-4 rounded-md flex items-center justify-center shrink-0 border transition-colors',
                            checked
                              ? 'bg-primary border-primary text-on-primary'
                              : 'border-outline-variant bg-surface-container-lowest'
                          )}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Optional Subject */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold text-on-surface">
                {isSupport ? 'Subject' : 'Topic / Title'}
              </Label>
              <span className="text-[11px] font-mono text-on-surface-variant">Optional</span>
            </div>
            <Input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              maxLength={150}
              disabled={isSubmitting}
              placeholder={
                isSupport
                  ? 'Brief summary of what you need help with...'
                  : 'Headline for your suggestion...'
              }
              className="rounded-xl border-outline-variant text-xs"
            />
          </div>

          {/* Message / Suggestion Box */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-on-surface">
              {isSupport ? 'Message' : 'Your Suggestion'} <span className="text-rose-500">*</span>
            </Label>
            <Textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={4}
              maxLength={3000}
              required
              disabled={isSubmitting}
              placeholder={
                isSupport
                  ? 'Describe your issue or question clearly...'
                  : 'Share your suggestion or idea...'
              }
              className="rounded-xl border-outline-variant text-xs resize-y min-h-[110px]"
            />
          </div>

          {/* Submit Anonymously Checkbox */}
          <label className="flex items-center gap-2.5 p-3 rounded-xl bg-surface-container-low/70 border border-outline-variant/40 cursor-pointer select-none">
            <Checkbox
              checked={isAnonymous}
              onCheckedChange={(checked) => setIsAnonymous(Boolean(checked))}
              disabled={isSubmitting}
              className="border-outline-variant data-[state=checked]:bg-primary data-[state=checked]:border-primary"
            />
            <span className="text-xs font-semibold text-on-surface">
              Submit Anonymously
            </span>
          </label>

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || message.trim().length < 5}
              className="rounded-xl text-xs bg-primary text-on-primary hover:bg-primary/90 gap-1.5"
            >
              {isSubmitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>{isSupport ? 'Send Message' : 'Submit Suggestion'}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
