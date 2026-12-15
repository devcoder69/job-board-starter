// Persisting saved job IDs in a JSON file with serialized, atomic writes.
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_SAVED_PATH = fileURLToPath(new URL("../data/saved.json", import.meta.url));
const queues = new Map();
let tmpCounter = 0;

function resolvePath(filePath) {
  if (filePath instanceof URL) return fileURLToPath(filePath);
  return resolve(String(filePath));
}

function enqueue(filePath, task) {
  const prev = queues.get(filePath) ?? Promise.resolve();
  const next = prev.then(task, task);
  queues.set(filePath, next.catch(() => {}));
  return next;
}

async function readIds(filePath) {
  try {
    const raw = await readFile(filePath, "utf8");
    if (!raw.trim()) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : [];
  } catch (err) {
    if (err.code === "ENOENT") return [];
    throw err;
  }
}

async function writeIdsAtomic(filePath, ids) {
  await mkdir(dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${++tmpCounter}.tmp`;
  try {
    await writeFile(tmpPath, `${JSON.stringify(ids, null, 2)}\n`, "utf8");
    await rename(tmpPath, filePath);
  } catch (err) {
    await rm(tmpPath, { force: true }).catch(() => {});
    throw err;
  }
}

export function createSavedStore(filePath = DEFAULT_SAVED_PATH) {
  const targetPath = resolvePath(filePath);

  return {
    path: targetPath,

    listIds() {
      return enqueue(targetPath, () => readIds(targetPath));
    },

    saveId(jobId) {
      return enqueue(targetPath, async () => {
        const ids = await readIds(targetPath);
        if (ids.includes(jobId)) {
          return { added: false, ids };
        }
        const next = [...ids, jobId];
        await writeIdsAtomic(targetPath, next);
        return { added: true, ids: next };
      });
    },

    removeId(jobId) {
      return enqueue(targetPath, async () => {
        const ids = await readIds(targetPath);
        if (!ids.includes(jobId)) {
          return { removed: false, ids };
        }
        const next = ids.filter((id) => id !== jobId);
        await writeIdsAtomic(targetPath, next);
        return { removed: true, ids: next };
      });
    },
  };
}
