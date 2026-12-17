-- Home for Cueless in the Booth booking requests.
-- Run in Supabase → SQL Editor. Safe to run more than once.
-- The booking form still posts to the old server. The server writes this table.
-- The public app key cannot read or insert these rows.

CREATE TABLE IF NOT EXISTS public.cueless_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL,
  phone text,
  event_type text NOT NULL,
  event_date date NOT NULL,
  end_date date,
  event_time text NOT NULL,
  end_time text,
  location text NOT NULL,
  number_of_matches text,
  budget text,
  special_requests text,
  player_names text,
  player1 text,
  player2 text,
  tournament_director text,
  assistant_director text,
  tournament_name text,
  team_name text,
  opponent_team_name text,
  league_name text,
  match_type text,
  format1 text,
  format2 text,
  event_description text,
  agree_to_terms boolean NOT NULL DEFAULT false,
  is_multi_day boolean NOT NULL DEFAULT false,
  venue_name text,
  venue_city text,
  venue_state text,
  venue_awareness text,
  venue_contact_name text,
  venue_contact_email text,
  venue_contact_phone text,
  number_of_cameras text,
  status text NOT NULL DEFAULT 'pending',
  admin_notes text,
  legacy_mongo_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cueless_bookings_terms_ok CHECK (agree_to_terms = true),
  CONSTRAINT cueless_bookings_event_type_ok CHECK (
    event_type IN (
      'ladderMatch',
      'privateMatch',
      'tournament',
      'leagueNight',
      'other',
      'onLocationPrivate',
      'onLocationTournament',
      'onLocationOther'
    )
  ),
  CONSTRAINT cueless_bookings_status_ok CHECK (
    status IN ('pending', 'confirmed', 'in_progress', 'completed', 'cancelled')
  )
);

CREATE INDEX IF NOT EXISTS cueless_bookings_email_created_idx
  ON public.cueless_bookings (email, created_at DESC);

CREATE INDEX IF NOT EXISTS cueless_bookings_status_created_idx
  ON public.cueless_bookings (status, created_at DESC);

CREATE INDEX IF NOT EXISTS cueless_bookings_event_date_idx
  ON public.cueless_bookings (event_date);

ALTER TABLE public.cueless_bookings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.cueless_bookings FROM PUBLIC, anon, authenticated;
