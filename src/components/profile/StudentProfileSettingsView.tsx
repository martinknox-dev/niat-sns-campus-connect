'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Save,
  Loader2,
  Camera,
  GripVertical,
  Plus,
  Pencil,
  Trash2,
  Eye,
  SlidersHorizontal,
  RotateCcw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { UserAvatar } from '@/components/ui/user-avatar';
import { AvatarCropDialog } from '@/components/modals/AvatarCropDialog';
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog';
import { useAuth } from '@/context/AuthContext';
import { useCampus } from '@/components/dashboard/CampusDataContext';
import { useTrackPageBusy } from '@/hooks/useTrackPageBusy';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import {
  validateFileForBucket,
  uploadFileToBucket,
  removeFileByPublicUrl,
} from '@/lib/storage';
import { studentProfileSchema } from '@/lib/validations';
import type { Json, ProfileUpdate } from '@/types/database.types';
import { cn, getErrorMessage } from '@/lib/utils';
import { toast } from 'sonner';
import { useAutofillSchema } from '@/features/profile-autofill/hooks/useAutofillSchema';
import {
  BUILT_IN_PROFILE_COLUMN_KEYS,
  PROTECTED_PROFILE_KEYS,
  createFieldKeyFromLabel,
  createUniqueId,
  reorderArray,
} from '@/features/profile-autofill/defaultSchema';
import type {
  AutofillCategoryDefinition,
  AutofillCategoryIconKey,
  AutofillFieldDefinition,
  AutofillFieldOption,
  AutofillFieldValueType,
} from '@/features/profile-autofill/types';
import { CategoryIcon } from '@/features/profile-autofill/components/CategoryIcon';
import { InlineEditableLabel } from '@/features/profile-autofill/components/InlineEditableLabel';
import { CategoryConfigDialog } from '@/features/profile-autofill/components/CategoryConfigDialog';
import { FieldConfigDialog } from '@/features/profile-autofill/components/FieldConfigDialog';
import { AutofillFieldCard } from '@/features/profile-autofill/components/AutofillFieldCard';

type PendingDeleteAction =
  | { type: 'category'; categoryId: string; label: string }
  | { type: 'field'; categoryId: string; fieldId: string; label: string }
  | { type: 'reset' };

function buildInitialValuesMap(
  user: Record<string, unknown> | null | undefined,
  authEmail: string | null | undefined,
  student: Record<string, unknown>
): Record<string, string> {
  const result: Record<string, string> = {};

  for (const key of Array.from(BUILT_IN_PROFILE_COLUMN_KEYS)) {
    const raw = user?.[key];
    if (typeof raw === 'string') {
      result[key] = raw;
    } else if (key === 'email' && typeof authEmail === 'string') {
      result[key] = authEmail;
    } else if (key === 'nationality') {
      result[key] = typeof student.nationality === 'string' && student.nationality ? student.nationality : 'Indian';
    } else {
      result[key] = '';
    }
  }

  // Fallback mapping from CampusDataContext student object when profile record has blanks
  const studentFallbacks: Array<[string, unknown]> = [
    ['full_name', student.fullName],
    ['niat_id', student.niatId],
    ['student_first_name', student.studentFirstName],
    ['student_last_name', student.studentLastName],
    ['mother_full_name', student.motherFullName],
    ['mother_first_name', student.motherFirstName],
    ['mother_last_name', student.motherLastName],
    ['mother_name', student.motherName],
    ['mother_phone', student.motherPhone],
    ['mother_email', student.motherEmail],
    ['father_full_name', student.fatherFullName],
    ['father_first_name', student.fatherFirstName],
    ['father_last_name', student.fatherLastName],
    ['father_name', student.fatherName],
    ['father_phone', student.fatherPhone],
    ['father_email', student.fatherEmail],
    ['parent_occupation', student.parentOccupation],
    ['parent_annual_income', student.parentAnnualIncome],
    ['branch', student.branch],
    ['phone', student.phone],
    ['email', student.email],
    ['personal_email', student.personalEmail],
    ['dob', student.dob],
    ['qualifying_exam', student.qualifyingExam],
    ['aadhar_number', student.aadharNumber],
    ['communication_address', student.communicationAddress],
    ['state', student.state],
    ['district', student.district],
    ['taluk', student.taluk],
    ['communication_pincode', student.communicationPincode],
    ['native_district', student.nativeDistrict],
    ['permanent_address', student.permanentAddress],
    ['civic_status', student.civicStatus],
    ['gender', student.gender],
    ['mother_tongue', student.motherTongue],
    ['nativity', student.nativity],
    ['religion', student.religion],
    ['community_name', student.communityName],
    ['caste_name', student.casteName],
    ['community_certificate_no', student.communityCertificateNo],
    ['profile_pic_drive_url', student.profilePicDriveUrl],
    ['sign_pic_drive_url', student.signPicDriveUrl],
    ['pmss_scholarship_eligible', student.pmssScholarshipEligible],
    ['planning_educational_loan', student.planningEducationalLoan],
    ['school_category', student.schoolCategory],
    ['school_civic_status', student.schoolCivicStatus],
    ['studied_8_to_12_in_tn', student.studied8To12InTn],
    ['studied_rte_6_to_8_govt_9_to_12', student.studiedRte6To8Govt9To12],
  ];

  for (const [key, fallbackVal] of studentFallbacks) {
    if (!result[key] && typeof fallbackVal === 'string' && fallbackVal) {
      result[key] = fallbackVal;
    }
  }

  const rawCustom =
    (user?.custom_autofill_values as Record<string, unknown> | undefined) ||
    (student.customAutofillValues as Record<string, unknown> | undefined);

  if (rawCustom && typeof rawCustom === 'object' && !Array.isArray(rawCustom)) {
    for (const [k, v] of Object.entries(rawCustom)) {
      if (typeof v === 'string') {
        result[k] = v;
      }
    }
  }

  return result;
}

export function StudentProfileSettingsView() {
  const { user, authUser, refreshProfile } = useAuth();
  const { student } = useCampus();
  const [supabase] = useState(() => createClient());

  const {
    categories,
    allFields,
    allFieldKeys,
    isLoadingSchema,
    isSavingSchema,
    canManageSchema,
    saveSchema,
    resetToDefaultSchema,
  } = useAutofillSchema();

  useTrackPageBusy(isLoadingSchema);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [cropTargetFile, setCropTargetFile] = useState<File | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isSavingValues, setIsSavingValues] = useState(false);
  const [isEditMode, setIsEditMode] = useState(true);
  const [values, setValues] = useState<Record<string, string>>({});
  const hasUnsavedChangesRef = useRef(false);
  const hydratedUserIdRef = useRef<string | null>(null);

  // Dialog states for Category / Field / ConfirmDelete
  const [categoryDialog, setCategoryDialog] = useState<{
    open: boolean;
    mode: 'add' | 'edit';
    category: AutofillCategoryDefinition | null;
  }>({ open: false, mode: 'add', category: null });

  const [fieldDialog, setFieldDialog] = useState<{
    open: boolean;
    mode: 'add' | 'edit';
    categoryId: string;
    categoryTitle: string;
    field: AutofillFieldDefinition | null;
  }>({ open: false, mode: 'add', categoryId: '', categoryTitle: '', field: null });

  const [pendingDelete, setPendingDelete] = useState<PendingDeleteAction | null>(null);

  // Drag-and-drop state for categories & fields
  const [draggedCatIdx, setDraggedCatIdx] = useState<number | null>(null);
  const [dragOverCatIdx, setDragOverCatIdx] = useState<number | null>(null);
  const catDragActiveRef = useRef(false);

  const [draggedField, setDraggedField] = useState<{ catId: string; index: number } | null>(null);
  const [dragOverField, setDragOverField] = useState<{ catId: string; index: number } | null>(null);
  const fieldDragActiveRef = useRef(false);

  const showEditControls = canManageSchema && isEditMode;

  useEffect(() => {
    const resetDragHandles = () => {
      catDragActiveRef.current = false;
      fieldDragActiveRef.current = false;
    };
    window.addEventListener('pointerup', resetDragHandles);
    return () => window.removeEventListener('pointerup', resetDragHandles);
  }, []);

  useEffect(() => {
    const activeId = user?.id || authUser?.id || student.id || null;
    if (hydratedUserIdRef.current !== activeId) {
      hasUnsavedChangesRef.current = false;
      hydratedUserIdRef.current = activeId;
    } else if (hasUnsavedChangesRef.current) {
      return;
    }

    setValues(
      buildInitialValuesMap(
        user as unknown as Record<string, unknown>,
        authUser?.email,
        student as unknown as Record<string, unknown>
      )
    );
  }, [user, authUser, student]);

  const setFieldValue = useCallback((key: string, nextVal: string) => {
    hasUnsavedChangesRef.current = true;
    setValues((prev) => ({ ...prev, [key]: nextVal }));
  }, []);

  const totalFieldCount = allFields.length;
  const completedFieldCount = useMemo(
    () =>
      allFields.filter((f) => {
        const v = values[f.key];
        return typeof v === 'string' && v.trim().length > 0;
      }).length,
    [allFields, values]
  );

  // Category CRUD + Reorder
  const handleSaveCategoryDialog = async (data: {
    title: string;
    icon: AutofillCategoryIconKey;
  }) => {
    if (categoryDialog.mode === 'add') {
      const nextCat: AutofillCategoryDefinition = {
        id: createUniqueId('cat'),
        title: data.title,
        icon: data.icon,
        fields: [],
      };
      await saveSchema([...categories, nextCat], `Added category "${data.title}".`);
    } else if (categoryDialog.category) {
      const targetId = categoryDialog.category.id;
      const next = categories.map((cat) =>
        cat.id === targetId ? { ...cat, title: data.title, icon: data.icon } : cat
      );
      await saveSchema(next, 'Category updated.');
    }
  };

  const handleRenameCategoryInline = async (catId: string, nextTitle: string) => {
    const next = categories.map((cat) =>
      cat.id === catId ? { ...cat, title: nextTitle } : cat
    );
    await saveSchema(next);
  };

  const handleDropCategory = async (targetIdx: number) => {
    if (draggedCatIdx !== null && draggedCatIdx !== targetIdx) {
      const reordered = reorderArray(categories, draggedCatIdx, targetIdx);
      await saveSchema(reordered);
    }
    setDraggedCatIdx(null);
    setDragOverCatIdx(null);
    catDragActiveRef.current = false;
  };

  // Field CRUD + Reorder
  const handleSaveFieldDialog = async (data: {
    label: string;
    placeholder: string;
    valueType: AutofillFieldValueType;
    options: AutofillFieldOption[];
    colSpan: 1 | 2 | 3;
  }) => {
    if (fieldDialog.mode === 'add') {
      const newKey = createFieldKeyFromLabel(data.label, allFieldKeys);
      const newField: AutofillFieldDefinition = {
        id: createUniqueId('fld'),
        key: newKey,
        label: data.label,
        placeholder: data.placeholder,
        valueType: data.valueType,
        options: data.options,
        colSpan: data.colSpan,
      };
      const next = categories.map((cat) =>
        cat.id === fieldDialog.categoryId
          ? { ...cat, fields: [...cat.fields, newField] }
          : cat
      );
      await saveSchema(next, `Added field "${data.label}".`);
    } else if (fieldDialog.field) {
      const targetId = fieldDialog.field.id;
      const next = categories.map((cat) =>
        cat.id === fieldDialog.categoryId
          ? {
              ...cat,
              fields: cat.fields.map((f) =>
                f.id === targetId
                  ? {
                      ...f,
                      label: data.label,
                      placeholder: data.placeholder,
                      valueType: data.valueType,
                      options: data.options,
                      colSpan: data.colSpan,
                    }
                  : f
              ),
            }
          : cat
      );
      await saveSchema(next, 'Field updated.');
    }
  };

  const handleRenameFieldInline = async (catId: string, fieldId: string, nextLabel: string) => {
    const next = categories.map((cat) =>
      cat.id === catId
        ? {
            ...cat,
            fields: cat.fields.map((f) =>
              f.id === fieldId ? { ...f, label: nextLabel } : f
            ),
          }
        : cat
    );
    await saveSchema(next);
  };

  const handleUpdateFieldOptionsInline = async (
    catId: string,
    fieldId: string,
    nextOptions: AutofillFieldOption[]
  ) => {
    const next = categories.map((cat) =>
      cat.id === catId
        ? {
            ...cat,
            fields: cat.fields.map((f) =>
              f.id === fieldId ? { ...f, options: nextOptions } : f
            ),
          }
        : cat
    );
    await saveSchema(next);
  };

  const handleDropField = async (catId: string, targetIdx: number) => {
    if (draggedField && draggedField.catId === catId && draggedField.index !== targetIdx) {
      const next = categories.map((cat) =>
        cat.id === catId
          ? { ...cat, fields: reorderArray(cat.fields, draggedField.index, targetIdx) }
          : cat
      );
      await saveSchema(next);
    }
    setDraggedField(null);
    setDragOverField(null);
    fieldDragActiveRef.current = false;
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    if (pendingDelete.type === 'reset') {
      await resetToDefaultSchema();
      setPendingDelete(null);
      return;
    }
    if (pendingDelete.type === 'category') {
      if (categories.length <= 1) {
        toast.error('At least one category must remain.');
        setPendingDelete(null);
        return;
      }
      const next = categories.filter((c) => c.id !== pendingDelete.categoryId);
      await saveSchema(next, `Deleted category "${pendingDelete.label}".`);
      setPendingDelete(null);
      return;
    }
    if (pendingDelete.type === 'field') {
      const next = categories.map((cat) =>
        cat.id === pendingDelete.categoryId
          ? {
              ...cat,
              fields: cat.fields.filter((f) => f.id !== pendingDelete.fieldId),
            }
          : cat
      );
      await saveSchema(next, `Deleted field "${pendingDelete.label}".`);
      setPendingDelete(null);
    }
  };

  const handleAvatarFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validationErr = validateFileForBucket(file, 'avatars');
    if (validationErr) {
      toast.error(validationErr);
      e.target.value = '';
      return;
    }
    setCropTargetFile(file);
  };

  const handleAvatarCropComplete = async (croppedFile: File) => {
    setCropTargetFile(null);
    if (avatarInputRef.current) avatarInputRef.current.value = '';

    const userId = user?.id || authUser?.id;
    if (!userId) {
      toast.error('Please sign in again to update your photo.');
      return;
    }

    const previousAvatar = user?.avatar_url || null;
    setIsUploadingAvatar(true);
    try {
      const { publicUrl } = await uploadFileToBucket({
        supabase,
        bucket: 'avatars',
        file: croppedFile,
        folder: userId,
      });

      const { data: updatedRows, error } = await supabase
        .from('profiles')
        .update({ avatar_url: publicUrl })
        .eq('id', userId)
        .select('id');

      if (error) throw error;
      if (!updatedRows || updatedRows.length === 0) {
        throw new Error('Could not update profile picture.');
      }

      await supabase.auth.updateUser({ data: { avatar_url: publicUrl } });
      if (previousAvatar && previousAvatar !== publicUrl) {
        removeFileByPublicUrl(supabase, 'avatars', previousAvatar);
      }

      await logClientAction(supabase, {
        actionType: 'profile.update',
        category: 'account',
        description: 'Updated profile picture',
      });

      await refreshProfile();
      toast.success('Profile picture updated.');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to update profile picture.'));
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleCopyCommunicationToPermanent = () => {
    const comm = values.communication_address || '';
    if (!comm.trim()) {
      toast.error('Enter Communication Address first.');
      return;
    }
    setFieldValue('permanent_address', comm);
    toast.success('Copied Communication Address to Permanent Address.');
  };

  const handleSaveValues = async (e: React.FormEvent) => {
    e.preventDefault();
    const userId = user?.id || authUser?.id;
    if (!userId) {
      toast.error('Please sign in again to save your profile.');
      return;
    }

    const builtInPayload: Record<string, string | null> = {};
    const customPayload: Record<string, string> = {};

    for (const [k, rawVal] of Object.entries(values)) {
      const v = typeof rawVal === 'string' ? rawVal : '';
      if (BUILT_IN_PROFILE_COLUMN_KEYS.has(k)) {
        if (PROTECTED_PROFILE_KEYS.has(k)) continue;
        if (k === 'aadhar_number') {
          builtInPayload[k] = v ? v.replace(/[\s-]/g, '') : null;
        } else if (k === 'communication_pincode') {
          builtInPayload[k] = v ? v.replace(/\s+/g, '') : null;
        } else if (k === 'personal_email' || k === 'mother_email' || k === 'father_email') {
          builtInPayload[k] = v.trim();
        } else {
          builtInPayload[k] = v.trim() || null;
        }
      } else {
        const trimmed = v.trim();
        if (trimmed) {
          customPayload[k] = trimmed;
        }
      }
    }

    const parsed = studentProfileSchema.safeParse({
      ...builtInPayload,
      custom_autofill_values: customPayload,
    });

    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || 'Please check highlighted fields.');
      return;
    }

    setIsSavingValues(true);
    try {
      const dbPayload: ProfileUpdate = {};
      for (const [k, v] of Object.entries(parsed.data)) {
        if (PROTECTED_PROFILE_KEYS.has(k) || k === 'custom_autofill_values') continue;
        (dbPayload as Record<string, unknown>)[k] = v || null;
      }
      dbPayload.full_name =
        parsed.data.full_name || user?.full_name || student.fullName || 'Campus User';
      dbPayload.custom_autofill_values = (parsed.data.custom_autofill_values || {}) as NonNullable<Json>;

      const { data: updatedRows, error } = await supabase
        .from('profiles')
        .update(dbPayload)
        .eq('id', userId)
        .select('id');

      if (error) throw error;
      if (!updatedRows || updatedRows.length === 0) {
        throw new Error('Could not save profile changes. Please verify your session.');
      }

      await supabase.auth.updateUser({
        data: {
          full_name: dbPayload.full_name,
        },
      });

      await logClientAction(supabase, {
        actionType: 'profile.update',
        category: 'account',
        description: `Updated Student Profile & Autofill Details (${completedFieldCount}/${totalFieldCount} fields filled)`,
      });

      hasUnsavedChangesRef.current = false;
      await refreshProfile();
      toast.success('Student Profile saved! Forms & Compliance utilities are synced.');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to update profile.'));
    } finally {
      setIsSavingValues(false);
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-6">
      {/* Header Card */}
      <div className="p-6 rounded-3xl bg-surface-container-lowest border border-outline-variant/60 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="relative">
            <UserAvatar
              name={values.full_name || student.fullName}
              avatarUrl={user?.avatar_url || student.avatarUrl}
              size="lg"
            />
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              onChange={handleAvatarFileSelected}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              disabled={isUploadingAvatar}
              title="Change profile picture"
              className="absolute -bottom-1 -right-1 p-1.5 rounded-full bg-primary text-on-primary shadow-md hover:scale-105 transition-transform disabled:opacity-60"
            >
              {isUploadingAvatar ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Camera className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-sans text-headline-lg font-bold text-primary tracking-tight">
                Student Profile &amp; Auto-Prefill Details
              </h1>
              <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 font-semibold">
                {completedFieldCount} / {totalFieldCount} fields saved
              </span>
              {isSavingSchema && (
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-primary/10 text-primary flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Syncing layout...
                </span>
              )}
            </div>
            <p className="text-xs md:text-sm text-on-surface-variant max-w-2xl">
              Saved here once to auto-fill Google Forms and copy into sheets.
            </p>
            {canManageSchema && isEditMode && (
              <p className="text-[11px] text-primary/80 font-medium">
                Edit mode: drag handles to reorder, or double-click any label to rename.
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canManageSchema && (
            <>
              <Button
                type="button"
                variant={isEditMode ? 'secondary' : 'outline'}
                size="icon"
                onClick={() => setIsEditMode((prev) => !prev)}
                title={isEditMode ? 'Switch to Student Preview' : 'Customize Categories & Fields'}
                aria-label={isEditMode ? 'Switch to Student Preview' : 'Customize Categories & Fields'}
                className="rounded-xl h-10 w-10"
              >
                {isEditMode ? <Eye className="w-4 h-4" /> : <SlidersHorizontal className="w-4 h-4" />}
              </Button>
              {isEditMode && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setPendingDelete({ type: 'reset' })}
                  title="Reset autofill layout to default campus template"
                  aria-label="Reset autofill layout to default"
                  className="rounded-xl h-10 w-10 border-outline-variant/70 text-on-surface-variant hover:text-amber-600"
                >
                  <RotateCcw className="w-4 h-4" />
                </Button>
              )}
            </>
          )}

          <Button
            type="button"
            onClick={handleSaveValues}
            disabled={isSavingValues}
            className="rounded-xl bg-primary text-on-primary hover:bg-primary/90 font-semibold gap-2 shrink-0 px-5"
          >
            {isSavingValues ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{isSavingValues ? 'Saving...' : 'Save All Details'}</span>
          </Button>
        </div>
      </div>

      {/* Dynamic Category Cards */}
      <form onSubmit={handleSaveValues} className="space-y-5">
        {isLoadingSchema ? (
          <div className="space-y-5">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={`profile-cat-skel-${idx}`}
                className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 space-y-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <Skeleton className="h-5 w-52 rounded-lg bg-surface-container-high" />
                  <Skeleton className="h-7 w-20 rounded-lg bg-surface-container" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {Array.from({ length: 6 }).map((__, fIdx) => (
                    <div key={`field-skel-${idx}-${fIdx}`} className="space-y-1.5">
                      <Skeleton className="h-3.5 w-28 rounded bg-surface-container-high" />
                      <Skeleton className="h-9 w-full rounded-xl bg-surface-container" />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          categories.map((category, catIdx) => (
            <section
              key={category.id}
              draggable={showEditControls}
              onDragStart={(e) => {
                if (!catDragActiveRef.current) {
                  e.preventDefault();
                  return;
                }
                setDraggedCatIdx(catIdx);
                e.dataTransfer.effectAllowed = 'move';
              }}
              onDragOver={(e) => {
                if (draggedCatIdx === null) return;
                e.preventDefault();
                setDragOverCatIdx(catIdx);
              }}
              onDrop={(e) => {
                if (draggedCatIdx === null) return;
                e.preventDefault();
                void handleDropCategory(catIdx);
              }}
              onDragEnd={() => {
                setDraggedCatIdx(null);
                setDragOverCatIdx(null);
                catDragActiveRef.current = false;
              }}
              className={cn(
                'p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 space-y-4 transition-all',
                dragOverCatIdx === catIdx && draggedCatIdx !== catIdx && 'ring-2 ring-primary/50 border-primary bg-primary/[0.03]',
                draggedCatIdx === catIdx && 'opacity-50'
              )}
            >
              {/* Category Header Row */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {showEditControls && (
                    <span
                      onPointerDown={() => {
                        catDragActiveRef.current = true;
                      }}
                      title="Drag category up or down"
                      aria-label={`Drag category ${category.title}`}
                      className="cursor-grab active:cursor-grabbing text-on-surface-variant hover:text-primary p-1 -ml-1 rounded-md shrink-0"
                    >
                      <GripVertical className="w-4 h-4" />
                    </span>
                  )}
                  <CategoryIcon icon={category.icon} />
                  <InlineEditableLabel
                    as="h2"
                    value={category.title}
                    canEdit={canManageSchema}
                    onCommit={(nextTitle) => void handleRenameCategoryInline(category.id, nextTitle)}
                    className="font-sans text-sm font-bold text-primary truncate"
                    inputClassName="h-7 text-sm font-bold max-w-md"
                  />
                </div>

                {showEditControls && (
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() =>
                        setFieldDialog({
                          open: true,
                          mode: 'add',
                          categoryId: category.id,
                          categoryTitle: category.title,
                          field: null,
                        })
                      }
                      title="Add field to category"
                      aria-label={`Add field to ${category.title}`}
                      className="h-7 w-7 rounded-lg text-on-surface-variant hover:text-primary hover:bg-primary/10"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() =>
                        setCategoryDialog({
                          open: true,
                          mode: 'edit',
                          category,
                        })
                      }
                      title="Edit category"
                      aria-label={`Edit category ${category.title}`}
                      className="h-7 w-7 rounded-lg text-on-surface-variant hover:text-primary hover:bg-primary/10"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    {categories.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() =>
                          setPendingDelete({
                            type: 'category',
                            categoryId: category.id,
                            label: category.title,
                          })
                        }
                        title="Delete category"
                        aria-label={`Delete category ${category.title}`}
                        className="h-7 w-7 rounded-lg text-on-surface-variant hover:text-rose-600 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                )}
              </div>

              {/* Fields Grid */}
              {category.fields.length === 0 ? (
                <div className="py-6 px-4 rounded-xl border border-dashed border-outline-variant/60 text-center text-xs text-on-surface-variant">
                  No fields in this category yet.
                  {showEditControls && ' Click + in the category header to add a field.'}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {category.fields.map((field, fIdx) => (
                    <AutofillFieldCard
                      key={field.id}
                      field={field}
                      value={values[field.key] || ''}
                      canManageSchema={canManageSchema}
                      isEditMode={isEditMode}
                      isDragging={
                        draggedField?.catId === category.id && draggedField.index === fIdx
                      }
                      isDragOver={
                        dragOverField?.catId === category.id &&
                        dragOverField.index === fIdx &&
                        draggedField?.index !== fIdx
                      }
                      onValueChange={(nextVal) => setFieldValue(field.key, nextVal)}
                      onRenameField={(nextLabel) =>
                        void handleRenameFieldInline(category.id, field.id, nextLabel)
                      }
                      onEditField={() =>
                        setFieldDialog({
                          open: true,
                          mode: 'edit',
                          categoryId: category.id,
                          categoryTitle: category.title,
                          field,
                        })
                      }
                      onDeleteField={() =>
                        setPendingDelete({
                          type: 'field',
                          categoryId: category.id,
                          fieldId: field.id,
                          label: field.label,
                        })
                      }
                      onUpdateOptions={(nextOptions) =>
                        void handleUpdateFieldOptionsInline(category.id, field.id, nextOptions)
                      }
                      onDragHandlePointerDown={() => {
                        fieldDragActiveRef.current = true;
                      }}
                      onDragStart={(e) => {
                        if (!fieldDragActiveRef.current) {
                          e.preventDefault();
                          return;
                        }
                        e.stopPropagation();
                        setDraggedField({ catId: category.id, index: fIdx });
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragOver={(e) => {
                        if (!draggedField || draggedField.catId !== category.id) return;
                        e.preventDefault();
                        e.stopPropagation();
                        setDragOverField({ catId: category.id, index: fIdx });
                      }}
                      onDrop={(e) => {
                        if (!draggedField || draggedField.catId !== category.id) return;
                        e.preventDefault();
                        e.stopPropagation();
                        void handleDropField(category.id, fIdx);
                      }}
                      onDragEnd={() => {
                        setDraggedField(null);
                        setDragOverField(null);
                        fieldDragActiveRef.current = false;
                      }}
                      showCopyCommAddress={
                        field.key === 'permanent_address' &&
                        allFieldKeys.has('communication_address')
                      }
                      onCopyCommAddress={handleCopyCommunicationToPermanent}
                    />
                  ))}
                </div>
              )}
            </section>
          ))
        )}

        {/* Bottom Add Category Button (icon-only, compact) + Save Row */}
        <div className="flex items-center justify-between gap-4 pt-1">
          {showEditControls ? (
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() =>
                setCategoryDialog({
                  open: true,
                  mode: 'add',
                  category: null,
                })
              }
              title="Add new category"
              aria-label="Add new category"
              className="h-10 w-10 rounded-xl border-dashed border-outline-variant/80 text-primary hover:bg-primary/10 hover:border-primary"
            >
              <Plus className="w-4 h-4" />
            </Button>
          ) : (
            <div />
          )}

          <Button
            type="submit"
            disabled={isSavingValues}
            className="rounded-xl bg-primary text-on-primary font-semibold text-xs gap-1.5 px-5"
          >
            {isSavingValues ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>{isSavingValues ? 'Saving...' : 'Save All Details'}</span>
          </Button>
        </div>
      </form>

      <CategoryConfigDialog
        isOpen={categoryDialog.open}
        mode={categoryDialog.mode}
        initialCategory={categoryDialog.category}
        onClose={() => setCategoryDialog((prev) => ({ ...prev, open: false }))}
        onSave={(data) => void handleSaveCategoryDialog(data)}
      />

      <FieldConfigDialog
        isOpen={fieldDialog.open}
        mode={fieldDialog.mode}
        initialField={fieldDialog.field}
        categoryTitle={fieldDialog.categoryTitle}
        onClose={() => setFieldDialog((prev) => ({ ...prev, open: false }))}
        onSave={(data) => void handleSaveFieldDialog(data)}
      />

      <ConfirmDeleteDialog
        isOpen={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        onConfirm={handleConfirmDelete}
        isLoading={isSavingSchema}
        title={
          pendingDelete?.type === 'reset'
            ? 'Reset Autofill Layout?'
            : pendingDelete?.type === 'category'
              ? 'Delete Category?'
              : 'Delete Field?'
        }
        description={
          pendingDelete?.type === 'reset'
            ? 'Restore the default categories and fields? Saved student values will stay intact.'
            : pendingDelete?.type === 'category'
              ? `Remove "${pendingDelete.label}" from the form? Saved student values stay intact.`
              : pendingDelete?.type === 'field'
                ? `Remove field "${pendingDelete.label}" from the form?`
                : undefined
        }
        confirmLabel={pendingDelete?.type === 'reset' ? 'Reset Template' : 'Delete'}
        variant={pendingDelete?.type === 'reset' ? 'primary' : 'danger'}
      />

      <AvatarCropDialog
        isOpen={Boolean(cropTargetFile)}
        imageFile={cropTargetFile}
        onClose={() => {
          setCropTargetFile(null);
          if (avatarInputRef.current) avatarInputRef.current.value = '';
        }}
        onCropComplete={handleAvatarCropComplete}
      />
    </div>
  );
}
