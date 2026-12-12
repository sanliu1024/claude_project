import { createFilesHandler } from './files.js';
import { createSupabaseStore } from '../storage/supabase.js';

export const handleCloudFiles = createFilesHandler(createSupabaseStore());
