import { slugify } from '@/lib/utils';
import type {
  AutofillCategoryDefinition,
  AutofillCategoryIconKey,
  AutofillFieldDefinition,
  AutofillFieldOption,
  AutofillFieldValueType,
} from './types';

export const PROTECTED_PROFILE_KEYS = new Set<string>([
  'email',
  'niat_id',
  'roll_no',
  'class_id',
  'section',
]);

export const BUILT_IN_PROFILE_COLUMN_KEYS = new Set<string>([
  'full_name',
  'niat_id',
  'student_first_name',
  'student_last_name',
  'mother_full_name',
  'mother_first_name',
  'mother_last_name',
  'mother_name',
  'mother_phone',
  'mother_email',
  'father_full_name',
  'father_first_name',
  'father_last_name',
  'father_name',
  'father_phone',
  'father_email',
  'parent_occupation',
  'parent_annual_income',
  'branch',
  'phone',
  'email',
  'personal_email',
  'dob',
  'qualifying_exam',
  'aadhar_number',
  'communication_address',
  'state',
  'district',
  'taluk',
  'communication_pincode',
  'native_district',
  'permanent_address',
  'civic_status',
  'gender',
  'mother_tongue',
  'nationality',
  'nativity',
  'religion',
  'community_name',
  'caste_name',
  'community_certificate_no',
  'profile_pic_drive_url',
  'sign_pic_drive_url',
  'pmss_scholarship_eligible',
  'planning_educational_loan',
  'school_category',
  'school_civic_status',
  'studied_8_to_12_in_tn',
  'studied_rte_6_to_8_govt_9_to_12',
  'grade7_school_name',
  'grade7_year_of_passing',
  'grade7_state',
  'grade7_district',
  'grade7_block',
  'grade8_school_name',
  'grade8_year_of_passing',
  'grade8_state',
  'grade8_district',
  'grade8_block',
  'grade9_school_name',
  'grade9_year_of_passing',
  'grade9_state',
  'grade9_district',
  'grade9_block',
  'grade10_school_name',
  'grade10_year_of_passing',
  'grade10_state',
  'grade10_district',
  'grade10_block',
  'grade11_school_name',
  'grade11_year_of_passing',
  'grade11_state',
  'grade11_district',
  'grade11_block',
  'grade12_school_name',
  'grade12_year_of_passing',
  'grade12_state',
  'grade12_district',
  'grade12_block',
]);

function opts(fieldKey: string, labels: string[]): AutofillFieldOption[] {
  return labels.map((label, idx) => ({
    id: `${fieldKey}_opt_${idx + 1}`,
    label,
  }));
}

function fieldDef(
  key: string,
  label: string,
  placeholder: string,
  valueType: AutofillFieldValueType = 'text',
  optionsList: string[] = [],
  extra: Partial<AutofillFieldDefinition> = {}
): AutofillFieldDefinition {
  return {
    id: `field_${key}`,
    key,
    label,
    placeholder,
    valueType,
    options: opts(key, optionsList),
    ...extra,
  };
}

function buildSchoolGradeFields(): AutofillFieldDefinition[] {
  const grades = ['7th', '8th', '9th', '10th', '11th', '12th'] as const;
  return grades.flatMap((g) => {
    const num = g.replace('th', '');
    return [
      fieldDef(
        `grade${num}_school_name`,
        `${g} Std — Name of the School`,
        `School name (${g})`,
        'text',
        [],
        { colSpan: 2 }
      ),
      fieldDef(
        `grade${num}_year_of_passing`,
        `${g} Std — Year of Passing`,
        'e.g. 2021',
        'number'
      ),
      fieldDef(`grade${num}_state`, `${g} Std — State`, 'e.g. Tamil Nadu'),
      fieldDef(`grade${num}_district`, `${g} Std — District`, 'e.g. Coimbatore'),
      fieldDef(`grade${num}_block`, `${g} Std — Block`, 'Education block'),
    ];
  });
}

export function buildDefaultAutofillSchema(): AutofillCategoryDefinition[] {
  return [
    {
      id: 'cat_student',
      title: '1. Student Identity, Academic & Contact',
      icon: 'user',
      fields: [
        fieldDef('full_name', 'Full Name of Student', 'e.g. Arun Kumar S'),
        fieldDef('student_first_name', 'First Name of Student', 'e.g. Arun'),
        fieldDef('student_last_name', 'Last Name of Student', 'e.g. Kumar S'),
        fieldDef('niat_id', 'NIAT ID (Managed by Admin)', 'N00A00A0123', 'text', [], {
          readOnly: true,
        }),
        fieldDef('branch', 'Branch', 'e.g. B.E. CSE / B.Tech AI & DS'),
        fieldDef('phone', "Student's Mobile Number", 'e.g. 9876543210', 'tel'),
        fieldDef(
          'email',
          'Institutional Mail (Managed by Admin)',
          'e.g. student@snsct.edu.in',
          'email',
          [],
          { readOnly: true }
        ),
        fieldDef('personal_email', 'Personal Mail', 'e.g. student@gmail.com', 'email'),
        fieldDef('dob', 'D-O-B', 'YYYY-MM-DD', 'date'),
        fieldDef('gender', 'Gender', 'Select Gender', 'select', ['Male', 'Female', 'Other']),
        fieldDef(
          'qualifying_exam',
          'Qualifying Exam (Matric / CBSE)',
          'Select Qualifying Exam',
          'select',
          ['Matric', 'CBSE', 'State Board', 'ICSE / ISC', 'Other']
        ),
        fieldDef('aadhar_number', 'Aadhar Number', '12-digit Aadhar Number'),
      ],
    },
    {
      id: 'cat_parents',
      title: '2. Parent Details (Father, Mother, Occupation & Income)',
      icon: 'users',
      fields: [
        fieldDef('father_full_name', 'Full Name of Father', 'e.g. Senthil Kumar R'),
        fieldDef('father_first_name', 'First Name of Father', 'e.g. Senthil'),
        fieldDef('father_last_name', 'Last Name of Father', 'e.g. Kumar R'),
        fieldDef('father_name', "Father's Name", 'e.g. R Senthil Kumar'),
        fieldDef('father_phone', 'Father Mobile Number', 'e.g. 9876543211', 'tel'),
        fieldDef('father_email', 'Father Email', 'e.g. father@gmail.com', 'email'),
        fieldDef('mother_full_name', 'Full Name of Mother', 'e.g. Lakshmi Senthil'),
        fieldDef('mother_first_name', 'First Name of Mother', 'e.g. Lakshmi'),
        fieldDef('mother_last_name', 'Last Name of Mother', 'e.g. Senthil'),
        fieldDef('mother_name', "Mother's Name", 'e.g. Lakshmi S'),
        fieldDef('mother_phone', 'Mother Mobile Number', 'e.g. 9876543212', 'tel'),
        fieldDef('mother_email', 'Mother Email', 'e.g. mother@gmail.com', 'email'),
        fieldDef('parent_occupation', 'Parent Occupation', 'e.g. Agriculture / Business / Engineer'),
        fieldDef('parent_annual_income', 'Parent Annual Income', 'e.g. 250000', 'number'),
      ],
    },
    {
      id: 'cat_address',
      title: '3. Communication & Permanent Address',
      icon: 'map-pin',
      fields: [
        fieldDef(
          'communication_address',
          'Communication Address',
          'Door No, Street, Area / Village, City',
          'textarea',
          [],
          { colSpan: 2 }
        ),
        fieldDef('communication_pincode', 'Communication Address Pin Code', 'e.g. 641035'),
        fieldDef(
          'permanent_address',
          'Permanent Address',
          'Full permanent residential address',
          'textarea',
          [],
          { colSpan: 3 }
        ),
        fieldDef('state', 'State', 'e.g. Tamil Nadu'),
        fieldDef('district', 'District', 'e.g. Coimbatore'),
        fieldDef('taluk', 'Taluk', 'e.g. Coimbatore North'),
        fieldDef('native_district', 'Native District', 'e.g. Coimbatore'),
        fieldDef('civic_status', 'Civic Status (Urban / Rural)', 'Select Urban or Rural', 'select', [
          'Urban',
          'Rural',
        ]),
      ],
    },
    {
      id: 'cat_community',
      title: '4. Identity, Community, Nativity & Demographics',
      icon: 'shield',
      fields: [
        fieldDef('mother_tongue', 'Mother Tongue', 'e.g. Tamil'),
        fieldDef('nationality', 'Nationality', 'e.g. Indian'),
        fieldDef('nativity', 'Nativity', 'e.g. Tamil Nadu'),
        fieldDef('religion', 'Religion', 'e.g. Hindu'),
        fieldDef('community_name', 'Name of the Community', 'e.g. BC / MBC / OC / SC / ST'),
        fieldDef('caste_name', 'Name of the Caste', 'Enter caste name'),
        fieldDef('community_certificate_no', 'Community Certificate Number', 'e.g. TN-520231040987', 'text', [], {
          colSpan: 2,
        }),
      ],
    },
    {
      id: 'cat_scholarship',
      title: '5. Scholarship, Educational Loan & Schooling Eligibility',
      icon: 'landmark',
      fields: [
        fieldDef('pmss_scholarship_eligible', 'PMSS Scholarship Eligible (Yes / No)', 'Select Yes or No', 'select', [
          'Yes',
          'No',
        ]),
        fieldDef(
          'planning_educational_loan',
          'Are Planning to Avail Educational Loan (Yes / No)',
          'Select Yes or No',
          'select',
          ['Yes', 'No']
        ),
        fieldDef('school_category', 'Category of School (Govt, Govt. Aided, Private)', 'Select Category', 'select', [
          'Govt',
          'Govt. Aided',
          'Private',
        ]),
        fieldDef(
          'school_civic_status',
          'Civic Status of School Location',
          'Corporation / Municipality / Panchayat',
          'select',
          ['Corporation', 'Municipality', 'Town Panchayat', 'Village Panchayat']
        ),
        fieldDef(
          'studied_8_to_12_in_tn',
          'Studied VIII to XII Std. in Tamil Nadu (Yes / No)',
          'Select Yes or No',
          'select',
          ['Yes', 'No']
        ),
        fieldDef(
          'studied_rte_6_to_8_govt_9_to_12',
          'VI–VIII in Private (RTE) & IX–XII in Govt. School (Yes / No)',
          'Select Yes or No',
          'select',
          ['Yes', 'No']
        ),
      ],
    },
    {
      id: 'cat_schooling',
      title: '6. Schooling History (7th to 12th Standard)',
      icon: 'graduation-cap',
      fields: buildSchoolGradeFields(),
    },
    {
      id: 'cat_documents',
      title: '7. Student Documents (Google Drive Links)',
      icon: 'image',
      fields: [
        fieldDef(
          'profile_pic_drive_url',
          'Student Profile Pic (Drive Link)',
          'https://drive.google.com/file/d/...',
          'url'
        ),
        fieldDef(
          'sign_pic_drive_url',
          'Student Sign Pic (Drive Link)',
          'https://drive.google.com/file/d/...',
          'url'
        ),
      ],
    },
  ];
}

export function reorderArray<T>(list: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= list.length ||
    toIndex >= list.length
  ) {
    return list;
  }
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function createUniqueId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function createFieldKeyFromLabel(label: string, existingKeys: Set<string>): string {
  const baseSlug = slugify(label).replace(/-/g, '_').slice(0, 36) || 'field';
  let candidate = `custom_${baseSlug}`;
  let counter = 2;
  while (existingKeys.has(candidate) || BUILT_IN_PROFILE_COLUMN_KEYS.has(candidate)) {
    candidate = `custom_${baseSlug}_${counter}`;
    counter += 1;
  }
  return candidate;
}

const VALID_VALUE_TYPES = new Set<AutofillFieldValueType>([
  'text',
  'textarea',
  'number',
  'email',
  'tel',
  'date',
  'url',
  'select',
  'radio',
]);

const VALID_ICON_KEYS = new Set<AutofillCategoryIconKey>([
  'user',
  'users',
  'map-pin',
  'shield',
  'landmark',
  'graduation-cap',
  'image',
  'sparkles',
]);

export function normalizeAutofillSchema(raw: unknown): AutofillCategoryDefinition[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return buildDefaultAutofillSchema();
  }

  const normalized: AutofillCategoryDefinition[] = [];

  for (const rawCat of raw) {
    if (!rawCat || typeof rawCat !== 'object') continue;
    const catObj = rawCat as Record<string, unknown>;
    const catId = typeof catObj.id === 'string' && catObj.id.trim() ? catObj.id : createUniqueId('cat');
    const title =
      typeof catObj.title === 'string' && catObj.title.trim()
        ? catObj.title.trim()
        : 'Untitled Category';
    const icon = VALID_ICON_KEYS.has(catObj.icon as AutofillCategoryIconKey)
      ? (catObj.icon as AutofillCategoryIconKey)
      : 'sparkles';

    const rawFields = Array.isArray(catObj.fields) ? catObj.fields : [];
    const fields: AutofillFieldDefinition[] = [];

    for (const rawField of rawFields) {
      if (!rawField || typeof rawField !== 'object') continue;
      const fObj = rawField as Record<string, unknown>;
      const key = typeof fObj.key === 'string' && fObj.key.trim() ? fObj.key.trim() : '';
      if (!key) continue;

      const valueType = VALID_VALUE_TYPES.has(fObj.valueType as AutofillFieldValueType)
        ? (fObj.valueType as AutofillFieldValueType)
        : 'text';

      const rawOpts = Array.isArray(fObj.options) ? fObj.options : [];
      const options: AutofillFieldOption[] = rawOpts
        .map((opt, idx) => {
          if (typeof opt === 'string') {
            return { id: `${key}_opt_${idx + 1}`, label: opt.trim() };
          }
          if (opt && typeof opt === 'object') {
            const o = opt as Record<string, unknown>;
            const label = typeof o.label === 'string' ? o.label.trim() : '';
            if (!label) return null;
            return {
              id: typeof o.id === 'string' && o.id.trim() ? o.id : createUniqueId('opt'),
              label,
            };
          }
          return null;
        })
        .filter((item): item is AutofillFieldOption => item !== null && item.label.length > 0);

      fields.push({
        id: typeof fObj.id === 'string' && fObj.id.trim() ? fObj.id : `field_${key}`,
        key,
        label:
          typeof fObj.label === 'string' && fObj.label.trim() ? fObj.label.trim() : 'Untitled Field',
        placeholder: typeof fObj.placeholder === 'string' ? fObj.placeholder : '',
        valueType,
        options,
        readOnly: Boolean(fObj.readOnly) || PROTECTED_PROFILE_KEYS.has(key),
        colSpan: fObj.colSpan === 2 || fObj.colSpan === 3 ? fObj.colSpan : 1,
      });
    }

    normalized.push({
      id: catId,
      title,
      icon,
      fields,
    });
  }

  return normalized.length > 0 ? normalized : buildDefaultAutofillSchema();
}
