require("dotenv").config();
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const { PrismaClient } = require("@prisma/client");
const { z } = require("zod");

const { uploadImageBuffer } = require("./cloudinary");
const { PRIZE_CONFIG, normalizeEmail, getAvailablePrizes } = require("./spin");

const prisma = new PrismaClient();
const app = express();
app.use(cors());

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const SpinFields = z.object({
  email: z.string().email(),
  prizeAmount: z.number().int().positive(),
});

app.get("/api/health", (_, res) => res.json({ ok: true }));

app.get("/api/config", async (_, res) => {
  const available = await getAvailablePrizes(prisma);
  res.json({
    prizes: PRIZE_CONFIG.map(p => {
      const av = available.find(a => a.amount === p.amount);
      return {
        label: p.label,
        amount: p.amount,
        maxCount: p.maxCount,
        remaining: av ? av.remaining : 0
      };
    })
  });
});

app.post("/api/spin", upload.single("qrImage"), async (req, res) => {
  try {
    const parsed = SpinFields.safeParse({
      email: req.body.email,
      prizeAmount: Number(req.body.prizeAmount),
    });

    if (!parsed.success) {
      return res.status(400).json({ message: "Invalid data", issues: parsed.error.issues });
    }
    if (!req.file) {
      return res.status(400).json({ message: "qrImage file is required" });
    }

    const { email, prizeAmount } = parsed.data;
    const emailNorm = normalizeEmail(email);

    // Verify prize exists in config
    const prizeConfig = PRIZE_CONFIG.find(p => p.amount === prizeAmount);
    if (!prizeConfig) {
      return res.status(400).json({ message: "Invalid prize amount" });
    }

    const existed = await prisma.spin.findUnique({ where: { emailNorm } });
    if (existed) {
      return res.status(409).json({ message: "Email đã quay rồi", result: existed });
    }

    const mime = req.file.mimetype || "";
    if (!mime.startsWith("image/")) {
      return res.status(400).json({ message: "qrImage must be an image" });
    }

    // Upload image (outside tx)
    const safeBase = emailNorm.replace(/[^a-z0-9]+/g, "-").slice(0, 60);
    const uploadRes = await uploadImageBuffer(req.file.buffer, `${safeBase}-${Date.now()}`);

    // Transaction: re-check remaining for picked prize, then create
    const created = await prisma.$transaction(async (tx) => {
      // Check again count inside tx (race-safe)
      const used = await tx.spin.count({ where: { prizeAmount } });
      const remaining = prizeConfig.maxCount - used;

      if (remaining <= 0) {
        const err = new Error("PRIZE_SOLD_OUT");
        err.code = "PRIZE_SOLD_OUT";
        throw err;
      }

      // Create spin
      const spin = await tx.spin.create({
        data: {
          email,
          emailNorm,
          qrImageUrl: uploadRes.secure_url,
          prizeLabel: prizeConfig.label,
          prizeAmount: prizeAmount,
        },
      });

      return spin;
    });

    return res.json(created);

  } catch (err) {
    if (err?.code === "PRIZE_SOLD_OUT") {
      return res.status(409).json({
        code: "PRIZE_SOLD_OUT",
        message: "Giải vừa hết do có người quay trước. Vui lòng quay lại nhé!",
      });
    }

    console.error(err);
    return res.status(500).json({ message: "Server error" });
  }
});

app.get("/api/spins", async (req, res) => {
  const items = await prisma.spin.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      email: true,
      qrImageUrl: true,
      prizeLabel: true,
    }
  });
  res.json(items);
});

const port = Number(process.env.PORT || 3005);
app.listen(port, () => console.log(`🚀 Backend running http://localhost:${port}`));
