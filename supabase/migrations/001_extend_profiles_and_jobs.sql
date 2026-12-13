-- ApplySaathi AI — Safe Non-Destructive Schema Extension Migration
-- IMPORTANT:
-- 1. Does NOT drop, rename, or recreate existing tables (profiles, user_documents, jobs, applications).
-- 2. Does NOT modify or weaken existing RLS policies or storage bucket policies.
-- 3. Review and execute this in Supabase Dashboard -> SQL Editor when ready.

-- 1. Extend public.profiles with candidate form & onboarding fields
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS father_name text,
  ADD COLUMN IF NOT EXISTS mother_name text,
  ADD COLUMN IF NOT EXISTS dob date,
  ADD COLUMN IF NOT EXISTS gender text,
  ADD COLUMN IF NOT EXISTS category text,
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS district text,
  ADD COLUMN IF NOT EXISTS pincode text,
  ADD COLUMN IF NOT EXISTS qualification text,
  ADD COLUMN IF NOT EXISTS board text,
  ADD COLUMN IF NOT EXISTS passing_year text,
  ADD COLUMN IF NOT EXISTS percentage text,
  ADD COLUMN IF NOT EXISTS field_status jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS onboarding_completed boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS consent_accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

-- 2. Extend public.jobs with structured eligibility & verification metadata
ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS min_age integer,
  ADD COLUMN IF NOT EXISTS max_age integer,
  ADD COLUMN IF NOT EXISTS age_cutoff_date date,
  ADD COLUMN IF NOT EXISTS category_relaxation jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS required_documents text[] DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS summary_en text,
  ADD COLUMN IF NOT EXISTS summary_hi text,
  ADD COLUMN IF NOT EXISTS source_name text,
  ADD COLUMN IF NOT EXISTS last_verified_at date,
  ADD COLUMN IF NOT EXISTS is_demo boolean DEFAULT false;

-- 3. Extend public.applications with updated_at tracking
ALTER TABLE public.applications
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();
