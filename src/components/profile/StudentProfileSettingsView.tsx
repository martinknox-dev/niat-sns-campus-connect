'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  UserCheck,
  Users,
  MapPin,
  ShieldCheck,
  ImageIcon,
  GraduationCap,
  Landmark,
  Save,
  Loader2,
  Camera,
  Copy,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { UserAvatar } from '@/components/ui/user-avatar';
import { EditProfileDialog } from '@/components/modals/EditProfileDialog';
import { useAuth } from '@/context/AuthContext';
import { useCampus } from '@/components/dashboard/CampusDataContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { studentProfileSchema } from '@/lib/validations';
import { SCHOOL_HISTORY_GRADES, formatSectionLabel } from '@/lib/formPrefill';
import type { ProfileUpdate } from '@/types/database.types';
import { toast } from 'sonner';
import { getErrorMessage } from '@/lib/utils';

interface ProfileFormState {
  full_name: string;
  niat_id: string;
  student_first_name: string;
  student_last_name: string;
  mother_full_name: string;
  mother_first_name: string;
  mother_last_name: string;
  mother_name: string;
  mother_phone: string;
  mother_email: string;
  father_full_name: string;
  father_first_name: string;
  father_last_name: string;
  father_name: string;
  father_phone: string;
  father_email: string;
  parent_occupation: string;
  parent_annual_income: string;
  branch: string;
  phone: string;
  email: string;
  personal_email: string;
  dob: string;
  qualifying_exam: string;
  aadhar_number: string;
  communication_address: string;
  state: string;
  district: string;
  taluk: string;
  communication_pincode: string;
  native_district: string;
  permanent_address: string;
  civic_status: string;
  gender: string;
  mother_tongue: string;
  nationality: string;
  nativity: string;
  religion: string;
  community_name: string;
  caste_name: string;
  community_certificate_no: string;
  profile_pic_drive_url: string;
  sign_pic_drive_url: string;
  pmss_scholarship_eligible: string;
  planning_educational_loan: string;
  school_category: string;
  school_civic_status: string;
  studied_8_to_12_in_tn: string;
  studied_rte_6_to_8_govt_9_to_12: string;
  grade7_school_name: string;
  grade7_year_of_passing: string;
  grade7_state: string;
  grade7_district: string;
  grade7_block: string;
  grade8_school_name: string;
  grade8_year_of_passing: string;
  grade8_state: string;
  grade8_district: string;
  grade8_block: string;
  grade9_school_name: string;
  grade9_year_of_passing: string;
  grade9_district: string;
  grade9_state: string;
  grade9_block: string;
  grade10_school_name: string;
  grade10_year_of_passing: string;
  grade10_state: string;
  grade10_district: string;
  grade10_block: string;
  grade11_school_name: string;
  grade11_year_of_passing: string;
  grade11_state: string;
  grade11_district: string;
  grade11_block: string;
  grade12_school_name: string;
  grade12_year_of_passing: string;
  grade12_state: string;
  grade12_district: string;
  grade12_block: string;
}

const INITIAL_FORM_STATE: ProfileFormState = {
  full_name: '',
  niat_id: '',
  student_first_name: '',
  student_last_name: '',
  mother_full_name: '',
  mother_first_name: '',
  mother_last_name: '',
  mother_name: '',
  mother_phone: '',
  mother_email: '',
  father_full_name: '',
  father_first_name: '',
  father_last_name: '',
  father_name: '',
  father_phone: '',
  father_email: '',
  parent_occupation: '',
  parent_annual_income: '',
  branch: '',
  phone: '',
  email: '',
  personal_email: '',
  dob: '',
  qualifying_exam: '',
  aadhar_number: '',
  communication_address: '',
  state: '',
  district: '',
  taluk: '',
  communication_pincode: '',
  native_district: '',
  permanent_address: '',
  civic_status: '',
  gender: '',
  mother_tongue: '',
  nationality: 'Indian',
  nativity: '',
  religion: '',
  community_name: '',
  caste_name: '',
  community_certificate_no: '',
  profile_pic_drive_url: '',
  sign_pic_drive_url: '',
  pmss_scholarship_eligible: '',
  planning_educational_loan: '',
  school_category: '',
  school_civic_status: '',
  studied_8_to_12_in_tn: '',
  studied_rte_6_to_8_govt_9_to_12: '',
  grade7_school_name: '',
  grade7_year_of_passing: '',
  grade7_state: '',
  grade7_district: '',
  grade7_block: '',
  grade8_school_name: '',
  grade8_year_of_passing: '',
  grade8_state: '',
  grade8_district: '',
  grade8_block: '',
  grade9_school_name: '',
  grade9_year_of_passing: '',
  grade9_district: '',
  grade9_state: '',
  grade9_block: '',
  grade10_school_name: '',
  grade10_year_of_passing: '',
  grade10_state: '',
  grade10_district: '',
  grade10_block: '',
  grade11_school_name: '',
  grade11_year_of_passing: '',
  grade11_state: '',
  grade11_district: '',
  grade11_block: '',
  grade12_school_name: '',
  grade12_year_of_passing: '',
  grade12_state: '',
  grade12_district: '',
  grade12_block: '',
};

const TOTAL_PROFILE_FIELDS = Object.keys(INITIAL_FORM_STATE).length;

export function StudentProfileSettingsView() {
  const { user, authUser, refreshProfile } = useAuth();
  const { student } = useCampus();
  const [supabase] = useState(() => createClient());
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [form, setForm] = useState<ProfileFormState>(INITIAL_FORM_STATE);
  const hasUnsavedChangesRef = useRef(false);
  const hydratedUserIdRef = useRef<string | null>(null);

  const setField = (key: keyof ProfileFormState, value: string) => {
    hasUnsavedChangesRef.current = true;
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  useEffect(() => {
    const activeId = user?.id || authUser?.id || student.id || null;
    if (hydratedUserIdRef.current !== activeId) {
      hasUnsavedChangesRef.current = false;
      hydratedUserIdRef.current = activeId;
    } else if (hasUnsavedChangesRef.current) {
      return;
    }

    setForm({
      full_name: user?.full_name || student.fullName || '',
      niat_id: user?.niat_id || student.niatId || '',
      student_first_name: user?.student_first_name || student.studentFirstName || '',
      student_last_name: user?.student_last_name || student.studentLastName || '',
      mother_full_name: user?.mother_full_name || student.motherFullName || '',
      mother_first_name: user?.mother_first_name || student.motherFirstName || '',
      mother_last_name: user?.mother_last_name || student.motherLastName || '',
      mother_name: user?.mother_name || student.motherName || '',
      mother_phone: user?.mother_phone || student.motherPhone || '',
      mother_email: user?.mother_email || student.motherEmail || '',
      father_full_name: user?.father_full_name || student.fatherFullName || '',
      father_first_name: user?.father_first_name || student.fatherFirstName || '',
      father_last_name: user?.father_last_name || student.fatherLastName || '',
      father_name: user?.father_name || student.fatherName || '',
      father_phone: user?.father_phone || student.fatherPhone || '',
      father_email: user?.father_email || student.fatherEmail || '',
      parent_occupation: user?.parent_occupation || student.parentOccupation || '',
      parent_annual_income: user?.parent_annual_income || student.parentAnnualIncome || '',
      branch: user?.branch || student.branch || '',
      phone: user?.phone || student.phone || '',
      email: user?.email || authUser?.email || student.email || '',
      personal_email: user?.personal_email || student.personalEmail || '',
      dob: user?.dob || student.dob || '',
      qualifying_exam: user?.qualifying_exam || student.qualifyingExam || '',
      aadhar_number: user?.aadhar_number || student.aadharNumber || '',
      communication_address: user?.communication_address || student.communicationAddress || '',
      state: user?.state || student.state || '',
      district: user?.district || student.district || '',
      taluk: user?.taluk || student.taluk || '',
      communication_pincode: user?.communication_pincode || student.communicationPincode || '',
      native_district: user?.native_district || student.nativeDistrict || '',
      permanent_address: user?.permanent_address || student.permanentAddress || '',
      civic_status: user?.civic_status || student.civicStatus || '',
      gender: user?.gender || student.gender || '',
      mother_tongue: user?.mother_tongue || student.motherTongue || '',
      nationality: user?.nationality || student.nationality || 'Indian',
      nativity: user?.nativity || student.nativity || '',
      religion: user?.religion || student.religion || '',
      community_name: user?.community_name || student.communityName || '',
      caste_name: user?.caste_name || student.casteName || '',
      community_certificate_no:
        user?.community_certificate_no || student.communityCertificateNo || '',
      profile_pic_drive_url: user?.profile_pic_drive_url || student.profilePicDriveUrl || '',
      sign_pic_drive_url: user?.sign_pic_drive_url || student.signPicDriveUrl || '',
      pmss_scholarship_eligible:
        user?.pmss_scholarship_eligible || student.pmssScholarshipEligible || '',
      planning_educational_loan:
        user?.planning_educational_loan || student.planningEducationalLoan || '',
      school_category: user?.school_category || student.schoolCategory || '',
      school_civic_status: user?.school_civic_status || student.schoolCivicStatus || '',
      studied_8_to_12_in_tn: user?.studied_8_to_12_in_tn || student.studied8To12InTn || '',
      studied_rte_6_to_8_govt_9_to_12:
        user?.studied_rte_6_to_8_govt_9_to_12 || student.studiedRte6To8Govt9To12 || '',
      grade7_school_name: user?.grade7_school_name || student.grade7SchoolName || '',
      grade7_year_of_passing: user?.grade7_year_of_passing || student.grade7YearOfPassing || '',
      grade7_state: user?.grade7_state || student.grade7State || '',
      grade7_district: user?.grade7_district || student.grade7District || '',
      grade7_block: user?.grade7_block || student.grade7Block || '',
      grade8_school_name: user?.grade8_school_name || student.grade8SchoolName || '',
      grade8_year_of_passing: user?.grade8_year_of_passing || student.grade8YearOfPassing || '',
      grade8_state: user?.grade8_state || student.grade8State || '',
      grade8_district: user?.grade8_district || student.grade8District || '',
      grade8_block: user?.grade8_block || student.grade8Block || '',
      grade9_school_name: user?.grade9_school_name || student.grade9SchoolName || '',
      grade9_year_of_passing: user?.grade9_year_of_passing || student.grade9YearOfPassing || '',
      grade9_district: user?.grade9_district || student.grade9District || '',
      grade9_state: user?.grade9_state || student.grade9State || '',
      grade9_block: user?.grade9_block || student.grade9Block || '',
      grade10_school_name: user?.grade10_school_name || student.grade10SchoolName || '',
      grade10_year_of_passing: user?.grade10_year_of_passing || student.grade10YearOfPassing || '',
      grade10_state: user?.grade10_state || student.grade10State || '',
      grade10_district: user?.grade10_district || student.grade10District || '',
      grade10_block: user?.grade10_block || student.grade10Block || '',
      grade11_school_name: user?.grade11_school_name || student.grade11SchoolName || '',
      grade11_year_of_passing: user?.grade11_year_of_passing || student.grade11YearOfPassing || '',
      grade11_state: user?.grade11_state || student.grade11State || '',
      grade11_district: user?.grade11_district || student.grade11District || '',
      grade11_block: user?.grade11_block || student.grade11Block || '',
      grade12_school_name: user?.grade12_school_name || student.grade12SchoolName || '',
      grade12_year_of_passing: user?.grade12_year_of_passing || student.grade12YearOfPassing || '',
      grade12_state: user?.grade12_state || student.grade12State || '',
      grade12_district: user?.grade12_district || student.grade12District || '',
      grade12_block: user?.grade12_block || student.grade12Block || '',
    });
  }, [user, authUser, student]);

  const completedFieldCount = useMemo(
    () => Object.values(form).filter((v) => v.trim().length > 0).length,
    [form]
  );

  const handleCopyCommunicationToPermanent = () => {
    if (!form.communication_address.trim()) {
      toast.error('Enter Communication Address first.');
      return;
    }
    setField('permanent_address', form.communication_address);
    toast.success('Copied Communication Address to Permanent Address.');
  };

  const handleCopyPreviousGrade = (index: number) => {
    if (index <= 0) return;
    const prevCfg = SCHOOL_HISTORY_GRADES[index - 1];
    const currCfg = SCHOOL_HISTORY_GRADES[index];
    hasUnsavedChangesRef.current = true;
    setForm((prev) => ({
      ...prev,
      [currCfg.prefillKeys.school]: prev[prevCfg.prefillKeys.school as keyof ProfileFormState],
      [currCfg.prefillKeys.state]: prev[prevCfg.prefillKeys.state as keyof ProfileFormState],
      [currCfg.prefillKeys.district]: prev[prevCfg.prefillKeys.district as keyof ProfileFormState],
      ...(currCfg.hasBlock && currCfg.prefillKeys.block && prevCfg.prefillKeys.block
        ? {
            [currCfg.prefillKeys.block]:
              prev[prevCfg.prefillKeys.block as keyof ProfileFormState],
          }
        : {}),
    }));
    toast.success(`Copied school & location details from ${prevCfg.grade} to ${currCfg.grade}.`);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const userId = user?.id || authUser?.id;
    if (!userId) {
      toast.error('Please sign in again to save your profile.');
      return;
    }

    const sanitizedPayload: Record<string, string | null> = {};
    for (const [k, v] of Object.entries(form)) {
      if (k === 'aadhar_number') {
        sanitizedPayload[k] = v ? v.replace(/[\s-]/g, '') : null;
      } else if (k === 'communication_pincode') {
        sanitizedPayload[k] = v ? v.replace(/\s+/g, '') : null;
      } else if (k === 'email' || k === 'personal_email' || k === 'mother_email' || k === 'father_email') {
        sanitizedPayload[k] = v.trim();
      } else {
        sanitizedPayload[k] = v.trim() || null;
      }
    }

    const PROTECTED_PROFILE_KEYS = new Set(['email', 'niat_id', 'roll_no', 'class_id', 'section']);
    Array.from(PROTECTED_PROFILE_KEYS).forEach((key) => {
      delete (sanitizedPayload as Record<string, unknown>)[key];
    });

    const parsed = studentProfileSchema.safeParse(sanitizedPayload);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || 'Please check highlighted fields.');
      return;
    }

    setIsSaving(true);
    try {
      const dbPayload: ProfileUpdate = {};
      for (const [k, v] of Object.entries(parsed.data)) {
        if (PROTECTED_PROFILE_KEYS.has(k)) continue;
        (dbPayload as Record<string, unknown>)[k] = v || null;
      }
      dbPayload.full_name =
        parsed.data.full_name || user?.full_name || student.fullName || 'Campus User';

      const { error } = await supabase
        .from('profiles')
        .update(dbPayload)
        .eq('id', userId);

      if (error) throw error;

      await supabase.auth.updateUser({
        data: {
          full_name: dbPayload.full_name,
        },
      });

      await logClientAction(supabase, {
        actionType: 'profile.update',
        category: 'account',
        description: `Updated Student Profile & Compliance Record (${completedFieldCount}/${TOTAL_PROFILE_FIELDS} fields filled)`,
      });

      hasUnsavedChangesRef.current = false;
      await refreshProfile();
      toast.success('Student Profile saved! Forms & Compliance utilities are synced.');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to update profile.'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-6">
      {/* Header Card */}
      <div className="p-6 rounded-3xl bg-surface-container-lowest border border-outline-variant/60 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="relative">
            <UserAvatar
              name={form.full_name || student.fullName}
              avatarUrl={user?.avatar_url || student.avatarUrl}
              size="lg"
            />
            <button
              type="button"
              onClick={() => setIsAvatarModalOpen(true)}
              title="Change profile picture"
              className="absolute -bottom-1 -right-1 p-1.5 rounded-full bg-primary text-on-primary shadow-md hover:scale-105 transition-transform"
            >
              <Camera className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-sans text-headline-lg font-bold text-primary tracking-tight">
                Student Profile &amp; Auto-Prefill Details
              </h1>
              <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 font-semibold">
                {completedFieldCount} / {TOTAL_PROFILE_FIELDS} fields saved
              </span>
            </div>
            <p className="text-xs md:text-sm text-on-surface-variant max-w-2xl">
              Single source of truth used automatically by Forms &amp; Compliance Google Forms and Faculty Spreadsheet TSV rows.
              {form.niat_id ? ` • NIAT ID: ${form.niat_id}` : ''}
              {student.rollNo ? ` • Roll No: ${student.rollNo}` : ''}
              {formatSectionLabel(user?.section || student.section)
                ? ` • ${formatSectionLabel(user?.section || student.section)}`
                : ''}
            </p>
          </div>
        </div>

        <Button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className="rounded-2xl bg-primary text-on-primary hover:bg-primary/90 font-semibold gap-2 shrink-0 px-5"
        >
          {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          <span>{isSaving ? 'Saving...' : 'Save All Details'}</span>
        </Button>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        {/* 1. Student Personal & Academic Details */}
        <section className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 space-y-4">
          <h2 className="font-sans text-sm font-bold text-primary flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-secondary" />
            <span>1. Student Identity, Academic &amp; Contact</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Full Name of Student</Label>
              <Input
                value={form.full_name}
                onChange={(e) => setField('full_name', e.target.value)}
                placeholder="e.g. Arun Kumar S"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">First Name of Student</Label>
              <Input
                value={form.student_first_name}
                onChange={(e) => setField('student_first_name', e.target.value)}
                placeholder="e.g. Arun"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Last Name of Student</Label>
              <Input
                value={form.student_last_name}
                onChange={(e) => setField('student_last_name', e.target.value)}
                placeholder="e.g. Kumar S"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">NIAT ID (Managed by Admin)</Label>
              <Input
                value={form.niat_id}
                readOnly
                disabled
                placeholder="N00A00A0123"
                className="rounded-xl text-xs font-mono bg-surface-container/60 cursor-not-allowed"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Branch</Label>
              <Input
                value={form.branch}
                onChange={(e) => setField('branch', e.target.value)}
                placeholder="e.g. B.E. CSE / B.Tech AI & DS"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Student&apos;s Mobile Number</Label>
              <Input
                type="tel"
                value={form.phone}
                onChange={(e) => setField('phone', e.target.value)}
                placeholder="e.g. 9876543210"
                className="rounded-xl text-xs font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Institutional Mail (Managed by Admin)</Label>
              <Input
                type="email"
                value={form.email}
                readOnly
                disabled
                placeholder="e.g. student@snsct.edu.in"
                className="rounded-xl text-xs font-mono bg-surface-container/60 cursor-not-allowed"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Personal Mail</Label>
              <Input
                type="email"
                value={form.personal_email}
                onChange={(e) => setField('personal_email', e.target.value)}
                placeholder="e.g. student@gmail.com"
                className="rounded-xl text-xs font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">D-O-B</Label>
              <Input
                type="date"
                value={form.dob}
                onChange={(e) => setField('dob', e.target.value)}
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Gender</Label>
              <Select value={form.gender} onValueChange={(v) => setField('gender', v)}>
                <SelectTrigger className="rounded-xl text-xs">
                  <SelectValue placeholder="Select Gender" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="Male">Male</SelectItem>
                  <SelectItem value="Female">Female</SelectItem>
                  <SelectItem value="Other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Qualifying Exam (Matric / CBSE)</Label>
              <Select
                value={form.qualifying_exam}
                onValueChange={(v) => setField('qualifying_exam', v)}
              >
                <SelectTrigger className="rounded-xl text-xs">
                  <SelectValue placeholder="Select Qualifying Exam" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="Matric">Matric</SelectItem>
                  <SelectItem value="CBSE">CBSE</SelectItem>
                  <SelectItem value="State Board">State Board</SelectItem>
                  <SelectItem value="ICSE / ISC">ICSE / ISC</SelectItem>
                  <SelectItem value="Other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Aadhar Number</Label>
              <Input
                inputMode="numeric"
                maxLength={14}
                value={form.aadhar_number}
                onChange={(e) => setField('aadhar_number', e.target.value)}
                placeholder="12-digit Aadhar Number"
                className="rounded-xl text-xs font-mono"
              />
            </div>
          </div>
        </section>

        {/* 2. Parents Details (Father & Mother + Occupation/Income) */}
        <section className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 space-y-4">
          <h2 className="font-sans text-sm font-bold text-primary flex items-center gap-2">
            <Users className="w-4 h-4 text-secondary" />
            <span>2. Parent Details (Father, Mother, Occupation &amp; Income)</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Full Name of Father</Label>
              <Input
                value={form.father_full_name}
                onChange={(e) => setField('father_full_name', e.target.value)}
                placeholder="e.g. Senthil Kumar R"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">First Name of Father</Label>
              <Input
                value={form.father_first_name}
                onChange={(e) => setField('father_first_name', e.target.value)}
                placeholder="e.g. Senthil"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Last Name of Father</Label>
              <Input
                value={form.father_last_name}
                onChange={(e) => setField('father_last_name', e.target.value)}
                placeholder="e.g. Kumar R"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Father&apos;s Name</Label>
              <Input
                value={form.father_name}
                onChange={(e) => setField('father_name', e.target.value)}
                placeholder="e.g. R Senthil Kumar"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Father Mobile Number</Label>
              <Input
                type="tel"
                value={form.father_phone}
                onChange={(e) => setField('father_phone', e.target.value)}
                placeholder="e.g. 9876543211"
                className="rounded-xl text-xs font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Father Email</Label>
              <Input
                type="email"
                value={form.father_email}
                onChange={(e) => setField('father_email', e.target.value)}
                placeholder="e.g. father@gmail.com"
                className="rounded-xl text-xs font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Full Name of Mother</Label>
              <Input
                value={form.mother_full_name}
                onChange={(e) => setField('mother_full_name', e.target.value)}
                placeholder="e.g. Lakshmi Senthil"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">First Name of Mother</Label>
              <Input
                value={form.mother_first_name}
                onChange={(e) => setField('mother_first_name', e.target.value)}
                placeholder="e.g. Lakshmi"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Last Name of Mother</Label>
              <Input
                value={form.mother_last_name}
                onChange={(e) => setField('mother_last_name', e.target.value)}
                placeholder="e.g. Senthil"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Mother&apos;s Name</Label>
              <Input
                value={form.mother_name}
                onChange={(e) => setField('mother_name', e.target.value)}
                placeholder="e.g. Lakshmi S"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Mother Mobile Number</Label>
              <Input
                type="tel"
                value={form.mother_phone}
                onChange={(e) => setField('mother_phone', e.target.value)}
                placeholder="e.g. 9876543212"
                className="rounded-xl text-xs font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Mother Email</Label>
              <Input
                type="email"
                value={form.mother_email}
                onChange={(e) => setField('mother_email', e.target.value)}
                placeholder="e.g. mother@gmail.com"
                className="rounded-xl text-xs font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Parent Occupation</Label>
              <Input
                value={form.parent_occupation}
                onChange={(e) => setField('parent_occupation', e.target.value)}
                placeholder="e.g. Business / Agriculture / Govt. Employee / Engineer"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Parent Annual Income</Label>
              <Input
                value={form.parent_annual_income}
                onChange={(e) => setField('parent_annual_income', e.target.value)}
                placeholder="e.g. 2,50,000"
                className="rounded-xl text-xs font-mono"
              />
            </div>
          </div>
        </section>

        {/* 3. Addresses & Geographic Details */}
        <section className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 space-y-4">
          <h2 className="font-sans text-sm font-bold text-primary flex items-center gap-2">
            <MapPin className="w-4 h-4 text-secondary" />
            <span>3. Communication, Permanent Address &amp; Location</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Communication Address</Label>
              <Textarea
                value={form.communication_address}
                onChange={(e) => setField('communication_address', e.target.value)}
                placeholder="Door No, Street, Area / Village, City"
                rows={3}
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs font-semibold">Permanent Address</Label>
                <button
                  type="button"
                  onClick={handleCopyCommunicationToPermanent}
                  className="text-[11px] font-medium text-primary hover:underline flex items-center gap-1"
                >
                  <Copy className="w-3 h-3" />
                  <span>Same as Communication Address</span>
                </button>
              </div>
              <Textarea
                value={form.permanent_address}
                onChange={(e) => setField('permanent_address', e.target.value)}
                placeholder="Permanent residential address"
                rows={3}
                className="rounded-xl text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">State</Label>
              <Input
                value={form.state}
                onChange={(e) => setField('state', e.target.value)}
                placeholder="e.g. Tamil Nadu"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">District</Label>
              <Input
                value={form.district}
                onChange={(e) => setField('district', e.target.value)}
                placeholder="e.g. Coimbatore"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Taluk</Label>
              <Input
                value={form.taluk}
                onChange={(e) => setField('taluk', e.target.value)}
                placeholder="e.g. Coimbatore North"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Communication Address Pin Code</Label>
              <Input
                inputMode="numeric"
                maxLength={6}
                value={form.communication_pincode}
                onChange={(e) => setField('communication_pincode', e.target.value)}
                placeholder="e.g. 641035"
                className="rounded-xl text-xs font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Native District</Label>
              <Input
                value={form.native_district}
                onChange={(e) => setField('native_district', e.target.value)}
                placeholder="e.g. Coimbatore"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Civic Status (Urban / Rural)</Label>
              <Select
                value={form.civic_status}
                onValueChange={(v) => setField('civic_status', v)}
              >
                <SelectTrigger className="rounded-xl text-xs">
                  <SelectValue placeholder="Select Civic Status" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="Urban">Urban</SelectItem>
                  <SelectItem value="Rural">Rural</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </section>

        {/* 4. Nativity, Religion & Community */}
        <section className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 space-y-4">
          <h2 className="font-sans text-sm font-bold text-primary flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-secondary" />
            <span>4. Demographics, Nativity &amp; Community Certificate</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Mother Tongue</Label>
              <Input
                value={form.mother_tongue}
                onChange={(e) => setField('mother_tongue', e.target.value)}
                placeholder="e.g. Tamil"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Nationality</Label>
              <Input
                value={form.nationality}
                onChange={(e) => setField('nationality', e.target.value)}
                placeholder="e.g. Indian"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Nativity</Label>
              <Input
                value={form.nativity}
                onChange={(e) => setField('nativity', e.target.value)}
                placeholder="e.g. Tamil Nadu"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Religion</Label>
              <Input
                value={form.religion}
                onChange={(e) => setField('religion', e.target.value)}
                placeholder="e.g. Hindu / Christian / Muslim"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Name of the Community</Label>
              <Input
                value={form.community_name}
                onChange={(e) => setField('community_name', e.target.value)}
                placeholder="e.g. OC / BC / BCM / MBC / SC / ST"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Name of the Caste</Label>
              <Input
                value={form.caste_name}
                onChange={(e) => setField('caste_name', e.target.value)}
                placeholder="Enter caste name"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <Label className="text-xs font-semibold">Community Certificate Number</Label>
              <Input
                value={form.community_certificate_no}
                onChange={(e) => setField('community_certificate_no', e.target.value)}
                placeholder="e.g. TN-520231040987"
                className="rounded-xl text-xs font-mono"
              />
            </div>
          </div>
        </section>

        {/* 5. Scholarship, Loan & School Eligibility */}
        <section className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 space-y-4">
          <h2 className="font-sans text-sm font-bold text-primary flex items-center gap-2">
            <Landmark className="w-4 h-4 text-secondary" />
            <span>5. Scholarship, Educational Loan &amp; Schooling Eligibility</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">
                PMSS Scholarship Eligible (Yes / No)
              </Label>
              <Select
                value={form.pmss_scholarship_eligible}
                onValueChange={(v) => setField('pmss_scholarship_eligible', v)}
              >
                <SelectTrigger className="rounded-xl text-xs">
                  <SelectValue placeholder="Select Yes or No" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="Yes">Yes</SelectItem>
                  <SelectItem value="No">No</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">
                Are Planning to Avail Educational Loan (Yes / No)
              </Label>
              <Select
                value={form.planning_educational_loan}
                onValueChange={(v) => setField('planning_educational_loan', v)}
              >
                <SelectTrigger className="rounded-xl text-xs">
                  <SelectValue placeholder="Select Yes or No" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="Yes">Yes</SelectItem>
                  <SelectItem value="No">No</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">
                Category of School (Govt, Govt. Aided, Private)
              </Label>
              <Select
                value={form.school_category}
                onValueChange={(v) => setField('school_category', v)}
              >
                <SelectTrigger className="rounded-xl text-xs">
                  <SelectValue placeholder="Select Category of School" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="Govt">Govt</SelectItem>
                  <SelectItem value="Govt. Aided">Govt. Aided</SelectItem>
                  <SelectItem value="Private">Private</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">
                Civic Status of School Location
              </Label>
              <Select
                value={form.school_civic_status}
                onValueChange={(v) => setField('school_civic_status', v)}
              >
                <SelectTrigger className="rounded-xl text-xs">
                  <SelectValue placeholder="Corporation / Municipality / Panchayat" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="Corporation">Corporation</SelectItem>
                  <SelectItem value="Municipality">Municipality</SelectItem>
                  <SelectItem value="Town Panchayat">Town Panchayat</SelectItem>
                  <SelectItem value="Village Panchayat">Village Panchayat</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">
                Studied VIII to XII Std. in Tamil Nadu (Yes / No)
              </Label>
              <Select
                value={form.studied_8_to_12_in_tn}
                onValueChange={(v) => setField('studied_8_to_12_in_tn', v)}
              >
                <SelectTrigger className="rounded-xl text-xs">
                  <SelectValue placeholder="Select Yes or No" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="Yes">Yes</SelectItem>
                  <SelectItem value="No">No</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">
                VI–VIII in Private (RTE) &amp; IX–XII in Govt. School (Yes / No)
              </Label>
              <Select
                value={form.studied_rte_6_to_8_govt_9_to_12}
                onValueChange={(v) => setField('studied_rte_6_to_8_govt_9_to_12', v)}
              >
                <SelectTrigger className="rounded-xl text-xs">
                  <SelectValue placeholder="Select Yes or No" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="Yes">Yes</SelectItem>
                  <SelectItem value="No">No</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </section>

        {/* 6. Schooling History (7th to 12th Standard) */}
        <section className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 space-y-4">
          <h2 className="font-sans text-sm font-bold text-primary flex items-center gap-2">
            <GraduationCap className="w-4 h-4 text-secondary" />
            <span>6. Schooling History (7th to 12th Standard)</span>
          </h2>

          <div className="space-y-3">
            {SCHOOL_HISTORY_GRADES.map((cfg, idx) => {
              const schoolField = cfg.prefillKeys.school as keyof ProfileFormState;
              const yearField = cfg.prefillKeys.year as keyof ProfileFormState;
              const stateField = cfg.prefillKeys.state as keyof ProfileFormState;
              const districtField = cfg.prefillKeys.district as keyof ProfileFormState;
              const blockField = cfg.prefillKeys.block as keyof ProfileFormState | undefined;

              return (
                <div
                  key={cfg.grade}
                  className="p-4 rounded-xl bg-surface-container-low/60 border border-outline-variant/40 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold font-mono text-primary uppercase tracking-wide">
                      ({cfg.grade}) — {cfg.title}
                    </span>
                    {idx > 0 && (
                      <button
                        type="button"
                        onClick={() => handleCopyPreviousGrade(idx)}
                        className="text-[11px] font-medium text-primary hover:underline flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Same school as {SCHOOL_HISTORY_GRADES[idx - 1].grade}</span>
                      </button>
                    )}
                  </div>

                  <div
                    className={
                      cfg.hasBlock
                        ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3'
                        : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3'
                    }
                  >
                    <div className="sm:col-span-2 space-y-1">
                      <Label className="text-[11px] font-semibold">Name of the School</Label>
                      <Input
                        value={form[schoolField]}
                        onChange={(e) => setField(schoolField, e.target.value)}
                        placeholder={`School name (${cfg.grade})`}
                        className="rounded-xl text-xs bg-surface-container-lowest"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[11px] font-semibold">Year of Passing</Label>
                      <Input
                        inputMode="numeric"
                        maxLength={4}
                        value={form[yearField]}
                        onChange={(e) => setField(yearField, e.target.value)}
                        placeholder="e.g. 2021"
                        className="rounded-xl text-xs font-mono bg-surface-container-lowest"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[11px] font-semibold">State</Label>
                      <Input
                        value={form[stateField]}
                        onChange={(e) => setField(stateField, e.target.value)}
                        placeholder="e.g. Tamil Nadu"
                        className="rounded-xl text-xs bg-surface-container-lowest"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[11px] font-semibold">District</Label>
                      <Input
                        value={form[districtField]}
                        onChange={(e) => setField(districtField, e.target.value)}
                        placeholder="e.g. Coimbatore"
                        className="rounded-xl text-xs bg-surface-container-lowest"
                      />
                    </div>

                    {cfg.hasBlock && blockField && (
                      <div className="space-y-1">
                        <Label className="text-[11px] font-semibold">Block</Label>
                        <Input
                          value={form[blockField]}
                          onChange={(e) => setField(blockField, e.target.value)}
                          placeholder={`Education block`}
                          className="rounded-xl text-xs bg-surface-container-lowest"
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 7. Student Photo & Signature Google Drive Links */}
        <section className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 space-y-4">
          <h2 className="font-sans text-sm font-bold text-primary flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-secondary" />
            <span>7. Student Documents (Google Drive Links)</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Student Profile Pic (Drive Link)</Label>
              <Input
                type="url"
                value={form.profile_pic_drive_url}
                onChange={(e) => setField('profile_pic_drive_url', e.target.value)}
                placeholder="https://drive.google.com/file/d/..."
                className="rounded-xl text-xs font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Student Sign Pic (Drive Link)</Label>
              <Input
                type="url"
                value={form.sign_pic_drive_url}
                onChange={(e) => setField('sign_pic_drive_url', e.target.value)}
                placeholder="https://drive.google.com/file/d/..."
                className="rounded-xl text-xs font-mono"
              />
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end border-t border-surface-container">
            <Button
              type="submit"
              disabled={isSaving}
              className="rounded-xl bg-primary text-on-primary font-semibold text-xs gap-1.5"
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{isSaving ? 'Saving...' : 'Save All Details'}</span>
            </Button>
          </div>
        </section>
      </form>

      <EditProfileDialog
        isOpen={isAvatarModalOpen}
        onClose={() => setIsAvatarModalOpen(false)}
      />
    </div>
  );
}
