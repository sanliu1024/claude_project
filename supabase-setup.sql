BEGIN;

CREATE TABLE IF NOT EXISTS public.files (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    content TEXT DEFAULT '',
    is_folder BOOLEAN DEFAULT FALSE,
    parent_id TEXT,
    path TEXT DEFAULT '/',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.files
    ADD COLUMN IF NOT EXISTS is_folder BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS parent_id TEXT,
    ADD COLUMN IF NOT EXISTS path TEXT DEFAULT '/';

-- Keep legacy rows even if they refer to a parent that no longer exists.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'files_parent_id_fkey' AND conrelid = 'public.files'::regclass
    ) THEN
        ALTER TABLE public.files
            ADD CONSTRAINT files_parent_id_fkey
            FOREIGN KEY (parent_id) REFERENCES public.files (id) ON DELETE CASCADE NOT VALID;
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS files_parent_id_idx ON public.files (parent_id);

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS update_files_updated_at ON public.files;
CREATE TRIGGER update_files_updated_at
    BEFORE UPDATE ON public.files
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.files ENABLE ROW LEVEL SECURITY;

-- This repository uses a shared, anonymous demo workspace.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.files TO anon, authenticated;
DROP POLICY IF EXISTS "Enable all access for all users" ON public.files;
CREATE POLICY "Enable all access for all users"
    ON public.files FOR ALL TO anon, authenticated
    USING (true) WITH CHECK (true);

COMMIT;
