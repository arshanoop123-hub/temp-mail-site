-- Add mail.tm columns to temp_emails table
ALTER TABLE temp_emails 
ADD COLUMN mail_tm_id TEXT,
ADD COLUMN mail_tm_token TEXT,
ADD COLUMN mail_tm_password TEXT;