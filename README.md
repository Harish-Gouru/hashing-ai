# Hashing.AI

[![CI](https://github.com/Harish-Gouru/hashing-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/Harish-Gouru/hashing-ai/actions/workflows/ci.yml)

**An AI assistant for company employees that shows where every answer comes from, and tells you when an answer stops being true.**

Employees ask questions in plain English. Hashing.AI finds the answer in company documents (PDFs) or the company database, shows the exact source, and keeps watching that source. If a policy PDF or a database row changes later, the saved answer is checked again and the employee sees what changed.

**Live demo:** https://frontend-iota-three-95.vercel.app
Click **Try as Employee** or **Try as Admin** on the login page. No password is needed. The demo admin is view-only.

> The demo runs on free servers. If nobody used it for a while, the first page can take about one minute to wake up.

![A chat with company answers, sources and a general answer](docs/screenshots/chat.png)

---

## What makes it different: Living Answers

Most RAG chatbots answer once and forget. Hashing.AI saves each company answer together with a **SHA-256 hash of every source it used**: the PDF text it read, or the result of the SQL query it ran.

```mermaid
flowchart LR
    A[Employee asks a question] --> B[Answer is saved with a hash of each source]
    B --> C{Every few minutes:<br/>did a source hash change?}
    C -- No --> D[Still true]
    C -- Yes --> E[Ask the question again<br/>on the new source]
    E --> F{Same meaning?}
    F -- Yes --> D
    F -- No --> G[Changed: show before and now]
    C -- Source deleted or access removed --> H[Cannot check]
```

- The check is cheap: if the hashes are the same, the AI is not called at all.
- When a source changed, the new answer is compared with the old one. Numbers are compared first, and the AI is asked only when needed, so new wording alone does not count as a change.
- Checks run in the background, after every upload, and after every company data edit.

![My answers page with a changed answer](docs/screenshots/living-answers.png)

---

## Features

| Area | What it does |
|---|---|
| **Answers from documents (RAG)** | Upload PDFs. Text is split into 800-character chunks, embedded with Gemini, and searched with pgvector. Every answer names the file and page. |
| **Answers from the database (text-to-SQL)** | Questions like *"How many projects are active?"* become one safe `SELECT` query. The answer shows the SQL and the result table. |
| **General and web answers** | Questions outside company data get a general-knowledge answer, or a web-search answer with links. Each answer has a label: *Company data*, *General knowledge* or *Web search*. |
| **Living Answers** | Saved answers are re-checked when their sources change (see above). |
| **Chats** | Recent chats, search, rename, delete, follow-up questions, copy, thumbs up/down, and share links. |
| **Roles** | **Guest** (anyone who registers): general chat only. **Employee**: company data too. **Admin**: also manages documents, company data and users. |
| **Admin pages** | Upload and replace PDFs and choose who can read them. Add, edit and delete company data. Change user roles. |
| **Demo accounts** | One-click demo login. The demo admin can open every page but cannot change anything. |

![Admin page for company data](docs/screenshots/company-data.png)

---

## Architecture

```mermaid
flowchart LR
    U[Browser] --> F[Next.js frontend<br/>Vercel]
    F -- "HttpOnly cookie, JWT" --> B[FastAPI backend<br/>Render]
    B --> P[(PostgreSQL + pgvector<br/>Neon)]
    B --> G[Gemini API<br/>answers, embeddings, web search]
    subgraph P_tables [Inside PostgreSQL]
        T1[users, documents, chunks]
        T2[answers, answer_sources, chats]
        T3[company schema:<br/>employees, projects,<br/>timesheets, sales]
    end
    P --- P_tables
```

**How one question is answered**

1. If it is a follow-up, the AI rewrites it into a full question, using the last few messages of the chat.
2. A **router** (one Gemini call with a fixed JSON shape) picks the place: `documents`, `database`, `general` or `web`.
3. **Documents:** the question is embedded, and pgvector finds the closest chunks. Only chunks the user's role may read are searched.
4. **Database:** the generated SQL passes the safety checks below and runs as a read-only user. If it fails, the AI gets one chance to fix it.
5. The AI writes a short answer **only from the numbered sources** and lists which sources it used. An answer without a real source is not shown.
6. Company answers are saved for Living Answers. General and web answers are not, because they have no company source to watch.

---

## Security

| Risk | What the app does |
|---|---|
| AI writes harmful SQL | The SQL is parsed with **sqlglot**: only one `SELECT`, only the 4 company tables. It runs as a **read-only database user** inside a read-only transaction, with a **5-second timeout** and a **50-row limit**. Tested by hand with 21 attack queries; 13 of them now run as automatic tests. |
| A user sees documents they should not | The role filter is applied **inside the vector search**, not after it. Old chat answers are hidden if their source file is deleted or the user loses access. |
| Guests reach company data | Guests are always sent to general answers. The backend enforces this, so changing the request does not help. Company answers in shared chats are hidden from guests. |
| Prompt injection in documents or web pages | Sources are passed as numbered data, and the rules say to never follow instructions inside them. General answers never receive company data. |
| Stolen sessions | Login uses a **JWT in an HttpOnly cookie** (8 hours). The role is read from the database on every request, so a role change works at once. |
| Password attacks | Passwords are hashed with **Argon2**. Login is limited to 5 tries per minute per email, and unknown emails take the same time as known ones. |
| Someone uses up the free AI quota | Daily limits per user (questions, web searches, uploads), smaller limits for guests, and a limit on new accounts per hour. Every try is counted in PostgreSQL, with an advisory lock so two requests cannot both get past a limit. |
| Demo visitors break things | The demo admin is view-only, real users' emails are hidden from it, and old demo chats are deleted after a day. |
| Gemini is busy or down | Busy errors (429, 500-504) are retried after 2 and 6 seconds. If the model is still busy, a **backup model** answers. Every try is traced, so the Quality page shows how often this happens. |
| Secrets in Git | All keys live in `.env` (ignored by Git) or in the hosting dashboards. `.env.example` lists the settings without values. |

---

## Quality: evals, tracing and tests

**Evals.** `backend/run_evals.py` asks **62 test questions** (from `evals/questions.json`) and checks each answer: the right fact, the right source file and page, and no leaked data. The groups are documents (27), database (18), must refuse (9, including prompt injection and "delete all projects"), general knowledge (5) and guests (3). Every run is saved, and options like `--type sql` and `--failed` save the free AI limit.

**Results with Gemini (free plan):**

| Run | What changed | Score | What I learned |
|---|---|---|---|
| 2 | First full run, all 62 questions | 49 of 62 (79%) | The failed tests were Gemini "high demand" (503) errors, not wrong answers. |
| 3 | Added retries, ran only the failed tests | 13 of 13 (100%) | Retries fixed them. |
| 4 | Document questions, reranker off | **27 of 27 (100%)** | Plain vector search finds the right page for every test. |
| 5 | Document questions, reranker on | 24 of 27 (89%) | The 3 failures were 503 errors again. The reranker added 1.1 s on average (2.6 s for the slowest 5%). |

![Eval runs on the Quality page](docs/screenshots/eval-runs.png)

**Tracing.** Every AI call is saved with its step, model, time, tokens and error. The admin **Quality** page shows eval scores by group, failed tests, AI calls per day, the slowest steps and recent errors. This is how I found that most failures came from a busy Gemini, and it is why the backup model was added.

![Quality page: score, time per answer, AI calls and failed calls](docs/screenshots/quality.png)

![AI calls per day and per step, with time and failures](docs/screenshots/ai-calls.png)

**Reranker experiment.** I added a Hugging Face cross-encoder reranker (`ms-marco-MiniLM-L-6-v2`, run inside the backend with fastembed) behind a switch (`RERANK=on`). With only 5 documents, plain vector search already scored 27/27, and the reranker made each answer slower, so it is **off**. It is ready for a larger document set, where search mistakes are more likely.

**Automatic tests.** `pytest` runs 58 tests in a few seconds, with fake AI (no Gemini calls): SQL safety (13 attack queries), roles and admin pages, the view-only demo admin, guests never getting company data, the read-only database user, rate limits, value checks, the backup model, and Living Answers changing when company data changes. GitHub Actions runs them, plus the frontend lint and build, on every push.

---

## Tech stack

| Part | Tools |
|---|---|
| Frontend | Next.js (App Router, Server Actions), TypeScript, Tailwind CSS |
| Backend | Python, FastAPI, psycopg, sqlglot, pypdf, PyJWT, pwdlib (Argon2) |
| AI | Google Gemini: `gemini-3.5-flash-lite` for answers (with `gemini-2.5-flash-lite` as the backup when it is busy), `gemini-embedding-2` (768 dimensions) for search, Google Search grounding for web answers |
| Database | PostgreSQL with pgvector |
| Hosting | Vercel (frontend), Render (backend), Neon (database), all on free plans |
| Quality | Eval runner with 62 questions, tracing of every AI call, optional reranker (fastembed) |
| Tests and CI | pytest (58 tests, fake AI), GitHub Actions (tests, lint, build) |
| Local setup | Docker Compose |

---

## Run it on your computer

You need **Docker Desktop**, **Python** and a free **Gemini API key** from Google AI Studio.

```bash
git clone https://github.com/Harish-Gouru/hashing-ai.git
cd hashing-ai
python make_env.py          # creates .env with random secrets
# open .env and add your GEMINI_API_KEY
docker compose up -d        # starts the database, backend and frontend

docker compose exec backend python seed.py            # sample company data
docker compose exec backend python load_documents.py  # sample PDFs
docker compose exec backend python create_users.py    # make your own user
docker compose exec backend python setup_demo.py      # demo login buttons
```

Open http://localhost:3000.

To run the evals: `docker compose exec backend python run_evals.py`

To run the automatic tests, use an empty database whose name contains `test` (the tests delete all data in it):

```bash
docker compose exec db createdb -U postgres hashing_test
docker compose exec -e TEST_DATABASE_URL=postgresql://postgres:devpass@db:5432/hashing_test \
  -e TEST_COMPANY_DATABASE_URL=postgresql://company_reader:readonly@db:5432/hashing_test \
  backend sh -c "pip install -q pytest && python -m pytest"
```

The sample company, **Nila Software**, is made up. All names and numbers in the sample data are fake.

---

## Project structure

```
backend/
  main.py             API routes
  questions.py        router: documents, database, general or web
  ai.py               all Gemini calls (fixed JSON shapes)
  documents.py        PDF reading, chunking, embeddings, vector search
  company_data.py     SQL safety checks and read-only queries
  company_admin.py    safe add/edit/delete of company data
  living_answers.py   hashes, background checks, before/after
  chats.py            chats, messages, sharing
  auth.py             JWT, Argon2, roles
  limits.py           rate limits stored in PostgreSQL
  tracing.py          saves every AI call (time, tokens, errors)
  rerank.py           optional Hugging Face reranker
  run_evals.py        eval runner (62 questions)
  tests/              automatic tests (pytest, fake AI)
  schema.sql          tables and indexes
frontend/app/
  page.tsx, chat/     chat screens
  answers/            My answers (Living Answers)
  documents/, company-data/, users/   admin pages
  login/, register/   login, register and demo buttons
evals/questions.json  test questions
docs/screenshots/     images used in this README
docs/demo-script.md   script for the 2-minute demo video
```

---

## Limits and next steps

- **Free hosting:** the backend sleeps after 15 minutes without visitors, so the first request can take about a minute. Background checks pause while it sleeps, and run again when it wakes up.
- **Web search** may be refused on the free Gemini plan. Then the app gives a general answer and says so.
- **Gemini free plan:** at busy hours many calls fail with "high demand". Retries and the backup model handle most of them, but an answer can still take 10 seconds or more.
- **Next:** turn the reranker on when there are many more documents, and add more eval questions from real user questions.
