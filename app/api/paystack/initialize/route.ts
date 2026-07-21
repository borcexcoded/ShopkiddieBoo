import { randomBytes } from "node:crypto"
import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { initializePaystackPayment } from "@/lib/paystack"

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user?.email) return NextResponse.json({ error: "Please sign in to checkout" }, { status: 401 })

    const { data: cart, error } = await supabase
      .from("cart")
      .select("product_id, quantity, size, product:products(id, name, price, sale_price, size_inventory)")
      .eq("user_id", user.id)
    if (error || !cart?.length) return NextResponse.json({ error: "Your cart is empty" }, { status: 400 })

    const items = cart.map((line: any) => {
      const quantity = Number(line.quantity)
      const stock = Number(line.product?.size_inventory?.[line.size] ?? 0)
      const price = Number(line.product?.sale_price ?? line.product?.price)
      if (!line.product || !Number.isInteger(quantity) || quantity < 1 || !Number.isFinite(price)) throw new Error("Invalid cart item")
      if (!line.size || stock < quantity) throw new Error(`${line.product.name} (${line.size}) does not have enough stock`)
      return { product_id: line.product_id, name: line.product.name, size: line.size, qty: quantity, price }
    })
    const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0)
    const total = Number((subtotal + (subtotal > 50 ? 0 : 5.99)).toFixed(2))
    const reference = `KB-${Date.now()}-${randomBytes(6).toString("hex")}`
    const orderNumber = `ORD-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomBytes(3).toString("hex").toUpperCase()}`
    const name = String(user.user_metadata?.full_name || user.email.split("@")[0])
    const admin = createAdminClient()
    const { data: order, error: insertError } = await admin.from("orders").insert({
      order_number: orderNumber,
      user_id: user.id,
      customer_email: user.email,
      customer_name: name,
      status: "pending",
      payment_status: "pending",
      payment_provider: "paystack",
      paystack_reference: reference,
      currency: "GHS",
      items,
      total,
    }).select("id").single()
    if (insertError || !order) throw new Error(insertError?.message || "Could not create order")

    const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin
    try {
      const initialized = await initializePaystackPayment({
        email: user.email,
        amount: Math.round(total * 100),
        reference,
        callbackUrl: `${origin}/checkout/complete`,
        metadata: { order_id: order.id, user_id: user.id, order_number: orderNumber },
      })
      return NextResponse.json({ authorizationUrl: initialized.data.authorization_url, reference })
    } catch (paymentError) {
      await admin.from("orders").delete().eq("id", order.id).eq("payment_status", "pending")
      throw paymentError
    }
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Checkout failed" }, { status: 400 })
  }
}
