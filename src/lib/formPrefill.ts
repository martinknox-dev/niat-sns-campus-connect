import type { StudentProfile } from '@/types';

export type ProfileFieldKey =
  | 'full_name'
  | 'roll_no'
  | 'register_no'
  | 'section'
  | 'email'
  | 'personal_email'
  | 'phone'
  | 'dob'
  | 'gender'
  | 'department'
  | 'batch_year'
  | 'college_name'
  | 'github_url'
  | 'linkedin_url'
  | 'portfolio_url'
  | 'skills';

export interface ProfileFieldMeta {
  key: ProfileFieldKey;
  label: string;
  shortLabel: string;
  placeholder: string;
  inputType: 'text' | 'email' | 'tel' | 'date' | 'url' | 'select';
  options?: string[];
  category: 'identity' | 'contact' | 'academic' | 'links';
}

export const PROFILE_PREFILL_FIELDS: ProfileFieldMeta[] = [
  {
    key: 'full_name',
    label: 'Full Name',
    shortLabel: 'Name',
    placeholder: 'e.g. Arun Kumar S',
    inputType: 'text',
    category: 'identity',
  },
  {
    key: 'roll_no',
    label: 'College Roll Number',
    shortLabel: 'Roll No',
    placeholder: 'e.g. 23CS104',
    inputType: 'text',
    category: 'identity',
  },
  {
    key: 'register_no',
    label: 'University Register Number',
    shortLabel: 'Register No',
    placeholder: 'e.g. 713523104056',
    inputType: 'text',
    category: 'identity',
  },
  {
    key: 'section',
    label: 'Section',
    shortLabel: 'Section',
    placeholder: 'Section A',
    inputType: 'select',
    options: ['Section A', 'Section B'],
    category: 'academic',
  },
  {
    key: 'email',
    label: 'College Email',
    shortLabel: 'College Email',
    placeholder: 'e.g. 23cs104@snsct.edu.in',
    inputType: 'email',
    category: 'contact',
  },
  {
    key: 'personal_email',
    label: 'Personal Gmail',
    shortLabel: 'Personal Email',
    placeholder: 'e.g. arunkumar@gmail.com',
    inputType: 'email',
    category: 'contact',
  },
  {
    key: 'phone',
    label: 'WhatsApp / Mobile Number',
    shortLabel: 'Phone',
    placeholder: 'e.g. +91 98765 43210',
    inputType: 'tel',
    category: 'contact',
  },
  {
    key: 'dob',
    label: 'Date of Birth',
    shortLabel: 'DOB',
    placeholder: 'YYYY-MM-DD',
    inputType: 'date',
    category: 'identity',
  },
  {
    key: 'gender',
    label: 'Gender',
    shortLabel: 'Gender',
    placeholder: 'Select gender',
    inputType: 'select',
    options: ['Male', 'Female', 'Non-binary', 'Prefer not to say'],
    category: 'identity',
  },
  {
    key: 'department',
    label: 'Department',
    shortLabel: 'Department',
    placeholder: 'e.g. B.E. CSE - NIAT Cohort',
    inputType: 'text',
    category: 'academic',
  },
  {
    key: 'batch_year',
    label: 'Batch Year',
    shortLabel: 'Batch',
    placeholder: 'e.g. 2023-2027',
    inputType: 'text',
    category: 'academic',
  },
  {
    key: 'college_name',
    label: 'College Name',
    shortLabel: 'College',
    placeholder: 'SNS College of Technology',
    inputType: 'text',
    category: 'academic',
  },
  {
    key: 'github_url',
    label: 'GitHub URL',
    shortLabel: 'GitHub',
    placeholder: 'https://github.com/username',
    inputType: 'url',
    category: 'links',
  },
  {
    key: 'linkedin_url',
    label: 'LinkedIn URL',
    shortLabel: 'LinkedIn',
    placeholder: 'https://linkedin.com/in/username',
    inputType: 'url',
    category: 'links',
  },
  {
    key: 'portfolio_url',
    label: 'Portfolio URL',
    shortLabel: 'Portfolio',
    placeholder: 'https://portfolio.dev',
    inputType: 'url',
    category: 'links',
  },
  {
    key: 'skills',
    label: 'Technical Skills',
    shortLabel: 'Skills',
    placeholder: 'React, Next.js, Python',
    inputType: 'text',
    category: 'links',
  },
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

export function getProfileFieldValue(
  student: Partial<StudentProfile> | null | undefined,
  key: ProfileFieldKey
): string {
  if (!student) return '';
  switch (key) {
    case 'full_name':
      return student.fullName?.trim() || '';
    case 'roll_no':
      return student.rollNo?.trim() || '';
    case 'register_no':
      return student.registerNo?.trim() || '';
    case 'section':
      return formatSectionLabel(student.section);
    case 'email':
      return student.email?.trim() || '';
    case 'personal_email':
      return student.personalEmail?.trim() || '';
    case 'phone':
      return student.phone?.trim() || '';
    case 'dob':
      return student.dob?.trim() || '';
    case 'gender':
      return student.gender?.trim() || '';
    case 'department':
      return student.department?.trim() || '';
    case 'batch_year':
      return student.batchYear?.trim() || '';
    case 'college_name':
      return student.collegeName?.trim() || 'SNS College of Technology';
    case 'github_url':
      return student.githubUrl?.trim() || '';
    case 'linkedin_url':
      return student.linkedinUrl?.trim() || '';
    case 'portfolio_url':
      return student.portfolioUrl?.trim() || '';
    case 'skills':
      return Array.isArray(student.skills) ? student.skills.join(', ') : '';
    default:
      return '';
  }
}

/**
 * Bookmarklet script executed inside an open Google Form viewform tab.
 * Extracts window.FB_PUBLIC_LOAD_DATA_ & page metadata and copies JSON to clipboard.
 */
export function buildExtractFieldsBookmarkletHref(): string {
  const code = `(function(){try{var d=window.FB_PUBLIC_LOAD_DATA_;if(!d){alert('Open a live Google Form (/viewform) tab first — FB_PUBLIC_LOAD_DATA_ was not found on this page.');return;}var payload=JSON.stringify({__niatBookmarklet:1,url:location.href.split('?')[0],title:document.title,fbData:d});if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(payload).then(function(){alert('Extracted Google Form fields! Switch back to NIAT x SNSCT and paste into the Auto-Prefill box.');}).catch(function(){fallbackCopy(payload);});}else{fallbackCopy(payload);}function fallbackCopy(t){var a=document.createElement('textarea');a.value=t;document.body.appendChild(a);a.select();document.execCommand('copy');document.body.removeChild(a);alert('Extracted Google Form fields! Switch back to NIAT x SNSCT and paste into the Auto-Prefill box.');}}catch(e){alert('Could not extract form fields: '+e.message);}})();`;
  return `javascript:${encodeURIComponent(code)}`;
}

export interface ParsedGoogleFormField {
  entryId: string; // e.g. 'emailAddress' or 'entry.2092238618'
  label: string;
  fieldType: string;
  options: string[];
  mappedKey: ProfileFieldKey | null;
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

/**
 * Keyword matcher for question labels and spreadsheet column headers.
 */
export function matchLabelToProfileKey(rawLabel: string): ProfileFieldKey | null {
  const label = rawLabel.trim().toLowerCase();
  if (!label) return null;

  if (/personal\s*e?-?mail|\bgmail\b|alternate\s*e?-?mail|secondary\s*e?-?mail/.test(label)) {
    return 'personal_email';
  }
  if (/e?-?mail|mail\s*id|snsct\.edu/.test(label)) {
    return 'email';
  }
  if (/register\s*(no|num|number)|reg\.?\s*(no|num|number)|univ(ersity)?\s*(reg|no|number)|regd/.test(label)) {
    return 'register_no';
  }
  if (/roll\s*(no|num|number)|student\s*id|college\s*id|campus\s*id/.test(label)) {
    return 'roll_no';
  }
  if (/^dob$|\bdob\b|date\s*of\s*birth|birth\s*date/.test(label)) {
    return 'dob';
  }
  if (/\bgender\b|\bsex\b/.test(label)) {
    return 'gender';
  }
  if (/whatsapp|phone|mobile|contact\s*(no|num|number)|cell/.test(label)) {
    return 'phone';
  }
  if (/\bsection\b|\bsec\b/.test(label)) {
    return 'section';
  }
  if (/department|\bdept\b|branch|degree|programme|\bprogram\b|\bcourse\b/.test(label)) {
    return 'department';
  }
  if (/batch|graduation\s*year|pass\s*out|academic\s*year/.test(label)) {
    return 'batch_year';
  }
  if (/college|institution|university|institute/.test(label)) {
    return 'college_name';
  }
  if (/github|git\s*hub/.test(label)) {
    return 'github_url';
  }
  if (/linkedin|linked\s*in/.test(label)) {
    return 'linkedin_url';
  }
  if (/portfolio|personal\s*(website|site)|website\s*url/.test(label)) {
    return 'portfolio_url';
  }
  if (/\bskills?\b|tech\s*stack|technologies/.test(label)) {
    return 'skills';
  }
  if (
    /name/.test(label) &&
    !/club|team|college|company|father|mother|parent|mentor|coordinator|project|event|form/.test(label)
  ) {
    return 'full_name';
  }

  return null;
}

/**
 * Normalize a Google Form URL to its canonical `/viewform` form URL when possible.
 */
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
  const cleanBase = normalizeGoogleFormBaseUrl(baseUrl) || 'https://docs.google.com/forms/d/e/YOUR_FORM_ID/viewform';
  const params: string[] = ['usp=pp_url'];

  for (const field of fields) {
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

/**
 * Parse either pasted Bookmarklet JSON, raw `FB_PUBLIC_LOAD_DATA_` array,
 * or full Google Form HTML (`Ctrl+U` View Page Source).
 */
export function parseGoogleFormInput(
  rawInput: string,
  fallbackUrl = ''
): { ok: true; data: ParsedGoogleFormResult } | { ok: false; error: string } {
  const input = rawInput.trim();
  if (!input) {
    return { ok: false, error: 'Paste Google Form page source (Ctrl+U) or Bookmarklet JSON first.' };
  }

  let fbData: any = null;
  let detectedTitle = '';
  let detectedUrl = fallbackUrl.trim();
  let htmlSignalsEmail = false;

  // 1. Attempt Bookmarklet / Raw JSON parsing first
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
      // Continue to HTML / JS assignment extraction
    }
  }

  // 2. HTML or `FB_PUBLIC_LOAD_DATA_ = [...]` extraction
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

    // Extract form URL from HTML meta / canonical / form action
    if (!detectedUrl) {
      const formActionMatch = input.match(
        /https:\/\/docs\.google\.com\/forms\/d\/(?:e\/)?[a-zA-Z0-9_-]+\/(?:viewform|formResponse)/i
      );
      if (formActionMatch) {
        detectedUrl = normalizeGoogleFormBaseUrl(formActionMatch[0]);
      }
    }

    // Extract HTML <title>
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
      error:
        'Could not locate FB_PUBLIC_LOAD_DATA_ inside the pasted content. Make sure you copy the live Google Form (/viewform) source via Ctrl+U or use the Extract Form Fields bookmarklet.',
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
    htmlSignalsEmail ||
      (typeof emailCollectionFlag === 'number' && emailCollectionFlag > 0)
  );

  const fields: ParsedGoogleFormField[] = [];

  if (collectsEmail) {
    fields.push({
      entryId: 'emailAddress',
      label: 'Email Address (Google Form Header)',
      fieldType: 'Email Collection',
      options: [],
      mappedKey: 'email',
    });
  }

  const items = Array.isArray(formMeta[1]) ? formMeta[1] : [];
  for (const item of items) {
    if (!Array.isArray(item)) continue;
    const typeCode = typeof item[3] === 'number' ? item[3] : -1;
    // Type 8 = Section header, Type 11 = Image, Type 6 = Title/Description banner
    if (typeCode === 6 || typeCode === 8 || typeCode === 11) continue;

    const label = typeof item[1] === 'string' ? item[1].trim() : '';
    const entryBlocks = Array.isArray(item[4]) ? item[4] : [];
    if (!entryBlocks.length) continue;

    for (const block of entryBlocks) {
      if (!Array.isArray(block) || typeof block[0] !== 'number') continue;
      const entryId = `entry.${block[0]}`;
      const rawOptions = Array.isArray(block[1]) ? block[1] : [];
      const options = rawOptions
        .map((opt: any) => (Array.isArray(opt) && typeof opt[0] === 'string' ? opt[0].trim() : ''))
        .filter(Boolean);

      const finalLabel = label || `Field ${entryId}`;
      fields.push({
        entryId,
        label: finalLabel,
        fieldType: GOOGLE_FIELD_TYPES[typeCode] || 'Text Field',
        options,
        mappedKey: matchLabelToProfileKey(finalLabel),
      });
    }
  }

  if (fields.length === 0) {
    return {
      ok: false,
      error: 'Parsed Google Form metadata, but found zero fillable question entry IDs.',
    };
  }

  const finalBaseUrl = normalizeGoogleFormBaseUrl(detectedUrl) || 'https://docs.google.com/forms/d/e/YOUR_FORM_ID/viewform';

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

/**
 * Extracts all unique `{{profile_key}}` placeholders present inside a URL template.
 */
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
  return urlTemplate.replace(/\{\{([a-z0-9_]+)\}\}/gi, (_, rawKey: string) => {
    const key = rawKey.toLowerCase() as ProfileFieldKey;
    if (key in PROFILE_FIELD_MAP) {
      return encodeURIComponent(getProfileFieldValue(student, key));
    }
    return '';
  });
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
