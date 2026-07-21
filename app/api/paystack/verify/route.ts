import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { settlePaystackOrder } from "@/lib/paystack-orders"

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    const { reference } = await request.json()
    const { data: owned } = await supabase.from("orders").select("id").eq("paystack_reference", reference).eq("user_id", user.id).single()
    if (!owned) return NextResponse.json({ error: "Order not found" }, { status: 404 })
    const order = await settlePaystackOrder(reference)
    return NextResponse.json({ success: true, order })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Verification failed" }, { status: 400 })
  }
}
