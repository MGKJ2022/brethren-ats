export type Job = {
  id: string;
  title: string;
  description: string | null;
  required_skills: string | null;
  status: "OPEN" | "PAUSED" | "CLOSED";
  created_at: string;
};

export type Candidate = {
  id: string;
  job_id: string | null;
  full_name: string;
  email: string | null;
  phone: string | null;
  country: string | null;
  country_option_2: string | null;
  resume_file_path: string | null;
  resume_text: string | null;
  resume_link: string | null;
  no_resume_detected: boolean;
  manually_assigned: boolean;
  fit_score: number | null;
  recommendation: string | null;
  ai_summary: string | null;
  strengths: string[];
  gaps: string[];
  stage: string;
  orientation_date: string | null;
  confirmed: boolean;
  folder_created: boolean;
  created_at: string;
  suggested_job_id: string | null;
  suggested_fit_score: number | null;
  suggested_confidence: "high" | "medium" | "low" | null;
  suggested_recommendation: string | null;
  suggested_ai_summary: string | null;
  suggested_strengths: string[];
  suggested_gaps: string[];
};

export type StageProgress = {
  candidate_id: string;
  stage: string;
  stage_date: string | null;
  link: string | null;
  updated_at: string;
};
