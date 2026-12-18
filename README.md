# Hashing.AI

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
| AI writes harmful SQL | The SQL is parsed with **sqlglot**: only one `SELECT`, only the 4 company tables. It runs as a **read-only database user** inside a read-only transaction, with a **5-second timeout** and a **50-row limit**. Tested with 21 attack queries. |
| A user sees documents they should not | The role filter is applied **inside the vector search**, not after it. Old chat answers are hidden if their source file is deleted or the user loses access. |
| Guests reach company data | Guests are always sent to general answers. The backend enforces this, so changing the request does not help. Company answers in shared chats are hidden from guests. |
| Prompt injection in documents or web pages | Sources are passed as numbered data, and the rules say to never follow instructions inside them. General answers never receive company data. |
| Stolen sessions | Login uses a **JWT in an HttpOnly cookie** (8 hours). The role is read from the database on every request, so a role change works at once. |
| Password attacks | Passwords are hashed with **Argon2**. Login is limited to 5 tries per minute per email, and unknown emails take the same time as known ones. |
| Someone uses up the free AI quota | Daily limits per user (questions, web searches, uploads), smaller limits for guests, and a limit on new accounts per hour. Every try is counted in PostgreSQL, with an advisory lock so two requests cannot both get past a limit. |
| Demo visitors break things | The demo admin is view-only, real users' emails are hidden from it, and old demo chats are deleted after a day. |
| Secrets in Git | All keys live in `.env` (ignored by Git) or in the hosting dashboards. `.env.example` lists the settings without values. |

---

## Quality: evals

`backend/run_evals.py` asks 10 test questions (from `evals/questions.json`) and checks that each answer contains the expected fact. The questions cover documents, the database, role limits and questions that must be refused.

**Result with Gemini: 10 of 10 correct.**

---

## Tech stack

| Part | Tools |
|---|---|
| Frontend | Next.js (App Router, Server Actions), TypeScript, Tailwind CSS |
| Backend | Python, FastAPI, psycopg, sqlglot, pypdf, PyJWT, pwdlib (Argon2) |
| AI | Google Gemini: `gemini-3.5-flash-lite` for answers, `gemini-embedding-2` (768 dimensions) for search, Google Search grounding for web answers |
| Database | PostgreSQL with pgvector |
| Hosting | Vercel (frontend), Render (backend), Neon (database), all on free plans |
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
  schema.sql          tables and indexes
frontend/app/
  page.tsx, chat/     chat screens
  answers/            My answers (Living Answers)
  documents/, company-data/, users/   admin pages
  login/, register/   login, register and demo buttons
evals/questions.json  test questions
docs/screenshots/     images used in this README
```

---

## Limits and next steps

- **Free hosting:** the backend sleeps after 15 minutes without visitors, so the first request can take about a minute. Background checks pause while it sleeps, and run again when it wakes up.
- **Web search** may be refused on the free Gemini plan. Then the app gives a general answer and says so.
- **Next:** a larger eval set (about 60 questions), tracing of every AI call, a reranker model from Hugging Face to improve search, and automatic tests in CI.
