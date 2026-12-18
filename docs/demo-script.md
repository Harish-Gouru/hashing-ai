# Hashing.AI: 2-minute demo video script

Record on your own computer (`docker compose up`), logged in as your **real admin**. The online demo admin is view-only, so it cannot replace a file or edit data.

## Before you record

- Open `localhost:3000` in a clean browser window at 100% zoom. Close other tabs.
- Put `leave_policy.pdf` from `backend/sample_documents/updates/` (version 2, 20 days) on your desktop, so you can find it fast.
- In **Company data → Projects**, check that "Loan Dashboard" is **on_hold**. Today 5 projects are active.
- Ask each demo question once before recording, so you know Gemini is not busy. Then start a **New chat** for the recording.
- Hide your email: the sidebar shows only your name, so do not open the Users page.
- Free tools: OBS Studio or the Windows Snipping Tool (screen recording). Speak slowly. It is fine to cut waiting time later.

## Script

| Time | Show on screen | Say |
|---|---|---|
| 0:00–0:12 | The chat page, empty | "This is Hashing.AI, an AI assistant for company employees. It answers from company documents and the company database, shows the source of every answer, and tells you when an answer stops being true." |
| 0:12–0:30 | Ask **"How many annual leave days do I get?"** Point at the source under the answer. | "It searched the policy PDFs with vector search and answered 18 days. Under the answer you see the exact file and page, so you can check it." |
| 0:30–0:48 | Ask **"How many projects are active?"** Open the SQL and the result table. | "This question needs the database. The AI wrote one SELECT query. It runs as a read-only user, with a timeout and a row limit, so even a bad query cannot change data. The answer is 5." |
| 0:48–0:58 | Ask **"What is the capital of Japan?"** Point at the label. | "Questions outside company data get a general answer, with a clear label, so nobody mixes it up with company policy." |
| 0:58–1:25 | **Documents** page: replace `leave_policy.pdf` with version 2. Then **Company data → Projects**: change Loan Dashboard to **active** and save. | "Now the special part. HR updates the leave policy to 20 days, and an admin marks one more project as active. Every saved answer stores a SHA-256 hash of its sources, so the app knows which answers used these sources." |
| 1:25–1:45 | **My answers** page: the "changed" badge, then open one changed answer (before and now). | "Both answers are marked as changed, with the old and the new value: 18 to 20 days, and 5 to 6 projects. If a source changes but the meaning does not, the answer stays as it was. I call this Living Answers." |
| 1:45–1:57 | **Quality** page: the score cards, then scroll to Eval runs. | "To measure quality, I run 62 test questions. Every AI call is traced with its time, tokens and errors. The tracing showed most failures were Gemini overload errors, so I added retries and a backup model." |
| 1:57–2:05 | GitHub repo page with the green CI badge | "58 automatic tests run on every push. The app runs free on Vercel, Render and Neon. The link is in the description. Thank you." |

## After recording

- Cut long waits while Gemini answers, so the video stays near 2 minutes.
- Put the old values back for the next demo: upload `sample_documents/leave_policy.pdf` (version 1) again, and set Loan Dashboard back to **on_hold**.
- Upload to YouTube as **Unlisted**, and put the link at the top of the README and on your resume.
