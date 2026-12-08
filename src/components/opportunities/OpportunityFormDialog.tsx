'use client';

import React, { useEffect, useState } from 'react';
import { Briefcase, Edit3, Loader2, User, Users } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { FormErrorAlert } from '@/components/shared/FormErrorAlert';
import { TagChipInput } from '@/components/shared/TagChipInput';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import {
  dispatchCampusPushNotification,
  dispatchTargetedPushNotification,
} from '@/app/actions/notifications';
import { opportunitySchema } from '@/lib/validations';
import { parseToDateInput } from '@/lib/dateUtils';
import { cn, getErrorMessage } from '@/lib/utils';
import { toast } from 'sonner';
import type { OpportunityItem } from '@/features/opportunities/types';

const POPULAR_OPPORTUNITY_TAGS = [
  'Remote',
  'Paid',
  'Frontend',
  'Backend',
  'AI / ML',
  'Full Stack',
  'Cybersecurity',
  'Web3',
  'Cloud',
  'UI/UX',
  'Open Source',
  'Python',
];

export interface OpportunityFormDialogProps {
  mode: 'create' | 'edit';
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canManage: boolean;
  initialItem?: OpportunityItem | null;
  onSaved: () => void;
}

export function OpportunityFormDialog({
  mode,
  open,
  onOpenChange,
  canManage,
  initialItem,
  onSaved,
}: OpportunityFormDialogProps) {
  const [supabase] = useState(() => createClient());
  const { user } = useAuth();

  const [title, setTitle] = useState('');
  const [issuer, setIssuer] = useState('');
  const [type, setType] = useState<'internship' | 'hackathon' | 'research' | 'fellowship' | ''>('');
  const [participationType, setParticipationType] = useState<'Individual' | 'Team' | ''>('');
  const [reward, setReward] = useState('');
  const [deadline, setDeadline] = useState('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [applyUrl, setApplyUrl] = useState('');
  const [publishDirectly, setPublishDirectly] = useState(canManage);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (mode === 'edit' && initialItem) {
      setTitle(initialItem.title);
      setIssuer(initialItem.issuer);
      setType(initialItem.type);
      setParticipationType((initialItem.participation_type as 'Individual' | 'Team') || '');
      setReward(initialItem.reward || '');
      setDeadline(parseToDateInput(initialItem.deadline));
      setDescription(initialItem.description || '');
      setTags(Array.isArray(initialItem.tags) ? initialItem.tags : []);
      setApplyUrl(initialItem.apply_url);
      setPublishDirectly(initialItem.status === 'published');
    } else {
      setTitle('');
      setIssuer('');
      setType('');
      setParticipationType('');
      setReward('');
      setDeadline('');
      setDescription('');
      setTags([]);
      setApplyUrl('');
      setPublishDirectly(canManage);
    }
  }, [open, mode, initialItem, canManage]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsed = opportunitySchema.safeParse({
      title,
      issuer,
      type,
      participationType,
      reward,
      deadline,
      description,
      tags,
      applyUrl,
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Please check the opportunity details.');
      return;
    }

    const v = parsed.data;
    setIsSaving(true);
    try {
      if (mode === 'create') {
        const status = canManage && publishDirectly ? 'published' : 'pending_review';
        const { error } = await supabase.from('campus_opportunities').insert({
          title: v.title,
          issuer: v.issuer,
          type: v.type,
          participation_type: v.participationType || null,
          reward: v.reward,
          deadline: v.deadline,
          description: v.description,
          tags: v.tags,
          apply_url: v.applyUrl,
          status,
          created_by: user?.id || null,
        });

        if (error) throw error;

        await logClientAction(supabase, {
          actionType: 'opportunity.create',
          category: 'club',
          description: `Created opportunity: "${v.title}" (${status})`,
        });

        if (status === 'published') {
          void dispatchCampusPushNotification({
            category: 'opportunities',
            title: `New Opportunity: ${v.title}`,
            body: `${v.issuer} · ${v.reward}`,
            url: '/opportunities',
            tag: `opportunity-${Date.now()}`,
          });
        } else {
          void dispatchTargetedPushNotification({
            category: 'opportunities',
            notifyStaff: true,
            title: `Review Needed: ${v.title}`,
            body: `${v.issuer} submitted an opportunity for approval.`,
            url: '/reviews',
            tag: `review-opportunity-${Date.now()}`,
          });
        }

        toast.success(
          status === 'published'
            ? `Opportunity "${v.title}" published live!`
            : `Opportunity "${v.title}" submitted for review!`
        );
      } else if (initialItem) {
        const { data: updatedRows, error } = await supabase
          .from('campus_opportunities')
          .update({
            title: v.title,
            issuer: v.issuer,
            type: v.type,
            participation_type: v.participationType || null,
            reward: v.reward,
            deadline: v.deadline,
            description: v.description,
            tags: v.tags,
            apply_url: v.applyUrl,
            status: publishDirectly ? 'published' : 'pending_review',
            updated_at: new Date().toISOString(),
          })
          .eq('id', initialItem.id)
          .select('id');

        if (error) throw error;
        if (!updatedRows || updatedRows.length === 0) {
          throw new Error('Opportunity could not be updated or permission was denied.');
        }

        await logClientAction(supabase, {
          actionType: 'opportunity.update',
          category: 'club',
          description: `Updated opportunity: "${v.title}"`,
        });

        if (publishDirectly) {
          void dispatchCampusPushNotification({
            category: 'opportunities',
            title: `New Opportunity: ${v.title}`,
            body: `${v.issuer} · ${v.reward}`,
            url: '/opportunities',
            tag: `opportunity-${initialItem.id}`,
          });
        } else {
          void dispatchTargetedPushNotification({
            category: 'opportunities',
            notifyStaff: true,
            title: `Review Needed: ${v.title}`,
            body: `${v.issuer} updated an opportunity pending approval.`,
            url: '/reviews',
            tag: `review-opportunity-${initialItem.id}`,
          });
        }

        toast.success(`Opportunity "${v.title}" updated successfully.`);
      }

      onOpenChange(false);
      onSaved();
    } catch (err: unknown) {
      setErrorMsg(
        getErrorMessage(err, `Failed to ${mode === 'create' ? 'create' : 'update'} opportunity.`)
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold font-sans text-on-surface flex items-center gap-2">
            {mode === 'create' ? (
              <Briefcase className="w-5 h-5 text-primary" />
            ) : (
              <Edit3 className="w-5 h-5 text-primary" />
            )}
            <span>
              {mode === 'edit'
                ? 'Edit Opportunity'
                : canManage
                  ? 'Post New Opportunity'
                  : 'Submit Opportunity for Review'}
            </span>
          </DialogTitle>
          <DialogDescription className="text-xs text-on-surface-variant">
            {mode === 'edit'
              ? 'Update opportunity details or deadline.'
              : canManage
                ? 'Post an internship, hackathon, fellowship, or research listing.'
                : 'Submit an opportunity for review before it goes live.'}
          </DialogDescription>
        </DialogHeader>

        <FormErrorAlert message={errorMsg} onDismiss={() => setErrorMsg(null)} />

        <form onSubmit={handleSubmit} className="space-y-3.5 py-2">

          <div className="space-y-1">
            <Label className="text-xs font-semibold">Title</Label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Summer AI Research Fellow"
              required
              className="rounded-xl text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Issuer / Organization</Label>
              <Input
                value={issuer}
                onChange={(e) => setIssuer(e.target.value)}
                placeholder="eg., Unstop"
                required
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Category Type</Label>
              <Select
                value={type || undefined}
                onValueChange={(val) =>
                  setType(val as 'internship' | 'hackathon' | 'research' | 'fellowship')
                }
              >
                <SelectTrigger className="w-full h-10 rounded-xl border-outline-variant bg-surface-container-lowest text-xs text-on-surface">
                  <SelectValue placeholder="Select One..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="internship">Internship</SelectItem>
                  <SelectItem value="hackathon">Hackathon</SelectItem>
                  <SelectItem value="research">Research Fellowship</SelectItem>
                  <SelectItem value="fellowship">Campus Fellowship</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold text-on-surface">Participation Type</Label>
              <span className="text-[10px] text-on-surface-variant font-mono">Optional</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setParticipationType('')}
                className={cn(
                  'py-2 px-3 rounded-xl border text-xs font-medium transition-all text-center',
                  !participationType
                    ? 'bg-primary/10 border-primary text-primary font-semibold shadow-2xs'
                    : 'bg-surface-container-lowest border-outline-variant/60 text-on-surface-variant hover:border-outline-variant hover:text-on-surface'
                )}
              >
                Unspecified
              </button>
              <button
                type="button"
                onClick={() =>
                  setParticipationType(participationType === 'Individual' ? '' : 'Individual')
                }
                className={cn(
                  'py-2 px-3 rounded-xl border text-xs font-medium transition-all flex items-center justify-center gap-1.5',
                  participationType === 'Individual'
                    ? 'bg-primary/10 border-primary text-primary font-semibold shadow-2xs'
                    : 'bg-surface-container-lowest border-outline-variant/60 text-on-surface-variant hover:border-outline-variant hover:text-on-surface'
                )}
              >
                <User className="w-3.5 h-3.5" />
                <span>Individual</span>
              </button>
              <button
                type="button"
                onClick={() => setParticipationType(participationType === 'Team' ? '' : 'Team')}
                className={cn(
                  'py-2 px-3 rounded-xl border text-xs font-medium transition-all flex items-center justify-center gap-1.5',
                  participationType === 'Team'
                    ? 'bg-primary/10 border-primary text-primary font-semibold shadow-2xs'
                    : 'bg-surface-container-lowest border-outline-variant/60 text-on-surface-variant hover:border-outline-variant hover:text-on-surface'
                )}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Team</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold">Reward / Stipend</Label>
                <span className="text-[10px] text-on-surface-variant">Optional</span>
              </div>
              <Input
                value={reward}
                onChange={(e) => setReward(e.target.value)}
                placeholder="e.g. ₹15,000 / month"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Application Deadline</Label>
              <Input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                required
                className="rounded-xl text-xs"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs font-semibold">Application Link / URL</Label>
            <Input
              value={applyUrl}
              onChange={(e) => setApplyUrl(e.target.value)}
              placeholder="https://..."
              required
              className="rounded-xl text-xs"
            />
          </div>

          <TagChipInput
            label="Tags"
            tags={tags}
            onChange={setTags}
            suggestedTags={POPULAR_OPPORTUNITY_TAGS}
          />

          <div className="space-y-1">
            <Label className="text-xs font-semibold">Description &amp; Requirements</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Role summary, qualifications, and submission instructions..."
              required
              className="rounded-xl text-xs"
            />
          </div>

          {(mode === 'edit' || canManage) && (
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-surface-container-low border border-surface-container text-xs">
              <Checkbox
                id="opp-direct-publish"
                checked={publishDirectly}
                onCheckedChange={(checked) => setPublishDirectly(Boolean(checked))}
              />
              <label htmlFor="opp-direct-publish" className="cursor-pointer font-medium text-on-surface">
                {mode === 'edit'
                  ? 'Published publicly to all campus students'
                  : 'Publish directly to campus (bypass authority review queue)'}
              </label>
            </div>
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving} className="rounded-xl bg-primary text-on-primary">
              {isSaving && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
              <span>
                {mode === 'edit'
                  ? 'Save Changes'
                  : canManage && publishDirectly
                    ? 'Publish Now'
                    : 'Submit for Review'}
              </span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
