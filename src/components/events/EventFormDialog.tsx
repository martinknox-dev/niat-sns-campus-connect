'use client';

import React, { useEffect, useState } from 'react';
import { Edit3, Loader2, Plus } from 'lucide-react';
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
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { eventEditSchema, eventSchema } from '@/lib/validations';
import { formatEventDateTime, parseDateToPicker } from '@/lib/dateUtils';
import { formatEventSlotsInfo, getErrorMessage } from '@/lib/utils';
import { toast } from 'sonner';
import type { EventPass, StudentProfile } from '@/types';

const PRESET_VENUES = ['M-202', 'M-207', 'M-208'] as const;

const SUGGESTED_EVENT_TAGS = [
  'Workshop',
  'Hackathon',
  'Seminar',
  'Webinar',
  'Cultural',
  'Sports',
  'GenAI',
  'Robotics',
  'Coding',
  'Tech',
] as const;

export interface EventClubOption {
  id: string;
  name: string;
  tag: string | null;
}

export interface EventFormDialogProps {
  mode: 'create' | 'edit';
  open: boolean;
  onOpenChange: (open: boolean) => void;
  student: StudentProfile;
  availableClubs: EventClubOption[];
  isClubLocked: boolean;
  lockedClubName: string;
  initialEvent?: EventPass | null;
  onAddEvent?: (event: EventPass) => Promise<EventPass | null> | void;
  onEditEvent?: (event: EventPass) => Promise<boolean> | void;
}

export function EventFormDialog({
  mode,
  open,
  onOpenChange,
  student,
  availableClubs,
  isClubLocked,
  lockedClubName,
  initialEvent,
  onAddEvent,
  onEditEvent,
}: EventFormDialogProps) {
  const [supabase] = useState(() => createClient());

  const [title, setTitle] = useState('');
  const [club, setClub] = useState('');
  const [customClubInput, setCustomClubInput] = useState('');
  const [category, setCategory] = useState<string>('General');
  const [venueType, setVenueType] = useState<string>('');
  const [customVenueInput, setCustomVenueInput] = useState('');
  const [timePicker, setTimePicker] = useState('');
  const [endTimePicker, setEndTimePicker] = useState('');
  const [hasEndTime, setHasEndTime] = useState(false);
  const [slotsCapacity, setSlotsCapacity] = useState('');
  const [entryType, setEntryType] = useState('');
  const [participationType, setParticipationType] = useState<string>('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);

    if (mode === 'edit' && initialEvent) {
      setTitle(initialEvent.title);

      if (isClubLocked && lockedClubName) {
        setClub(lockedClubName);
        setCustomClubInput('');
      } else {
        const matchedClub = availableClubs.find((c) => c.name === initialEvent.club);
        if (matchedClub) {
          setClub(matchedClub.name);
          setCustomClubInput('');
        } else {
          setClub('custom');
          setCustomClubInput(initialEvent.club);
        }
      }

      setCategory(initialEvent.category || 'General');

      if ((PRESET_VENUES as readonly string[]).includes(initialEvent.venue)) {
        setVenueType(initialEvent.venue);
        setCustomVenueInput('');
      } else {
        setVenueType('custom');
        setCustomVenueInput(initialEvent.venue);
      }

      const startPicker = initialEvent.startTime
        ? parseDateToPicker(initialEvent.startTime)
        : parseDateToPicker(initialEvent.time);
      setTimePicker(startPicker);
      const hasEnd = initialEvent.hasEndTime ?? Boolean(initialEvent.endTime);
      setHasEndTime(hasEnd);
      setEndTimePicker(
        initialEvent.endTime ? parseDateToPicker(initialEvent.endTime) : startPicker
      );
      setSlotsCapacity(
        initialEvent.slotsCapacity !== null && initialEvent.slotsCapacity !== undefined
          ? String(initialEvent.slotsCapacity)
          : ''
      );
      setEntryType(initialEvent.entryType || '');
      setParticipationType(initialEvent.participationType || '');
      setDescription(initialEvent.description || '');
      setTags(initialEvent.tags || []);
    } else {
      setTitle('');
      if (isClubLocked && lockedClubName) {
        setClub(lockedClubName);
        const match = availableClubs.find(
          (c) => c.name.toLowerCase() === lockedClubName.toLowerCase()
        );
        setCategory(match?.tag || 'General');
      } else {
        setClub('');
        setCategory('General');
      }
      setCustomClubInput('');
      setVenueType('');
      setCustomVenueInput('');
      setTimePicker('');
      setEndTimePicker('');
      setHasEndTime(false);
      setSlotsCapacity('');
      setEntryType('');
      setParticipationType('');
      setDescription('');
      setTags([]);
    }
  }, [open, mode, initialEvent, isClubLocked, lockedClubName, availableClubs]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const finalClub = isClubLocked
      ? lockedClubName
      : club === 'custom'
        ? customClubInput.trim()
        : club.trim();

    const finalVenue =
      venueType === 'custom' ? customVenueInput.trim() : venueType.trim();

    if (!finalClub) {
      const msg = 'Please select or specify the organizing club.';
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    if (!finalVenue) {
      const msg = 'Please select or enter a venue location.';
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    if (hasEndTime && !endTimePicker) {
      const msg = 'Please specify an end date and time, or uncheck "Include End Time".';
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    const parsedCapacity = slotsCapacity.trim()
      ? parseInt(slotsCapacity.trim(), 10)
      : null;

    const schema = mode === 'create' ? eventSchema : eventEditSchema;
    const parseResult = schema.safeParse({
      title,
      club: finalClub,
      venue: finalVenue,
      category: category || 'General',
      tags,
      startTime: timePicker,
      endTime: hasEndTime ? endTimePicker : null,
      hasEndTime,
      slotsCapacity: isNaN(parsedCapacity as number) ? null : parsedCapacity,
      description,
      entryType:
        mode === 'edit'
          ? entryType.trim() || 'Digital Pass Required'
          : entryType.trim() || null,
      participationType: participationType
        ? (participationType as 'Individual' | 'Team')
        : null,
    });

    if (!parseResult.success) {
      const msg = parseResult.error.issues[0]?.message || 'Please check event details.';
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    const capNum = parseResult.data.slotsCapacity ?? null;
    const matchedClub = availableClubs.find(
      (c) => c.name.trim().toLowerCase() === finalClub.toLowerCase()
    );
    const resolvedClubId =
      club === 'custom'
        ? null
        : matchedClub?.id ?? initialEvent?.clubId ?? null;
    setIsSaving(true);

    try {
      const timeString = formatEventDateTime(timePicker, endTimePicker, hasEndTime);

      if (mode === 'create') {
        const { isWaitlist, slotsInfo } = formatEventSlotsInfo(0, capNum);

        const newEvent: EventPass = {
          id: `event-${Date.now()}`,
          title: title.trim(),
          club: finalClub,
          clubId: resolvedClubId,
          venue: finalVenue,
          time: timeString,
          startTime: new Date(timePicker).toISOString(),
          endTime:
            hasEndTime && endTimePicker ? new Date(endTimePicker).toISOString() : null,
          hasEndTime,
          slotsCapacity: capNum,
          registeredCount: 0,
          isWaitlist,
          slotsInfo,
          entryType: entryType.trim() || undefined,
          participationType:
            participationType === 'Individual' || participationType === 'Team'
              ? participationType
              : null,
          category: category || 'General',
          tags,
          actionLabel: 'View',
          description: description.trim(),
          attendeeName: student.fullName,
          attendeeRollNo: student.rollNo,
          attendeeSection: `Sec-${student.section}`,
          passCode: `SNSCT-PASS-${Math.floor(100 + Math.random() * 900)}`,
        };

        if (onAddEvent) {
          const added = await onAddEvent(newEvent);
          if (added === null) {
            throw new Error('Failed to create event in database.');
          }
        }

        await logClientAction(supabase, {
          actionType: 'event.create',
          category: 'club',
          description: `Created campus event: "${newEvent.title}"`,
          metadata: { event_id: newEvent.id, title: newEvent.title },
        });

        onOpenChange(false);
        toast.success(`Event "${newEvent.title}" published to campus calendar.`);
      } else if (initialEvent) {
        const regCount = initialEvent.registeredCount || 0;
        const { isWaitlist, slotsInfo } = formatEventSlotsInfo(regCount, capNum);

        const updated: EventPass = {
          ...initialEvent,
          title: title.trim(),
          club: finalClub,
          clubId: resolvedClubId,
          venue: finalVenue,
          time: timeString,
          startTime: new Date(timePicker).toISOString(),
          endTime:
            hasEndTime && endTimePicker ? new Date(endTimePicker).toISOString() : null,
          hasEndTime,
          slotsCapacity: capNum,
          registeredCount: regCount,
          isWaitlist,
          slotsInfo,
          entryType: entryType.trim() || undefined,
          participationType: participationType
            ? (participationType as 'Individual' | 'Team')
            : null,
          category: category || 'General',
          tags,
          description: description.trim(),
        };

        if (onEditEvent) {
          const ok = await onEditEvent(updated);
          if (ok === false) {
            throw new Error('Failed to update event in database.');
          }
        }

        await logClientAction(supabase, {
          actionType: 'event.update',
          category: 'club',
          description: `Updated campus event: "${updated.title}"`,
          metadata: { event_id: updated.id, title: updated.title },
        });

        onOpenChange(false);
        toast.success(`Event "${updated.title}" updated successfully.`);
      }
    } catch (err: unknown) {
      setErrorMsg(
        getErrorMessage(err, `Failed to ${mode === 'create' ? 'create' : 'update'} event.`)
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold font-sans text-on-surface flex items-center gap-2">
            {mode === 'create' ? (
              <Plus className="w-5 h-5 text-primary" />
            ) : (
              <Edit3 className="w-5 h-5 text-primary" />
            )}
            <span>{mode === 'create' ? 'Create Campus Event' : 'Edit Campus Event'}</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-on-surface-variant">
            {mode === 'create'
              ? 'Publish an event to the campus schedule and generate digital passes.'
              : 'Update schedule, venue, capacity, tags, or entry rules.'}
          </DialogDescription>
        </DialogHeader>

        <FormErrorAlert message={errorMsg} onDismiss={() => setErrorMsg(null)} />

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-on-surface">
              Event Title <span className="text-rose-500">*</span>
            </Label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Autonomous Drone Flight Trials"
              className="rounded-xl border-outline-variant text-xs"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-on-surface flex items-center justify-between">
              <span>
                Organizing Club <span className="text-rose-500">*</span>
              </span>
              {isClubLocked && (
                <span className="text-[10px] text-primary font-medium">
                  (Locked to your assigned club)
                </span>
              )}
            </Label>
            {isClubLocked ? (
              <Input
                value={club}
                disabled
                className="rounded-xl border-outline-variant bg-surface-container/60 text-xs font-semibold text-on-surface cursor-not-allowed"
              />
            ) : (
              <div className="space-y-1.5">
                <Select
                  value={club || undefined}
                  onValueChange={(val) => {
                    setClub(val);
                    if (val !== 'custom') {
                      const match = availableClubs.find((c) => c.name === val);
                      setCategory(match?.tag || 'General');
                    } else {
                      setCategory('General');
                    }
                  }}
                >
                  <SelectTrigger className="w-full h-10 rounded-xl border-outline-variant bg-surface-container-lowest text-xs text-on-surface">
                    <SelectValue placeholder="Select organizing club..." />
                  </SelectTrigger>
                  <SelectContent>
                    {availableClubs.map((c) => (
                      <SelectItem key={c.id} value={c.name}>
                        {c.name}
                      </SelectItem>
                    ))}
                    <SelectItem value="custom">Other / Custom Club...</SelectItem>
                  </SelectContent>
                </Select>
                {club === 'custom' && (
                  <Input
                    value={customClubInput}
                    onChange={(e) => setCustomClubInput(e.target.value)}
                    placeholder="Enter custom club name"
                    className="rounded-xl border-outline-variant text-xs mt-1.5"
                    required
                  />
                )}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-on-surface">
              Venue Location <span className="text-rose-500">*</span>
            </Label>
            <Select value={venueType || undefined} onValueChange={setVenueType}>
              <SelectTrigger className="w-full h-10 rounded-xl border-outline-variant bg-surface-container-lowest text-xs text-on-surface">
                <SelectValue placeholder="Select venue location..." />
              </SelectTrigger>
              <SelectContent>
                {PRESET_VENUES.map((v) => (
                  <SelectItem key={v} value={v}>
                    {v}
                  </SelectItem>
                ))}
                <SelectItem value="custom">Other / Custom Location...</SelectItem>
              </SelectContent>
            </Select>
            {venueType === 'custom' && (
              <Input
                value={customVenueInput}
                onChange={(e) => setCustomVenueInput(e.target.value)}
                placeholder="Enter custom venue (e.g. Seminar Hall 1, Ground South)"
                className="rounded-xl border-outline-variant text-xs mt-1.5"
                required
              />
            )}
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-on-surface flex items-center justify-between">
              <span>Start Date &amp; Time</span>
              <span className="text-rose-500">*</span>
            </Label>
            <Input
              type="datetime-local"
              value={timePicker}
              onChange={(e) => {
                const val = e.target.value;
                setTimePicker(val);
                if (!endTimePicker || endTimePicker === timePicker) {
                  setEndTimePicker(val);
                }
              }}
              className="rounded-xl border-outline-variant text-xs"
              required
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold text-on-surface">
                End Date &amp; Time {hasEndTime && <span className="text-rose-500">*</span>}
              </Label>
              <div className="flex items-center gap-1.5">
                <Checkbox
                  id="event-has-end-time"
                  checked={hasEndTime}
                  onCheckedChange={(val) => setHasEndTime(Boolean(val))}
                />
                <label
                  htmlFor="event-has-end-time"
                  className="text-[11px] text-on-surface-variant font-normal cursor-pointer select-none"
                >
                  Include End Time
                </label>
              </div>
            </div>
            {hasEndTime && (
              <Input
                type="datetime-local"
                value={endTimePicker}
                onChange={(e) => setEndTimePicker(e.target.value)}
                className="rounded-xl border-outline-variant text-xs"
                required
              />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Slots / Capacity{' '}
                <span className="text-[10px] text-secondary font-normal">
                  (unfilled = unlimited)
                </span>
              </Label>
              <Input
                type="number"
                min="1"
                step="1"
                value={slotsCapacity}
                onChange={(e) => setSlotsCapacity(e.target.value)}
                placeholder="Unlimited capacity"
                className="rounded-xl border-outline-variant text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Entry Requirement (Optional)
              </Label>
              <Input
                value={entryType}
                onChange={(e) => setEntryType(e.target.value)}
                placeholder="e.g. Digital Pass Required"
                className="rounded-xl border-outline-variant text-xs"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-on-surface">
              Participation Type (Optional)
            </Label>
            <Select
              value={participationType || '__none__'}
              onValueChange={(val) => setParticipationType(val === '__none__' ? '' : val)}
            >
              <SelectTrigger className="w-full h-10 rounded-xl border-outline-variant bg-surface-container-lowest text-xs text-on-surface">
                <SelectValue placeholder="Select format (Optional)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">Select format (Optional)</SelectItem>
                <SelectItem value="Individual">Individual</SelectItem>
                <SelectItem value="Team">Team</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-on-surface">
              Description <span className="text-rose-500">*</span>
            </Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Guidelines, agenda, and rules for attendees (minimum 10 characters)..."
              className="rounded-xl border-outline-variant text-xs"
              rows={3}
              required
            />
          </div>

          <TagChipInput
            label="Tags"
            tags={tags}
            onChange={setTags}
            suggestedTags={SUGGESTED_EVENT_TAGS}
          />

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-xl text-xs"
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSaving}
              className="rounded-xl bg-primary hover:bg-primary/90 text-on-primary flex items-center gap-1.5 text-xs font-semibold"
            >
              {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{mode === 'create' ? 'Publish Event' : 'Save Changes'}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
