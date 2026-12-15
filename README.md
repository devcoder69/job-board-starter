
```

## What is here

- `server.js`: the web server. `GET /api/jobs?q=` lists jobs, `GET /` serves the page.
- `lib/jobs.js`: reading and searching the jobs. Pure functions.
- `jobs.json`: the jobs.
- `public/`: the page and its script.
- `test/`: tests, using Node's built-in test runner.


## Saved Jobs Implementation

### What was built

- **Backend API (`server.js`):**
  - `GET /api/saved` returns the list of saved jobs hydrated with full job details from `jobs.json`.
  - `POST /api/saved` validates `{ "jobId": "..." }`, returns `400` or `404` JSON errors for invalid payloads or unknown IDs, and saves idempotently (`201` on new save, `200` if already saved).
  - `DELETE /api/saved/:jobId` removes a saved job or returns `404` if it is not saved.
- **JSON persistence (`lib/saved.js`):** Stores saved job IDs in `data/saved.json` (created automatically if missing, and configurable via `createApp({ savedPath })` or `SAVED_JOBS_PATH`), using a serialized per-file queue and atomic temp-file renames so concurrent writes do not corrupt or drop updates.
- **Frontend UI (`public/index.html`, `public/app.js`):** Added **Save** / **Saved** buttons on every job in the main list, a **Saved Jobs** section with **Remove** buttons, initial load sync via `GET /api/saved`, and inline error feedback on failed requests.
- **Tests (`test/saved.test.js`):** Added `node:test` integration tests covering initial empty state, saving, idempotency, error handling, deletion, persistence across server restarts, and concurrent `POST` requests using isolated temporary files.

### How to run it and the tests

Requires Node 20 or newer (no external packages):

```
npm start      # start the server and open http://localhost:3000
npm test       # run all tests in test/
```

