'use client';

import React from 'react';
import { Edit3, Loader2, Send, User, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { TagChipInput } from '@/components/shared/TagChipInput';
import { useActiveSections } from '@/hooks/useActiveSections';
import { cn } from '@/lib/utils';
import type { UnifiedReviewItem } from '../types';

export interface ReviewEditDialogProps {
  editItem: UnifiedReviewItem | null;
  onClose: () => void;
  canDirectPublishNotice: boolean;
  isSaving: boolean;
  onSaveEdit: (publishImmediately: boolean) => void;
  editTitle: string;
  onEditTitleChange: (val: string) => void;
  editDescription: string;
  onEditDescriptionChange: (val: string) => void;
  editCategory: string;
  onEditCategoryChange: (val: string) => void;
  editTeam: string;
  onEditTeamChange: (val: string) => void;
  editTechStack: string[];
  onEditTechStackChange: (val: string[]) => void;
  editGithubUrl: string;
  onEditGithubUrlChange: (val: string) => void;
  editDemoUrl: string;
  onEditDemoUrlChange: (val: string) => void;
  editIssuer: string;
  onEditIssuerChange: (val: string) => void;
  editOppType: string;
  onEditOppTypeChange: (val: string) => void;
  editParticipationType: 'Individual' | 'Team' | '';
  onEditParticipationTypeChange: (val: 'Individual' | 'Team' | '') => void;
  editReward: string;
  onEditRewardChange: (val: string) => void;
  editDeadline: string;
  onEditDeadlineChange: (val: string) => void;
  editTags: string[];
  onEditTagsChange: (val: string[]) => void;
  editApplyUrl: string;
  onEditApplyUrlChange: (val: string) => void;
  editTargetSection: string;
  onEditTargetSectionChange: (val: string) => void;
  editSessionVenue: string;
  onEditSessionVenueChange: (val: string) => void;
}

export function ReviewEditDialog({
  editItem,
  onClose,
  canDirectPublishNotice,
  isSaving,
  onSaveEdit,
  editTitle,
  onEditTitleChange,
  editDescription,
  onEditDescriptionChange,
  editCategory,
  onEditCategoryChange,
  editTeam,
  onEditTeamChange,
  editTechStack,
  onEditTechStackChange,
  editGithubUrl,
  onEditGithubUrlChange,
  editDemoUrl,
  onEditDemoUrlChange,
  editIssuer,
  onEditIssuerChange,
  editOppType,
  onEditOppTypeChange,
  editParticipationType,
  onEditParticipationTypeChange,
  editReward,
  onEditRewardChange,
  editDeadline,
  onEditDeadlineChange,
  editTags,
  onEditTagsChange,
  editApplyUrl,
  onEditApplyUrlChange,
  editTargetSection,
  onEditTargetSectionChange,
  editSessionVenue,
  onEditSessionVenueChange,
}: ReviewEditDialogProps) {
  const activeSections = useActiveSections();
  return (
    <Dialog open={Boolean(editItem)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold font-sans text-on-surface flex items-center gap-2">
            <Edit3 className="w-5 h-5 text-primary" />
            <span>Edit &amp; Submit Submission</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-on-surface-variant font-sans">
            Refine content or links before publishing. You can approve it immediately or save as pending.
          </DialogDescription>
        </DialogHeader>

        {editItem && (
          <div className="space-y-4 py-2 text-xs">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">Title *</Label>
              <Input
                value={editTitle}
                onChange={(e) => onEditTitleChange(e.target.value)}
                placeholder="Submission title"
                className="rounded-xl border-outline-variant text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Description / Content *
              </Label>
              <Textarea
                value={editDescription}
                onChange={(e) => onEditDescriptionChange(e.target.value)}
                placeholder="Full text or overview"
                rows={4}
                className="rounded-xl border-outline-variant text-xs resize-none"
              />
            </div>

            {editItem.type === 'showcase' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-on-surface">Category</Label>
                    <Input
                      value={editCategory}
                      onChange={(e) => onEditCategoryChange(e.target.value)}
                      placeholder="e.g. AI / ML, WebDev, Robotics"
                      className="rounded-xl border-outline-variant text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-on-surface">
                      Team / Contributors
                    </Label>
                    <Input
                      value={editTeam}
                      onChange={(e) => onEditTeamChange(e.target.value)}
                      placeholder="e.g. Solo or Alpha Team"
                      className="rounded-xl border-outline-variant text-xs"
                    />
                  </div>
                </div>

                <TagChipInput
                  label="Tech Stack"
                  tags={editTechStack}
                  onChange={onEditTechStackChange}
                  prefixHash={false}
                  placeholder="Type tech and press Enter..."
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-on-surface">GitHub URL</Label>
                    <Input
                      value={editGithubUrl}
                      onChange={(e) => onEditGithubUrlChange(e.target.value)}
                      placeholder="https://github.com/..."
                      className="rounded-xl border-outline-variant text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-on-surface">Live Demo URL</Label>
                    <Input
                      value={editDemoUrl}
                      onChange={(e) => onEditDemoUrlChange(e.target.value)}
                      placeholder="https://..."
                      className="rounded-xl border-outline-variant text-xs"
                    />
                  </div>
                </div>
              </>
            )}

            {editItem.type === 'opportunity' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-on-surface">
                      Issuer / Organization
                    </Label>
                    <Input
                      value={editIssuer}
                      onChange={(e) => onEditIssuerChange(e.target.value)}
                      placeholder="e.g. Google DSC, Campus Placement Cell"
                      className="rounded-xl border-outline-variant text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-on-surface">
                      Opportunity Type
                    </Label>
                    <Input
                      value={editOppType}
                      onChange={(e) => onEditOppTypeChange(e.target.value)}
                      placeholder="e.g. Internship, Hackathon, Research"
                      className="rounded-xl border-outline-variant text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold text-on-surface">
                      Participation Type
                    </Label>
                    <span className="text-[10px] text-on-surface-variant font-mono">
                      Optional
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => onEditParticipationTypeChange('')}
                      className={cn(
                        'py-2 px-3 rounded-xl border text-xs font-medium transition-all text-center',
                        !editParticipationType
                          ? 'bg-primary/10 border-primary text-primary font-semibold shadow-2xs'
                          : 'bg-surface-container-lowest border-outline-variant/60 text-on-surface-variant hover:border-outline-variant hover:text-on-surface'
                      )}
                    >
                      Unspecified
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onEditParticipationTypeChange(
                          editParticipationType === 'Individual' ? '' : 'Individual'
                        )
                      }
                      className={cn(
                        'py-2 px-3 rounded-xl border text-xs font-medium transition-all flex items-center justify-center gap-1.5',
                        editParticipationType === 'Individual'
                          ? 'bg-primary/10 border-primary text-primary font-semibold shadow-2xs'
                          : 'bg-surface-container-lowest border-outline-variant/60 text-on-surface-variant hover:border-outline-variant hover:text-on-surface'
                      )}
                    >
                      <User className="w-3.5 h-3.5" />
                      <span>Individual</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onEditParticipationTypeChange(
                          editParticipationType === 'Team' ? '' : 'Team'
                        )
                      }
                      className={cn(
                        'py-2 px-3 rounded-xl border text-xs font-medium transition-all flex items-center justify-center gap-1.5',
                        editParticipationType === 'Team'
                          ? 'bg-primary/10 border-primary text-primary font-semibold shadow-2xs'
                          : 'bg-surface-container-lowest border-outline-variant/60 text-on-surface-variant hover:border-outline-variant hover:text-on-surface'
                      )}
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Team</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-on-surface">
                      Reward / Stipend
                    </Label>
                    <Input
                      value={editReward}
                      onChange={(e) => onEditRewardChange(e.target.value)}
                      placeholder="e.g. ₹15,000/mo, Certificate"
                      className="rounded-xl border-outline-variant text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-on-surface">Deadline</Label>
                    <Input
                      value={editDeadline}
                      onChange={(e) => onEditDeadlineChange(e.target.value)}
                      placeholder="e.g. Oct 30, 2026 or Rolling"
                      className="rounded-xl border-outline-variant text-xs"
                    />
                  </div>
                </div>

                <TagChipInput
                  label="Tags"
                  tags={editTags}
                  onChange={onEditTagsChange}
                  placeholder="Type tag and press Enter..."
                />

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-on-surface">
                    Application / External URL
                  </Label>
                  <Input
                    value={editApplyUrl}
                    onChange={(e) => onEditApplyUrlChange(e.target.value)}
                    placeholder="https://..."
                    className="rounded-xl border-outline-variant text-xs"
                  />
                </div>
              </>
            )}

            {editItem.type === 'notice' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-on-surface">
                    Target Section
                  </Label>
                  <Select
                    value={editTargetSection || 'ALL'}
                    onValueChange={onEditTargetSectionChange}
                  >
                    <SelectTrigger className="w-full h-10 rounded-xl border-outline-variant bg-surface-container-lowest text-xs text-on-surface">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All Sections (ALL)</SelectItem>
                      {activeSections.map((sec) => (
                        <SelectItem key={sec} value={sec}>
                          Section {sec}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-on-surface">Venue / Room</Label>
                  <Input
                    value={editSessionVenue}
                    onChange={(e) => onEditSessionVenueChange(e.target.value)}
                    placeholder="e.g. Seminar Hall 2, Lab 202"
                    className="rounded-xl border-outline-variant text-xs"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        <DialogFooter className="pt-3 gap-2 flex-col sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="rounded-xl"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => onSaveEdit(false)}
            disabled={isSaving}
            className="rounded-xl text-xs gap-1"
          >
            {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Save Changes
          </Button>
          {(editItem?.type !== 'notice' || canDirectPublishNotice) && (
            <Button
              type="button"
              onClick={() => onSaveEdit(true)}
              disabled={isSaving}
              className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs gap-1.5 shadow-xs"
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              Save &amp; Approve Live
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
