CREATE TABLE IF NOT EXISTS public.ai_requests (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    model text NOT NULL,
    http_status integer,
    success boolean NOT NULL,
    input_tokens bigint CHECK (input_tokens >= 0),
    output_tokens bigint CHECK (output_tokens >= 0),
    total_tokens bigint CHECK (total_tokens >= 0),
    created_at timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ai_requests_created_idx ON public.ai_requests (created_at);
ALTER TABLE public.ai_requests ENABLE ROW LEVEL SECURITY;
