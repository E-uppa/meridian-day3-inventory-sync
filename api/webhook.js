import fs from "fs";
import path from "path";

function getAttendeesPath() {
  return path.join(
    process.cwd(),
    "data",
    "attendees.json"
  );
}

function getQueuePath() {
  return path.join(
    process.cwd(),
    "data",
    "print-queue.json"
  );
}

function loadJSON(filePath) {
  return JSON.parse(
    fs.readFileSync(filePath, "utf8")
  );
}

function saveJSON(filePath, data) {
  fs.writeFileSync(
    filePath,
    JSON.stringify(data, null, 2)
  );
}

export default function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed. Use POST."
    });
  }

  try {
    const {
      jobId,
      attendeeId,
      status
    } = req.body || {};

    if (!jobId || !attendeeId || !status) {
      return res.status(400).json({
        error: "jobId, attendeeId and status are required."
      });
    }

    const attendeesPath = getAttendeesPath();
    const queuePath = getQueuePath();

    const attendees = loadJSON(attendeesPath);
    const queue = loadJSON(queuePath);

    const attendee = attendees.attendees.find(
      (person) => person.id === attendeeId
    );

    if (!attendee) {
      return res.status(404).json({
        error: "Attendee not found."
      });
    }

    const job = queue.jobs.find(
      (item) => item.jobId === jobId
    );

    if (!job) {
      return res.status(404).json({
        error: "Print job not found."
      });
    }

    // Ignore duplicate webhook confirmations
    if (job.status === "COMPLETED") {
      return res.status(200).json({
        success: true,
        message: "Webhook already processed.",
        jobId
      });
    }

    if (status === "COMPLETED") {
      attendee.status = "CHECKED_IN";

      job.status = "COMPLETED";
      job.completedAt = new Date().toISOString();

      saveJSON(attendeesPath, attendees);
      saveJSON(queuePath, queue);

      return res.status(200).json({
        success: true,
        attendeeId,
        jobId,
        status: "CHECKED_IN",
        message: "Badge printing confirmed."
      });
    }

    return res.status(400).json({
      error: "Unsupported print status.",
      status
    });

  } catch (error) {
    return res.status(500).json({
      error: "Webhook processing failed.",
      details: error.message
    });
  }
}