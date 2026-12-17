-- Ladder and Play Pool "message admin" inbox.
-- Run in Supabase → SQL Editor. Safe to run more than once.
-- New messages land here. Older Mongo messages are not copied.

CREATE TABLE IF NOT EXISTS public.admin_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject text NOT NULL,
  message text NOT NULL,
  from_name text NOT NULL,
  from_email text NOT NULL,
  type text NOT NULL DEFAULT 'ladder_admin_message',
  status text NOT NULL DEFAULT 'new',
  priority text NOT NULL DEFAULT 'medium',
  admin_notes text,
  replied_by text,
  replied_at timestamptz,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT admin_messages_type_ok CHECK (
    type IN (
      'ladder_admin_message',
      'play_pool_feedback',
      'general_inquiry',
      'technical_issue',
      'payment_issue',
      'other'
    )
  ),
  CONSTRAINT admin_messages_status_ok CHECK (
    status IN ('new', 'read', 'replied', 'resolved')
  ),
  CONSTRAINT admin_messages_priority_ok CHECK (
    priority IN ('low', 'medium', 'high', 'urgent')
  )
);

CREATE INDEX IF NOT EXISTS admin_messages_status_created_idx
  ON public.admin_messages (status, created_at DESC);

CREATE INDEX IF NOT EXISTS admin_messages_type_created_idx
  ON public.admin_messages (type, created_at DESC);

CREATE INDEX IF NOT EXISTS admin_messages_email_created_idx
  ON public.admin_messages (from_email, created_at DESC);

ALTER TABLE public.admin_messages ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.admin_messages FROM PUBLIC, anon, authenticated;

-- Admin is the signed-in account: same user id, or the same email on that login.
-- The hub treats admins by email, and that email row is not always auth.uid().
CREATE OR REPLACE FUNCTION public.hub_caller_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users u
    WHERE (
      COALESCE(u.is_admin, false)
      OR COALESCE(u.is_super_admin, false)
      OR COALESCE(u.is_platform_admin, false)
    )
    AND (
      u.id = auth.uid()
      OR (
        length(btrim(COALESCE(auth.jwt() ->> 'email', auth.jwt() -> 'user_metadata' ->> 'email', ''))) > 0
        AND lower(u.email) = lower(btrim(COALESCE(
          auth.jwt() ->> 'email',
          auth.jwt() -> 'user_metadata' ->> 'email',
          ''
        )))
      )
    )
  );
$$;

REVOKE ALL ON FUNCTION public.hub_caller_is_admin() FROM PUBLIC, anon, authenticated;

-- Anyone can send. Reads and status changes stay admin-only.
CREATE OR REPLACE FUNCTION public.send_admin_message(
  p_subject text,
  p_message text,
  p_from text,
  p_from_email text,
  p_type text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_subject text;
  v_message text;
  v_from text;
  v_email text;
  v_type text;
  v_recent int;
  v_id uuid;
BEGIN
  v_subject := left(btrim(COALESCE(p_subject, '')), 200);
  v_message := left(btrim(COALESCE(p_message, '')), 2000);
  v_from := left(btrim(COALESCE(p_from, '')), 120);
  v_email := lower(left(btrim(COALESCE(p_from_email, '')), 200));
  v_type := btrim(COALESCE(p_type, 'ladder_admin_message'));

  IF v_subject = '' OR v_message = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Subject and message are required');
  END IF;

  IF v_from = '' THEN
    v_from := 'Anonymous';
  END IF;

  IF v_email = '' OR position('@' IN v_email) = 0 THEN
    v_email := 'not-provided@contact-form.local';
  END IF;

  IF v_type NOT IN (
    'ladder_admin_message',
    'play_pool_feedback',
    'general_inquiry',
    'technical_issue',
    'payment_issue',
    'other'
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unknown message type');
  END IF;

  SELECT count(*) INTO v_recent
  FROM public.admin_messages
  WHERE from_email = v_email
    AND created_at > now() - interval '1 hour';

  IF v_recent >= 8 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Too many messages. Try again later.');
  END IF;

  INSERT INTO public.admin_messages (subject, message, from_name, from_email, type)
  VALUES (v_subject, v_message, v_from, v_email, v_type)
  RETURNING id INTO v_id;

  RETURN jsonb_build_object('success', true, 'messageId', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.list_admin_messages(
  p_status text DEFAULT NULL,
  p_type text DEFAULT NULL,
  p_priority text DEFAULT NULL,
  p_limit int DEFAULT 50
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_messages jsonb;
BEGIN
  IF NOT public.hub_caller_is_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authorized: admin only');
  END IF;

  SELECT COALESCE(jsonb_agg(to_jsonb(m)), '[]'::jsonb)
  INTO v_messages
  FROM (
    SELECT
      id,
      subject,
      message,
      from_name,
      from_email,
      type,
      status,
      priority,
      admin_notes,
      replied_by,
      replied_at,
      resolved_at,
      created_at
    FROM public.admin_messages
    WHERE (p_status IS NULL OR btrim(p_status) = '' OR status = p_status)
      AND (p_type IS NULL OR btrim(p_type) = '' OR type = p_type)
      AND (p_priority IS NULL OR btrim(p_priority) = '' OR priority = p_priority)
    ORDER BY created_at DESC
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 200)
  ) m;

  RETURN jsonb_build_object('success', true, 'messages', v_messages);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_message_stats()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_stats jsonb;
BEGIN
  IF NOT public.hub_caller_is_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authorized: admin only');
  END IF;

  SELECT jsonb_build_object(
    'new', count(*) FILTER (WHERE status = 'new'),
    'read', count(*) FILTER (WHERE status = 'read'),
    'replied', count(*) FILTER (WHERE status = 'replied'),
    'resolved', count(*) FILTER (WHERE status = 'resolved'),
    'total', count(*)
  )
  INTO v_stats
  FROM public.admin_messages;

  RETURN jsonb_build_object('success', true, 'stats', v_stats);
END;
$$;

CREATE OR REPLACE FUNCTION public.update_admin_message(
  p_message_id uuid,
  p_action text,
  p_notes text DEFAULT NULL,
  p_replied_by text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_notes text;
  v_row_count int;
BEGIN
  IF NOT public.hub_caller_is_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authorized: admin only');
  END IF;

  IF p_action NOT IN ('read', 'replied', 'resolved') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unknown action');
  END IF;

  v_notes := left(btrim(COALESCE(p_notes, '')), 1000);

  IF p_action = 'read' THEN
    UPDATE public.admin_messages
    SET status = 'read', updated_at = now()
    WHERE id = p_message_id
      AND status = 'new';
  ELSIF p_action = 'replied' THEN
    UPDATE public.admin_messages
    SET
      status = 'replied',
      replied_by = left(COALESCE(NULLIF(btrim(COALESCE(p_replied_by, '')), ''), 'Admin'), 120),
      replied_at = now(),
      admin_notes = NULLIF(v_notes, ''),
      updated_at = now()
    WHERE id = p_message_id;
  ELSE
    UPDATE public.admin_messages
    SET
      status = 'resolved',
      resolved_at = now(),
      admin_notes = NULLIF(v_notes, ''),
      updated_at = now()
    WHERE id = p_message_id;
  END IF;

  GET DIAGNOSTICS v_row_count = ROW_COUNT;

  IF v_row_count = 0 AND p_action <> 'read' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Message not found');
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.send_admin_message(text, text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_admin_messages(text, text, text, int) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_message_stats() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_admin_message(uuid, text, text, text) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
