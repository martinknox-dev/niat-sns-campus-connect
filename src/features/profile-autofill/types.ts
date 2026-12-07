export type AutofillFieldValueType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'email'
  | 'tel'
  | 'date'
  | 'url'
  | 'select'
  | 'radio';

export type AutofillCategoryIconKey =
  | 'user'
  | 'users'
  | 'map-pin'
  | 'shield'
  | 'landmark'
  | 'graduation-cap'
  | 'image'
  | 'sparkles';

export interface AutofillFieldOption {
  id: string;
  label: string;
}

export interface AutofillFieldDefinition {
  id: string;
  key: string;
  label: string;
  placeholder: string;
  valueType: AutofillFieldValueType;
  options: AutofillFieldOption[];
  readOnly?: boolean;
  colSpan?: 1 | 2 | 3;
}

export interface AutofillCategoryDefinition {
  id: string;
  title: string;
  icon: AutofillCategoryIconKey;
  fields: AutofillFieldDefinition[];
}

export const VALUE_TYPE_OPTIONS: ReadonlyArray<{
  value: AutofillFieldValueType;
  label: string;
  hasOptions: boolean;
  hasPlaceholder: boolean;
}> = [
  { value: 'text', label: 'Short Text', hasOptions: false, hasPlaceholder: true },
  { value: 'textarea', label: 'Long Text', hasOptions: false, hasPlaceholder: true },
  { value: 'number', label: 'Number', hasOptions: false, hasPlaceholder: true },
  { value: 'email', label: 'Email', hasOptions: false, hasPlaceholder: true },
  { value: 'tel', label: 'Phone / Mobile', hasOptions: false, hasPlaceholder: true },
  { value: 'date', label: 'Date', hasOptions: false, hasPlaceholder: false },
  { value: 'url', label: 'URL / Link', hasOptions: false, hasPlaceholder: true },
  { value: 'select', label: 'Dropdown', hasOptions: true, hasPlaceholder: true },
  { value: 'radio', label: 'MCQ (Radio Button)', hasOptions: true, hasPlaceholder: false },
];

export const CATEGORY_ICON_OPTIONS: ReadonlyArray<{
  value: AutofillCategoryIconKey;
  label: string;
}> = [
  { value: 'user', label: 'Student / User' },
  { value: 'users', label: 'Parents / Group' },
  { value: 'map-pin', label: 'Address / Location' },
  { value: 'shield', label: 'Community / ID' },
  { value: 'landmark', label: 'Scholarship / Bank' },
  { value: 'graduation-cap', label: 'Schooling / Academic' },
  { value: 'image', label: 'Documents / Media' },
  { value: 'sparkles', label: 'Custom / General' },
];
