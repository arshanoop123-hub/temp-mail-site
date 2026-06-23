-- Drop the unused messages table (no longer needed since we use mail.tm API)
DROP TABLE IF EXISTS messages CASCADE;

-- Clean up any existing test data
DELETE FROM temp_emails;

-- Add an index for faster expiration lookups
CREATE INDEX IF NOT EXISTS idx_temp_emails_expires_at ON temp_emails(expires_at);

-- Create an index for email address lookups
CREATE INDEX IF NOT EXISTS idx_temp_emails_email_address ON temp_emails(email_address);

-- Ensure RLS policies are correct for temp_emails
-- First drop existing policies
DROP POLICY IF EXISTS "select_temp_emails" ON temp_emails;
DROP POLICY IF EXISTS "insert_temp_emails" ON temp_emails;
DROP POLICY IF EXISTS "delete_temp_emails" ON temp_emails;

-- Create proper policies for anonymous access (needed for this public service)
CREATE POLICY "allow_anon_select" ON temp_emails FOR SELECT
  TO anon, authenticated USING (true);

CREATE POLICY "allow_anon_insert" ON temp_emails FOR INSERT
  TO anon, authenticated WITH CHECK (true);

CREATE POLICY "allow_anon_delete" ON temp_emails FOR DELETE
  TO anon, authenticated USING (true);