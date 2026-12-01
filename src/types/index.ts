export type Section = 'A' | 'B';
export type TargetAudience = 'ALL' | 'A' | 'B';
export type FormStatus = 'pending' | 'draft' | 'completed';
export type FormType = 'spreadsheet' | 'google-form' | 'others' | 'custom' | string;
export type DashboardView =
  | 'feed'
  | 'forms'
  | 'events'
  | 'opportunities'
  | 'clubs'
  | 'vault'
  | 'teams'
  | 'resources'
  | 'media'
  | 'reports'
  | 'classes'
  | 'reviews'
  | 'access-control'
  | 'dev-accounts'
  | 'dev-clubs'
  | 'dev-logs';

export interface StudentProfile {
  id: string;
  fullName: string;
  studentFirstName?: string;
  studentLastName?: string;
  motherFullName?: string;
  motherFirstName?: string;
  motherLastName?: string;
  motherName?: string;
  motherPhone?: string;
  motherEmail?: string;
  fatherFullName?: string;
  fatherFirstName?: string;
  fatherLastName?: string;
  fatherName?: string;
  fatherPhone?: string;
  fatherEmail?: string;
  rollNo: string;
  niatId?: string;
  section: Section;
  branch?: string;
  email: string;
  personalEmail?: string;
  phone?: string;
  dob?: string;
  qualifyingExam?: string;
  aadharNumber?: string;
  communicationAddress?: string;
  state?: string;
  district?: string;
  taluk?: string;
  communicationPincode?: string;
  nativeDistrict?: string;
  permanentAddress?: string;
  civicStatus?: string;
  gender?: string;
  motherTongue?: string;
  nationality?: string;
  nativity?: string;
  religion?: string;
  communityName?: string;
  casteName?: string;
  communityCertificateNo?: string;
  profilePicDriveUrl?: string;
  signPicDriveUrl?: string;
  parentOccupation?: string;
  parentAnnualIncome?: string;
  pmssScholarshipEligible?: string;
  planningEducationalLoan?: string;
  schoolCategory?: string;
  schoolCivicStatus?: string;
  studied8To12InTn?: string;
  studiedRte6To8Govt9To12?: string;
  grade7SchoolName?: string;
  grade7YearOfPassing?: string;
  grade7State?: string;
  grade7District?: string;
  grade7Block?: string;
  grade8SchoolName?: string;
  grade8YearOfPassing?: string;
  grade8State?: string;
  grade8District?: string;
  grade8Block?: string;
  grade9SchoolName?: string;
  grade9YearOfPassing?: string;
  grade9District?: string;
  grade9State?: string;
  grade9Block?: string;
  grade10SchoolName?: string;
  grade10YearOfPassing?: string;
  grade10State?: string;
  grade10District?: string;
  grade10Block?: string;
  grade11SchoolName?: string;
  grade11YearOfPassing?: string;
  grade11State?: string;
  grade11District?: string;
  grade11Block?: string;
  grade12SchoolName?: string;
  grade12YearOfPassing?: string;
  grade12State?: string;
  grade12District?: string;
  grade12Block?: string;
  githubHandle?: string;
  avatarUrl?: string;
  activeDevicesCount?: number;
}

export interface NoticeProtocols {
  venueCheckIn?: string;
  teamLimits?: string;
  hardwareRequisites?: string;
}

export interface NoticeActionLinks {
  registerUrl?: string;
  calendarUrl?: string;
  rulebookPdfUrl?: string;
  prerequisiteRepoUrl?: string;
}

export interface NoticeKitStatus {
  remaining: number;
  total: number;
  labVenue: string;
}

export interface Notice {
  id: string;
  title: string;
  issuerClub: string;
  issuerClubCode?: string;
  advisorName?: string;
  leaderTitle?: string;
  authorName?: string;
  authorRole?: string;
  authorAvatarUrl?: string;
  circularNo?: string;
  summary: string;
  protocols?: NoticeProtocols;
  targetSection: TargetAudience; // Internal filtering key
  isPinned?: boolean;
  createdAt: string;
  category?: 'announcements' | 'priority' | 'workshops' | 'hackathons' | 'inductions';
  department?: string;
  clubId?: string;
  status?: 'pending_general_review' | 'pending_faculty_review' | 'published' | 'archived';
  actionLinks?: NoticeActionLinks;
  questionsCount?: number;
  imagePosterUrl?: string;
  kitStatus?: NoticeKitStatus;
  tags?: string[];
  spotsOpen?: number;
  closesAt?: string;
}

export interface ComplianceForm {
  id: string;
  title: string;
  issuer: string;
  deadline: string;
  urgencyText?: string;
  description?: string;
  category?: 'Academic & LMS' | 'Club Events' | 'Administrative' | string;
  formType: FormType;
  targetSection: TargetAudience;
  prefillBaseUrl: string;
  customTsvPayload?: string;
  status: FormStatus;
  isPinned?: boolean;
  submittedAt?: string;
  createdAt?: string;
  createdBy?: string | null;
  createdByName?: string | null;
}

export interface SubmittedFormRecord {
  id: string;
  formId: string;
  title: string;
  issuer: string;
  category: 'Academic & LMS' | 'Club Events' | 'Administrative' | string;
  formType: FormType;
  description?: string;
  deadline?: string;
  prefillBaseUrl?: string;
  customTsvPayload?: string;
  submittedAt: string;
  status: 'Verified Submitted';
}

export interface EventRegistration {
  id: string;
  eventId: string;
  userId: string;
  passCode: string;
  status: 'registered' | 'waitlist' | 'attended' | 'cancelled';
  registeredAt: string;
  attendedAt?: string | null;
  checkedInBy?: string | null;
  notes?: string | null;
  attendeeName?: string;
  attendeeRollNo?: string | null;
  attendeeSection?: string | null;
  attendeeAvatarUrl?: string | null;
}

export interface EventPass {
  id: string;
  title: string;
  club: string;
  venue: string;
  time: string;
  startTime?: string;
  endTime?: string | null;
  hasEndTime?: boolean;
  slotsCapacity?: number | null;
  registeredCount?: number;
  slotsInfo?: string;
  entryType?: string;
  participationType?: 'Individual' | 'Team' | string | null;
  category?: string;
  tags?: string[];
  actionLabel?: string;
  description?: string;
  saved?: boolean;
  isWaitlist?: boolean;
  attendeeName?: string;
  attendeeRollNo?: string;
  attendeeSection?: string;
  passCode?: string;
  rawDateTime?: string;
  authorRole?: string;
  createdBy?: string;
  isRegistered?: boolean;
  userPassCode?: string;
  registrationStatus?: 'registered' | 'waitlist' | 'attended' | 'cancelled';
  attendedAt?: string | null;
}

export interface CampusReport {
  id: string;
  reporterId?: string | null;
  reporterName: string;
  reporterEmail?: string | null;
  reporterRollNo?: string | null;
  reporterSection?: string | null;
  targetType: 'notice' | 'form' | 'event' | string;
  targetId: string;
  targetTitle: string;
  targetIssuer?: string | null;
  reason: string;
  description: string;
  status: 'pending' | 'investigating' | 'resolved' | 'dismissed';
  priority?: 'low' | 'medium' | 'high' | 'suggestion';
  resolutionNotes?: string | null;
  resolvedBy?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  sourceTable?: 'campus_reports' | 'support_submissions';
  clubNames?: string[];
  isAnonymous?: boolean;
}
