-- Temporary email addresses table
CREATE TABLE temp_emails (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email_address TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

-- Messages table
CREATE TABLE messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  temp_email_id UUID NOT NULL REFERENCES temp_emails(id) ON DELETE CASCADE,
  sender TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  received_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS
ALTER TABLE temp_emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

-- RLS Policies for temp_emails
CREATE POLICY "select_temp_emails" ON temp_emails FOR SELECT
  TO authenticated, anon USING (true);

CREATE POLICY "insert_temp_emails" ON temp_emails FOR INSERT
  TO authenticated, anon WITH CHECK (true);

CREATE POLICY "delete_temp_emails" ON temp_emails FOR DELETE
  TO authenticated, anon USING (true);

-- RLS Policies for messages
CREATE POLICY "select_messages" ON messages FOR SELECT
  TO authenticated, anon USING (true);

CREATE POLICY "insert_messages" ON messages FOR INSERT
  TO authenticated, anon WITH CHECK (true);

-- Index for faster lookups
CREATE INDEX idx_messages_temp_email_id ON messages(temp_email_id);
CREATE INDEX idx_temp_emails_expires_at ON temp_emails(expires_at);