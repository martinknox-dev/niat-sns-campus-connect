import { z } from 'zod'

// ---------------------------------------------------------------------------
// Shared Regex & URL Schemas
// ---------------------------------------------------------------------------
export const DRIVE_ID_REGEX = /^[a-zA-Z0-9_-]{10,120}$/

const isValidHttpHostnameUrl = (val: string): boolean => {
  try {
    const full = /^https?:\/\//i.test(val) ? val : `https://${val}`
    const parsed = new URL(full)
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      Boolean(parsed.hostname && parsed.hostname.includes('.'))
    )
  } catch {
    return false
  }
}

export const optionalHttpUrlSchema = z
  .string()
  .trim()
  .max(300, 'URL cannot exceed 300 characters.')
  .optional()
  .nullable()
  .transform((val) => val || '')
  .refine((val) => !val || /^https?:\/\//i.test(val), {
    message: 'Link must begin with http:// or https://',
  })

const optionalFlexibleHttpUrlSchema = z
  .string()
  .trim()
  .max(500, 'URL cannot exceed 500 characters.')
  .optional()
  .nullable()
  .transform((val) => val || '')
  .refine((val) => !val || isValidHttpHostnameUrl(val), {
    message: 'Please enter a valid URL (e.g. https://... or http://...)',
  })

export const requiredFlexibleHttpUrlSchema = z
  .string()
  .trim()
  .min(1, 'URL is required.')
  .max(500, 'URL cannot exceed 500 characters.')
  .refine(isValidHttpHostnameUrl, {
    message: 'Please enter a valid URL (e.g. https://... or http://...)',
  })

// ---------------------------------------------------------------------------
// 1. Notice Creation / Editing Schema
// ---------------------------------------------------------------------------
export const noticeSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Notice title must be at least 3 characters long.')
    .max(200, 'Notice title cannot exceed 200 characters.'),
  content: z
    .string()
    .trim()
    .min(10, 'Notice content must be at least 10 characters long.'),
  club_id: z
    .string()
    .trim()
    .min(1, 'Please select a club or organization.'),
  category: z.enum(
    ['announcements', 'priority', 'workshops', 'hackathons', 'inductions'],
    {
      message: 'Please select a valid notice category.',
    }
  ),
  target_section: z
    .string()
    .trim()
    .transform((val) => val.toUpperCase())
    .refine((val) => val === 'ALL' || /^[A-Z0-9_-]{1,12}$/.test(val), {
      message: 'Please select a valid target audience.',
    }),
  target_class_ids: z.array(z.string().uuid()).optional().default([]),
  circular_no: z.string().trim().optional().nullable(),
  is_pinned: z.boolean().default(false),
  venue_checkin: z.string().trim().optional(),
  register_url: optionalHttpUrlSchema,
})

// ---------------------------------------------------------------------------
// 2. Campus Event Creation / Editing Schema
// ---------------------------------------------------------------------------
const eventBaseSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Event title must be at least 3 characters long.')
    .max(150, 'Event title cannot exceed 150 characters.'),
  club: z
    .string()
    .trim()
    .min(2, 'Organizing club name is required.'),
  venue: z
    .string()
    .trim()
    .min(2, 'Event venue or location is required.'),
  category: z.string().trim().default('General'),
  tags: z.array(z.string()).default([]),
  startTime: z
    .string()
    .min(1, 'Start date and time is required.'),
  endTime: z.string().optional().nullable(),
  hasEndTime: z.boolean().default(true),
  slotsCapacity: z
    .number()
    .int('Capacity must be a whole number.')
    .positive('Capacity limit must be a positive number.')
    .optional()
    .nullable(),
  description: z
    .string()
    .trim()
    .min(10, 'Event description must be at least 10 characters long.'),
  entryType: z.string().trim().optional().nullable().default(null),
  participationType: z.enum(['Individual', 'Team']).optional().nullable(),
})

const endAfterStartRefine = (data: z.infer<typeof eventBaseSchema>) => {
  if (data.hasEndTime && data.endTime) {
    const start = new Date(data.startTime).getTime()
    const end = new Date(data.endTime).getTime()
    return !isNaN(end) && end > start
  }
  return true
}

export const eventSchema = eventBaseSchema
  .refine(
    (data) => {
      const start = new Date(data.startTime).getTime()
      // Allow 1 minute grace period for submission delays
      return !isNaN(start) && start >= Date.now() - 60000
    },
    {
      message: 'Event start date and time cannot be in the past.',
      path: ['startTime'],
    }
  )
  .refine(endAfterStartRefine, {
    message: 'Event end time must be after the start time.',
    path: ['endTime'],
  })

export const eventEditSchema = eventBaseSchema.refine(endAfterStartRefine, {
  message: 'Event end time must be after the start time.',
  path: ['endTime'],
})

// ---------------------------------------------------------------------------
// 3. User Account Creation Schema
// ---------------------------------------------------------------------------
const NIAT_ID_PREFIX_ERROR = "Invalid NIAT ID. NIAT ID must start with 'N'."

export const accountCreateSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters long.'),
    email: z
      .string()
      .trim()
      .email('Please enter a valid institutional email address.'),
    password: z
      .string()
      .min(6, 'Password must be at least 6 characters long.'),
    systemRole: z.enum(
      ['student', 'faculty', 'developer', 'president', 'vice_president'],
      {
        message: 'Please select a valid system role.',
      }
    ),
    rollNo: z.string().trim().optional().nullable(),
    niatId: z
      .string()
      .trim()
      .min(1, 'NIAT ID is mandatory for account creation.')
      .refine((val) => val.startsWith('N'), {
        message: NIAT_ID_PREFIX_ERROR,
      }),
    section: z
      .string()
      .trim()
      .transform((val) => (val.toLowerCase() === 'none' || !val ? 'none' : val.toUpperCase()))
      .refine((val) => val === 'none' || /^[A-Z0-9_-]{1,12}$/.test(val), {
        message: 'Please select a valid section.',
      })
      .default('none'),
    clubId: z.string().trim().optional().nullable(),
    avatarUrl: z
      .string()
      .trim()
      .optional()
      .nullable()
      .refine((val) => !val || /^https?:\/\//i.test(val), {
        message: 'Avatar URL must begin with http:// or https://',
      }),
  })
  .refine(
    (data) => {
      if (data.systemRole === 'president' || data.systemRole === 'vice_president') {
        return Boolean(data.clubId && data.clubId.trim().length > 0)
      }
      return true
    },
    {
      message: 'Club assignment is mandatory for President and Vice President accounts.',
      path: ['clubId'],
    }
  )

// ---------------------------------------------------------------------------
// 4. User Account Update Schema
// ---------------------------------------------------------------------------
export const accountUpdateSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters long.'),
    systemRole: z.enum(
      ['student', 'faculty', 'developer', 'president', 'vice_president'],
      {
        message: 'Please select a valid system role.',
      }
    ),
    rollNo: z.string().trim().optional().nullable(),
    niatId: z
      .string()
      .trim()
      .min(1, 'NIAT ID is mandatory.')
      .refine((val) => val.startsWith('N'), {
        message: NIAT_ID_PREFIX_ERROR,
      }),
    section: z
      .string()
      .trim()
      .transform((val) => (val.toLowerCase() === 'none' || !val ? 'none' : val.toUpperCase()))
      .refine((val) => val === 'none' || /^[A-Z0-9_-]{1,12}$/.test(val), {
        message: 'Please select a valid section.',
      })
      .default('none'),
    newEmail: z
      .string()
      .trim()
      .email('Please enter a valid email address.')
      .optional()
      .nullable()
      .or(z.literal('')),
    newPassword: z
      .string()
      .min(6, 'New password must be at least 6 characters long.')
      .optional()
      .nullable()
      .or(z.literal('')),
    clubId: z.string().trim().optional().nullable(),
    avatarUrl: z
      .string()
      .trim()
      .optional()
      .nullable()
      .refine((val) => !val || /^https?:\/\//i.test(val), {
        message: 'Avatar URL must begin with http:// or https://',
      }),
  })
  .refine(
    (data) => {
      if (data.systemRole === 'president' || data.systemRole === 'vice_president') {
        return Boolean(data.clubId && data.clubId.trim().length > 0)
      }
      return true
    },
    {
      message: 'Club assignment is mandatory for President and Vice President accounts.',
      path: ['clubId'],
    }
  )

// ---------------------------------------------------------------------------
// 5. Class Creation & Management Schema
// ---------------------------------------------------------------------------
export const classSchema = z.object({
  department: z
    .string()
    .trim()
    .min(2, 'Department name must be at least 2 characters long.')
    .max(100, 'Department name cannot exceed 100 characters.')
    .default('NIAT AI & ML'),
  batchLabel: z
    .string()
    .trim()
    .min(4, 'Batch label must be specified (e.g. 2026–2030).')
    .max(50, 'Batch label cannot exceed 50 characters.'),
  section: z
    .string()
    .trim()
    .min(1, 'Section name is required (e.g. A, B, C).')
    .max(10, 'Section name cannot exceed 10 characters.'),
  currentYear: z
    .number()
    .int('Current academic year must be an integer.')
    .min(1, 'Academic year must be between 1 and 4.')
    .max(4, 'Academic year must be between 1 and 4.')
    .default(1),
  currentSemester: z
    .number()
    .int('Current semester must be an integer.')
    .min(1, 'Semester must be between 1 and 8.')
    .max(8, 'Semester must be between 1 and 8.')
    .default(1),
  status: z.enum(['active', 'graduated']).default('active'),
  facultyAdvisorId: z.string().uuid().optional().nullable().or(z.literal('')),
})

// ---------------------------------------------------------------------------
// 6. Class Representative Assignment Schema
// ---------------------------------------------------------------------------
export const classRepSchema = z.object({
  classId: z.string().uuid('Please select a valid class.'),
  studentId: z.string().uuid('Please select a valid student.'),
  roleTitle: z
    .string()
    .trim()
    .min(2, 'Role title must be at least 2 characters.')
    .max(50, 'Role title cannot exceed 50 characters.')
    .default('Class Representative'),
})

// ---------------------------------------------------------------------------
// 7. Academic Class Promotion Schema
// ---------------------------------------------------------------------------
export const promoteClassSchema = z.object({
  classId: z.string().uuid('Please select a valid class.'),
  newYear: z.number().int().min(1).max(4),
  newSemester: z.number().int().min(1).max(8),
  status: z.enum(['active', 'graduated']).default('active'),
})

// ---------------------------------------------------------------------------
// 8. Google Shared Drive & Media Hub Schemas
// ---------------------------------------------------------------------------
const driveBucketEnum = z.enum(['campus-media', 'learning-resources'])

export const driveUploadSessionSchema = z.object({
  fileName: z
    .string()
    .trim()
    .min(1, 'File name is required.')
    .max(200, 'File name cannot exceed 200 characters.'),
  mimeType: z
    .string()
    .trim()
    .min(3, 'MIME type is required.')
    .max(120, 'Invalid MIME type.'),
  fileSize: z
    .number()
    .int('File size must be a whole byte count.')
    .positive('File cannot be empty.'),
  bucket: driveBucketEnum,
  eventTitle: z
    .string()
    .trim()
    .max(150, 'Event name cannot exceed 150 characters.')
    .optional(),
})

export const driveCreateFolderSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Folder name is required.')
    .max(120, 'Folder name cannot exceed 120 characters.'),
  parentId: z
    .string()
    .trim()
    .regex(DRIVE_ID_REGEX, 'Invalid parent folder ID.')
    .optional(),
})

export const driveItemPatchSchema = z
  .object({
    newName: z
      .string()
      .trim()
      .min(1, 'Name cannot be empty.')
      .max(200, 'Name cannot exceed 200 characters.')
      .optional(),
    targetFolderId: z
      .string()
      .trim()
      .regex(DRIVE_ID_REGEX, 'Invalid target folder ID.')
      .optional(),
    removeParentId: z
      .string()
      .trim()
      .regex(DRIVE_ID_REGEX, 'Invalid source folder ID.')
      .optional(),
  })
  .refine((data) => Boolean(data.newName || data.targetFolderId), {
    message: 'Provide a new name or target folder.',
  })

export const driveFinalizeSchema = z.object({
  fileId: z
    .string()
    .trim()
    .regex(DRIVE_ID_REGEX, 'Invalid Google Drive file ID.'),
  bucket: driveBucketEnum,
})

export const createEventFolderSchema = z.object({
  eventTitle: z
    .string()
    .trim()
    .min(3, 'Event name must be at least 3 characters.')
    .max(150, 'Event name cannot exceed 150 characters.'),
})

export const mediaEventSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Event name must be at least 3 characters.')
    .max(150, 'Event name cannot exceed 150 characters.'),
  description: z
    .string()
    .trim()
    .max(600, 'Description cannot exceed 600 characters.')
    .default(''),
  banner_url: z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine((val) => !val || /^https?:\/\//i.test(val), {
      message: 'Banner URL must start with http:// or https://',
    }),
  album_category: z
    .enum(['Culturals', 'Hackathons', 'Symposiums', 'Sports', 'Campus Life'])
    .default('Culturals'),
  is_open: z.boolean().default(true),
  closes_at: z.string().trim().optional().nullable(),
})

export const campusAdvisorySchema = z.object({
  headline: z
    .string()
    .trim()
    .min(2, 'Badge label must be at least 2 characters.')
    .max(40, 'Badge label cannot exceed 40 characters.')
    .default('Campus Advisory'),
  message: z
    .string()
    .trim()
    .min(5, 'Advisory message must be at least 5 characters.')
    .max(400, 'Advisory message cannot exceed 400 characters.'),
  action_text: z
    .string()
    .trim()
    .max(60, 'Action button label cannot exceed 60 characters.')
    .optional()
    .nullable(),
  action_href: z
    .string()
    .trim()
    .max(300, 'Action link cannot exceed 300 characters.')
    .optional()
    .nullable()
    .refine(
      (val) => !val || /^(\/|#|https?:\/\/)/i.test(val),
      { message: 'Action link must start with /, #, http://, or https://' }
    ),
  is_active: z.boolean().default(true),
  expires_at: z.string().trim().optional().nullable(),
})

// ---------------------------------------------------------------------------
// Student Unified Profile Schema
// ---------------------------------------------------------------------------
export const studentProfileSchema = z.object({
  full_name: z
    .string()
    .trim()
    .max(120, 'Full name cannot exceed 120 characters.')
    .optional()
    .nullable(),
  niat_id: z
    .string()
    .trim()
    .max(40, 'NIAT ID cannot exceed 40 characters.')
    .optional()
    .nullable()
    .refine((val) => !val || val.startsWith('N'), {
      message: NIAT_ID_PREFIX_ERROR,
    }),
  student_first_name: z.string().trim().max(80).optional().nullable(),
  student_last_name: z.string().trim().max(80).optional().nullable(),
  mother_full_name: z.string().trim().max(120).optional().nullable(),
  mother_first_name: z.string().trim().max(80).optional().nullable(),
  mother_last_name: z.string().trim().max(80).optional().nullable(),
  mother_name: z.string().trim().max(120).optional().nullable(),
  mother_phone: z
    .string()
    .trim()
    .max(24, 'Mother mobile number cannot exceed 24 characters.')
    .optional()
    .nullable(),
  mother_email: z
    .string()
    .trim()
    .email('Please enter a valid Mother email address.')
    .optional()
    .nullable()
    .or(z.literal('')),
  father_full_name: z.string().trim().max(120).optional().nullable(),
  father_first_name: z.string().trim().max(80).optional().nullable(),
  father_last_name: z.string().trim().max(80).optional().nullable(),
  father_name: z.string().trim().max(120).optional().nullable(),
  father_phone: z
    .string()
    .trim()
    .max(24, 'Father mobile number cannot exceed 24 characters.')
    .optional()
    .nullable(),
  father_email: z
    .string()
    .trim()
    .email('Please enter a valid Father email address.')
    .optional()
    .nullable()
    .or(z.literal('')),
  branch: z.string().trim().max(120).optional().nullable(),
  phone: z
    .string()
    .trim()
    .max(24, 'Student mobile number cannot exceed 24 characters.')
    .optional()
    .nullable(),
  email: z
    .string()
    .trim()
    .email('Please enter a valid Institutional mail address.')
    .optional()
    .nullable()
    .or(z.literal('')),
  personal_email: z
    .string()
    .trim()
    .email('Please enter a valid Personal mail address.')
    .optional()
    .nullable()
    .or(z.literal('')),
  dob: z.string().trim().max(20).optional().nullable(),
  qualifying_exam: z.string().trim().max(60).optional().nullable(),
  aadhar_number: z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine(
      (val) => !val || /^\d{12}$/.test(val.replace(/[\s-]/g, '')),
      { message: 'Aadhar number must contain 12 digits.' }
    ),
  communication_address: z.string().trim().max(400).optional().nullable(),
  state: z.string().trim().max(80).optional().nullable(),
  district: z.string().trim().max(80).optional().nullable(),
  taluk: z.string().trim().max(80).optional().nullable(),
  communication_pincode: z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine((val) => !val || /^\d{6}$/.test(val.replace(/\s+/g, '')), {
      message: 'Pin code must be 6 digits.',
    }),
  native_district: z.string().trim().max(80).optional().nullable(),
  permanent_address: z.string().trim().max(400).optional().nullable(),
  civic_status: z.enum(['Urban', 'Rural', '']).optional().nullable(),
  gender: z.string().trim().max(40).optional().nullable(),
  mother_tongue: z.string().trim().max(60).optional().nullable(),
  nationality: z.string().trim().max(60).optional().nullable(),
  nativity: z.string().trim().max(80).optional().nullable(),
  religion: z.string().trim().max(60).optional().nullable(),
  community_name: z.string().trim().max(60).optional().nullable(),
  caste_name: z.string().trim().max(100).optional().nullable(),
  community_certificate_no: z.string().trim().max(80).optional().nullable(),
  profile_pic_drive_url: optionalHttpUrlSchema,
  sign_pic_drive_url: optionalHttpUrlSchema,
  parent_occupation: z.string().trim().max(120).optional().nullable(),
  parent_annual_income: z.string().trim().max(60).optional().nullable(),
  pmss_scholarship_eligible: z.enum(['Yes', 'No', '']).optional().nullable(),
  planning_educational_loan: z.enum(['Yes', 'No', '']).optional().nullable(),
  school_category: z.enum(['Govt', 'Govt. Aided', 'Private', '']).optional().nullable(),
  school_civic_status: z
    .enum(['Corporation', 'Municipality', 'Town Panchayat', 'Village Panchayat', ''])
    .optional()
    .nullable(),
  studied_8_to_12_in_tn: z.enum(['Yes', 'No', '']).optional().nullable(),
  studied_rte_6_to_8_govt_9_to_12: z.enum(['Yes', 'No', '']).optional().nullable(),
  grade7_school_name: z.string().trim().max(200).optional().nullable(),
  grade7_year_of_passing: z.string().trim().max(10).optional().nullable(),
  grade7_state: z.string().trim().max(80).optional().nullable(),
  grade7_district: z.string().trim().max(80).optional().nullable(),
  grade7_block: z.string().trim().max(80).optional().nullable(),
  grade8_school_name: z.string().trim().max(200).optional().nullable(),
  grade8_year_of_passing: z.string().trim().max(10).optional().nullable(),
  grade8_state: z.string().trim().max(80).optional().nullable(),
  grade8_district: z.string().trim().max(80).optional().nullable(),
  grade8_block: z.string().trim().max(80).optional().nullable(),
  grade9_school_name: z.string().trim().max(200).optional().nullable(),
  grade9_year_of_passing: z.string().trim().max(10).optional().nullable(),
  grade9_district: z.string().trim().max(80).optional().nullable(),
  grade9_state: z.string().trim().max(80).optional().nullable(),
  grade9_block: z.string().trim().max(80).optional().nullable(),
  grade10_school_name: z.string().trim().max(200).optional().nullable(),
  grade10_year_of_passing: z.string().trim().max(10).optional().nullable(),
  grade10_state: z.string().trim().max(80).optional().nullable(),
  grade10_district: z.string().trim().max(80).optional().nullable(),
  grade10_block: z.string().trim().max(80).optional().nullable(),
  grade11_school_name: z.string().trim().max(200).optional().nullable(),
  grade11_year_of_passing: z.string().trim().max(10).optional().nullable(),
  grade11_state: z.string().trim().max(80).optional().nullable(),
  grade11_district: z.string().trim().max(80).optional().nullable(),
  grade11_block: z.string().trim().max(80).optional().nullable(),
  grade12_school_name: z.string().trim().max(200).optional().nullable(),
  grade12_year_of_passing: z.string().trim().max(10).optional().nullable(),
  grade12_state: z.string().trim().max(80).optional().nullable(),
  grade12_district: z.string().trim().max(80).optional().nullable(),
  grade12_block: z.string().trim().max(80).optional().nullable(),
  custom_autofill_values: z
    .record(z.string().max(80), z.string().max(2000))
    .optional()
    .nullable(),
})

export const autofillFieldOptionSchema = z.object({
  id: z.string().trim().min(1).max(80),
  label: z.string().trim().min(1, 'Option label cannot be empty.').max(150),
})

export const autofillFieldSchema = z
  .object({
    id: z.string().trim().min(1).max(80),
    key: z
      .string()
      .trim()
      .min(1, 'Field key is required.')
      .max(80)
      .regex(/^[a-z0-9_]+$/i, 'Field key may only contain letters, numbers, and underscores.'),
    label: z.string().trim().min(1, 'Field label is required.').max(150),
    placeholder: z.string().max(200).default(''),
    valueType: z.enum(['text', 'textarea', 'number', 'email', 'tel', 'date', 'url', 'select', 'radio']),
    options: z.array(autofillFieldOptionSchema).default([]),
    readOnly: z.boolean().optional(),
    colSpan: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  })
  .refine(
    (data) =>
      (data.valueType !== 'select' && data.valueType !== 'radio') || data.options.length > 0,
    {
      message: 'Dropdown and MCQ fields require at least one option.',
      path: ['options'],
    }
  )

export const autofillCategorySchema = z.object({
  id: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1, 'Category name is required.').max(150),
  icon: z
    .enum(['user', 'users', 'map-pin', 'shield', 'landmark', 'graduation-cap', 'image', 'sparkles'])
    .default('sparkles'),
  fields: z.array(autofillFieldSchema),
})

export const autofillSchemaConfigSchema = z
  .array(autofillCategorySchema)
  .min(1, 'Keep at least one category on the Autofill Details page.')

// ---------------------------------------------------------------------------
// 10. Help & Support / Suggestion Box Submission Schema
// ---------------------------------------------------------------------------
export const helpSupportSchema = z.object({
  submissionType: z.enum(['support', 'suggestion']),
  clubIds: z.array(z.string().uuid()).default([]),
  subject: z.string().trim().max(150, 'Subject must be 150 characters or fewer.').optional().nullable(),
  message: z
    .string()
    .trim()
    .min(5, 'Please write at least 5 characters before submitting.')
    .max(3000, 'Message cannot exceed 3000 characters.'),
  isAnonymous: z.boolean().default(false),
})

// ---------------------------------------------------------------------------
// 11. Compliance Form Schema
// ---------------------------------------------------------------------------
export const complianceFormSchema = z
  .object({
    title: z.string().trim().min(1, 'Form title is required.').max(200, 'Title cannot exceed 200 characters.'),
    issuer: z.string().trim().min(1, 'Issuer name is required.').max(120, 'Issuer cannot exceed 120 characters.'),
    description: z.string().trim().max(2000, 'Description cannot exceed 2000 characters.').default(''),
    category: z.string().trim().min(1, 'Please select a category.'),
    formType: z.string().trim().min(1, 'Please select a form type.'),
    customFormType: z.string().trim().optional().default(''),
    targetSection: z
      .string()
      .trim()
      .transform((val) => val.toUpperCase())
      .refine((val) => val === 'ALL' || /^[A-Z0-9_-]{1,12}$/.test(val), {
        message: 'Please select a valid target audience.',
      })
      .default('ALL'),
    targetClassIds: z.array(z.string().uuid()).optional().default([]),
    deadlinePicker: z.string().min(1, 'Please select a deadline date and time.'),
    prefillUrl: optionalFlexibleHttpUrlSchema,
    isEdit: z.boolean().optional().default(false),
  })
  .refine((data) => data.formType !== 'custom' || Boolean(data.customFormType), {
    message: 'Please enter a custom form type name.',
    path: ['customFormType'],
  })
  .refine((data) => !isNaN(new Date(data.deadlinePicker).getTime()), {
    message: 'Invalid deadline date and time.',
    path: ['deadlinePicker'],
  })
  .refine(
    (data) => data.isEdit || new Date(data.deadlinePicker).getTime() >= Date.now() - 60000,
    {
      message: 'Deadline cannot be in the past.',
      path: ['deadlinePicker'],
    }
  )

// ---------------------------------------------------------------------------
// 12. Opportunity Schema
// ---------------------------------------------------------------------------
export const opportunitySchema = z.object({
  title: z.string().trim().min(1, 'Opportunity title is required.').max(200),
  issuer: z.string().trim().min(1, 'Issuer / Organization is required.').max(150),
  type: z.enum(['internship', 'hackathon', 'research', 'fellowship'], {
    message: 'Please select a valid category type.',
  }),
  participationType: z.enum(['Individual', 'Team', '']).optional().default(''),
  reward: z.string().trim().max(150).optional().default(''),
  deadline: z.string().trim().min(1, 'Application deadline is required.').max(120),
  description: z.string().trim().min(1, 'Description is required.').max(3000),
  tags: z.array(z.string()).default([]),
  applyUrl: requiredFlexibleHttpUrlSchema,
})

// ---------------------------------------------------------------------------
// 13. Showcase Vault Project Schema
// ---------------------------------------------------------------------------
export const showcaseSchema = z
  .object({
    title: z.string().trim().min(1, 'Project title is required.').max(200),
    team: z.string().trim().min(1, 'Team / Author name is required.').max(150),
    category: z.string().trim().min(1, 'Please select or enter a project category.'),
    customCategory: z.string().trim().optional().default(''),
    description: z.string().trim().max(3000).default(''),
    techStack: z.array(z.string()).min(1, 'Please add at least one technology tag.'),
    githubUrl: requiredFlexibleHttpUrlSchema,
    demoUrl: optionalFlexibleHttpUrlSchema,
  })
  .refine((data) => data.category !== 'custom' || Boolean(data.customCategory), {
    message: 'Please enter a project category.',
    path: ['customCategory'],
  })

// ---------------------------------------------------------------------------
// 14. Club Creation / Editing Schema
// ---------------------------------------------------------------------------
export const clubSchema = z.object({
  name: z.string().trim().min(1, 'Club name, unique slug, and tag identifier are required.').max(150),
  slug: z.string().trim().min(1, 'Club name, unique slug, and tag identifier are required.').max(150),
  tag: z.string().trim().min(1, 'Club name, unique slug, and tag identifier are required.').max(80),
  description: z.string().trim().max(2000).optional().default(''),
  logoUrl: optionalFlexibleHttpUrlSchema,
  presidentId: z.string().optional().default(''),
  vicePresidentId: z.string().optional().default(''),
})

// ---------------------------------------------------------------------------
// 15. Password Change Schema
// ---------------------------------------------------------------------------
export const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(1, 'Please enter your current password.'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters long.')
      .max(128, 'New password cannot exceed 128 characters.'),
    confirmPassword: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'New password and confirmation do not match.',
    path: ['confirmPassword'],
  })

// ---------------------------------------------------------------------------
// 16. Loading Spotlight & Feed Config Schemas
// ---------------------------------------------------------------------------
export const LOADING_HIGHLIGHT_PRESET_CATEGORIES = [
  'Quote',
  'Tip',
  'Advice',
  'Tech Tip',
  'News',
] as const

export const LOADING_NEWS_TOPICS = ['tech', 'sports', 'world', 'science'] as const

export const loadingHighlightSchema = z
  .object({
    categoryMode: z.string().trim().min(1, 'Please select a category.'),
    customCategory: z.string().trim().optional().default(''),
    content: z
      .string()
      .trim()
      .min(4, 'Message must be at least 4 characters.')
      .max(140, 'Keep spotlight messages concise (max 140 characters).'),
    authorSource: z
      .string()
      .trim()
      .max(80, 'Attribution / source cannot exceed 80 characters.')
      .optional()
      .default(''),
    isActive: z.boolean().default(true),
  })
  .refine(
    (data) => data.categoryMode !== 'Custom' || data.customCategory.trim().length >= 1,
    {
      message: 'Please enter a custom category label.',
      path: ['customCategory'],
    }
  )
  .refine(
    (data) => data.categoryMode !== 'Custom' || data.customCategory.trim().length <= 32,
    {
      message: 'Custom category cannot exceed 32 characters.',
      path: ['customCategory'],
    }
  )

export const loadingFeedConfigSchema = z.object({
  enableWorldNews: z.boolean(),
  newsTopics: z.array(z.enum(LOADING_NEWS_TOPICS)).default([]),
})






