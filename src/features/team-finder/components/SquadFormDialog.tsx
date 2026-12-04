'use client';

import React from 'react';
import {
  Plus,
  X,
  Search,
  Check,
  Loader2,
  Sparkles,
  Edit3,
  Link2,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { FormErrorAlert } from '@/components/shared/FormErrorAlert';
import { UserAvatar } from '@/components/ui/user-avatar';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { POPULAR_SKILLS, type ProfileSummary } from '../types';

export interface SquadFormDialogProps {
  mode: 'create' | 'edit';
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (e: React.FormEvent) => void;
  modalLoading: boolean;
  modalError: string | null;
  formProjectName: string;
  onFormProjectNameChange: (val: string) => void;
  formEvent: string;
  onFormEventChange: (val: string) => void;
  formSourceType?: 'event' | 'opportunity' | null;
  formSourceId?: string | null;
  onClearFormSource?: () => void;
  formDescription: string;
  onFormDescriptionChange: (val: string) => void;
  formSkills: string[];
  onAddSkill: (skill: string) => void;
  onRemoveSkill: (skill: string) => void;
  customSkillInput: string;
  onCustomSkillInputChange: (val: string) => void;
  formAuthorRole: string;
  onFormAuthorRoleChange: (val: string) => void;
  formSlotsCapacity: string;
  onFormSlotsCapacityChange: (val: string) => void;
  formHasExistingMembers: boolean;
  onFormHasExistingMembersChange: (val: boolean) => void;
  formCurrentMembersCount: number;
  onFormCurrentMembersCountChange: (val: number) => void;
  formSelectedMembers: ProfileSummary[];
  onToggleSelectMember: (profile: ProfileSummary) => void;
  memberSearchQuery: string;
  onMemberSearchQueryChange: (val: string) => void;
  filteredCandidateProfiles: ProfileSummary[];
}

export function SquadFormDialog({
  mode,
  open,
  onOpenChange,
  onSubmit,
  modalLoading,
  modalError,
  formProjectName,
  onFormProjectNameChange,
  formEvent,
  onFormEventChange,
  formSourceType,
  formSourceId,
  onClearFormSource,
  formDescription,
  onFormDescriptionChange,
  formSkills,
  onAddSkill,
  onRemoveSkill,
  customSkillInput,
  onCustomSkillInputChange,
  formAuthorRole,
  onFormAuthorRoleChange,
  formSlotsCapacity,
  onFormSlotsCapacityChange,
  formHasExistingMembers,
  onFormHasExistingMembersChange,
  formCurrentMembersCount,
  onFormCurrentMembersCountChange,
  formSelectedMembers,
  onToggleSelectMember,
  memberSearchQuery,
  onMemberSearchQueryChange,
  filteredCandidateProfiles,
}: SquadFormDialogProps) {
  const isCreate = mode === 'create';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-surface-container-lowest border border-outline-variant/60">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-extrabold text-on-surface">
            {isCreate ? (
              <>
                <Sparkles className="h-5 w-5 text-primary" />
                Create New Squad Listing
              </>
            ) : (
              <>
                <Edit3 className="h-5 w-5 text-primary" />
                Edit Squad Listing
              </>
            )}
          </DialogTitle>
          <DialogDescription className="text-xs text-on-surface-variant">
            {isCreate
              ? 'Pitch your hackathon project or study group and recruit teammates across campus.'
              : 'Update project details, required tech stack, or squad member invitations.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4 pt-2">
          <FormErrorAlert message={modalError} />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Project / Squad Name *</Label>
              <Input
                value={formProjectName}
                onChange={(e) => onFormProjectNameChange(e.target.value)}
                placeholder="e.g., CampusPulse AI"
                required
                className="rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Target Event / Hackathon *</Label>
              <Input
                value={formEvent}
                onChange={(e) => onFormEventChange(e.target.value)}
                placeholder="e.g., Smart India Hackathon 2026"
                required
                className="rounded-xl"
              />
              {formSourceType && formSourceId && (
                <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-primary/10 border border-primary/20 text-[11px] text-primary font-medium">
                  <span className="flex items-center gap-1 truncate">
                    <Link2 className="w-3 h-3 shrink-0" />
                    Linked {formSourceType === 'event' ? 'Campus Event' : 'Campus Opportunity'}
                  </span>
                  {onClearFormSource && (
                    <button
                      type="button"
                      onClick={onClearFormSource}
                      className="text-primary/70 hover:text-primary text-[10px] underline shrink-0"
                    >
                      Unlink
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-bold">Project Pitch & Goals *</Label>
            <Textarea
              value={formDescription}
              onChange={(e) => onFormDescriptionChange(e.target.value)}
              placeholder="Explain what you're building, target deliverables, and what kind of collaborators fit best..."
              rows={3}
              required
              className="rounded-xl resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Your Role (Optional)</Label>
              <Input
                value={formAuthorRole}
                onChange={(e) => onFormAuthorRoleChange(e.target.value)}
                placeholder="e.g., Full-Stack Lead"
                className="rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Max Squad Capacity (Optional)</Label>
              <Input
                type="number"
                min={1}
                value={formSlotsCapacity}
                onChange={(e) => onFormSlotsCapacityChange(e.target.value)}
                placeholder="Leave blank for open size"
                className="rounded-xl"
              />
            </div>
          </div>

          {/* Skills Needed */}
          <div className="space-y-2">
            <Label className="text-xs font-bold">Looking For Skills</Label>
            <div className="flex flex-wrap gap-1.5">
              {formSkills.map((skill) => (
                <span
                  key={skill}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary/15 text-primary text-xs font-bold"
                >
                  {skill}
                  <button
                    type="button"
                    onClick={() => onRemoveSkill(skill)}
                    className="hover:text-error"
                    aria-label={`Remove ${skill}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <Input
                value={customSkillInput}
                onChange={(e) => onCustomSkillInputChange(e.target.value)}
                placeholder="Add custom skill (press Enter or Add)"
                className="rounded-xl h-9 text-xs"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    onAddSkill(customSkillInput);
                  }
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-xl h-9 shrink-0"
                onClick={() => onAddSkill(customSkillInput)}
              >
                <Plus className="h-3.5 w-3.5 mr-1" />
                Add
              </Button>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {POPULAR_SKILLS.filter((s) => !formSkills.includes(s))
                .slice(0, 8)
                .map((skill) => (
                  <button
                    key={skill}
                    type="button"
                    onClick={() => onAddSkill(skill)}
                    className="px-2 py-0.5 rounded-md bg-surface-container hover:bg-primary/10 text-[11px] font-medium text-on-surface-variant hover:text-primary border border-outline-variant/40 transition-colors"
                  >
                    + {skill}
                  </button>
                ))}
            </div>
          </div>

          {/* Optional Existing Team Members Picker */}
          <div className="rounded-xl border border-outline-variant/60 p-3.5 space-y-3 bg-surface-container/30">
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <Checkbox
                checked={formHasExistingMembers}
                onCheckedChange={(checked) => onFormHasExistingMembersChange(Boolean(checked))}
              />
              <span className="text-xs font-bold text-on-surface">
                Already have teammates? Tag & invite them
              </span>
            </label>

            {formHasExistingMembers && (
              <div className="space-y-3 pt-1 border-t border-outline-variant/40">
                <div className="flex items-center justify-between gap-3">
                  <Label className="text-xs text-on-surface-variant">
                    Total Current Members (including you):
                  </Label>
                  <Input
                    type="number"
                    min={2}
                    max={12}
                    value={formCurrentMembersCount}
                    onChange={(e) =>
                      onFormCurrentMembersCountChange(Math.max(2, parseInt(e.target.value, 10) || 2))
                    }
                    className="w-20 h-8 rounded-lg text-xs text-center"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
                    <Input
                      value={memberSearchQuery}
                      onChange={(e) => onMemberSearchQueryChange(e.target.value)}
                      placeholder="Search campus profiles by name, roll no, or section..."
                      className="pl-8 h-8 text-xs rounded-lg bg-surface-container-lowest"
                    />
                  </div>

                  <p className="text-[11px] text-on-surface-variant">
                    Select{' '}
                    <span className="font-bold text-on-surface">
                      {Math.max(1, formCurrentMembersCount - 1)}
                    </span>{' '}
                    teammates ({formSelectedMembers.length} selected)
                  </p>

                  <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                    {filteredCandidateProfiles.map((profile) => {
                      const isSelected = formSelectedMembers.some((m) => m.id === profile.id);
                      return (
                        <button
                          key={profile.id}
                          type="button"
                          onClick={() => onToggleSelectMember(profile)}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs transition-colors ${
                            isSelected
                              ? 'bg-primary/15 text-primary font-semibold'
                              : 'hover:bg-surface-container text-on-surface'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <UserAvatar name={profile.full_name} size="xs" className="ring-0 font-bold" />
                            <span className="truncate">{profile.full_name}</span>
                            {profile.roll_no && (
                              <span className="text-[10px] text-on-surface-variant shrink-0">
                                ({profile.roll_no})
                              </span>
                            )}
                          </div>
                          {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="pt-2 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button type="submit" disabled={modalLoading} className="rounded-xl gap-1.5">
              {modalLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              {isCreate ? 'Publish Squad' : 'Save Changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
