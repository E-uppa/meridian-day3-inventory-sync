import fs from "fs";
import path from "path";

function getQueuePath() {
  return path.join(process.cwd(), "data", "print-queue.json");
}

function loadQueue() {
  const filePath = getQueuePath();
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function saveQueue(data) {
  const filePath = getQueuePath();
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

export async function publishPrintJob(job) {
  const queue = loadQueue();

  queue.jobs.push({
    ...job,
    status: "QUEUED",
    createdAt: new Date().toISOString()
  });

  saveQueue(queue);

  return {
    success: true,
    jobId: job.jobId,
    status: "QUEUED"
  };
}

export function getQueuedJobs() {
  return loadQueue();
}