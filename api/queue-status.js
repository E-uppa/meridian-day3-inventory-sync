import { getQueuedJobs } from "./queue.js";

export default function handler(req, res) {
  try {
    const queue = getQueuedJobs();

    res.status(200).json(queue);
  } catch (error) {
    res.status(500).json({
      error: "Unable to read print queue.",
      details: error.message
    });
  }
}