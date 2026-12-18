CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'guest' CHECK (role IN ('guest', 'employee', 'admin')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS documents (
    id SERIAL PRIMARY KEY,
    file_name TEXT NOT NULL,
    version INT NOT NULL DEFAULT 1,
    access_role TEXT NOT NULL DEFAULT 'admin' CHECK (access_role IN ('employee', 'admin')),
    uploaded_by INT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS chunks (
    id SERIAL PRIMARY KEY,
    document_id INT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    page_number INT,
    content TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    embedding VECTOR
);

CREATE TABLE IF NOT EXISTS answers (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'still_true'
        CHECK (status IN ('still_true', 'changed', 'cannot_check')),
    last_checked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS answer_sources (
    id SERIAL PRIMARY KEY,
    answer_id INT NOT NULL REFERENCES answers(id) ON DELETE CASCADE,
    source_type TEXT NOT NULL CHECK (source_type IN ('document', 'sql')),
    chunk_id INT REFERENCES chunks(id) ON DELETE SET NULL,
    sql_query TEXT,
    source_hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    answer_id INT NOT NULL REFERENCES answers(id) ON DELETE CASCADE,
    old_answer TEXT NOT NULL,
    new_answer TEXT,
    reason TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Living Answers: remember the document behind each answer.
ALTER TABLE answer_sources
    ADD COLUMN IF NOT EXISTS document_id INT REFERENCES documents(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS file_name TEXT,
    ADD COLUMN IF NOT EXISTS page_number INT;

CREATE INDEX IF NOT EXISTS answers_user_id ON answers (user_id);
CREATE INDEX IF NOT EXISTS answer_sources_answer_id ON answer_sources (answer_id);
CREATE INDEX IF NOT EXISTS answer_sources_document_id ON answer_sources (document_id);
CREATE INDEX IF NOT EXISTS notifications_answer_id ON notifications (answer_id);

-- The state of the sources at the last failed check, so the AI is not asked twice.
ALTER TABLE answers ADD COLUMN IF NOT EXISTS failed_state TEXT;

-- Chats: each chat has many messages, like Claude.
CREATE TABLE IF NOT EXISTS chats (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    share_token TEXT UNIQUE, -- NULL means the chat is not shared
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS messages (
    id SERIAL PRIMARY KEY,
    chat_id INT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    found BOOLEAN NOT NULL,
    sources JSONB NOT NULL DEFAULT '[]',
    answer_id INT REFERENCES answers(id) ON DELETE SET NULL,
    feedback SMALLINT CHECK (feedback IN (-1, 1)),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Where an answer came from: company data, general knowledge or the web.
ALTER TABLE messages ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'company';

CREATE INDEX IF NOT EXISTS chats_user_id ON chats (user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS messages_chat_id ON messages (chat_id);

-- Rate limits: one row for each try (login, question, upload, check).
CREATE TABLE IF NOT EXISTS rate_events (
    id BIGSERIAL PRIMARY KEY,
    key TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rate_events_key ON rate_events (key, created_at);

-- Guests: people who registered themselves. They can use general chat only.
-- These lines update a database that was made before guests existed.
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
    CHECK (role IN ('guest', 'employee', 'admin'));
ALTER TABLE users ALTER COLUMN role SET DEFAULT 'guest';

-- Demo accounts are shared by visitors. They can look at everything but change nothing.
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false;

-- Tracing: one row for every AI call (kept for 30 days).
CREATE TABLE IF NOT EXISTS ai_calls (
    id BIGSERIAL PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    trace_id TEXT,
    label TEXT NOT NULL,          -- ask, check, upload, eval, other
    purpose TEXT NOT NULL,        -- plan, answer, rewrite, compare, general, web, embed
    model TEXT NOT NULL,
    milliseconds INT NOT NULL,
    input_tokens INT,
    output_tokens INT,
    error TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS ai_calls_created_at ON ai_calls (created_at);
CREATE INDEX IF NOT EXISTS ai_calls_trace_id ON ai_calls (trace_id);

-- Eval runs: the score of each run, and the result of each test question.
CREATE TABLE IF NOT EXISTS eval_runs (
    id SERIAL PRIMARY KEY,
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at TIMESTAMPTZ,
    model TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    total INT NOT NULL DEFAULT 0,
    passed INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS eval_results (
    id SERIAL PRIMARY KEY,
    run_id INT NOT NULL REFERENCES eval_runs(id) ON DELETE CASCADE,
    test_id INT NOT NULL,
    test_type TEXT NOT NULL,
    question TEXT NOT NULL,
    passed BOOLEAN NOT NULL,
    problem TEXT NOT NULL DEFAULT '',
    answer TEXT NOT NULL DEFAULT '',
    seconds REAL NOT NULL,
    ai_calls INT NOT NULL DEFAULT 0,
    tokens INT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS eval_results_run_id ON eval_results (run_id);
