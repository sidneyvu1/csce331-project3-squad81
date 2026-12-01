-- Run once against the project database so signature drinks can remember a size.
-- Before this runs, signature drinks keep working and are always Medium.
ALTER TABLE signature_drinks ADD COLUMN IF NOT EXISTS size TEXT NOT NULL DEFAULT 'Medium';
