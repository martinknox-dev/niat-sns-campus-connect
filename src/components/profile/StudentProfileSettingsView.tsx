'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  UserCheck,
  Mail,
  GraduationCap,
  Code2,
  Save,
  Loader2,
  CheckCircle2,
  Sparkles,
  Camera,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import {
  PROFILE_PREFILL_FIELDS,
  formatSectionLabel,
  getProfileFieldValue,
  normalizeSectionDbValue,
} from '@/lib/formPrefill';
import {
  QuickCopyPocketGrid,
  SkillsTagEditor,
  SpreadsheetTsvUtility,
} from '@/components/profile/ProfileUtilities';
import { toast } from 'sonner';

export function StudentProfileSettingsView() {
  const { user, authUser, refreshProfile } = useAuth();
  const { student } = useCampus();
  const [supabase] = useState(() => createClient());
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [fullName, setFullName] = useState('');
  const [rollNo, setRollNo] = useState('');
  const [registerNo, setRegisterNo] = useState('');
  const [section, setSection] = useState<'Section A' | 'Section B' | 'none'>('Section A');
  const [email, setEmail] = useState('');
  const [personalEmail, setPersonalEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState('');
  const [department, setDepartment] = useState('');
  const [batchYear, setBatchYear] = useState('');
  const [collegeName, setCollegeName] = useState('SNS College of Technology');
  const [githubUrl, setGithubUrl] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [skills, setSkills] = useState<string[]>([]);

  useEffect(() => {
    setFullName(user?.full_name || student.fullName || '');
    setRollNo(user?.roll_no || student.rollNo || '');
    setRegisterNo(user?.register_no || student.registerNo || '');
    const sec = user?.section || student.section || 'A';
    setSection(sec === 'B' ? 'Section B' : sec === 'A' ? 'Section A' : 'none');
    setEmail(user?.email || authUser?.email || student.email || '');
    setPersonalEmail(user?.personal_email || student.personalEmail || '');
    setPhone(user?.phone || student.phone || '');
    setDob(user?.dob || student.dob || '');
    setGender(user?.gender || student.gender || '');
    setDepartment(user?.department || student.department || '');
    setBatchYear(user?.batch_year || student.batchYear || '');
    setCollegeName(user?.college_name || student.collegeName || 'SNS College of Technology');
    setGithubUrl(user?.github_url || student.githubUrl || '');
    setLinkedinUrl(user?.linkedin_url || student.linkedinUrl || '');
    setPortfolioUrl(user?.portfolio_url || student.portfolioUrl || '');
    setSkills(
      Array.isArray(user?.skills)
        ? user.skills
        : Array.isArray(student.skills)
          ? student.skills
          : []
    );
  }, [user, authUser, student]);

  // Live preview StudentProfile object reflecting unsaved edits for Copy Pocket / TSV tools
  const livePreviewStudent = useMemo(
    () => ({
      ...student,
      fullName,
      rollNo,
      registerNo,
      section: normalizeSectionDbValue(section) || student.section,
      email,
      personalEmail,
      phone,
      dob,
      gender,
      department,
      batchYear,
      collegeName,
      githubUrl,
      linkedinUrl,
      portfolioUrl,
      skills,
    }),
    [
      student,
      fullName,
      rollNo,
      registerNo,
      section,
      email,
      personalEmail,
      phone,
      dob,
      gender,
      department,
      batchYear,
      collegeName,
      githubUrl,
      linkedinUrl,
      portfolioUrl,
      skills,
    ]
  );

  const completedFieldCount = useMemo(
    () =>
      PROFILE_PREFILL_FIELDS.filter(
        (f) => getProfileFieldValue(livePreviewStudent, f.key).length > 0
      ).length,
    [livePreviewStudent]
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const userId = user?.id || authUser?.id;
    if (!userId) {
      toast.error('Please sign in again to save your profile.');
      return;
    }

    const dbSection = normalizeSectionDbValue(section);
    const parsed = studentProfileSchema.safeParse({
      full_name: fullName,
      roll_no: rollNo || null,
      register_no: registerNo || null,
      section: dbSection,
      email: email || '',
      personal_email: personalEmail || '',
      phone: phone || null,
      dob: dob || null,
      gender: gender || null,
      department: department || null,
      batch_year: batchYear || null,
      college_name: collegeName || 'SNS College of Technology',
      github_url: githubUrl || null,
      linkedin_url: linkedinUrl || null,
      portfolio_url: portfolioUrl || null,
      skills,
    });

    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || 'Please check highlighted fields.');
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        full_name: parsed.data.full_name,
        roll_no: parsed.data.roll_no || null,
        register_no: parsed.data.register_no || null,
        section: parsed.data.section,
        email: parsed.data.email || null,
        personal_email: parsed.data.personal_email || null,
        phone: parsed.data.phone || null,
        dob: parsed.data.dob || null,
        gender: parsed.data.gender || null,
        department: parsed.data.department || null,
        batch_year: parsed.data.batch_year || null,
        college_name: parsed.data.college_name,
        github_url: parsed.data.github_url || null,
        linkedin_url: parsed.data.linkedin_url || null,
        portfolio_url: parsed.data.portfolio_url || null,
        skills: parsed.data.skills,
      };

      const { error } = await supabase
        .from('profiles')
        .update(payload)
        .eq('id', userId);

      if (error) throw error;

      await supabase.auth.updateUser({
        data: {
          full_name: payload.full_name,
          roll_no: payload.roll_no,
          section: payload.section,
        },
      });

      await logClientAction(supabase, {
        actionType: 'profile.update',
        category: 'account',
        description: `Updated unified Student Profile & Auto-Prefill record (${completedFieldCount}/${PROFILE_PREFILL_FIELDS.length} fields completed)`,
      });

      await refreshProfile();
      toast.success('Student Profile saved! Forms & TSV utilities are ready.');
    } catch (err: any) {
      toast.error(err.message || 'Failed to update profile.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-6">
      {/* Header Card */}
      <div className="p-6 rounded-3xl bg-surface-container-lowest border border-outline-variant/60 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="relative">
            <UserAvatar
              name={fullName || student.fullName}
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
                Student Profile &amp; Auto-Prefill Hub
              </h1>
              <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 font-semibold">
                {completedFieldCount} / {PROFILE_PREFILL_FIELDS.length} fields ready
              </span>
            </div>
            <p className="text-xs md:text-sm text-on-surface-variant max-w-2xl">
              Single source of truth for your campus details. Fill this out once to auto-prefill club Google Forms, Unstop/NxtWave copy pockets, and Google Sheets TSV rows.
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 cols: Full Profile Editor */}
        <form onSubmit={handleSave} className="lg:col-span-7 space-y-5">
          {/* 1. Campus Identity */}
          <section className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 space-y-4">
            <h2 className="font-sans text-sm font-bold text-primary flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-secondary" />
              <span>1. Campus Identity &amp; Official Numbers</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2 space-y-1.5">
                <Label className="text-xs font-semibold">
                  Full Name <span className="text-rose-500">*</span>
                </Label>
                <Input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Arun Kumar S"
                  className="rounded-xl text-xs"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">College Roll Number</Label>
                <Input
                  value={rollNo}
                  onChange={(e) => setRollNo(e.target.value)}
                  placeholder="e.g. 23CS104"
                  className="rounded-xl text-xs font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">University Register Number</Label>
                <Input
                  value={registerNo}
                  onChange={(e) => setRegisterNo(e.target.value)}
                  placeholder="e.g. 713523104056"
                  className="rounded-xl text-xs font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Date of Birth</Label>
                <Input
                  type="date"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className="rounded-xl text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Gender</Label>
                <Select value={gender} onValueChange={setGender}>
                  <SelectTrigger className="rounded-xl text-xs">
                    <SelectValue placeholder="Select gender" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="Male">Male</SelectItem>
                    <SelectItem value="Female">Female</SelectItem>
                    <SelectItem value="Non-binary">Non-binary</SelectItem>
                    <SelectItem value="Prefer not to say">Prefer not to say</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </section>

          {/* 2. Contact Details */}
          <section className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 space-y-4">
            <h2 className="font-sans text-sm font-bold text-primary flex items-center gap-2">
              <Mail className="w-4 h-4 text-secondary" />
              <span>2. Contact Channels</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">College Email (@snsct.edu.in)</Label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. 23cs104@snsct.edu.in"
                  className="rounded-xl text-xs font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Personal Gmail</Label>
                <Input
                  type="email"
                  value={personalEmail}
                  onChange={(e) => setPersonalEmail(e.target.value)}
                  placeholder="e.g. arunkumar@gmail.com"
                  className="rounded-xl text-xs font-mono"
                />
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <Label className="text-xs font-semibold">WhatsApp / Mobile Number</Label>
                <Input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. +91 98765 43210"
                  className="rounded-xl text-xs font-mono"
                />
              </div>
            </div>
          </section>

          {/* 3. Academic Details */}
          <section className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 space-y-4">
            <h2 className="font-sans text-sm font-bold text-primary flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-secondary" />
              <span>3. Academic &amp; Cohort Details</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Section</Label>
                <Select
                  value={section}
                  onValueChange={(v: any) => setSection(v)}
                >
                  <SelectTrigger className="rounded-xl text-xs">
                    <SelectValue placeholder="Select Section" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="Section A">Section A</SelectItem>
                    <SelectItem value="Section B">Section B</SelectItem>
                    <SelectItem value="none">Unassigned / Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Batch Year</Label>
                <Input
                  value={batchYear}
                  onChange={(e) => setBatchYear(e.target.value)}
                  placeholder="e.g. 2023-2027"
                  className="rounded-xl text-xs font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Department / Cohort</Label>
                <Input
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="e.g. B.E. CSE - NIAT Cohort"
                  className="rounded-xl text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">College Name</Label>
                <Input
                  value={collegeName}
                  onChange={(e) => setCollegeName(e.target.value)}
                  placeholder="SNS College of Technology"
                  className="rounded-xl text-xs"
                />
              </div>
            </div>
          </section>

          {/* 4. Links & Hackathon Skills */}
          <section className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 space-y-4">
            <h2 className="font-sans text-sm font-bold text-primary flex items-center gap-2">
              <Code2 className="w-4 h-4 text-secondary" />
              <span>4. Developer Links &amp; Hackathon Skills</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">GitHub URL</Label>
                <Input
                  type="url"
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  placeholder="https://github.com/username"
                  className="rounded-xl text-xs font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">LinkedIn URL</Label>
                <Input
                  type="url"
                  value={linkedinUrl}
                  onChange={(e) => setLinkedinUrl(e.target.value)}
                  placeholder="https://linkedin.com/in/username"
                  className="rounded-xl text-xs font-mono"
                />
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <Label className="text-xs font-semibold">Portfolio / Personal Website URL</Label>
                <Input
                  type="url"
                  value={portfolioUrl}
                  onChange={(e) => setPortfolioUrl(e.target.value)}
                  placeholder="https://yourportfolio.dev"
                  className="rounded-xl text-xs font-mono"
                />
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <Label className="text-xs font-semibold">Skills (Hackathon Matchmaking Tags)</Label>
                <SkillsTagEditor skills={skills} onChange={setSkills} />
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between gap-2 border-t border-surface-container">
              <span className="text-[11px] text-on-surface-variant flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Saved securely to your verified campus profile ({formatSectionLabel(user?.section) || 'General'}).</span>
              </span>
              <Button
                type="submit"
                disabled={isSaving}
                className="rounded-xl bg-primary text-on-primary font-semibold text-xs gap-1.5"
              >
                {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{isSaving ? 'Saving...' : 'Save Profile'}</span>
              </Button>
            </div>
          </section>
        </form>

        {/* Right 5 cols: Spreadsheet TSV Helper & 1-Tap Copy Pocket */}
        <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-20">
          <SpreadsheetTsvUtility student={livePreviewStudent} />

          <div className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xs space-y-3">
            <div className="space-y-0.5">
              <h3 className="font-sans text-sm font-semibold text-on-surface flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-primary" />
                <span>1-Tap Quick-Copy Pocket</span>
              </h3>
              <p className="text-xs text-on-surface-variant">
                Instant clipboard copy for NxtWave, Unstop, Microsoft Forms, or manual registration portals.
              </p>
            </div>
            <QuickCopyPocketGrid student={livePreviewStudent} />
          </div>
        </div>
      </div>

      <EditProfileDialog
        isOpen={isAvatarModalOpen}
        onClose={() => setIsAvatarModalOpen(false)}
      />
    </div>
  );
}
