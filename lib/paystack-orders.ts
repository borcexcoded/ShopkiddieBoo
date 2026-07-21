import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"
import { verifyPaystackPayment } from "@/lib/paystack"

export async function settlePaystackOrder(reference: string) {
  if (!/^[A-Za-z0-9._=-]{8,100}$/.test(reference)) throw new Error("Invalid payment reference")

  const supabase = createAdminClient()
  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("id, total, payment_status, paystack_reference, customer_email")
    .eq("paystack_reference", reference)
    .single()
  if (orderError || !order) throw new Error("Order not found")
  if (order.payment_status === "paid") return order

  const verified = await verifyPaystackPayment(reference)
  const expectedAmount = Math.round(Number(order.total) * 100)
  if (
    verified.data.status !== "success" ||
    verified.data.reference !== reference ||
    verified.data.currency !== "GHS" ||
    verified.data.amount !== expectedAmount ||
    verified.data.customer?.email?.toLowerCase() !== order.customer_email.toLowerCase()
  ) {
    throw new Error("Payment verification did not match this order")
  }

  const { data, error } = await supabase.rpc("complete_paystack_order", {
    p_reference: reference,
    p_amount_pesewas: verified.data.amount,
    p_currency: verified.data.currency,
  })
  if (error) throw new Error(error.message)
  return data
}
