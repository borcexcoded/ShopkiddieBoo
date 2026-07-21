"use client"

import { Suspense, useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { CheckCircle, XCircle } from "lucide-react"
import { Header } from "@/components/kiddieboo/header"
import { Footer } from "@/components/kiddieboo/footer"
import { Button } from "@/components/ui/button"

function PaymentCompleteContent() {
  const params = useSearchParams()
  const [state, setState] = useState<"checking" | "success" | "error">("checking")
  const [message, setMessage] = useState("Confirming your payment with Paystack…")

  useEffect(() => {
    const reference = params.get("reference") || params.get("trxref")
    if (!reference) { setState("error"); setMessage("No payment reference was returned."); return }
    fetch("/api/paystack/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reference }),
    }).then(async (response) => {
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || "Payment could not be verified")
      setState("success")
      setMessage("Payment verified. Your order and inventory have been updated.")
    }).catch((error) => { setState("error"); setMessage(error.message) })
  }, [params])

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex flex-1 flex-col items-center justify-center gap-5 px-4 py-16 text-center">
        {state === "checking" && <div className="h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent" />}
        {state === "success" && <CheckCircle className="h-16 w-16 text-emerald-600" />}
        {state === "error" && <XCircle className="h-16 w-16 text-destructive" />}
        <h1 className="text-3xl font-extrabold">{state === "success" ? "Payment successful" : state === "error" ? "Payment not confirmed" : "Verifying payment"}</h1>
        <p className="max-w-md text-muted-foreground">{message}</p>
        {state !== "checking" && <div className="flex gap-3"><Button variant="outline" asChild><Link href="/track-order">Track order</Link></Button><Button asChild><Link href={state === "success" ? "/shop" : "/cart"}>{state === "success" ? "Continue shopping" : "Return to cart"}</Link></Button></div>}
      </main>
      <Footer />
    </div>
  )
}

export default function PaymentCompletePage() {
  return <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><div className="h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>}><PaymentCompleteContent /></Suspense>
}
