export default function handler(req, res) {
  const inventory = {
    laptop: 12,
    headphones: 0,
    tablet: 8,
  };

  res.status(200).json({
    source: "warehouse",
    inventory: inventory,
    updatedAt: new Date().toISOString(),
  });
}