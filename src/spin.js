const PRIZE_CONFIG = [
  { label: "100k", amount: 100000, maxCount: 1 },
  { label: "50k", amount: 50000, maxCount: 2 },
  { label: "40k", amount: 40000, maxCount: 3 },
  { label: "20k", amount: 20000, maxCount: 4 },
];

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

async function getRemainingMap(prisma) {
  const grouped = await prisma.spin.groupBy({
    by: ["prizeAmount"],
    _count: { prizeAmount: true },
  });

  const map = new Map();
  for (const g of grouped) map.set(g.prizeAmount, g._count.prizeAmount);
  return map;
}

async function getAvailablePrizes(prisma) {
  const countMap = await getRemainingMap(prisma);

  return PRIZE_CONFIG
    .map((p) => {
      const used = countMap.get(p.amount) || 0;
      const remaining = p.maxCount - used;
      return { ...p, remaining };
    })
    .filter((p) => p.remaining > 0);
}

module.exports = { PRIZE_CONFIG, normalizeEmail, getAvailablePrizes };
