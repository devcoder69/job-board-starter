const list = document.getElementById("jobs");
const savedList = document.getElementById("saved-jobs");
const savedEmpty = document.getElementById("saved-empty");
const errorBox = document.getElementById("error");
const search = document.getElementById("search");

let currentJobs = [];
let savedJobs = [];

function showError(message) {
  errorBox.textContent = message;
  errorBox.hidden = false;
}

function clearError() {
  errorBox.textContent = "";
  errorBox.hidden = true;
}

function formatJob(job) {
  return `${job.title} at ${job.company}, ${job.location}. Rs ${job.stipend.toLocaleString("en-IN")} a month.`;
}

function createJobItem(job, buttonLabel, onClick, disabled = false) {
  const li = document.createElement("li");
  const text = document.createElement("span");
  text.textContent = formatJob(job);

  const button = document.createElement("button");
  button.type = "button";
  button.textContent = buttonLabel;
  button.disabled = disabled;
  button.addEventListener("click", onClick);

  li.append(text, button);
  return li;
}

function renderJobs() {
  const savedIds = new Set(savedJobs.map((job) => job.id));
  list.innerHTML = "";
  for (const job of currentJobs) {
    const isSaved = savedIds.has(job.id);
    list.append(createJobItem(job, isSaved ? "Saved" : "Save", () => saveJob(job.id), isSaved));
  }
}

function renderSavedJobs() {
  savedList.innerHTML = "";
  savedEmpty.hidden = savedJobs.length > 0;
  for (const job of savedJobs) {
    savedList.append(createJobItem(job, "Remove", () => removeJob(job.id)));
  }
}

async function fetchJson(url, options) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

async function loadSaved() {
  try {
    savedJobs = await fetchJson("/api/saved");
    clearError();
    renderSavedJobs();
    renderJobs();
  } catch (err) {
    showError(err.message);
  }
}

async function show(query = "") {
  try {
    currentJobs = await fetchJson(`/api/jobs?q=${encodeURIComponent(query)}`);
    clearError();
    renderJobs();
  } catch (err) {
    showError(err.message);
  }
}

async function saveJob(jobId) {
  try {
    const job = await fetchJson("/api/saved", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobId }),
    });
    clearError();
    if (!savedJobs.some((item) => item.id === job.id)) {
      savedJobs = [...savedJobs, job];
    }
    renderSavedJobs();
    renderJobs();
  } catch (err) {
    showError(err.message);
  }
}

async function removeJob(jobId) {
  try {
    await fetchJson(`/api/saved/${encodeURIComponent(jobId)}`, { method: "DELETE" });
    clearError();
    savedJobs = savedJobs.filter((job) => job.id !== jobId);
    renderSavedJobs();
    renderJobs();
  } catch (err) {
    showError(err.message);
  }
}

search.addEventListener("input", () => show(search.value));

await Promise.all([loadSaved(), show()]);
