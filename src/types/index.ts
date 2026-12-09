import type { Database } from './database.types';

type DbTables = Database['public']['Tables'];
type ProfileRow = DbTables['profiles']['Row'];
type NoticeRow = DbTables['notices']['Row'];
type ComplianceFormRow = DbTables['compliance_forms']['Row'];
type CampusEventRow = DbTables['campus_events']['Row'];
type EventRegistrationRow = DbTables['event_registrations']['Row'];
type CampusReportRow = DbTables['campus_reports']['Row'];

export type Section = string;
export type TargetAudience = string;
export type FormStatus = 'pending' | 'completed';
export type FormType = 'spreadsheet' | 'google-form' | 'others' | 'custom' | (string & {});
export type ParticipationType = 'Individual' | 'Team';
export type FormCategory =
  | 'Academic & LMS'
  | 'Placement & Training'
  | 'Hostel & Campus Life'
  | 'Sports & Recreation'
  | 'Administrative'
  | 'Club Events';
export type ReportTargetType =
  | 'notice'
  | 'form'
  | 'event'
  | 'team_post_message'
  | 'team_message'
  | 'team_finder_post'
  | 'opportunity'
  | 'vault'
  | 'showcase'
  | 'support_ticket'
  | 'suggestion_box'
  | (string & {});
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
  id: ProfileRow['id'];
  fullName: ProfileRow['full_name'];
  studentFirstName?: NonNullable<ProfileRow['student_first_name']>;
  studentLastName?: NonNullable<ProfileRow['student_last_name']>;
  motherFullName?: NonNullable<ProfileRow['mother_full_name']>;
  motherFirstName?: NonNullable<ProfileRow['mother_first_name']>;
  motherLastName?: NonNullable<ProfileRow['mother_last_name']>;
  motherName?: NonNullable<ProfileRow['mother_name']>;
  motherPhone?: NonNullable<ProfileRow['mother_phone']>;
  motherEmail?: NonNullable<ProfileRow['mother_email']>;
  fatherFullName?: NonNullable<ProfileRow['father_full_name']>;
  fatherFirstName?: NonNullable<ProfileRow['father_first_name']>;
  fatherLastName?: NonNullable<ProfileRow['father_last_name']>;
  fatherName?: NonNullable<ProfileRow['father_name']>;
  fatherPhone?: NonNullable<ProfileRow['father_phone']>;
  fatherEmail?: NonNullable<ProfileRow['father_email']>;
  rollNo: NonNullable<ProfileRow['roll_no']>;
  niatId?: NonNullable<ProfileRow['niat_id']>;
  section: NonNullable<ProfileRow['section']>;
  classId?: ProfileRow['class_id'];
  branch?: NonNullable<ProfileRow['branch']>;
  email: NonNullable<ProfileRow['email']>;
  personalEmail?: NonNullable<ProfileRow['personal_email']>;
  phone?: NonNullable<ProfileRow['phone']>;
  dob?: NonNullable<ProfileRow['dob']>;
  qualifyingExam?: NonNullable<ProfileRow['qualifying_exam']>;
  aadharNumber?: NonNullable<ProfileRow['aadhar_number']>;
  communicationAddress?: NonNullable<ProfileRow['communication_address']>;
  state?: NonNullable<ProfileRow['state']>;
  district?: NonNullable<ProfileRow['district']>;
  taluk?: NonNullable<ProfileRow['taluk']>;
  communicationPincode?: NonNullable<ProfileRow['communication_pincode']>;
  nativeDistrict?: NonNullable<ProfileRow['native_district']>;
  permanentAddress?: NonNullable<ProfileRow['permanent_address']>;
  civicStatus?: NonNullable<ProfileRow['civic_status']>;
  gender?: NonNullable<ProfileRow['gender']>;
  motherTongue?: NonNullable<ProfileRow['mother_tongue']>;
  nationality?: NonNullable<ProfileRow['nationality']>;
  nativity?: NonNullable<ProfileRow['nativity']>;
  religion?: NonNullable<ProfileRow['religion']>;
  communityName?: NonNullable<ProfileRow['community_name']>;
  casteName?: NonNullable<ProfileRow['caste_name']>;
  communityCertificateNo?: NonNullable<ProfileRow['community_certificate_no']>;
  profilePicDriveUrl?: NonNullable<ProfileRow['profile_pic_drive_url']>;
  signPicDriveUrl?: NonNullable<ProfileRow['sign_pic_drive_url']>;
  parentOccupation?: NonNullable<ProfileRow['parent_occupation']>;
  parentAnnualIncome?: NonNullable<ProfileRow['parent_annual_income']>;
  pmssScholarshipEligible?: NonNullable<ProfileRow['pmss_scholarship_eligible']>;
  planningEducationalLoan?: NonNullable<ProfileRow['planning_educational_loan']>;
  schoolCategory?: NonNullable<ProfileRow['school_category']>;
  schoolCivicStatus?: NonNullable<ProfileRow['school_civic_status']>;
  studied8To12InTn?: NonNullable<ProfileRow['studied_8_to_12_in_tn']>;
  studiedRte6To8Govt9To12?: NonNullable<ProfileRow['studied_rte_6_to_8_govt_9_to_12']>;
  grade7SchoolName?: NonNullable<ProfileRow['grade7_school_name']>;
  grade7YearOfPassing?: NonNullable<ProfileRow['grade7_year_of_passing']>;
  grade7State?: NonNullable<ProfileRow['grade7_state']>;
  grade7District?: NonNullable<ProfileRow['grade7_district']>;
  grade7Block?: NonNullable<ProfileRow['grade7_block']>;
  grade8SchoolName?: NonNullable<ProfileRow['grade8_school_name']>;
  grade8YearOfPassing?: NonNullable<ProfileRow['grade8_year_of_passing']>;
  grade8State?: NonNullable<ProfileRow['grade8_state']>;
  grade8District?: NonNullable<ProfileRow['grade8_district']>;
  grade8Block?: NonNullable<ProfileRow['grade8_block']>;
  grade9SchoolName?: NonNullable<ProfileRow['grade9_school_name']>;
  grade9YearOfPassing?: NonNullable<ProfileRow['grade9_year_of_passing']>;
  grade9District?: NonNullable<ProfileRow['grade9_district']>;
  grade9State?: NonNullable<ProfileRow['grade9_state']>;
  grade9Block?: NonNullable<ProfileRow['grade9_block']>;
  grade10SchoolName?: NonNullable<ProfileRow['grade10_school_name']>;
  grade10YearOfPassing?: NonNullable<ProfileRow['grade10_year_of_passing']>;
  grade10State?: NonNullable<ProfileRow['grade10_state']>;
  grade10District?: NonNullable<ProfileRow['grade10_district']>;
  grade10Block?: NonNullable<ProfileRow['grade10_block']>;
  grade11SchoolName?: NonNullable<ProfileRow['grade11_school_name']>;
  grade11YearOfPassing?: NonNullable<ProfileRow['grade11_year_of_passing']>;
  grade11State?: NonNullable<ProfileRow['grade11_state']>;
  grade11District?: NonNullable<ProfileRow['grade11_district']>;
  grade11Block?: NonNullable<ProfileRow['grade11_block']>;
  grade12SchoolName?: NonNullable<ProfileRow['grade12_school_name']>;
  grade12YearOfPassing?: NonNullable<ProfileRow['grade12_year_of_passing']>;
  grade12State?: NonNullable<ProfileRow['grade12_state']>;
  grade12District?: NonNullable<ProfileRow['grade12_district']>;
  grade12Block?: NonNullable<ProfileRow['grade12_block']>;
  githubHandle?: NonNullable<ProfileRow['github_url']>;
  avatarUrl?: NonNullable<ProfileRow['avatar_url']>;
  customAutofillValues?: Record<string, string>;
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
  id: NoticeRow['id'];
  title: NoticeRow['title'];
  issuerClub: string;
  issuerClubCode?: string;
  advisorName?: string;
  leaderTitle?: string;
  authorName?: string;
  authorRole?: string;
  authorAvatarUrl?: string;
  circularNo?: NonNullable<NoticeRow['circular_no']>;
  summary: NoticeRow['content'];
  protocols?: NoticeProtocols;
  targetSection: NoticeRow['target_section'];
  targetClassIds?: NoticeRow['target_class_ids'];
  isPinned?: NoticeRow['is_pinned'];
  createdAt: string;
  createdAtIso?: NoticeRow['created_at'];
  category?: 'announcements' | 'priority' | 'workshops' | 'hackathons' | 'inductions';
  department?: string;
  clubId?: NoticeRow['club_id'];
  status?: NoticeRow['status'];
  actionLinks?: NoticeActionLinks;
  questionsCount?: number;
  imagePosterUrl?: string;
  kitStatus?: NoticeKitStatus;
  tags?: string[];
  spotsOpen?: number;
  closesAt?: string;
}

export interface ComplianceForm {
  id: ComplianceFormRow['id'];
  title: ComplianceFormRow['title'];
  issuer: ComplianceFormRow['issuer_name'];
  deadline: string;
  deadlineIso?: ComplianceFormRow['deadline'];
  urgencyText?: string;
  description?: NonNullable<ComplianceFormRow['description']>;
  category?: FormCategory;
  formType: FormType;
  targetSection: ComplianceFormRow['target_section'];
  targetClassIds?: ComplianceFormRow['target_class_ids'];
  prefillBaseUrl: ComplianceFormRow['prefill_url'];
  customTsvPayload?: NonNullable<ComplianceFormRow['custom_tsv_payload']>;
  status: FormStatus;
  isPinned?: NonNullable<ComplianceFormRow['is_pinned']>;
  submittedAt?: string;
  submittedAtIso?: string;
  createdAt?: string;
  createdAtIso?: ComplianceFormRow['created_at'];
  createdBy?: ComplianceFormRow['created_by'];
  createdByName?: ComplianceFormRow['created_by_name'];
}

export interface SubmittedFormRecord {
  id: DbTables['user_form_submissions']['Row']['id'];
  formId: DbTables['user_form_submissions']['Row']['form_id'];
  title: ComplianceFormRow['title'];
  issuer: ComplianceFormRow['issuer_name'];
  category: FormCategory;
  formType: FormType;
  description?: NonNullable<ComplianceFormRow['description']>;
  deadline?: string;
  deadlineIso?: ComplianceFormRow['deadline'];
  prefillBaseUrl?: ComplianceFormRow['prefill_url'];
  customTsvPayload?: NonNullable<ComplianceFormRow['custom_tsv_payload']>;
  submittedAt: DbTables['user_form_submissions']['Row']['submitted_at'];
  submittedAtIso?: DbTables['user_form_submissions']['Row']['submitted_at'];
  status: 'Verified Submitted';
}

export interface EventRegistration {
  id: EventRegistrationRow['id'];
  eventId: EventRegistrationRow['event_id'];
  userId: EventRegistrationRow['user_id'];
  passCode: EventRegistrationRow['pass_code'];
  status: 'registered' | 'waitlist' | 'attended' | 'cancelled';
  registeredAt: EventRegistrationRow['registered_at'];
  attendedAt?: EventRegistrationRow['attended_at'];
  checkedInBy?: EventRegistrationRow['checked_in_by'];
  notes?: EventRegistrationRow['notes'];
  attendeeName?: string;
  attendeeNiatId?: ProfileRow['niat_id'];
  attendeeRollNo?: ProfileRow['roll_no'];
  attendeeSection?: string | null;
  attendeeAvatarUrl?: ProfileRow['avatar_url'];
}

export interface EventPass {
  id: CampusEventRow['id'];
  title: CampusEventRow['title'];
  club: CampusEventRow['club_name'];
  clubId?: CampusEventRow['club_id'];
  venue: CampusEventRow['venue'];
  time: NonNullable<CampusEventRow['time_display']>;
  startTime?: CampusEventRow['start_time'];
  endTime?: CampusEventRow['end_time'];
  hasEndTime?: NonNullable<CampusEventRow['has_end_time']>;
  slotsCapacity?: CampusEventRow['slots_capacity'];
  registeredCount?: NonNullable<CampusEventRow['registered_count']>;
  slotsInfo?: string;
  entryType?: NonNullable<CampusEventRow['entry_type']>;
  participationType?: ParticipationType | null;
  category?: NonNullable<CampusEventRow['category']>;
  tags?: NonNullable<CampusEventRow['tags']>;
  actionLabel?: string;
  description?: NonNullable<CampusEventRow['description']>;
  saved?: boolean;
  isWaitlist?: boolean;
  attendeeName?: string;
  attendeeRollNo?: string;
  attendeeSection?: string;
  passCode?: EventRegistrationRow['pass_code'];
  rawDateTime?: string;
  authorRole?: string;
  createdBy?: NonNullable<CampusEventRow['created_by']>;
  isRegistered?: boolean;
  userPassCode?: EventRegistrationRow['pass_code'];
  registrationStatus?: EventRegistration['status'];
  attendedAt?: EventRegistrationRow['attended_at'];
}

export interface CampusReport {
  id: CampusReportRow['id'];
  reporterId?: CampusReportRow['reporter_id'];
  reporterName: CampusReportRow['reporter_name'];
  reporterEmail?: CampusReportRow['reporter_email'];
  reporterRollNo?: CampusReportRow['reporter_roll_no'];
  reporterSection?: CampusReportRow['reporter_section'];
  targetType: ReportTargetType;
  targetId: CampusReportRow['target_id'];
  targetTitle: CampusReportRow['target_title'];
  targetIssuer?: CampusReportRow['target_issuer'];
  reason: CampusReportRow['reason'];
  description: CampusReportRow['description'];
  status: 'pending' | 'investigating' | 'resolved' | 'dismissed';
  priority?: 'low' | 'medium' | 'high' | 'suggestion';
  resolutionNotes?: CampusReportRow['resolution_notes'];
  resolvedBy?: CampusReportRow['resolved_by'];
  resolvedAt?: CampusReportRow['resolved_at'];
  createdAt: CampusReportRow['created_at'];
  updatedAt: CampusReportRow['updated_at'];
  sourceTable?: 'campus_reports' | 'support_submissions';
  clubNames?: DbTables['support_submissions']['Row']['club_names'];
  isAnonymous?: DbTables['support_submissions']['Row']['is_anonymous'];
}
