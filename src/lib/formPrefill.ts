import type { StudentProfile } from '@/types';

export type ProfileFieldKey =
  | 'full_name'
  | 'student_first_name'
  | 'student_last_name'
  | 'mother_full_name'
  | 'mother_first_name'
  | 'mother_last_name'
  | 'mother_name'
  | 'father_full_name'
  | 'father_first_name'
  | 'father_last_name'
  | 'father_name'
  | 'branch'
  | 'phone'
  | 'mother_phone'
  | 'father_phone'
  | 'email'
  | 'personal_email'
  | 'mother_email'
  | 'father_email'
  | 'dob'
  | 'qualifying_exam'
  | 'aadhar_number'
  | 'communication_address'
  | 'state'
  | 'district'
  | 'taluk'
  | 'communication_pincode'
  | 'native_district'
  | 'permanent_address'
  | 'civic_status'
  | 'gender'
  | 'mother_tongue'
  | 'nationality'
  | 'nativity'
  | 'religion'
  | 'community_name'
  | 'caste_name'
  | 'community_certificate_no'
  | 'profile_pic_drive_url'
  | 'sign_pic_drive_url'
  | 'parent_occupation'
  | 'parent_annual_income'
  | 'pmss_scholarship_eligible'
  | 'planning_educational_loan'
  | 'school_category'
  | 'school_civic_status'
  | 'studied_8_to_12_in_tn'
  | 'studied_rte_6_to_8_govt_9_to_12'
  | 'grade7_school_name'
  | 'grade7_year_of_passing'
  | 'grade7_state'
  | 'grade7_district'
  | 'grade7_block'
  | 'grade8_school_name'
  | 'grade8_year_of_passing'
  | 'grade8_state'
  | 'grade8_district'
  | 'grade8_block'
  | 'grade9_school_name'
  | 'grade9_year_of_passing'
  | 'grade9_district'
  | 'grade9_state'
  | 'grade9_block'
  | 'grade10_school_name'
  | 'grade10_year_of_passing'
  | 'grade10_state'
  | 'grade10_district'
  | 'grade10_block'
  | 'grade11_school_name'
  | 'grade11_year_of_passing'
  | 'grade11_state'
  | 'grade11_district'
  | 'grade11_block'
  | 'grade12_school_name'
  | 'grade12_year_of_passing'
  | 'grade12_state'
  | 'grade12_district'
  | 'grade12_block'
  | 'niat_id'
  | 'roll_no'
  | 'section';

export interface ProfileFieldMeta {
  key: ProfileFieldKey;
  label: string;
  shortLabel: string;
  placeholder: string;
  inputType: 'text' | 'email' | 'tel' | 'date' | 'url' | 'select' | 'textarea';
  options?: string[];
  category: 'student' | 'parents' | 'address' | 'community' | 'documents' | 'schooling';
}

export interface SchoolGradeConfig {
  grade: '7th' | '8th' | '9th' | '10th' | '11th' | '12th';
  title: string;
  hasBlock: boolean;
  schoolKey: keyof StudentProfile;
  yearKey: keyof StudentProfile;
  stateKey: keyof StudentProfile;
  districtKey: keyof StudentProfile;
  blockKey?: keyof StudentProfile;
  prefillKeys: {
    school: ProfileFieldKey;
    year: ProfileFieldKey;
    state: ProfileFieldKey;
    district: ProfileFieldKey;
    block?: ProfileFieldKey;
  };
}

export const SCHOOL_HISTORY_GRADES: SchoolGradeConfig[] = [
  {
    grade: '7th',
    title: '7th Standard',
    hasBlock: true,
    schoolKey: 'grade7SchoolName',
    yearKey: 'grade7YearOfPassing',
    stateKey: 'grade7State',
    districtKey: 'grade7District',
    blockKey: 'grade7Block',
    prefillKeys: {
      school: 'grade7_school_name',
      year: 'grade7_year_of_passing',
      state: 'grade7_state',
      district: 'grade7_district',
      block: 'grade7_block',
    },
  },
  {
    grade: '8th',
    title: '8th Standard',
    hasBlock: true,
    schoolKey: 'grade8SchoolName',
    yearKey: 'grade8YearOfPassing',
    stateKey: 'grade8State',
    districtKey: 'grade8District',
    blockKey: 'grade8Block',
    prefillKeys: {
      school: 'grade8_school_name',
      year: 'grade8_year_of_passing',
      state: 'grade8_state',
      district: 'grade8_district',
      block: 'grade8_block',
    },
  },
  {
    grade: '9th',
    title: '9th Standard',
    hasBlock: true,
    schoolKey: 'grade9SchoolName',
    yearKey: 'grade9YearOfPassing',
    stateKey: 'grade9State',
    districtKey: 'grade9District',
    blockKey: 'grade9Block',
    prefillKeys: {
      school: 'grade9_school_name',
      year: 'grade9_year_of_passing',
      state: 'grade9_state',
      district: 'grade9_district',
      block: 'grade9_block',
    },
  },
  {
    grade: '10th',
    title: '10th Standard',
    hasBlock: true,
    schoolKey: 'grade10SchoolName',
    yearKey: 'grade10YearOfPassing',
    stateKey: 'grade10State',
    districtKey: 'grade10District',
    blockKey: 'grade10Block',
    prefillKeys: {
      school: 'grade10_school_name',
      year: 'grade10_year_of_passing',
      state: 'grade10_state',
      district: 'grade10_district',
      block: 'grade10_block',
    },
  },
  {
    grade: '11th',
    title: '11th Standard',
    hasBlock: true,
    schoolKey: 'grade11SchoolName',
    yearKey: 'grade11YearOfPassing',
    stateKey: 'grade11State',
    districtKey: 'grade11District',
    blockKey: 'grade11Block',
    prefillKeys: {
      school: 'grade11_school_name',
      year: 'grade11_year_of_passing',
      state: 'grade11_state',
      district: 'grade11_district',
      block: 'grade11_block',
    },
  },
  {
    grade: '12th',
    title: '12th Standard',
    hasBlock: true,
    schoolKey: 'grade12SchoolName',
    yearKey: 'grade12YearOfPassing',
    stateKey: 'grade12State',
    districtKey: 'grade12District',
    blockKey: 'grade12Block',
    prefillKeys: {
      school: 'grade12_school_name',
      year: 'grade12_year_of_passing',
      state: 'grade12_state',
      district: 'grade12_district',
      block: 'grade12_block',
    },
  },
];

const SCHOOL_GRADE_PREFILL_FIELDS: ProfileFieldMeta[] = SCHOOL_HISTORY_GRADES.flatMap((g) => {
  const base: ProfileFieldMeta[] = [
    {
      key: g.prefillKeys.school,
      label: `${g.grade} Std — Name of the School`,
      shortLabel: `${g.grade} School`,
      placeholder: `School name for ${g.grade} standard`,
      inputType: 'text',
      category: 'schooling',
    },
    {
      key: g.prefillKeys.year,
      label: `${g.grade} Std — Year of Passing`,
      shortLabel: `${g.grade} Year`,
      placeholder: 'e.g. 2021',
      inputType: 'text',
      category: 'schooling',
    },
    {
      key: g.prefillKeys.state,
      label: `${g.grade} Std — State`,
      shortLabel: `${g.grade} State`,
      placeholder: 'e.g. Tamil Nadu',
      inputType: 'text',
      category: 'schooling',
    },
    {
      key: g.prefillKeys.district,
      label: `${g.grade} Std — District`,
      shortLabel: `${g.grade} District`,
      placeholder: 'e.g. Coimbatore',
      inputType: 'text',
      category: 'schooling',
    },
  ];
  if (g.hasBlock && g.prefillKeys.block) {
    base.push({
      key: g.prefillKeys.block,
      label: `${g.grade} Std — Block`,
      shortLabel: `${g.grade} Block`,
      placeholder: 'e.g. Sarkar Samakulam',
      inputType: 'text',
      category: 'schooling',
    });
  }
  return base;
});

export const PROFILE_PREFILL_FIELDS: ProfileFieldMeta[] = [
  {
    key: 'full_name',
    label: 'Full Name of Student',
    shortLabel: 'Student Full Name',
    placeholder: 'e.g. Arun Kumar S',
    inputType: 'text',
    category: 'student',
  },
  {
    key: 'student_first_name',
    label: 'First Name of Student',
    shortLabel: 'Student First Name',
    placeholder: 'e.g. Arun',
    inputType: 'text',
    category: 'student',
  },
  {
    key: 'student_last_name',
    label: 'Last Name of Student',
    shortLabel: 'Student Last Name',
    placeholder: 'e.g. Kumar S',
    inputType: 'text',
    category: 'student',
  },
  {
    key: 'niat_id',
    label: 'NIAT ID',
    shortLabel: 'NIAT ID',
    placeholder: 'N00A00A0123',
    inputType: 'text',
    category: 'student',
  },
  {
    key: 'roll_no',
    label: 'Roll / Register Number',
    shortLabel: 'Roll / Reg No',
    placeholder: 'e.g. 713526TS058',
    inputType: 'text',
    category: 'student',
  },
  {
    key: 'section',
    label: 'Section',
    shortLabel: 'Section',
    placeholder: 'Section A',
    inputType: 'select',
    options: ['Section A', 'Section B'],
    category: 'student',
  },
  {
    key: 'branch',
    label: 'Branch',
    shortLabel: 'Branch',
    placeholder: 'e.g. B.E. CSE',
    inputType: 'text',
    category: 'student',
  },
  {
    key: 'phone',
    label: "Student's Mobile Number",
    shortLabel: 'Student Mobile',
    placeholder: 'e.g. 9876543210',
    inputType: 'tel',
    category: 'student',
  },
  {
    key: 'email',
    label: 'Institutional Mail',
    shortLabel: 'Institutional Mail',
    placeholder: 'e.g. student@snsct.edu.in',
    inputType: 'email',
    category: 'student',
  },
  {
    key: 'personal_email',
    label: 'Personal Mail',
    shortLabel: 'Personal Mail',
    placeholder: 'e.g. student@gmail.com',
    inputType: 'email',
    category: 'student',
  },
  {
    key: 'dob',
    label: 'D-O-B',
    shortLabel: 'DOB',
    placeholder: 'YYYY-MM-DD',
    inputType: 'date',
    category: 'student',
  },
  {
    key: 'gender',
    label: 'Gender',
    shortLabel: 'Gender',
    placeholder: 'Select Gender',
    inputType: 'select',
    options: ['Male', 'Female', 'Other'],
    category: 'student',
  },
  {
    key: 'qualifying_exam',
    label: 'Qualifying Exam (Matric / CBSE)',
    shortLabel: 'Qualifying Exam',
    placeholder: 'Select Qualifying Exam',
    inputType: 'select',
    options: ['Matric', 'CBSE', 'State Board', 'ICSE / ISC', 'Other'],
    category: 'student',
  },
  {
    key: 'aadhar_number',
    label: 'Aadhar Number',
    shortLabel: 'Aadhar Number',
    placeholder: '12-digit Aadhar number',
    inputType: 'text',
    category: 'student',
  },
  // Parent Details
  {
    key: 'father_full_name',
    label: 'Full Name of Father',
    shortLabel: 'Father Full Name',
    placeholder: 'e.g. Senthil Kumar R',
    inputType: 'text',
    category: 'parents',
  },
  {
    key: 'father_first_name',
    label: 'First Name of Father',
    shortLabel: 'Father First Name',
    placeholder: 'e.g. Senthil',
    inputType: 'text',
    category: 'parents',
  },
  {
    key: 'father_last_name',
    label: 'Last Name of Father',
    shortLabel: 'Father Last Name',
    placeholder: 'e.g. Kumar R',
    inputType: 'text',
    category: 'parents',
  },
  {
    key: 'father_name',
    label: "Father's Name",
    shortLabel: "Father's Name",
    placeholder: 'e.g. R Senthil Kumar',
    inputType: 'text',
    category: 'parents',
  },
  {
    key: 'father_phone',
    label: 'Father Mobile Number',
    shortLabel: 'Father Mobile',
    placeholder: 'e.g. 9876543211',
    inputType: 'tel',
    category: 'parents',
  },
  {
    key: 'father_email',
    label: 'Father Email',
    shortLabel: 'Father Email',
    placeholder: 'e.g. father@gmail.com',
    inputType: 'email',
    category: 'parents',
  },
  {
    key: 'mother_full_name',
    label: 'Full Name of Mother',
    shortLabel: 'Mother Full Name',
    placeholder: 'e.g. Lakshmi Senthil',
    inputType: 'text',
    category: 'parents',
  },
  {
    key: 'mother_first_name',
    label: 'First Name of Mother',
    shortLabel: 'Mother First Name',
    placeholder: 'e.g. Lakshmi',
    inputType: 'text',
    category: 'parents',
  },
  {
    key: 'mother_last_name',
    label: 'Last Name of Mother',
    shortLabel: 'Mother Last Name',
    placeholder: 'e.g. Senthil',
    inputType: 'text',
    category: 'parents',
  },
  {
    key: 'mother_name',
    label: "Mother's Name",
    shortLabel: "Mother's Name",
    placeholder: 'e.g. Lakshmi S',
    inputType: 'text',
    category: 'parents',
  },
  {
    key: 'mother_phone',
    label: 'Mother Mobile Number',
    shortLabel: 'Mother Mobile',
    placeholder: 'e.g. 9876543212',
    inputType: 'tel',
    category: 'parents',
  },
  {
    key: 'mother_email',
    label: 'Mother Email',
    shortLabel: 'Mother Email',
    placeholder: 'e.g. mother@gmail.com',
    inputType: 'email',
    category: 'parents',
  },
  {
    key: 'parent_occupation',
    label: 'Parent Occupation',
    shortLabel: 'Parent Occupation',
    placeholder: 'e.g. Agriculture / Business / Engineer',
    inputType: 'text',
    category: 'parents',
  },
  {
    key: 'parent_annual_income',
    label: 'Parent Annual Income',
    shortLabel: 'Annual Income',
    placeholder: 'e.g. 250000',
    inputType: 'text',
    category: 'parents',
  },
  // Address & Civic
  {
    key: 'communication_address',
    label: 'Communication Address',
    shortLabel: 'Communication Address',
    placeholder: 'Door No, Street, Area / Village',
    inputType: 'textarea',
    category: 'address',
  },
  {
    key: 'communication_pincode',
    label: 'Communication Address Pin Code',
    shortLabel: 'Pin Code',
    placeholder: 'e.g. 641035',
    inputType: 'text',
    category: 'address',
  },
  {
    key: 'permanent_address',
    label: 'Permanent Address',
    shortLabel: 'Permanent Address',
    placeholder: 'Permanent residential address',
    inputType: 'textarea',
    category: 'address',
  },
  {
    key: 'state',
    label: 'State',
    shortLabel: 'State',
    placeholder: 'e.g. Tamil Nadu',
    inputType: 'text',
    category: 'address',
  },
  {
    key: 'district',
    label: 'District',
    shortLabel: 'District',
    placeholder: 'e.g. Coimbatore',
    inputType: 'text',
    category: 'address',
  },
  {
    key: 'taluk',
    label: 'Taluk',
    shortLabel: 'Taluk',
    placeholder: 'e.g. Coimbatore North',
    inputType: 'text',
    category: 'address',
  },
  {
    key: 'native_district',
    label: 'Native District',
    shortLabel: 'Native District',
    placeholder: 'e.g. Coimbatore',
    inputType: 'text',
    category: 'address',
  },
  {
    key: 'civic_status',
    label: 'Civic Status (Urban / Rural)',
    shortLabel: 'Civic Status',
    placeholder: 'Select Civic Status',
    inputType: 'select',
    options: ['Urban', 'Rural'],
    category: 'address',
  },
  // Community & Demographics
  {
    key: 'mother_tongue',
    label: 'Mother Tongue',
    shortLabel: 'Mother Tongue',
    placeholder: 'e.g. Tamil',
    inputType: 'text',
    category: 'community',
  },
  {
    key: 'nationality',
    label: 'Nationality',
    shortLabel: 'Nationality',
    placeholder: 'e.g. Indian',
    inputType: 'text',
    category: 'community',
  },
  {
    key: 'nativity',
    label: 'Nativity',
    shortLabel: 'Nativity',
    placeholder: 'e.g. Tamil Nadu',
    inputType: 'text',
    category: 'community',
  },
  {
    key: 'religion',
    label: 'Religion',
    shortLabel: 'Religion',
    placeholder: 'e.g. Hindu',
    inputType: 'text',
    category: 'community',
  },
  {
    key: 'community_name',
    label: 'Name of the Community',
    shortLabel: 'Community',
    placeholder: 'e.g. BC / MBC / OC / SC / ST',
    inputType: 'text',
    category: 'community',
  },
  {
    key: 'caste_name',
    label: 'Name of the Caste',
    shortLabel: 'Caste',
    placeholder: 'Enter caste name',
    inputType: 'text',
    category: 'community',
  },
  {
    key: 'community_certificate_no',
    label: 'Community Certificate Number',
    shortLabel: 'Community Cert No',
    placeholder: 'e.g. TN-520231040987',
    inputType: 'text',
    category: 'community',
  },
  // Drive Links
  {
    key: 'profile_pic_drive_url',
    label: 'Student Profile Pic (Drive Link)',
    shortLabel: 'Profile Pic Drive',
    placeholder: 'https://drive.google.com/file/d/...',
    inputType: 'url',
    category: 'documents',
  },
  {
    key: 'sign_pic_drive_url',
    label: 'Student Sign Pic (Drive Link)',
    shortLabel: 'Sign Pic Drive',
    placeholder: 'https://drive.google.com/file/d/...',
    inputType: 'url',
    category: 'documents',
  },
  // Scholarship, Loan & Schooling Overview
  {
    key: 'pmss_scholarship_eligible',
    label: 'PMSS Scholarship Eligible',
    shortLabel: 'PMSS Eligible',
    placeholder: 'Select Yes or No',
    inputType: 'select',
    options: ['Yes', 'No'],
    category: 'schooling',
  },
  {
    key: 'planning_educational_loan',
    label: 'Planning to Avail Educational Loan',
    shortLabel: 'Education Loan',
    placeholder: 'Select Yes or No',
    inputType: 'select',
    options: ['Yes', 'No'],
    category: 'schooling',
  },
  {
    key: 'school_category',
    label: 'Category of School',
    shortLabel: 'School Category',
    placeholder: 'Select Category',
    inputType: 'select',
    options: ['Govt', 'Govt. Aided', 'Private'],
    category: 'schooling',
  },
  {
    key: 'school_civic_status',
    label: 'Civic Status of School Location',
    shortLabel: 'School Civic Status',
    placeholder: 'Select Location Type',
    inputType: 'select',
    options: ['Corporation', 'Municipality', 'Town Panchayat', 'Village Panchayat'],
    category: 'schooling',
  },
  {
    key: 'studied_8_to_12_in_tn',
    label: 'Studied VIII to XII Std. in Tamil Nadu',
    shortLabel: 'VIII–XII in TN',
    placeholder: 'Select Yes or No',
    inputType: 'select',
    options: ['Yes', 'No'],
    category: 'schooling',
  },
  {
    key: 'studied_rte_6_to_8_govt_9_to_12',
    label: 'Studied VI–VIII in Private (RTE) & IX–XII in Govt. School',
    shortLabel: 'RTE VI–VIII / Govt IX–XII',
    placeholder: 'Select Yes or No',
    inputType: 'select',
    options: ['Yes', 'No'],
    category: 'schooling',
  },
  ...SCHOOL_GRADE_PREFILL_FIELDS,
];

export const PROFILE_FIELD_MAP: Record<ProfileFieldKey, ProfileFieldMeta> =
  PROFILE_PREFILL_FIELDS.reduce(
    (acc, field) => {
      acc[field.key] = field;
      return acc;
    },
    {} as Record<ProfileFieldKey, ProfileFieldMeta>
  );

export function formatSectionLabel(section?: string | null): string {
  if (!section || section === 'none') return '';
  if (section === 'A' || section === 'Section A') return 'Section A';
  if (section === 'B' || section === 'Section B') return 'Section B';
  return section;
}

export function normalizeSectionDbValue(value?: string | null): 'A' | 'B' | null {
  if (!value) return null;
  const clean = value.trim().toLowerCase();
  if (clean === 'a' || clean === 'section a' || clean === 'sec a') return 'A';
  if (clean === 'b' || clean === 'section b' || clean === 'sec b') return 'B';
  return null;
}

const SNAKE_TO_STUDENT_PROP: Record<Exclude<ProfileFieldKey, 'section'>, keyof StudentProfile> = {
  full_name: 'fullName',
  student_first_name: 'studentFirstName',
  student_last_name: 'studentLastName',
  mother_full_name: 'motherFullName',
  mother_first_name: 'motherFirstName',
  mother_last_name: 'motherLastName',
  mother_name: 'motherName',
  father_full_name: 'fatherFullName',
  father_first_name: 'fatherFirstName',
  father_last_name: 'fatherLastName',
  father_name: 'fatherName',
  branch: 'branch',
  phone: 'phone',
  mother_phone: 'motherPhone',
  father_phone: 'fatherPhone',
  email: 'email',
  personal_email: 'personalEmail',
  mother_email: 'motherEmail',
  father_email: 'fatherEmail',
  dob: 'dob',
  qualifying_exam: 'qualifyingExam',
  aadhar_number: 'aadharNumber',
  communication_address: 'communicationAddress',
  state: 'state',
  district: 'district',
  taluk: 'taluk',
  communication_pincode: 'communicationPincode',
  native_district: 'nativeDistrict',
  permanent_address: 'permanentAddress',
  civic_status: 'civicStatus',
  gender: 'gender',
  mother_tongue: 'motherTongue',
  nationality: 'nationality',
  nativity: 'nativity',
  religion: 'religion',
  community_name: 'communityName',
  caste_name: 'casteName',
  community_certificate_no: 'communityCertificateNo',
  profile_pic_drive_url: 'profilePicDriveUrl',
  sign_pic_drive_url: 'signPicDriveUrl',
  parent_occupation: 'parentOccupation',
  parent_annual_income: 'parentAnnualIncome',
  pmss_scholarship_eligible: 'pmssScholarshipEligible',
  planning_educational_loan: 'planningEducationalLoan',
  school_category: 'schoolCategory',
  school_civic_status: 'schoolCivicStatus',
  studied_8_to_12_in_tn: 'studied8To12InTn',
  studied_rte_6_to_8_govt_9_to_12: 'studiedRte6To8Govt9To12',
  grade7_school_name: 'grade7SchoolName',
  grade7_year_of_passing: 'grade7YearOfPassing',
  grade7_state: 'grade7State',
  grade7_district: 'grade7District',
  grade7_block: 'grade7Block',
  grade8_school_name: 'grade8SchoolName',
  grade8_year_of_passing: 'grade8YearOfPassing',
  grade8_state: 'grade8State',
  grade8_district: 'grade8District',
  grade8_block: 'grade8Block',
  grade9_school_name: 'grade9SchoolName',
  grade9_year_of_passing: 'grade9YearOfPassing',
  grade9_district: 'grade9District',
  grade9_state: 'grade9State',
  grade9_block: 'grade9Block',
  grade10_school_name: 'grade10SchoolName',
  grade10_year_of_passing: 'grade10YearOfPassing',
  grade10_state: 'grade10State',
  grade10_district: 'grade10District',
  grade10_block: 'grade10Block',
  grade11_school_name: 'grade11SchoolName',
  grade11_year_of_passing: 'grade11YearOfPassing',
  grade11_state: 'grade11State',
  grade11_district: 'grade11District',
  grade11_block: 'grade11Block',
  grade12_school_name: 'grade12SchoolName',
  grade12_year_of_passing: 'grade12YearOfPassing',
  grade12_state: 'grade12State',
  grade12_district: 'grade12District',
  grade12_block: 'grade12Block',
  niat_id: 'niatId',
  roll_no: 'rollNo',
};

export function getProfileFieldValue(
  student: Partial<StudentProfile> | null | undefined,
  key: ProfileFieldKey
): string {
  if (!student) return '';
  if (key === 'section') return formatSectionLabel(student.section);

  const prop = SNAKE_TO_STUDENT_PROP[key];
  const raw = prop ? student[prop] : undefined;
  const direct = typeof raw === 'string' ? raw.trim() : '';
  if (direct) return direct;

  // Smart fallbacks across synonymous identity fields so forms don't miss values
  if (key === 'personal_email') {
    return typeof student.email === 'string' ? student.email.trim() : '';
  }
  if (key === 'student_first_name' && typeof student.fullName === 'string' && student.fullName.trim()) {
    return student.fullName.trim().split(/\s+/)[0] || '';
  }
  if (key === 'student_last_name' && typeof student.fullName === 'string' && student.fullName.trim()) {
    const parts = student.fullName.trim().split(/\s+/);
    return parts.length > 1 ? parts.slice(1).join(' ') : '';
  }
  if (key === 'father_name') {
    if (student.fatherFullName?.trim()) return student.fatherFullName.trim();
    return [student.fatherFirstName, student.fatherLastName].filter(Boolean).join(' ').trim();
  }
  if (key === 'father_full_name') {
    if (student.fatherName?.trim()) return student.fatherName.trim();
    return [student.fatherFirstName, student.fatherLastName].filter(Boolean).join(' ').trim();
  }
  if (key === 'mother_name') {
    if (student.motherFullName?.trim()) return student.motherFullName.trim();
    return [student.motherFirstName, student.motherLastName].filter(Boolean).join(' ').trim();
  }
  if (key === 'mother_full_name') {
    if (student.motherName?.trim()) return student.motherName.trim();
    return [student.motherFirstName, student.motherLastName].filter(Boolean).join(' ').trim();
  }

  return '';
}

export function getStudentPropForKey(
  key: Exclude<ProfileFieldKey, 'section'>
): keyof StudentProfile {
  return SNAKE_TO_STUDENT_PROP[key];
}

export function buildExtractFieldsBookmarkletHref(): string {
  const code = `(function(){try{var d=window.FB_PUBLIC_LOAD_DATA_;if(!d){alert('Open a live Google Form (/viewform) tab first — FB_PUBLIC_LOAD_DATA_ was not found on this page.');return;}var payload=JSON.stringify({__niatBookmarklet:1,url:location.href.split('?')[0],title:document.title,fbData:d});if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(payload).then(function(){alert('Extracted Google Form fields! Switch back to NIAT x SNSCT and paste into the Auto-Prefill box.');}).catch(function(){fallbackCopy(payload);});}else{fallbackCopy(payload);}function fallbackCopy(t){var a=document.createElement('textarea');a.value=t;document.body.appendChild(a);a.select();document.execCommand('copy');document.body.removeChild(a);alert('Extracted Google Form fields! Switch back to NIAT x SNSCT and paste into the Auto-Prefill box.');}}catch(e){alert('Could not extract form fields: '+e.message);}})();`;
  return `javascript:${encodeURIComponent(code)}`;
}

export interface ParsedGoogleFormField {
  entryId: string;
  label: string;
  fieldType: string;
  options: string[];
  mappedKey: ProfileFieldKey | null;
  useDefaultValue?: boolean;
  defaultValue?: string;
  defaultValues?: string[];
}

export interface ParsedGoogleFormResult {
  title: string;
  baseUrl: string;
  collectsEmail: boolean;
  fields: ParsedGoogleFormField[];
  templatedUrl: string;
}

const GOOGLE_FIELD_TYPES: Record<number, string> = {
  0: 'Short Answer',
  1: 'Paragraph',
  2: 'Multiple Choice',
  3: 'Dropdown',
  4: 'Checkboxes',
  5: 'Linear Scale',
  7: 'Multiple Choice Grid',
  9: 'Date',
  10: 'Time',
  13: 'File Upload',
};

function matchGradeScopedField(
  label: string,
  sectionContext = ''
): ProfileFieldKey | null {
  const gradePatterns: { cfg: SchoolGradeConfig; regex: RegExp }[] = [
    { cfg: SCHOOL_HISTORY_GRADES[5], regex: /\b(12th|class\s*12|std\.?\s*12|grade\s*12|xii|hsc|\+2)\b/i },
    { cfg: SCHOOL_HISTORY_GRADES[4], regex: /\b(11th|class\s*11|std\.?\s*11|grade\s*11|xi)\b/i },
    { cfg: SCHOOL_HISTORY_GRADES[3], regex: /\b(10th|class\s*10|std\.?\s*10|grade\s*10|sslc|x)\b/i },
    { cfg: SCHOOL_HISTORY_GRADES[2], regex: /\b(9th|class\s*9|std\.?\s*9|grade\s*9|ix)\b/i },
    { cfg: SCHOOL_HISTORY_GRADES[1], regex: /\b(8th|class\s*8|std\.?\s*8|grade\s*8|viii)\b/i },
    { cfg: SCHOOL_HISTORY_GRADES[0], regex: /\b(7th|class\s*7|std\.?\s*7|grade\s*7|vii)\b/i },
  ];

  // Skip matching combined multi-grade survey questions as single-grade fields
  if (/viii\s*to\s*xii|8th?\s*to\s*12th?|vi\s*to\s*viii|ix\s*to\s*xii/i.test(label)) {
    return null;
  }

  // Prefer grade indicator inside the question label first, otherwise fall back to section header
  const combinedSource = gradePatterns.some((g) => g.regex.test(label))
    ? label
    : sectionContext;

  if (!combinedSource) return null;

  for (const { cfg, regex } of gradePatterns) {
    if (!regex.test(combinedSource)) continue;
    if (/year.*pass|passing\s*year|\byop\b|passed\s*year/.test(label)) return cfg.prefillKeys.year;
    if (/\bblock\b/.test(label) && cfg.prefillKeys.block) return cfg.prefillKeys.block;
    if (/\bdistrict\b/.test(label)) return cfg.prefillKeys.district;
    if (/\bstate\b/.test(label)) return cfg.prefillKeys.state;
    if (/school/.test(label)) return cfg.prefillKeys.school;
  }
  return null;
}

/**
 * Specific-before-general keyword matcher for Google Form labels, section context, and spreadsheet headers.
 */
export function matchLabelToProfileKey(
  rawLabel: string,
  rawSectionContext = ''
): ProfileFieldKey | null {
  const label = rawLabel.trim().toLowerCase();
  const section = rawSectionContext.trim().toLowerCase();
  if (!label) return null;

  // Grade-specific school history fields (7th - 12th)
  const gradeMatch = matchGradeScopedField(label, section);
  if (gradeMatch) return gradeMatch;

  // Section-scoped Father / Mother / Address hints when question label is short ("First Name", "Mobile", "Email")
  const inFatherSection = /\bfather\b/.test(section) && !/\bmother\b/.test(label);
  const inMotherSection = /\bmother\b/.test(section) && !/\bfather\b/.test(label);

  if (inFatherSection) {
    if (/first\s*name/.test(label)) return 'father_first_name';
    if (/last\s*name|surname|initial/.test(label)) return 'father_last_name';
    if (/full\s*name|\bname\b/.test(label)) return 'father_full_name';
    if (/mobile|phone|number|contact|whatsapp|cell/.test(label)) return 'father_phone';
    if (/e?-?mail|mail\s*id/.test(label)) return 'father_email';
    if (/occupation/.test(label)) return 'parent_occupation';
    if (/income/.test(label)) return 'parent_annual_income';
  }

  if (inMotherSection) {
    if (/first\s*name/.test(label)) return 'mother_first_name';
    if (/last\s*name|surname|initial/.test(label)) return 'mother_last_name';
    if (/full\s*name|\bname\b/.test(label)) return 'mother_full_name';
    if (/mobile|phone|number|contact|whatsapp|cell/.test(label)) return 'mother_phone';
    if (/e?-?mail|mail\s*id/.test(label)) return 'mother_email';
  }

  // Scholarship, Loan & General School Compliance
  if (/pmss|post\s*matric\s*scholarship/.test(label)) {
    return 'pmss_scholarship_eligible';
  }
  if (/educational?\s*loan|education\s*loan|avail.*loan|bank\s*loan/.test(label)) {
    return 'planning_educational_loan';
  }
  if (/rte|vi\s*to\s*viii.*ix\s*to\s*xii|private.*rte/.test(label)) {
    return 'studied_rte_6_to_8_govt_9_to_12';
  }
  if (/viii\s*to\s*xii.*tamil\s*nadu|8th?\s*to\s*12th?.*tamil\s*nadu/.test(label)) {
    return 'studied_8_to_12_in_tn';
  }
  if (/civic\s*status.*school|school.*civic\s*status|corporation.*municipality|town\s*panchayat/.test(label)) {
    return 'school_civic_status';
  }
  if (/category\s*of\s*school|school\s*category|govt\.?\s*aided/.test(label)) {
    return 'school_category';
  }

  // Parent Occupation & Income
  if (/annual\s*income|monthly\s*income|family\s*income|parent.*income|father.*income|\bincome\b/.test(label)) {
    return 'parent_annual_income';
  }
  if (/parent.*occupation|father.*occupation|mother.*occupation|\boccupation\b/.test(label)) {
    return 'parent_occupation';
  }

  // Drive pic links (check before profile / name)
  if (/(sign|signature).*(pic|photo|image|drive|link|url)|student\s*sign|\bsignature\b/.test(label)) {
    return 'sign_pic_drive_url';
  }
  if (/(profile|student|passport|candidate|applicant).*(pic|photo|photograph|image|drive|link|url)|passport\s*size\s*photo/.test(label)) {
    return 'profile_pic_drive_url';
  }

  // Mother Tongue MUST match before mother rules
  if (/mother\s*tongue|native\s*language|first\s*language/.test(label)) {
    return 'mother_tongue';
  }

  // Parent Mobile Numbers (match before student phone / name)
  if (/mother.*(mobile|phone|number|no\b|contact|whatsapp|cell)/.test(label)) {
    return 'mother_phone';
  }
  if (/(father|parent).*(mobile|phone|number|no\b|contact|whatsapp|cell)/.test(label)) {
    return 'father_phone';
  }
  if (/(student|your|applicant|candidate)?\s*(mobile|phone|whatsapp|contact)\s*(no|num|number)?|cell\s*(no|number)?/.test(label)) {
    return 'phone';
  }

  // Community Certificate Number MUST match before Community Name
  if (/community\s*cert(ificate)?|caste\s*cert(ificate)?|cert(ificate)?\s*(no|num|number)/.test(label)) {
    return 'community_certificate_no';
  }
  if (/\bcommunity\b|social\s*category|reservation\s*category/.test(label)) {
    return 'community_name';
  }
  if (/\bcaste\b|sub\s*-?\s*caste/.test(label)) {
    return 'caste_name';
  }
  if (/\breligion\b/.test(label)) {
    return 'religion';
  }
  if (/\bnationality\b/.test(label)) {
    return 'nationality';
  }
  if (/\bnativity\b/.test(label)) {
    return 'nativity';
  }

  // Address, Pin Code & Geography
  if (/pin\s*code|\bpincode\b|postal\s*code|zip\s*code/.test(label)) {
    return 'communication_pincode';
  }
  if (/native\s*district|home\s*district/.test(label)) {
    return 'native_district';
  }
  if (/permanent\s*address/.test(label) || (/permanent/.test(section) && /\baddress\b/.test(label))) {
    return 'permanent_address';
  }
  if (/communication\s*address|correspondence\s*address|present\s*address|residential\s*address|current\s*address|mailing\s*address|\baddress\b/.test(label)) {
    return 'communication_address';
  }
  if (/civic\s*status|urban\s*\/?\s*rural|rural\s*\/?\s*urban|locality\s*type/.test(label)) {
    return 'civic_status';
  }
  if (/\btaluk\b|\btaluka\b|\btehsil\b/.test(label)) {
    return 'taluk';
  }
  if (/\bdistrict\b/.test(label)) {
    return 'district';
  }
  if (/\bstate\b/.test(label)) {
    return 'state';
  }

  // Documents & Academics
  if (/aadhar|aadhaar|uidai|\buid\b/.test(label)) {
    return 'aadhar_number';
  }
  if (/qualifying\s*exam|matric|cbse|board\s*exam|10th\s*board|name\s*of\s*the?\s*board/.test(label)) {
    return 'qualifying_exam';
  }
  if (/branch|department|\bdept\b|degree|course|programme|\bprogram\b|\bstream\b|specialization/.test(label)) {
    return 'branch';
  }

  // Emails: Mother -> Father -> Explicitly Institutional/College -> Personal / Default Email
  if (/mother.*(e?-?mail|mail\s*id)/.test(label)) {
    return 'mother_email';
  }
  if (/father.*(e?-?mail|mail\s*id)/.test(label)) {
    return 'father_email';
  }
  if (/institutional|college\s*(e?-?mail|mail)|official\s*(e?-?mail|mail)|snsct\s*(e?-?mail|mail)|niat\s*(e?-?mail|mail)/.test(label)) {
    return 'email';
  }
  if (/e?-?mail|mail\s*id|\bgmail\b/.test(label)) {
    return 'personal_email';
  }

  if (/^dob$|\bdob\b|d[\s.-]*o[\s.-]*b|date\s*of\s*birth|birth\s*date/.test(label)) {
    return 'dob';
  }
  if (/\bgender\b|\bsex\b/.test(label)) {
    return 'gender';
  }
  if (/\bniat\s*id\b|\bniat\s*(roll|reg|code|number)\b/.test(label)) {
    return 'niat_id';
  }
  if (/roll\s*(no|num|number)|register\s*(no|num|number)|\breg\s*(no|num|number)\b|university\s*(reg|roll)|college\s*id|student\s*id|admission\s*(no|num|number)/.test(label)) {
    return 'roll_no';
  }
  if (/\bsection\b|\bsec\b/.test(label)) {
    return 'section';
  }

  // Names (First, Last & Full for Mother, Father, Student)
  if (/mother.*first\s*name|first\s*name.*mother/.test(label)) {
    return 'mother_first_name';
  }
  if (/mother.*(last\s*name|surname|initial)|(last\s*name|surname).*mother/.test(label)) {
    return 'mother_last_name';
  }
  if (/mother.*full\s*name|full\s*name.*mother/.test(label)) {
    return 'mother_full_name';
  }
  if (/mother'?s?\s*name|name\s*of\s*(the\s*)?mother/.test(label)) {
    return 'mother_name';
  }

  if (/father.*first\s*name|first\s*name.*father/.test(label)) {
    return 'father_first_name';
  }
  if (/father.*(last\s*name|surname|initial)|(last\s*name|surname).*father/.test(label)) {
    return 'father_last_name';
  }
  if (/father.*full\s*name|full\s*name.*father/.test(label)) {
    return 'father_full_name';
  }
  if (/father'?s?\s*name|name\s*of\s*(the\s*)?father/.test(label)) {
    return 'father_name';
  }

  if (/(student'?s?|your|candidate'?s?|applicant'?s?)?\s*first\s*name/.test(label)) {
    return 'student_first_name';
  }
  if (/(student'?s?|your|candidate'?s?|applicant'?s?)?\s*(last\s*name|surname|initial)/.test(label)) {
    return 'student_last_name';
  }
  if (
    (/\bname\b/.test(label) || /full\s*name/.test(label)) &&
    !/club|team|college|company|mentor|coordinator|project|event|form|community|caste|school|quota|preference|course|branch/.test(
      label
    )
  ) {
    return 'full_name';
  }

  return null;
}

export function normalizeGoogleFormBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    const cleanedPath = u.pathname
      .replace(/\/formResponse$/i, '/viewform')
      .replace(/\/edit$/i, '/viewform');
    return `${u.origin}${cleanedPath}`;
  } catch {
    return trimmed.split('?')[0];
  }
}

export function buildTemplatedPrefillUrl(
  baseUrl: string,
  fields: ParsedGoogleFormField[]
): string {
  const cleanBase =
    normalizeGoogleFormBaseUrl(baseUrl) ||
    'https://docs.google.com/forms/d/e/YOUR_FORM_ID/viewform';
  const params: string[] = ['usp=pp_url'];

  for (const field of fields) {
    if (field.useDefaultValue) {
      if (field.defaultValues && field.defaultValues.length > 0) {
        for (const val of field.defaultValues) {
          const trimmed = val.trim();
          if (trimmed) {
            params.push(`${field.entryId}=${encodeURIComponent(trimmed)}`);
          }
        }
      } else if (field.defaultValue && field.defaultValue.trim()) {
        params.push(`${field.entryId}=${encodeURIComponent(field.defaultValue.trim())}`);
      }
      continue;
    }

    if (!field.mappedKey) continue;
    params.push(`${field.entryId}={{${field.mappedKey}}}`);
  }

  const separator = cleanBase.includes('?') ? '&' : '?';
  return `${cleanBase}${separator}${params.join('&')}`;
}

function extractBalancedJsonArray(source: string, startIndex: number): string | null {
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startIndex; i < source.length; i++) {
    const ch = source[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '[') {
      depth += 1;
    } else if (ch === ']') {
      depth -= 1;
      if (depth === 0) {
        return source.slice(startIndex, i + 1);
      }
    }
  }
  return null;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

export function parseGoogleFormInput(
  rawInput: string,
  fallbackUrl = ''
): { ok: true; data: ParsedGoogleFormResult } | { ok: false; error: string } {
  const input = rawInput.trim();
  if (!input) {
    return { ok: false, error: 'Paste Google Form page source first.' };
  }

  let fbData: any = null;
  let detectedTitle = '';
  let detectedUrl = fallbackUrl.trim();
  let htmlSignalsEmail = false;

  if (input.startsWith('{') || input.startsWith('[')) {
    try {
      const parsed = JSON.parse(input);
      if (Array.isArray(parsed)) {
        fbData = parsed;
      } else if (parsed && typeof parsed === 'object' && Array.isArray(parsed.fbData)) {
        fbData = parsed.fbData;
        if (typeof parsed.url === 'string') detectedUrl = parsed.url;
        if (typeof parsed.title === 'string') detectedTitle = parsed.title;
      }
    } catch {
      // Continue to HTML extraction
    }
  }

  if (!fbData) {
    const markerMatch = input.match(/FB_PUBLIC_LOAD_DATA_\s*=\s*\[/);
    if (markerMatch && typeof markerMatch.index === 'number') {
      const bracketStart = input.indexOf('[', markerMatch.index);
      if (bracketStart !== -1) {
        const jsonSlice = extractBalancedJsonArray(input, bracketStart);
        if (jsonSlice) {
          try {
            fbData = JSON.parse(jsonSlice);
          } catch {
            // ignore
          }
        }
      }
    }

    if (!detectedUrl) {
      const formActionMatch = input.match(
        /https:\/\/docs\.google\.com\/forms\/d\/(?:e\/)?[a-zA-Z0-9_-]+\/(?:viewform|formResponse)/i
      );
      if (formActionMatch) {
        detectedUrl = normalizeGoogleFormBaseUrl(formActionMatch[0]);
      }
    }

    if (!detectedTitle) {
      const titleMatch = input.match(/<title>([^<]+)<\/title>/i);
      if (titleMatch?.[1]) {
        detectedTitle = decodeHtmlEntities(titleMatch[1]).replace(/\s*-\s*Google Forms$/i, '').trim();
      }
    }

    if (/name=["']emailAddress["']/i.test(input)) {
      htmlSignalsEmail = true;
    }
  }

  if (!Array.isArray(fbData) || !Array.isArray(fbData[1])) {
    return {
      ok: false,
      error: 'Could not extract form fields from the pasted content.',
    };
  }

  const formMeta = fbData[1];
  const rawTitle =
    (typeof formMeta[8] === 'string' && formMeta[8].trim()) ||
    (typeof fbData[3] === 'string' && fbData[3].trim()) ||
    detectedTitle ||
    'Google Form';

  const emailCollectionFlag = formMeta?.[10]?.[6];
  const collectsEmail = Boolean(
    htmlSignalsEmail || (typeof emailCollectionFlag === 'number' && emailCollectionFlag > 0)
  );

  const fields: ParsedGoogleFormField[] = [];

  if (collectsEmail) {
    fields.push({
      entryId: 'emailAddress',
      label: 'Email Address (Google Form Header)',
      fieldType: 'Email Collection',
      options: [],
      mappedKey: 'personal_email',
    });
  }

  let currentSectionContext = '';
  const items = Array.isArray(formMeta[1]) ? formMeta[1] : [];
  for (const item of items) {
    if (!Array.isArray(item)) continue;
    const typeCode = typeof item[3] === 'number' ? item[3] : -1;

    // Capture Section Headers (type 8) so subsequent un-prefixed questions ("Name of School", "District", etc.) get accurate context
    if (typeCode === 8) {
      const sectionHeading = typeof item[1] === 'string' ? item[1].trim() : '';
      const sectionDesc = typeof item[2] === 'string' ? item[2].trim() : '';
      currentSectionContext = [sectionHeading, sectionDesc].filter(Boolean).join(' ').trim();
      continue;
    }

    if (typeCode === 6 || typeCode === 11) continue;

    const label = typeof item[1] === 'string' ? item[1].trim() : '';
    const helpText = typeof item[2] === 'string' ? item[2].trim() : '';
    const entryBlocks = Array.isArray(item[4]) ? item[4] : [];
    if (!entryBlocks.length) continue;

    for (const block of entryBlocks) {
      if (!Array.isArray(block) || typeof block[0] !== 'number') continue;
      const entryId = `entry.${block[0]}`;
      const rawOptions = Array.isArray(block[1]) ? block[1] : [];
      const options = Array.from(
        new Set(
          rawOptions
            .map((opt: any) =>
              Array.isArray(opt) && typeof opt[0] === 'string' ? opt[0].trim() : ''
            )
            .filter(Boolean)
        )
      );

      const finalLabel = label || `Field ${entryId}`;
      const contextWithHelp = [currentSectionContext, helpText].filter(Boolean).join(' ').trim();
      fields.push({
        entryId,
        label: finalLabel,
        fieldType: GOOGLE_FIELD_TYPES[typeCode] || 'Text Field',
        options,
        mappedKey: matchLabelToProfileKey(finalLabel, contextWithHelp),
      });
    }
  }

  if (fields.length === 0) {
    return {
      ok: false,
      error: 'Parsed Google Form metadata, but found zero fillable question entry IDs.',
    };
  }

  const finalBaseUrl =
    normalizeGoogleFormBaseUrl(detectedUrl) ||
    'https://docs.google.com/forms/d/e/YOUR_FORM_ID/viewform';

  return {
    ok: true,
    data: {
      title: rawTitle,
      baseUrl: finalBaseUrl,
      collectsEmail,
      fields,
      templatedUrl: buildTemplatedPrefillUrl(finalBaseUrl, fields),
    },
  };
}

export function isGoogleFormUrl(url: string): boolean {
  if (!url) return false;
  return /docs\.google\.com\/forms|forms\.gle/i.test(url);
}

export function extractTemplateTokens(urlTemplate: string): ProfileFieldKey[] {
  if (!urlTemplate) return [];
  const regex = /\{\{([a-z0-9_]+)\}\}/gi;
  const seen = new Set<ProfileFieldKey>();
  let match: RegExpExecArray | null;
  while ((match = regex.exec(urlTemplate)) !== null) {
    const key = match[1].toLowerCase() as ProfileFieldKey;
    if (key in PROFILE_FIELD_MAP) {
      seen.add(key);
    }
  }
  return Array.from(seen);
}

export function getMissingProfileFieldsForUrl(
  urlTemplate: string,
  student: StudentProfile
): ProfileFieldMeta[] {
  const keys = extractTemplateTokens(urlTemplate);
  const missing: ProfileFieldMeta[] = [];
  for (const key of keys) {
    const val = getProfileFieldValue(student, key);
    if (!val) {
      missing.push(PROFILE_FIELD_MAP[key]);
    }
  }
  return missing;
}

export function resolvePrefillTemplateUrl(
  urlTemplate: string,
  student: StudentProfile
): string {
  if (!urlTemplate) return '';
  const resolved = urlTemplate.replace(/\{\{([a-z0-9_]+)\}\}/gi, (_, rawKey: string) => {
    const key = rawKey.toLowerCase() as ProfileFieldKey;
    if (key in PROFILE_FIELD_MAP) {
      return encodeURIComponent(getProfileFieldValue(student, key));
    }
    return '';
  });

  const qIdx = resolved.indexOf('?');
  if (qIdx === -1) return resolved;

  const base = resolved.slice(0, qIdx);
  const rawPairs = resolved.slice(qIdx + 1).split('&').filter(Boolean);
  const keptPairs = rawPairs.filter((pair) => {
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) return true;
    const paramKey = pair.slice(0, eqIdx);
    const paramVal = pair.slice(eqIdx + 1);
    if ((/^entry\./i.test(paramKey) || paramKey === 'emailAddress') && paramVal === '') {
      return false;
    }
    return true;
  });

  return keptPairs.length > 0 ? `${base}?${keptPairs.join('&')}` : base;
}

export interface TsvColumnMatch {
  header: string;
  mappedKey: ProfileFieldKey | null;
  value: string;
}

export function generateTsvFromHeaderRow(
  headerInput: string,
  student: StudentProfile
): { columns: TsvColumnMatch[]; tsvLine: string } {
  const raw = headerInput.trim();
  if (!raw) return { columns: [], tsvLine: '' };

  let delimiter: string | RegExp = ',';
  if (raw.includes('\t')) delimiter = '\t';
  else if (raw.includes('|')) delimiter = '|';

  const headers = raw
    .split(delimiter)
    .map((h) => h.trim())
    .filter(Boolean);

  const columns: TsvColumnMatch[] = headers.map((header) => {
    const mappedKey = matchLabelToProfileKey(header);
    const value = mappedKey ? getProfileFieldValue(student, mappedKey) : '';
    return { header, mappedKey, value };
  });

  const tsvLine = columns.map((c) => c.value).join('\t');
  return { columns, tsvLine };
}
