import fs from "fs";
import path from "path";

export default function handler(req, res) {
  const product = req.query.product?.toLowerCase();

  if (!product) {
    return res.status(400).json({
      error: "Please provide a product query.",
      example: "/api/stock?product=laptop",
    });
  }

  try {
    const cachePath = path.join(process.cwd(), "data", "cache.json");

    const cache = JSON.parse(fs.readFileSync(cachePath, "utf8"));

    const stock = cache.inventory[product];

    if (stock === undefined) {
      return res.status(404).json({
        error: "Product not found",
        product,
        lastUpdated: cache.lastUpdated,
      });
    }

    res.status(200).json({
      product,
      stock,
      available: stock > 0,
      lastUpdated: cache.lastUpdated,
    });
  } catch (error) {
    res.status(500).json({
      error: "Unable to read inventory cache",
      details: error.message,
    });
  }
}