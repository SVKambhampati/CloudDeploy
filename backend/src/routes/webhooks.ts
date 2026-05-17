import { Router, Request, Response } from "express";
import { Webhook } from "svix";
import { prisma } from "../lib/prisma";

const router = Router();

// Clerk sends webhook events as raw JSON — we need the raw body to verify the signature
router.post(
  "/clerk",
  async (req: Request, res: Response) => {
    const secret = process.env.CLERK_WEBHOOK_SECRET;

    if (!secret) {
      res.status(500).json({ error: "Webhook secret not configured" });
      return;
    }

    const svixHeaders = {
      "svix-id": req.headers["svix-id"] as string,
      "svix-timestamp": req.headers["svix-timestamp"] as string,
      "svix-signature": req.headers["svix-signature"] as string,
    };

    let event: { type: string; data: Record<string, unknown> };

    try {
      const wh = new Webhook(secret);
      event = wh.verify(JSON.stringify(req.body), svixHeaders) as typeof event;
    } catch {
      res.status(400).json({ error: "Invalid webhook signature" });
      return;
    }

    const { type, data } = event;

    if (type === "user.created" || type === "user.updated") {
      const primaryEmail = (
        data.email_addresses as Array<{ email_address: string; id: string }>
      ).find((e) => e.id === data.primary_email_address_id);

      await prisma.user.upsert({
        where: { clerkId: data.id as string },
        update: {
          email: primaryEmail?.email_address ?? "",
          name: [data.first_name, data.last_name].filter(Boolean).join(" ") || null,
          imageUrl: (data.image_url as string) ?? null,
        },
        create: {
          clerkId: data.id as string,
          email: primaryEmail?.email_address ?? "",
          name: [data.first_name, data.last_name].filter(Boolean).join(" ") || null,
          imageUrl: (data.image_url as string) ?? null,
        },
      });
    }

    if (type === "user.deleted") {
      await prisma.user.deleteMany({ where: { clerkId: data.id as string } });
    }

    res.json({ received: true });
  }
);

export default router;
