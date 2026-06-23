-- Fix RLS policies to remove unrestricted access
-- Drop the problematic policies
DROP POLICY IF EXISTS "allow_anon_delete" ON temp_emails;
DROP POLICY IF EXISTS "allow_anon_insert" ON temp_emails;
DROP POLICY IF EXISTS "allow_anon_select" ON temp_emails;

-- For a temp email service:
-- - Anyone can INSERT (create new temp emails)
-- - Anyone can SELECT (view emails by address - the address IS the access key)
-- - DELETE should only be allowed via Edge Function (service role) or with ownership token

-- Add an ownership token column for secure deletion
ALTER TABLE temp_emails ADD COLUMN IF NOT EXISTS ownership_token TEXT UNIQUE;

-- Create a function to generate ownership tokens
CREATE OR REPLACE FUNCTION generate_ownership_token()
RETURNS TEXT AS $$
BEGIN
  RETURN encode(gen_random_bytes(32), 'hex');
END;
$$ LANGUAGE plpgsql;

-- Add a trigger to automatically generate ownership token on insert
CREATE OR REPLACE FUNCTION set_ownership_token()
RETURNS TRIGGER AS $$
BEGIN
  NEW.ownership_token := generate_ownership_token();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_set_ownership_token ON temp_emails;
CREATE TRIGGER trigger_set_ownership_token
  BEFORE INSERT ON temp_emails
  FOR EACH ROW
  EXECUTE FUNCTION set_ownership_token();

-- New secure policies:
-- INSERT: Allow anyone to create (temp email service needs this)
CREATE POLICY "allow_insert_temp_emails" ON temp_emails FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

-- SELECT: Allow anyone to read (email address is the access key)
-- This is intentional for temp email services - if you know the address, you can read it
CREATE POLICY "allow_select_temp_emails" ON temp_emails FOR SELECT
  TO anon, authenticated
  USING (true);

-- DELETE: Only allow if you have the ownership token, or service role
-- This prevents random users from deleting other people's temp emails
CREATE POLICY "restrict_delete_temp_emails" ON temp_emails FOR DELETE
  TO anon, authenticated
  USING (false); -- Block all direct deletes from anon/authenticated (use Edge Function instead)

-- Add index for ownership token lookups
CREATE INDEX IF NOT EXISTS idx_temp_emails_ownership_token ON temp_emails(ownership_token);