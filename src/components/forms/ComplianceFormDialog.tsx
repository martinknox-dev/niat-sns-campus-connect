'use client';

import React, { useEffect, useState } from 'react';
import { Clock, Edit3, Loader2, Plus } from 'lucide-react';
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
import { GoogleFormPrefillBuilder } from '@/components/forms/GoogleFormPrefillBuilder';
import { FormErrorAlert } from '@/components/shared/FormErrorAlert';
import { TargetAudienceField } from '@/components/shared/TargetAudienceField';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { dispatchCampusPushNotification } from '@/app/actions/notifications';
import { complianceFormSchema } from '@/lib/validations';
import {
  computeUrgencyText,
  formatDeadlineText,
  formatPickerToDeadline,
  parseDateToPicker,
} from '@/lib/dateUtils';
import { getErrorMessage, isValidUuid } from '@/lib/utils';
import { toast } from 'sonner';
import type { ComplianceForm, StudentProfile } from '@/types';

export interface ComplianceFormDialogProps {
  mode: 'create' | 'edit';
  open: boolean;
  onOpenChange: (open: boolean) => void;
  student: StudentProfile;
  initialForm?: ComplianceForm | null;
  isScopedClassRep: boolean;
  repSections: string[];
  onSaved: (form: ComplianceForm, mode: 'create' | 'edit') => void;
}

const KNOWN_FORM_TYPES = ['google-form', 'spreadsheet', 'others'] as const;

export function ComplianceFormDialog({
  mode,
  open,
  onOpenChange,
  student,
  initialForm,
  isScopedClassRep,
  repSections,
  onSaved,
}: ComplianceFormDialogProps) {
  const [supabase] = useState(() => createClient());
  const { user, repClassIds } = useAuth();

  const defaultScopedSection: ComplianceForm['targetSection'] =
    isScopedClassRep && repSections[0]
      ? (repSections[0].toUpperCase() as ComplianceForm['targetSection'])
      : '';
  const [title, setTitle] = useState('');
  const [issuer, setIssuer] = useState('');
  const [deadline, setDeadline] = useState('');
  const [deadlinePicker, setDeadlinePicker] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [targetSection, setTargetSection] = useState<ComplianceForm['targetSection']>(defaultScopedSection);
  const [targetClassIds, setTargetClassIds] = useState<string[]>(() =>
    isScopedClassRep && repClassIds.length === 1 ? [repClassIds[0]] : []
  );
  const [prefillUrl, setPrefillUrl] = useState('');
  const [formType, setFormType] = useState('');
  const [customFormType, setCustomFormType] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const singleRepClassId = isScopedClassRep && repClassIds.length === 1 ? repClassIds[0] : null;

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);

    if (mode === 'edit' && initialForm) {
      setTitle(initialForm.title);
      setIssuer(initialForm.issuer);
      setDeadline(initialForm.deadline || '');
      setDeadlinePicker(parseDateToPicker(initialForm.deadlineIso || initialForm.deadline || ''));
      setDescription(initialForm.description || '');
      setCategory(initialForm.category || '');
      setTargetSection((initialForm.targetSection as ComplianceForm['targetSection']) || 'ALL');
      setTargetClassIds(initialForm.targetClassIds || []);
      setPrefillUrl(initialForm.prefillBaseUrl || '');
      if (KNOWN_FORM_TYPES.includes(initialForm.formType as (typeof KNOWN_FORM_TYPES)[number])) {
        setFormType(initialForm.formType);
        setCustomFormType('');
      } else {
        setFormType('custom');
        setCustomFormType(initialForm.formType || '');
      }
    } else {
      setTitle('');
      setIssuer('');
      setDeadline('');
      setDeadlinePicker('');
      setDescription('');
      setCategory('');
      setTargetSection(defaultScopedSection);
      setTargetClassIds(singleRepClassId ? [singleRepClassId] : []);
      setPrefillUrl('');
      setFormType('');
      setCustomFormType('');
    }
  }, [open, mode, initialForm, defaultScopedSection, singleRepClassId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsed = complianceFormSchema.safeParse({
      title,
      issuer,
      description,
      category,
      formType,
      customFormType,
      targetSection,
      targetClassIds,
      deadlinePicker,
      prefillUrl,
      isEdit: mode === 'edit',
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Please check form fields.');
      return;
    }

    const v = parsed.data;
    const finalFormType = v.formType === 'custom' ? v.customFormType.trim() : v.formType;
    const isoDeadline = new Date(v.deadlinePicker).toISOString();

    setIsSaving(true);
    try {
      if (mode === 'create') {
        const { data, error } = await supabase
          .from('compliance_forms')
          .insert({
            title: v.title,
            issuer_name: v.issuer,
            description: v.description,
            category: v.category,
            target_section: v.targetSection as ComplianceForm['targetSection'],
            target_class_ids: v.targetClassIds.length > 0 ? v.targetClassIds : null,
            prefill_url: v.prefillUrl,
            form_type: finalFormType,
            deadline: isoDeadline,
            created_by: user?.id || null,
            created_by_name: user?.full_name || v.issuer || null,
          })
          .select()
          .single();

        if (error) {
          setErrorMsg(error.message);
          return;
        }

        const created: ComplianceForm = {
          id: data.id,
          title: data.title,
          issuer: data.issuer_name,
          description: data.description || '',
          category: data.category as ComplianceForm['category'],
          targetSection: data.target_section,
          targetClassIds: data.target_class_ids,
          deadline: formatDeadlineText(data.deadline),
          deadlineIso: data.deadline,
          urgencyText: computeUrgencyText(data.deadline),
          formType: (data.form_type as ComplianceForm['formType']) || 'google-form',
          prefillBaseUrl: data.prefill_url,
          status: 'pending',
          createdByName: data.created_by_name || user?.full_name || null,
          createdBy: data.created_by || null,
        };

        await logClientAction(supabase, {
          actionType: 'form.create',
          category: 'compliance',
          description: `Created compliance form: "${v.title}"`,
          metadata: { form_id: data.id, category: v.category, target_section: v.targetSection },
        });

        onSaved(created, 'create');
        void dispatchCampusPushNotification({
          category: 'forms',
          title: `New Form: ${v.title}`,
          body: `Due ${formatDeadlineText(data.deadline)} · ${v.issuer}`,
          url: `/forms#form-${data.id}`,
          targetSection: v.targetSection,
          targetClassIds: v.targetClassIds.length > 0 ? v.targetClassIds : undefined,
          tag: `form-${data.id}`,
        });
        onOpenChange(false);
        toast.success(`Compliance form "${v.title}" published!`);
      } else if (initialForm) {
        if (isValidUuid(initialForm.id)) {
          const { data: updatedRows, error } = await supabase
            .from('compliance_forms')
            .update({
              title: v.title,
              issuer_name: v.issuer,
              description: v.description,
              category: v.category,
              target_section: v.targetSection as ComplianceForm['targetSection'],
              target_class_ids: v.targetClassIds.length > 0 ? v.targetClassIds : null,
              prefill_url: v.prefillUrl,
              form_type: finalFormType,
              deadline: isoDeadline,
            })
            .eq('id', initialForm.id)
            .select('id');

          if (error) {
            setErrorMsg(error.message);
            return;
          }
          if (!updatedRows || updatedRows.length === 0) {
            setErrorMsg('Form could not be updated or permission was denied.');
            return;
          }

          await logClientAction(supabase, {
            actionType: 'form.update',
            category: 'compliance',
            description: `Updated compliance form: "${v.title}"`,
            metadata: { form_id: initialForm.id, title: v.title },
          });
        }

        const updated: ComplianceForm = {
          ...initialForm,
          title: v.title,
          issuer: v.issuer,
          description: v.description,
          category: v.category as ComplianceForm['category'],
          targetSection: v.targetSection as ComplianceForm['targetSection'],
          targetClassIds: v.targetClassIds.length > 0 ? v.targetClassIds : null,
          prefillBaseUrl: v.prefillUrl,
          formType: finalFormType as ComplianceForm['formType'],
          deadline: formatDeadlineText(isoDeadline),
          deadlineIso: isoDeadline,
          urgencyText: computeUrgencyText(isoDeadline),
        };

        onSaved(updated, 'edit');
        onOpenChange(false);
        toast.success(`Form "${v.title}" updated successfully.`);
      }
    } catch (err: unknown) {
      setErrorMsg(getErrorMessage(err, `Failed to ${mode === 'create' ? 'create' : 'update'} form.`));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-7xl w-[96vw] h-[94vh] max-h-[94vh] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-2xl flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-4 border-b border-outline-variant/30 shrink-0">
          <DialogTitle className="text-xl font-bold font-sans text-on-surface flex items-center gap-2">
            {mode === 'create' ? (
              <Plus className="w-5 h-5 text-primary" />
            ) : (
              <Edit3 className="w-5 h-5 text-primary" />
            )}
            <span>{mode === 'create' ? 'Publish Compliance Form' : 'Edit Compliance Form'}</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-on-surface-variant">
            {mode === 'create'
              ? 'Publish a form or link and optionally map Google Form prefill fields.'
              : 'Update form details, target section, or deadline.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
            <FormErrorAlert message={errorMsg} onDismiss={() => setErrorMsg(null)} />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5 space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-on-surface">
                    Form Title <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Sports & Gymnasium Access Undertaking"
                    className="rounded-xl border-outline-variant text-xs"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-on-surface">
                      Issuer Name <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      value={issuer}
                      onChange={(e) => setIssuer(e.target.value)}
                      placeholder="e.g. Physical Education Director"
                      className="rounded-xl border-outline-variant text-xs"
                      required
                    />
                  </div>

                  <TargetAudienceField
                    label="Target Audience"
                    targetSection={targetSection}
                    targetClassIds={targetClassIds}
                    onChange={({ targetSection: nextSec, targetClassIds: nextClassIds }) => {
                      setTargetSection(nextSec as ComplianceForm['targetSection']);
                      setTargetClassIds(nextClassIds);
                    }}
                    isScopedClassRep={isScopedClassRep}
                    repSections={repSections}
                    repClassIds={repClassIds}
                    triggerClassName="rounded-xl border-outline-variant text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-on-surface">
                      Category <span className="text-rose-500">*</span>
                    </Label>
                    <Select value={category} onValueChange={setCategory}>
                      <SelectTrigger className="rounded-xl border-outline-variant text-xs">
                        <SelectValue placeholder="Select One..." />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        <SelectItem value="Academic & LMS">Academic &amp; LMS</SelectItem>
                        <SelectItem value="Placement & Training">Placement &amp; Training</SelectItem>
                        <SelectItem value="Hostel & Campus Life">Hostel &amp; Campus Life</SelectItem>
                        <SelectItem value="Sports & Recreation">Sports &amp; Recreation</SelectItem>
                        <SelectItem value="Administrative">Administrative</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-on-surface">
                      Form Type <span className="text-rose-500">*</span>
                    </Label>
                    <Select value={formType} onValueChange={setFormType}>
                      <SelectTrigger className="rounded-xl border-outline-variant text-xs">
                        <SelectValue placeholder="Select One..." />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        <SelectItem value="google-form">Google Form</SelectItem>
                        <SelectItem value="spreadsheet">Spreadsheet</SelectItem>
                        <SelectItem value="others">Others</SelectItem>
                        <SelectItem value="custom">Custom</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {formType === 'custom' && (
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-on-surface">
                      Custom Form Type Name <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      value={customFormType}
                      onChange={(e) => setCustomFormType(e.target.value)}
                      placeholder="e.g. Typeform, Microsoft Form, Notion Sheet"
                      className="rounded-xl border-outline-variant text-xs"
                      required
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-on-surface">
                    Registration / Prefill URL
                  </Label>
                  <Input
                    value={prefillUrl}
                    onChange={(e) => setPrefillUrl(e.target.value)}
                    placeholder="https://docs.google.com/forms/..."
                    className="rounded-xl border-outline-variant text-xs font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-on-surface flex items-center justify-between">
                    <span>Deadline Date &amp; Time</span>
                    <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    type="datetime-local"
                    value={deadlinePicker}
                    onChange={(e) => {
                      setDeadlinePicker(e.target.value);
                      setDeadline(formatPickerToDeadline(e.target.value));
                    }}
                    className="rounded-xl border-outline-variant text-xs"
                    required
                  />
                  {deadline && (
                    <p className="text-[11px] font-mono text-primary flex items-center gap-1 mt-0.5">
                      <Clock className="w-3 h-3 text-secondary" />
                      <span>Formatted: {deadline}</span>
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-on-surface">
                    Description (Optional)
                  </Label>
                  <Textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Brief summary or guidelines for students..."
                    className="rounded-xl border-outline-variant text-xs"
                    rows={3}
                  />
                </div>
              </div>

              <div className="lg:col-span-7">
                <GoogleFormPrefillBuilder
                  currentUrl={prefillUrl}
                  student={student}
                  defaultOpen
                  onApplyUrl={(url) => setPrefillUrl(url)}
                  onSuggestTitle={(suggested) => {
                    if (!title.trim()) setTitle(suggested);
                  }}
                />
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2 px-6 py-4 border-t border-outline-variant/30 bg-surface-container-low/40 shrink-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-xl"
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSaving}
              className="rounded-xl bg-primary hover:bg-primary/90 text-on-primary flex items-center gap-1.5"
            >
              {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{mode === 'create' ? 'Publish Form' : 'Save Changes'}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
