# AGENTS.md

## Supabase backend

This project uses Supabase. The browser talks to the `remodel` Edge Function for photo analysis and, on the live site, for image generation. Local `npm run dev` calls OpenAI directly through the Vite server.

- **Credentials:** app code reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from `.env`. `OPENAI_API_KEY` stays server-side. Never hardcode or commit keys, and never prefix the OpenAI key with `VITE_`.
- **Function:** `supabase/functions/remodel`. Deploy with `supabase functions deploy remodel` after `supabase secrets set OPENAI_API_KEY=...`.
- The anon key is public. Do not put the service role key in frontend env vars.
