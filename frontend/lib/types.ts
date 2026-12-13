export type Lang = "en" | "hi";

export type FieldStatusMap = Record<string, string>;

export interface ProfileData {
  id: string;
  full_name: string | null;
  mobile_number: string | null;
  preferred_language: Lang | string;
  father_name: string | null;
  mother_name: string | null;
  dob: string | null;
  gender: string | null;
  category: string | null;
  email: string | null;
  address: string | null;
  district: string | null;
  pincode: string | null;
  qualification: string | null;
  board: string | null;
  passing_year: string | null;
  percentage: string | null;
  field_status: FieldStatusMap;
  onboarding_completed: boolean;
  consent_accepted_at: string | null;
  completion_percent: number;
  missing_fields: string[];
  needs_review_fields: string[];
  schema_migration_needed: boolean;
}

export interface DocumentItem {
  id: string;
  user_id: string;
  document_type: string;
  file_path: string;
  created_at: string;
  signed_url?: string | null;
}

export interface OcrFieldItem {
  field: string;
  value: string | null;
  confidence: number;
  status: "green" | "yellow" | "red";
  existing_value?: string | null;
  conflict: boolean;
  options: string[];
  reason?: string | null;
}

export interface OcrResult {
  document_id: string;
  document_type: string;
  ai_configured: boolean;
  is_fallback: boolean;
  message: string;
  fields: OcrFieldItem[];
  missing_fields: string[];
}

export interface JobItem {
  id: string;
  title: string;
  organization: string | null;
  qualification: string | null;
  age_limit: string | null;
  application_link: string | null;
  last_date: string | null;
  created_at?: string;
  min_age?: number | null;
  max_age?: number | null;
  age_cutoff_date?: string | null;
  category_relaxation?: Record<string, number> | null;
  required_documents?: string[] | null;
  summary_en?: string | null;
  summary_hi?: string | null;
  source_name?: string | null;
  last_verified_at?: string | null;
  is_demo?: boolean | null;
}

export interface EligibilityCheckItem {
  criterion: string;
  status: "pass" | "fail" | "missing" | "uncertain";
  detail: string;
}

export interface EligibilityReport {
  overall_status: "eligible" | "not_eligible" | "needs_verification";
  checks: EligibilityCheckItem[];
  missing_fields: string[];
  uncertain_items: string[];
  disclaimer: string;
}

export interface ApplicationItem {
  id: string;
  user_id: string;
  job_id: string;
  status: "draft" | "in_progress" | "reviewed" | "submitted_demo" | string;
  application_data: Record<string, string>;
  created_at: string;
  updated_at?: string | null;
  jobs?: Partial<JobItem> | null;
}

export interface ChatApiResponse {
  ai_configured: boolean;
  is_fallback: boolean;
  answer: string;
  extracted_fields: Record<string, string>;
  needs_confirmation: Array<{ field: string; value: string; confidence: number }>;
  ambiguous: Array<{ field: string; options: string[] }>;
  skipped_fields: string[];
  pending_field: string | null;
  suggested_prompts: string[];
}

export interface ReviewIssue {
  sev: "error" | "warn";
  field: string;
  msg: string;
}
