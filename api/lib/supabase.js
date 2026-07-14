const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    'Missing SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY. This module is used by backend-only jobs ' +
      '(prediction cache refresh, notification cycle, schedules route) that write to RLS-protected ' +
      'tables and must run with the service role key, not the VITE_ anon/publishable key used by the ' +
      'frontend. Set SUPABASE_SERVICE_ROLE_KEY in .env.local.'
  );
}

const supabase = createClient(supabaseUrl, supabaseKey);

module.exports = supabase;