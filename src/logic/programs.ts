/**
 * TGA Immigration CRM — program catalog logic.
 *
 * The 12 programs Anand specified (NZ AEWV, Ireland CSEP, Canada PR,
 * Australia PR, NZ/UK/USA/EU/Canada Student, Canada/Italy/UK Visit),
 * each with its own customised stage journey, checklist, authority steps
 * and risks — presented in the CRM's existing naming style
 * (destination + visa_category) and nested under the existing 7 case
 * process steps so the current Operations stepper UI stays unchanged:
 * every program stage maps to exactly one of the 7 process steps.
 *
 * Zero dependencies. Pure data + helpers; no UI, no I/O.
 */

// ---------------------------------------------------------------------------
// Existing CRM vocabulary (do not rename — UI and seed data depend on it)
// ---------------------------------------------------------------------------

export const CASE_PROCESS_STEPS = [
  'Getting Started',
  'Personal Documents',
  'Academic & Skill Assessment',
  'Financial Proofs',
  'Application Lodged',
  'Biometrics & Medical',
  'Visa Granted',
] as const;

export type CaseProcessStep = (typeof CASE_PROCESS_STEPS)[number];

export type ProgramCategory = 'job_search' | 'pr' | 'student' | 'visit';

export type OpsOwnerRole =
  | 'Operations Manager'
  | 'Documentation Officer'
  | 'Case Processing Officer';

export interface ProgramAutoTask {
  title: string;
  ownerRole: OpsOwnerRole;
  dueInDays: number;
}

export interface ProgramStage {
  key: string;
  label: string;
  description: string;
  slaDays: number;
  /** Existing 7-step stepper position this program stage nests under. */
  processStep: CaseProcessStep;
  exitCriteria: string[];
  autoTasks: ProgramAutoTask[];
}

export interface ProgramChecklistItem {
  key: string;
  label: string;
  category: string;
  mandatory: boolean;
  /** Document validity window in months, where the authority imposes one. */
  validityMonths?: number;
  attestation?: boolean;
  translation?: boolean;
}

export interface Program {
  code: string;
  name: string;
  /** CRM naming style: destination + visa_category. */
  destination: string;
  visaCategory: string;
  category: ProgramCategory;
  stages: ProgramStage[];
  checklist: ProgramChecklistItem[];
  authoritySteps: string[];
  risks: string[];
}

/** Shape compatible with existing CRM cases, plus program fields. */
export interface SeedClient {
  case_code: string;
  client_name: string;
  destination: string;
  visa_category: string;
  process_stage: CaseProcessStep;
  progress_percent: number;
  assigned_ops_role: OpsOwnerRole;
  sales_owner_role: string;
  retainer_value: number;
  status: string;
  program_code: string;
  program_stage: string;
  branch: string;
  priority: 'Normal' | 'High' | 'Urgent';
  next_action: string;
}

// ---------------------------------------------------------------------------
// Builders (keep the catalog readable; output is plain data)
// ---------------------------------------------------------------------------

const CASE_OFFICER: OpsOwnerRole = 'Case Processing Officer';
const DOC_OFFICER: OpsOwnerRole = 'Documentation Officer';
const OPS_MANAGER: OpsOwnerRole = 'Operations Manager';

function stage(
  key: string,
  label: string,
  processStep: CaseProcessStep,
  description: string,
  slaDays: number,
  exitCriteria: string[],
  autoTasks: Array<[string, OpsOwnerRole, number]>,
): ProgramStage {
  return {
    key,
    label,
    processStep,
    description,
    slaDays,
    exitCriteria,
    autoTasks: autoTasks.map(([title, ownerRole, dueInDays]) => ({
      title,
      ownerRole,
      dueInDays,
    })),
  };
}

function doc(
  key: string,
  label: string,
  category: string,
  mandatory = true,
  validityMonths?: number,
  flags: { attestation?: boolean; translation?: boolean } = {},
): ProgramChecklistItem {
  return { key, label, category, mandatory, validityMonths, ...flags };
}

// ---------------------------------------------------------------------------
// Shared journey spines (customised per program below)
// ---------------------------------------------------------------------------

function jobSearchStages(permitLabel: string, decisionLabel: string): ProgramStage[] {
  return [
    stage('intake_eligibility', 'Intake & Eligibility', 'Getting Started',
      'Profile, occupation and eligibility assessed against program rules.', 3,
      ['Eligibility confirmed', 'Occupation mapped', 'Agreement signed'],
      [['Eligibility assessment', CASE_OFFICER, 2], ['Occupation mapping call', CASE_OFFICER, 3]]),
    stage('document_collection', 'Document Collection', 'Personal Documents',
      'Collect and verify identity, education, experience and language documents.', 14,
      ['Mandatory documents verified', 'Gaps listed to client'],
      [['Send document request', DOC_OFFICER, 1], ['Verify received documents', DOC_OFFICER, 7]]),
    stage('initial_drafts', 'Initial Application Drafts', 'Academic & Skill Assessment',
      'Prepare CV, cover letter and email drafts (mandatory); optional immigration addendum and LinkedIn profile optimisation suggestions.', 7,
      ['CV draft ready', 'Cover letter ready', 'Email drafts ready'],
      [['Draft CV', CASE_OFFICER, 3], ['Draft cover letter', CASE_OFFICER, 4],
       ['Draft employer email', CASE_OFFICER, 4], ['LinkedIn optimisation suggestions', CASE_OFFICER, 6]]),
    stage('client_confirmation', 'Client Review & Confirmation', 'Academic & Skill Assessment',
      'Client reviews the drafts; revisions until written confirmation to proceed.', 5,
      ['Client written confirmation', 'Final CV approved'],
      [['Share drafts with client', CASE_OFFICER, 1], ['Collect feedback & revise', CASE_OFFICER, 3]]),
    stage('job_search_applications', 'Job Search & Customised Applications', 'Academic & Skill Assessment',
      'Search matching jobs; prepare a customised application draft per job, share with client, then apply. Loop continues until the client gets a job.', 45,
      ['Applications submitted weekly', 'Job tracker updated'],
      [['Search matching jobs', CASE_OFFICER, 2], ['Tailor CV per job', CASE_OFFICER, 3],
       ['Share customised draft with client', CASE_OFFICER, 3], ['Submit application', CASE_OFFICER, 4]]),
    stage('employer_responses', 'Employer Responses & Shortlisting', 'Academic & Skill Assessment',
      'Track employer replies, screening calls and shortlists.', 21,
      ['Employer responses logged', 'Next step scheduled'],
      [['Follow up employers', CASE_OFFICER, 5], ['Log employer responses', CASE_OFFICER, 2]]),
    stage('interview_mock', 'Interview Prep & Mock Interviews', 'Academic & Skill Assessment',
      'Interview call received: mock interview sessions, role research and coaching.', 10,
      ['Mock interview completed', 'Feedback shared with client'],
      [['Schedule mock interview', CASE_OFFICER, 2], ['Share interview brief', CASE_OFFICER, 3]]),
    stage('offer_contract', 'Job Offer & Contract Review', 'Financial Proofs',
      'Review offer, salary, hours, contract terms and employer accreditation/eligibility.', 7,
      ['Signed contract received', 'Salary & terms verified'],
      [['Review contract', CASE_OFFICER, 3], ['Verify employer details', OPS_MANAGER, 4]]),
    stage('work_permit_lodgement', permitLabel, 'Application Lodged',
      'Work permit / employer approval and visa lodgement with the authority.', 30,
      ['Application lodged', 'Reference number recorded'],
      [['Prepare lodgement pack', CASE_OFFICER, 7], ['Lodge application', CASE_OFFICER, 10]]),
    stage('biometrics_medical', 'Biometrics & Medical', 'Biometrics & Medical',
      'Biometrics, medicals and authority requests completed.', 21,
      ['Biometrics done', 'Medical uploaded'],
      [['Book biometrics', DOC_OFFICER, 5], ['Book medical', DOC_OFFICER, 5]]),
    stage('decision_travel', 'Decision & Travel', 'Visa Granted',
      decisionLabel, 30,
      ['Decision recorded', 'Travel briefing done'],
      [['Record decision', CASE_OFFICER, 2], ['Pre-travel briefing', CASE_OFFICER, 5]]),
  ];
}

const JOB_CHECKLIST: ProgramChecklistItem[] = [
  doc('passport', 'Passport bio page', 'Identity', true, 6),
  doc('cv', 'Detailed CV / resume', 'Employment'),
  doc('cover_letter', 'Cover letter (master draft)', 'Application'),
  doc('email_drafts', 'Employer email drafts', 'Application'),
  doc('experience', 'Experience & reference letters', 'Employment'),
  doc('education', 'Education certificates + transcripts', 'Education', true, undefined, { attestation: true }),
  doc('english', 'English test (IELTS/PTE)', 'Language', false, 24),
  doc('police', 'Police clearance', 'Legal', false, 6),
  doc('medical', 'Medical examination', 'Medical', false, 12),
  doc('photo', 'Passport photo', 'Identity'),
  doc('addendum', 'Immigration addendum (optional)', 'Application', false),
  doc('linkedin', 'LinkedIn profile optimisation (optional)', 'Application', false),
  doc('contract', 'Signed job offer / contract', 'Employment'),
];

function studentStages(offerNote: string, visaNote: string): ProgramStage[] {
  return [
    stage('counselling_shortlist', 'Counselling & Course Shortlist', 'Getting Started',
      'Profile, budget, intakes and course/university shortlist agreed.', 7,
      ['Shortlist approved by client', 'Intake confirmed'],
      [['Counselling session', CASE_OFFICER, 3], ['Build course shortlist', CASE_OFFICER, 5]]),
    stage('document_collection', 'Document Collection', 'Personal Documents',
      'Academics, English, passport, finances and experience collected.', 14,
      ['Mandatory documents verified'],
      [['Send document request', DOC_OFFICER, 1], ['Verify academics', DOC_OFFICER, 7]]),
    stage('sop_lor_drafts', 'SOP / LOR & Application Drafts', 'Academic & Skill Assessment',
      'Statement of purpose, recommendation letters and application drafts.', 10,
      ['SOP approved', 'LORs received'],
      [['Draft SOP', CASE_OFFICER, 5], ['Chase LORs', CASE_OFFICER, 7]]),
    stage('university_applications', 'University Applications', 'Academic & Skill Assessment',
      'Submit applications (admissions) and track university responses.', 21,
      ['Applications submitted', 'Application refs recorded'],
      [['Submit applications', CASE_OFFICER, 7], ['Track responses', CASE_OFFICER, 14]]),
    stage('offer_letters', 'Offer Letters', 'Academic & Skill Assessment',
      offerNote, 30,
      ['Offer received', 'Offer conditions listed'],
      [['Review offers', CASE_OFFICER, 5], ['Compare conditions', CASE_OFFICER, 7]]),
    stage('acceptance_deposit', 'Acceptance & Tuition Deposit', 'Financial Proofs',
      'Accept offer, pay tuition deposit, secure confirmation document.', 14,
      ['Deposit paid', 'Confirmation received'],
      [['Accept offer', CASE_OFFICER, 3], ['Pay tuition deposit', CASE_OFFICER, 7]]),
    stage('financial_proofs', 'Financial Proofs', 'Financial Proofs',
      'Funds, sponsorship and financial documents prepared to visa standard.', 14,
      ['Funds verified', 'Sponsor docs complete'],
      [['Verify funds', DOC_OFFICER, 5], ['Prepare sponsor pack', DOC_OFFICER, 7]]),
    stage('visa_lodgement', 'Visa Lodgement', 'Application Lodged',
      visaNote, 14,
      ['Visa lodged', 'Reference recorded'],
      [['Prepare visa pack', CASE_OFFICER, 5], ['Lodge visa', CASE_OFFICER, 7]]),
    stage('biometrics_medical_interview', 'Biometrics / Medical / Interview', 'Biometrics & Medical',
      'Biometrics, medical, TB test or visa interview as applicable.', 21,
      ['Appointments completed'],
      [['Book biometrics', DOC_OFFICER, 5], ['Interview preparation', CASE_OFFICER, 7]]),
    stage('decision_predeparture', 'Decision & Pre-departure', 'Visa Granted',
      'Decision, travel, accommodation and enrolment briefing.', 21,
      ['Decision recorded', 'Pre-departure briefing done'],
      [['Record decision', CASE_OFFICER, 2], ['Pre-departure briefing', CASE_OFFICER, 7]]),
  ];
}

function visitStages(lodgeLabel: string): ProgramStage[] {
  return [
    stage('eligibility_ties', 'Eligibility & Ties Assessment', 'Getting Started',
      'Travel purpose, home ties, history and refusal risk assessed.', 4,
      ['Ties assessed', 'Risk noted'],
      [['Ties assessment call', CASE_OFFICER, 2]]),
    stage('document_collection', 'Document Collection', 'Personal Documents',
      'Passport, employment, bank, family and travel documents collected.', 10,
      ['Mandatory documents verified'],
      [['Send document request', DOC_OFFICER, 1], ['Verify documents', DOC_OFFICER, 5]]),
    stage('itinerary_funds_insurance', 'Itinerary, Funds & Insurance', 'Financial Proofs',
      'Travel itinerary, accommodation, funds and insurance prepared.', 7,
      ['Itinerary ready', 'Insurance issued'],
      [['Draft itinerary', CASE_OFFICER, 3], ['Arrange insurance', DOC_OFFICER, 4]]),
    stage('application_draft_review', 'Application Draft & Client Review', 'Financial Proofs',
      'Application form drafted and reviewed with client before submission.', 5,
      ['Client approved draft'],
      [['Draft application', CASE_OFFICER, 2], ['Client review call', CASE_OFFICER, 3]]),
    stage('lodgement_vfs', lodgeLabel, 'Application Lodged',
      'Submit application and attend VFS/biometrics appointment.', 14,
      ['Application lodged', 'Biometrics done'],
      [['Lodge application', CASE_OFFICER, 5], ['Book VFS appointment', DOC_OFFICER, 5]]),
    stage('decision', 'Decision', 'Biometrics & Medical',
      'Authority decision tracked and recorded.', 30,
      ['Decision recorded'],
      [['Track decision', CASE_OFFICER, 7]]),
    stage('travel_briefing', 'Travel Briefing', 'Visa Granted',
      'Visa validity, entry conditions and travel briefing.', 7,
      ['Briefing completed'],
      [['Travel briefing call', CASE_OFFICER, 3]]),
  ];
}

const PR_CHECKLIST_COMMON: ProgramChecklistItem[] = [
  doc('passport', 'Passport bio page', 'Identity', true, 6),
  doc('education', 'Education certificates', 'Education', true, undefined, { attestation: true }),
  doc('experience', 'Employment reference letters', 'Employment'),
  doc('english', 'Language test result', 'Language', true, 24),
  doc('police', 'Police certificates', 'Legal', true, 12),
  doc('medical', 'Upfront medical', 'Medical', false, 12),
  doc('photo', 'Digital photo', 'Identity'),
  doc('funds', 'Proof of funds (6 months)', 'Financial', true, 6),
  doc('marriage', 'Marriage certificate', 'Family', false, undefined, { translation: true }),
  doc('birth', 'Birth certificates (family)', 'Family', false, undefined, { translation: true }),
];

// ---------------------------------------------------------------------------
// The 12 programs
// ---------------------------------------------------------------------------

export const PROGRAMS: Program[] = [
  {
    code: 'NZ-AEWV',
    name: 'New Zealand AEWV',
    destination: 'New Zealand',
    visaCategory: 'AEWV Work Visa',
    category: 'job_search',
    stages: jobSearchStages(
      'AEWV Job Check & Work Visa Lodgement',
      'Decision, visa conditions and travel to New Zealand.',
    ),
    checklist: JOB_CHECKLIST,
    authoritySteps: [
      'Employer accreditation (INZ)',
      'AEWV job check approval',
      'Work visa application lodgement',
      'Biometrics & medical (panel physician)',
      'Visa decision & conditions',
    ],
    risks: ['Employer accreditation', 'Job check expiry', 'Wage threshold'],
  },
  {
    code: 'IE-CSEP',
    name: 'Ireland CSEP',
    destination: 'Ireland',
    visaCategory: 'Critical Skills Employment Permit (CSEP)',
    category: 'job_search',
    stages: jobSearchStages(
      'CSEP Permit & Visa Lodgement',
      'Decision, travel and GNIB/IRP registration in Ireland.',
    ),
    checklist: [
      ...JOB_CHECKLIST,
      doc('occupation', 'Critical Skills occupation evidence', 'Employment'),
    ],
    authoritySteps: [
      'Critical Skills occupation list check',
      'Employment permit application (DETE)',
      'Entry visa (if visa-required nationality)',
      'GNIB/IRP registration on arrival',
    ],
    risks: ['Occupation not on Critical Skills list', 'Salary threshold', 'Employer 50:50 rule'],
  },
  {
    code: 'CA-PR',
    name: 'Canada PR',
    destination: 'Canada',
    visaCategory: 'PR (Express Entry)',
    category: 'pr',
    stages: [
      stage('eligibility_eca_language', 'Eligibility, ECA & Language', 'Academic & Skill Assessment',
        'CRS estimate, ECA and language test completed.', 30,
        ['ECA received', 'Language score recorded'],
        [['Order ECA', DOC_OFFICER, 5], ['Book language test', CASE_OFFICER, 7]]),
      stage('express_entry_profile', 'Express Entry Profile', 'Academic & Skill Assessment',
        'Profile created in pool with correct NOC and points.', 7,
        ['Profile submitted', 'CRS verified'],
        [['Create EE profile', CASE_OFFICER, 3]]),
      stage('ita_pnp', 'ITA / PNP Nomination', 'Academic & Skill Assessment',
        'Invitation or provincial nomination received and accepted.', 60,
        ['ITA/nomination received', 'Deadline recorded'],
        [['Monitor draws', CASE_OFFICER, 14], ['Accept nomination', CASE_OFFICER, 7]]),
      stage('document_collection', 'Document Collection', 'Personal Documents',
        'Post-ITA documents collected to IRCC standard.', 30,
        ['Mandatory documents verified'],
        [['Collect PCCs', DOC_OFFICER, 10], ['Verify funds', DOC_OFFICER, 10]]),
      stage('eapr_lodgement', 'e-APR Lodgement', 'Application Lodged',
        'Electronic application for permanent residence submitted.', 14,
        ['e-APR lodged', 'AOR received'],
        [['Lodge e-APR', CASE_OFFICER, 7]]),
      stage('biometrics_medical', 'Biometrics & Medical', 'Biometrics & Medical',
        'Biometrics and upfront medical completed.', 30,
        ['Biometrics done', 'Medical passed'],
        [['Book biometrics', DOC_OFFICER, 7]]),
      stage('adr_background', 'ADR / Background Check', 'Biometrics & Medical',
        'Additional document requests and background checks.', 90,
        ['ADR responded', 'Eligibility passed'],
        [['Respond to ADR', CASE_OFFICER, 10]]),
      stage('decision_copr', 'Decision & COPR', 'Visa Granted',
        'Decision, COPR and landing preparation.', 45,
        ['COPR received', 'Landing briefing done'],
        [['Record decision', CASE_OFFICER, 3]]),
    ],
    checklist: [
      doc('eca', 'ECA report', 'Education', true, 60),
      ...PR_CHECKLIST_COMMON,
    ],
    authoritySteps: [
      'ECA (WES) & language test',
      'Express Entry profile & CRS',
      'ITA / PNP nomination',
      'e-APR lodgement & AOR',
      'Biometrics & medical',
      'COPR & landing',
    ],
    risks: ['CRS cut-off movement', 'PCC delays', 'Proof of funds'],
  },
  {
    code: 'AU-PR',
    name: 'Australia PR',
    destination: 'Australia',
    visaCategory: 'PR (189/190)',
    category: 'pr',
    stages: [
      stage('eligibility_points', 'Eligibility & Points', 'Getting Started',
        'Points test, occupation list and pathway confirmed.', 14,
        ['Points verified', 'Occupation confirmed'],
        [['Points calculation', CASE_OFFICER, 5]]),
      stage('skills_assessment', 'Skills Assessment', 'Academic & Skill Assessment',
        'Assessing authority outcome obtained.', 60,
        ['Positive assessment received'],
        [['Lodge skills assessment', CASE_OFFICER, 14]]),
      stage('eoi_skillselect', 'EOI SkillSelect', 'Academic & Skill Assessment',
        'Expression of interest lodged and maintained.', 30,
        ['EOI submitted', 'Points claimed verified'],
        [['Lodge EOI', CASE_OFFICER, 7]]),
      stage('invitation', 'Invitation', 'Academic & Skill Assessment',
        'Invitation to apply received; deadline tracked.', 60,
        ['Invitation received', 'Deadline recorded'],
        [['Monitor invitation rounds', CASE_OFFICER, 14]]),
      stage('document_collection', 'Document Collection', 'Personal Documents',
        'Evidence for every points claim collected.', 30,
        ['Mandatory documents verified'],
        [['Collect points evidence', DOC_OFFICER, 10]]),
      stage('visa_lodgement', 'Visa Lodgement (189/190)', 'Application Lodged',
        'Visa application lodged in ImmiAccount.', 14,
        ['Visa lodged', 'TRN recorded'],
        [['Lodge visa', CASE_OFFICER, 7]]),
      stage('health_character', 'Health & Character', 'Biometrics & Medical',
        'Medicals, PCCs and character requirements.', 45,
        ['Health cleared', 'PCCs uploaded'],
        [['Book medical', DOC_OFFICER, 10]]),
      stage('adr_s56', 'ADR / S56 Request', 'Biometrics & Medical',
        'Respond to department requests within deadline.', 60,
        ['S56 responded'],
        [['Draft S56 response', CASE_OFFICER, 10]]),
      stage('decision_grant', 'Decision & Grant', 'Visa Granted',
        'Grant, VEVO and first-entry briefing.', 45,
        ['Grant received', 'Briefing done'],
        [['Record grant', CASE_OFFICER, 3]]),
    ],
    checklist: [
      doc('skills_assessment', 'Skills assessment outcome', 'Education', true, 36),
      ...PR_CHECKLIST_COMMON,
      doc('form80', 'Form 80', 'Application'),
    ],
    authoritySteps: [
      'Skills assessment (assessing authority)',
      'EOI in SkillSelect',
      'Invitation to apply',
      'ImmiAccount lodgement & TRN',
      'Health & character checks',
      'Grant & VEVO',
    ],
    risks: ['Points cut-off', 'Skills assessment delay', 'State nomination closure'],
  },
  {
    code: 'NZ-STU',
    name: 'NZ Student',
    destination: 'New Zealand',
    visaCategory: 'Student Visa',
    category: 'student',
    stages: studentStages(
      'Offer of Place received; conditions and fees confirmed.',
      'Student visa lodged with FTS/funds evidence.',
    ),
    checklist: [
      doc('passport', 'Passport', 'Identity', true, 6),
      doc('academics', 'Academic transcripts', 'Education'),
      doc('english', 'IELTS/PTE', 'Language', true, 24),
      doc('sop', 'Statement of purpose', 'Application'),
      doc('offer_of_place', 'Offer of Place', 'Application'),
      doc('funds_fts', 'Funds / FTS evidence', 'Financial'),
      doc('medical', 'Medical & X-ray', 'Medical', false, 12),
      doc('police', 'Police certificate', 'Legal', false, 6),
    ],
    authoritySteps: ['Offer of Place', 'FTS / funds transfer', 'Student visa lodgement', 'Decision & enrolment'],
    risks: ['Funds evidence', 'Offer conditions'],
  },
  {
    code: 'UK-STU',
    name: 'UK Student',
    destination: 'United Kingdom',
    visaCategory: 'Student Visa',
    category: 'student',
    stages: studentStages(
      'Offers reviewed; firm/insurance choices and CAS conditions tracked.',
      'Student visa lodged; IHS paid; TB certificate where required.',
    ),
    checklist: [
      doc('passport', 'Passport', 'Identity', true, 6),
      doc('academics', 'Academic transcripts', 'Education'),
      doc('english', 'IELTS UKVI', 'Language', true, 24),
      doc('sop', 'Personal statement', 'Application'),
      doc('cas', 'CAS letter', 'Application'),
      doc('funds', '28-day funds evidence', 'Financial', true, 1),
      doc('tb', 'TB certificate', 'Medical', false, 6),
      doc('atas', 'ATAS certificate', 'Application', false),
    ],
    authoritySteps: ['CAS issuance', 'IHS payment', 'Student visa lodgement', 'BRP/eVisa & enrolment'],
    risks: ['28-day funds rule', 'CAS deadline', 'Credibility interview'],
  },
  {
    code: 'US-STU',
    name: 'USA Student',
    destination: 'United States',
    visaCategory: 'Student Visa (F-1)',
    category: 'student',
    stages: studentStages(
      'Admission offers and I-20 issuance tracked.',
      'DS-160, SEVIS fee and F-1 visa interview preparation.',
    ),
    checklist: [
      doc('passport', 'Passport', 'Identity', true, 6),
      doc('academics', 'Transcripts + credential evaluation', 'Education'),
      doc('english', 'TOEFL/IELTS/Duolingo', 'Language', true, 24),
      doc('sop', 'SOP / essays', 'Application'),
      doc('lor', 'Letters of recommendation', 'Application'),
      doc('i20', 'Form I-20', 'Application'),
      doc('funds', 'Financial affidavit + bank proof', 'Financial'),
      doc('ds160', 'DS-160 confirmation', 'Application'),
    ],
    authoritySteps: ['Admission & I-20', 'SEVIS fee payment', 'DS-160', 'F-1 visa interview', 'Entry & enrolment'],
    risks: ['F-1 interview refusal', 'Funding proof', 'SEVIS timeline'],
  },
  {
    code: 'EU-STU',
    name: 'EU Student',
    destination: 'Europe',
    visaCategory: 'Student Visa',
    category: 'student',
    stages: studentStages(
      'Admission letter received; enrolment conditions tracked.',
      'National student visa lodged; blocked account/APS where relevant.',
    ),
    checklist: [
      doc('passport', 'Passport', 'Identity', true, 6),
      doc('academics', 'Transcripts + APS where required', 'Education', true, undefined, { attestation: true, translation: true }),
      doc('english', 'Language certificate', 'Language', false, 24),
      doc('sop', 'Motivation letter', 'Application'),
      doc('admission', 'Admission letter', 'Application'),
      doc('funds', 'Blocked account / funds proof', 'Financial'),
      doc('insurance', 'Health insurance', 'Medical'),
      doc('accommodation', 'Accommodation proof', 'Travel', false),
    ],
    authoritySteps: ['Admission letter', 'APS / blocked account', 'National visa lodgement', 'Residence permit on arrival'],
    risks: ['APS delays', 'Blocked account', 'Embassy appointments'],
  },
  {
    code: 'CA-STU',
    name: 'Canada Student',
    destination: 'Canada',
    visaCategory: 'Student Visa',
    category: 'student',
    stages: studentStages(
      'LOA received; PAL and tuition deposit tracked.',
      'Study permit lodged (SDS/non-SDS) with GIC evidence.',
    ),
    checklist: [
      doc('passport', 'Passport', 'Identity', true, 6),
      doc('academics', 'Academic transcripts', 'Education'),
      doc('english', 'IELTS/PTE', 'Language', true, 24),
      doc('sop', 'Statement of purpose', 'Application'),
      doc('loa', 'Letter of Acceptance (LOA)', 'Application'),
      doc('pal', 'Provincial Attestation Letter (PAL)', 'Application'),
      doc('gic', 'GIC certificate', 'Financial'),
      doc('funds', 'Tuition + living funds proof', 'Financial'),
      doc('medical', 'Upfront medical', 'Medical', false, 12),
    ],
    authoritySteps: ['LOA & PAL', 'GIC purchase', 'Study permit lodgement', 'Biometrics & medical', 'Decision & travel'],
    risks: ['PAL availability', 'SDS eligibility', 'Funds source'],
  },
  {
    code: 'CA-VIS',
    name: 'Canada Visit',
    destination: 'Canada',
    visaCategory: 'Visit Visa (TRV)',
    category: 'visit',
    stages: visitStages('TRV Lodgement / VFS Biometrics'),
    checklist: [
      doc('passport', 'Passport + travel history', 'Identity', true, 6),
      doc('employment', 'Employment letter + leave approval', 'Employment'),
      doc('bank', 'Bank statements (6 months)', 'Financial', true, 6),
      doc('ties', 'Home ties evidence', 'Legal'),
      doc('itinerary', 'Itinerary + accommodation', 'Travel'),
      doc('invitation', 'Invitation letter', 'Travel', false),
      doc('insurance', 'Travel insurance', 'Travel', false),
    ],
    authoritySteps: ['TRV application lodgement', 'VFS biometrics', 'Decision & passport return'],
    risks: ['Weak ties', 'Funds source', 'Prior refusal'],
  },
  {
    code: 'IT-VIS',
    name: 'Italy Visit',
    destination: 'Italy',
    visaCategory: 'Visit Visa (Schengen)',
    category: 'visit',
    stages: visitStages('Schengen Lodgement / VFS Appointment'),
    checklist: [
      doc('passport', 'Passport (2 blank pages)', 'Identity', true, 6),
      doc('employment', 'Employment / business proof', 'Employment'),
      doc('bank', 'Bank statements (6 months)', 'Financial', true, 6),
      doc('itinerary', 'Flight + hotel itinerary', 'Travel'),
      doc('insurance', 'Schengen insurance (€30k)', 'Travel'),
      doc('ties', 'Home ties evidence', 'Legal'),
      doc('cover', 'Cover letter', 'Application'),
    ],
    authoritySteps: ['VFS appointment', 'Schengen application lodgement', 'Decision & passport return'],
    risks: ['Insurance coverage', 'Itinerary credibility', 'VFS slots'],
  },
  {
    code: 'UK-VIS',
    name: 'UK Visit',
    destination: 'United Kingdom',
    visaCategory: 'Visit Visa',
    category: 'visit',
    stages: visitStages('UK Visitor Lodgement / VFS Biometrics'),
    checklist: [
      doc('passport', 'Passport + travel history', 'Identity', true, 6),
      doc('employment', 'Employment letter + payslips', 'Employment'),
      doc('bank', 'Bank statements (6 months)', 'Financial', true, 6),
      doc('ties', 'Home ties evidence', 'Legal'),
      doc('itinerary', 'Itinerary + accommodation', 'Travel'),
      doc('sponsor', 'Sponsor documents', 'Financial', false),
      doc('cover', 'Cover letter', 'Application'),
    ],
    authoritySteps: ['Visitor application lodgement', 'VFS biometrics', 'Decision & passport return'],
    risks: ['Funds origin', 'Ties', 'Sponsor credibility'],
  },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const BY_CODE = new Map(PROGRAMS.map((p) => [p.code, p]));

export function getProgram(code: string): Program | undefined {
  return BY_CODE.get(code?.trim().toUpperCase());
}

function norm(value: unknown): string {
  return String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

interface CaseLike {
  destination?: string;
  visa_category?: string;
  visaCategory?: string;
  program_code?: string;
  programCode?: string;
}

/**
 * Match an existing CRM case (destination + visa_category) to a program.
 * Explicit program_code wins; then destination+category keywords; then
 * destination-only fallback where unambiguous. Returns undefined when
 * nothing matches (caller decides the fallback UI).
 */
export function programForCase(caseLike: CaseLike): Program | undefined {
  const explicit = getProgram(caseLike.program_code ?? caseLike.programCode ?? '');
  if (explicit) return explicit;

  const dest = norm(caseLike.destination);
  const cat = norm(caseLike.visa_category ?? caseLike.visaCategory);
  const has = (...words: string[]) => words.some((w) => cat.includes(w));
  const destIs = (...words: string[]) => words.some((w) => dest.includes(w));

  if (destIs('new zealand', 'nz')) {
    if (has('aewv', 'accredited employer', 'work')) return getProgram('NZ-AEWV');
    if (has('student', 'study')) return getProgram('NZ-STU');
    return getProgram('NZ-AEWV');
  }
  if (destIs('ireland')) return getProgram('IE-CSEP');
  if (destIs('canada')) {
    if (has('student', 'study')) return getProgram('CA-STU');
    if (has('visit', 'trv', 'visitor', 'tourist')) return getProgram('CA-VIS');
    return getProgram('CA-PR');
  }
  if (destIs('australia')) return getProgram('AU-PR');
  if (destIs('united kingdom', 'uk', 'britain', 'england')) {
    if (has('student', 'study')) return getProgram('UK-STU');
    return getProgram('UK-VIS');
  }
  if (destIs('united states', 'usa', 'america')) return getProgram('US-STU');
  if (destIs('italy')) return getProgram('IT-VIS');
  if (destIs('europe', 'germany', 'eu', 'france', 'netherlands', 'spain')) {
    if (has('visit', 'schengen', 'tourist')) return getProgram('IT-VIS');
    return getProgram('EU-STU');
  }
  // Category-only fallback when destination is missing/unknown.
  if (has('aewv')) return getProgram('NZ-AEWV');
  if (has('csep', 'critical skills')) return getProgram('IE-CSEP');
  if (has('express entry')) return getProgram('CA-PR');
  if (has('schengen')) return getProgram('IT-VIS');
  return undefined;
}

/** Process step (existing stepper) for a program stage key. */
export function processStepForStage(
  program: Program,
  stageKey: string,
): CaseProcessStep | undefined {
  return program.stages.find((s) => s.key === stageKey)?.processStep;
}

export interface StageCoverageEntry {
  programCode: string;
  programName: string;
  totalClients: number;
  totalStages: number;
  coveredStages: number;
  coveragePercent: number;
  stages: Array<{ key: string; label: string; count: number }>;
}

export interface StageCoverage {
  programs: StageCoverageEntry[];
  totalClients: number;
  fullyCovered: boolean;
}

type CoverageClient = {
  program_code?: string;
  program?: string;
  program_stage?: string;
  stageKey?: string;
  stageIdx?: number;
  destination?: string;
  visa_category?: string;
};

/** Per-program, per-stage client counts — the management coverage proof. */
export function stageCoverage(clients: CoverageClient[]): StageCoverage {
  const programs = PROGRAMS.map((program) => {
    const mine = clients.filter((c) => {
      const code = c.program_code ?? c.program;
      if (code) return code === program.code;
      return programForCase(c)?.code === program.code;
    });
    const stages = program.stages.map((s, idx) => ({
      key: s.key,
      label: s.label,
      count: mine.filter(
        (c) => c.program_stage === s.key || c.stageKey === s.key || c.stageIdx === idx,
      ).length,
    }));
    const coveredStages = stages.filter((s) => s.count > 0).length;
    return {
      programCode: program.code,
      programName: program.name,
      totalClients: mine.length,
      totalStages: program.stages.length,
      coveredStages,
      coveragePercent: Math.round((coveredStages / program.stages.length) * 100),
      stages,
    };
  });
  return {
    programs,
    totalClients: clients.length,
    fullyCovered: programs.every((p) => p.coveredStages === p.totalStages),
  };
}

// ---------------------------------------------------------------------------
// Seed coverage clients (fake data only — one client per stage per program,
// so every stage is populated and checkable; >= 2 per program guaranteed)
// ---------------------------------------------------------------------------

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
function clientName(i: number): string {
  return i < 26
    ? `Client ${LETTERS[i]}`
    : `Client ${LETTERS[Math.floor(i / 26) - 1]}${LETTERS[i % 26]}`;
}

/** Deterministic PRNG so seed data is stable across reloads. */
function seededRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

const SALES_OWNERS = [
  'Sales Executive - Desk 1',
  'Sales Executive - Desk 2',
  'Sales Executive - Desk 3',
  'Senior Counsellor / Immigration Consultant',
];

const RETAINER_BY_CATEGORY: Record<ProgramCategory, number> = {
  job_search: 18000,
  pr: 22000,
  student: 12000,
  visit: 4500,
};

export function seedClients(): SeedClient[] {
  const rnd = seededRandom(20261224);
  const clients: SeedClient[] = [];
  let n = 0;

  for (const program of PROGRAMS) {
    program.stages.forEach((programStage, stageIdx) => {
      const i = n++;
      const isFinal = stageIdx === program.stages.length - 1;
      const lodged =
        programStage.processStep === 'Application Lodged' ||
        programStage.processStep === 'Biometrics & Medical';
      clients.push({
        case_code: `TGA-CS-${1001 + i}`,
        client_name: clientName(i),
        destination: program.destination,
        visa_category: program.visaCategory,
        process_stage: programStage.processStep,
        progress_percent: Math.round(((stageIdx + 0.45) / program.stages.length) * 100),
        assigned_ops_role:
          stageIdx === 0 ? OPS_MANAGER : i % 3 === 0 ? DOC_OFFICER : CASE_OFFICER,
        sales_owner_role: SALES_OWNERS[i % SALES_OWNERS.length],
        retainer_value:
          RETAINER_BY_CATEGORY[program.category] + Math.floor(rnd() * 8) * 500,
        status: isFinal ? 'Visa Granted' : lodged ? 'Lodged' : 'In Progress',
        program_code: program.code,
        program_stage: programStage.key,
        branch: i % 7 === 6 ? 'Abu Dhabi Desk' : 'Dubai HQ',
        priority: i % 9 === 0 ? 'Urgent' : i % 4 === 0 ? 'High' : 'Normal',
        next_action: programStage.autoTasks[0]?.title ?? 'Review case',
      });
    });
  }
  return clients;
}
