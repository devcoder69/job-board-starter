import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server.js";

async function startTestServer(savedPath) {
  const server = createApp({ savedPath });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

async function withTempSavedFile(fn) {
  const dir = await mkdtemp(join(tmpdir(), "job-board-saved-"));
  const savedPath = join(dir, "nested", "saved.json");
  try {
    await fn(savedPath);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("GET /api/saved returns an empty list initially", async () => {
  await withTempSavedFile(async (savedPath) => {
    const app = await startTestServer(savedPath);
    try {
      const res = await fetch(`${app.baseUrl}/api/saved`);
      assert.equal(res.status, 200);
      assert.deepEqual(await res.json(), []);
    } finally {
      await app.close();
    }
  });
});

test("POST /api/saved saves a valid job and returns it in GET /api/saved", async () => {
  await withTempSavedFile(async (savedPath) => {
    const app = await startTestServer(savedPath);
    try {
      const postRes = await fetch(`${app.baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobId: "j2" }),
      });
      assert.equal(postRes.status, 201);
      const saved = await postRes.json();
      assert.equal(saved.id, "j2");
      assert.equal(saved.company, "Kite Learning");

      const listRes = await fetch(`${app.baseUrl}/api/saved`);
      assert.equal(listRes.status, 200);
      const items = await listRes.json();
      assert.equal(items.length, 1);
      assert.equal(items[0].id, "j2");
      assert.equal(items[0].title, "Frontend Developer Intern");
    } finally {
      await app.close();
    }
  });
});

test("saving the same jobId twice keeps only one copy", async () => {
  await withTempSavedFile(async (savedPath) => {
    const app = await startTestServer(savedPath);
    try {
      const first = await fetch(`${app.baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobId: "j1" }),
      });
      assert.equal(first.status, 201);

      const second = await fetch(`${app.baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobId: "j1" }),
      });
      assert.equal(second.status, 200);

      const listRes = await fetch(`${app.baseUrl}/api/saved`);
      const items = await listRes.json();
      assert.deepEqual(items.map((j) => j.id), ["j1"]);
    } finally {
      await app.close();
    }
  });
});

test("POST /api/saved returns clear errors for unknown jobId or invalid payloads", async () => {
  await withTempSavedFile(async (savedPath) => {
    const app = await startTestServer(savedPath);
    try {
      const unknownRes = await fetch(`${app.baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobId: "does-not-exist" }),
      });
      assert.equal(unknownRes.status, 404);
      const unknownBody = await unknownRes.json();
      assert.equal(typeof unknownBody.error, "string");

      const missingRes = await fetch(`${app.baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      assert.equal(missingRes.status, 400);
      const missingBody = await missingRes.json();
      assert.equal(typeof missingBody.error, "string");

      const malformedRes = await fetch(`${app.baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{not-json",
      });
      assert.equal(malformedRes.status, 400);
      const malformedBody = await malformedRes.json();
      assert.equal(typeof malformedBody.error, "string");
    } finally {
      await app.close();
    }
  });
});

test("DELETE /api/saved/:jobId removes saved job and returns 404 for unknown/unsaved IDs", async () => {
  await withTempSavedFile(async (savedPath) => {
    const app = await startTestServer(savedPath);
    try {
      await fetch(`${app.baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobId: "j3" }),
      });

      const delRes = await fetch(`${app.baseUrl}/api/saved/j3`, { method: "DELETE" });
      assert.equal(delRes.status, 200);

      const listRes = await fetch(`${app.baseUrl}/api/saved`);
      assert.deepEqual(await listRes.json(), []);

      const missingDel = await fetch(`${app.baseUrl}/api/saved/j3`, { method: "DELETE" });
      assert.equal(missingDel.status, 404);
      const body = await missingDel.json();
      assert.equal(typeof body.error, "string");
    } finally {
      await app.close();
    }
  });
});

test("saved jobs persist across a fresh server instance reading the same JSON file", async () => {
  await withTempSavedFile(async (savedPath) => {
    const firstServer = await startTestServer(savedPath);
    try {
      const res = await fetch(`${firstServer.baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobId: "j6" }),
      });
      assert.equal(res.status, 201);
    } finally {
      await firstServer.close();
    }

    const secondServer = await startTestServer(savedPath);
    try {
      const res = await fetch(`${secondServer.baseUrl}/api/saved`);
      assert.equal(res.status, 200);
      const items = await res.json();
      assert.deepEqual(items.map((j) => j.id), ["j6"]);
    } finally {
      await secondServer.close();
    }
  });
});

test("rapid consecutive POST /api/saved requests do not lose updates", async () => {
  await withTempSavedFile(async (savedPath) => {
    const app = await startTestServer(savedPath);
    try {
      const ids = ["j1", "j2", "j3", "j4", "j5"];
      const responses = await Promise.all(
        ids.map((jobId) =>
          fetch(`${app.baseUrl}/api/saved`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ jobId }),
          })
        )
      );
      assert.ok(responses.every((r) => r.status === 201));

      const listRes = await fetch(`${app.baseUrl}/api/saved`);
      const items = await listRes.json();
      assert.deepEqual(items.map((j) => j.id).sort(), ids);
    } finally {
      await app.close();
    }
  });
});
