import fs from "fs";
import path from "path";

function getQueuePath() {
  return path.join(process.cwd(), "data", "print-queue.json");
}

function loadQueue() {
  return JSON.parse(fs.readFileSync(getQueuePath(), "utf8"));
}

function saveQueue(data) {
  fs.writeFileSync(
    getQueuePath(),
    JSON.stringify(data, null, 2)
  );
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed. Use POST."
    });
  }

  try {
    const queue = loadQueue();

    const queuedJob = queue.jobs.find(
      (job) => job.status === "QUEUED"
    );

    if (!queuedJob) {
      return res.status(200).json({
        success: true,
        message: "No queued print jobs."
      });
    }

    // Mark the job as being processed
    queuedJob.status = "PROCESSING";
    queuedJob.processingStartedAt = new Date().toISOString();

    saveQueue(queue);

    // Simulate the vendor printing the badge
    const webhookUrl =
      `${req.headers["x-forwarded-proto"] || "http"}://${req.headers.host}/api/webhook`;

    const webhookResponse = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        jobId: queuedJob.jobId,
        attendeeId: queuedJob.attendeeId,
        status: "COMPLETED"
      })
    });

    if (!webhookResponse.ok) {
      throw new Error(
        `Webhook returned ${webhookResponse.status}`
      );
    }

    return res.status(200).json({
      success: true,
      message: "Print job completed and webhook sent.",
      jobId: queuedJob.jobId,
      attendeeId: queuedJob.attendeeId
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
}