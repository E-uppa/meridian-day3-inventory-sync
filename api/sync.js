import fs from "fs";
import path from "path";

export default async function handler(req, res) {
  try {
    const protocol =
      req.headers["x-forwarded-proto"] ||
      (req.headers.host?.includes("localhost") ? "http" : "https");

    const warehouseUrl = `${protocol}://${req.headers.host}/api/warehouse`;

    const response = await fetch(warehouseUrl);

    if (!response.ok) {
      throw new Error(`Warehouse API returned ${response.status}`);
    }

    const data = await response.json();

    const cache = {
      inventory: data.inventory,
      lastUpdated: new Date().toISOString(),
    };

    const cachePath = path.join(process.cwd(), "data", "cache.json");

    fs.writeFileSync(cachePath, JSON.stringify(cache, null, 2));

    res.status(200).json({
      success: true,
      message: "Inventory cache updated successfully",
      inventory: cache.inventory,
      lastUpdated: cache.lastUpdated,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
}