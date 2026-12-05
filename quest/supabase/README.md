# Life Quest cloud (Supabase project `life-quest`, ref gjpfazfglzxtajdbceao, Singapore)

No accounts. Creating or joining a party returns a member id + secret (kept on the phone; the "recovery key" in Settings carries them).
Tables (parties, members, party_quests, party_events) have RLS on and no policies — closed to the public API.
The app only calls these SECURITY DEFINER functions, each of which checks the secret's SHA-256 hash:
lq_create_party, lq_join_party (max 4), lq_push (card + optional full save), lq_get_save, lq_party,
lq_add_quest, lq_step, lq_del_quest, lq_event, lq_leave. Migrations: `party_sync`, `revoke_authenticated`.
The publishable key in app.js is meant to be public.
