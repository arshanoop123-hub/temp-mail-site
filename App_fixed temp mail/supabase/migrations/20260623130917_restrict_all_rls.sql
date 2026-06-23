-- Fix RLS policies to require service role for all operations
-- This ensures all access goes through the Edge Function

-- Drop all existing policies
DROP POLICY IF EXISTS "allow_insert_temp_emails" ON temp_emails;
DROP POLICY IF EXISTS "allow_select_temp_emails" ON temp_emails;
DROP POLICY IF EXISTS "restrict_delete_temp_emails" ON temp_emails;

-- Remove the ownership token since we're using service role approach
ALTER TABLE temp_emails DROP COLUMN IF EXISTS ownership_token;

-- Drop the trigger and function
DROP TRIGGER IF EXISTS trigger_set_ownership_token ON temp_emails;
DROP FUNCTION IF EXISTS set_ownership_token();
DROP FUNCTION IF EXISTS generate_ownership_token();

-- New restrictive policies: Only service role can access
-- Using TOauthenticated` won't help because we have anon access
-- The solution is to use USING (false) for all operations and rely on service role

-- Block all direct access - everything goes through Edge Function (service role)
CREATE POLICY "block_insert" ON temp_emails FOR INSERT
  TO anon, authenticated
  WITH CHECK (false);

CREATE POLICY "block_select" ON temp_emails FOR SELECT
  TO anon, authenticated
  USING (false);

CREATE POLICY "block_update" ON temp_emails FOR UPDATE
  TO anon, authenticated
  USING (false);

CREATE POLICY "block_delete" ON temp_emails FOR DELETE
  TO anon, authenticated
  USING (false);

-- Note: Service role bypasses RLS entirely, so Edge Function can still perform all operations