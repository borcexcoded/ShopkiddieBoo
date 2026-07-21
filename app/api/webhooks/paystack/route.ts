import { createHmac, timingSafeEqual } from "node:crypto"
import { settlePaystackOrder } from "@/lib/paystack-orders"

export async function POST(request: Request) {
  const rawBody = await request.text()
  const signature = request.headers.get("x-paystack-signature") || ""
  const secret = process.env.PAYSTACK_SECRET_KEY || ""
  const expected = createHmac("sha512", secret).update(rawBody).digest("hex")
  const valid = signature.length === expected.length && timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
  if (!secret || !valid) return new Response("Invalid signature", { status: 401 })

  try {
    const event = JSON.parse(rawBody)
    if (event.event === "charge.success" && event.data?.reference) await settlePaystackOrder(event.data.reference)
    return Response.json({ received: true })
  } catch (error) {
    console.error("Paystack webhook failed", error)
    return new Response("Webhook processing failed", { status: 500 })
  }
}
