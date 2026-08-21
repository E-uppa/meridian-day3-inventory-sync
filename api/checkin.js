import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { publishPrintJob } from "./queue.js";

function loadAttendees() {
  const filePath = path.join(process.cwd(), "data", "attendees.json");
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function saveAttendees(data) {
  const filePath = path.join(process.cwd(), "data", "attendees.json");
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed. Use POST."
    });
  }

  const { attendeeId } = req.body || {};

  if (!attendeeId) {
    return res.status(400).json({
      error: "attendeeId is required."
    });
  }

  try {
    const data = loadAttendees();

    const attendee = data.attendees.find(
      (person) => person.id === attendeeId
    );

    if (!attendee) {
      return res.status(404).json({
        error: "Attendee not found.",
        attendeeId
      });
    }

    // Duplicate-scan protection
    if (
      attendee.status === "PENDING" ||
      attendee.status === "CHECKED_IN"
    ) {
      return res.status(409).json({
        error: "Attendee has already been checked in or is currently pending.",
        attendeeId,
        name: attendee.name,
        status: attendee.status,
        jobId: attendee.jobId
      });
    }

    // Create a unique print job
    const jobId = randomUUID();

    // Mark attendee as pending BEFORE publishing the print request
    attendee.status = "PENDING";
    attendee.jobId = jobId;

    saveAttendees(data);

    // Publish asynchronous print request
    await publishPrintJob({
      jobId,
      attendeeId: attendee.id,
      attendeeName: attendee.name
    });

    return res.status(202).json({
      success: true,
      attendeeId: attendee.id,
      name: attendee.name,
      status: "PENDING",
      jobId,
      message: "Check-in accepted. Badge printing is pending."
    });
  } catch (error) {
    return res.status(500).json({
      error: "Check-in failed.",
      details: error.message
    });
  }
}
