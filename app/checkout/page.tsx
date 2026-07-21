"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowLeft, LockKeyhole } from "lucide-react"
import { Header } from "@/components/kiddieboo/header"
import { Footer } from "@/components/kiddieboo/footer"
import { Button } from "@/components/ui/button"

export default function CheckoutPage() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  async function pay() {
    setLoading(true)
    setError("")
    try {
      const response = await fetch("/api/paystack/initialize", { method: "POST" })
      const body = await response.json()
      if (!response.ok || !body.authorizationUrl) throw new Error(body.error || "Could not start payment")
      window.location.assign(body.authorizationUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start payment")
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex flex-1 items-center justify-center px-4 py-16">
        <div className="w-full max-w-lg rounded-xl border border-border bg-card p-6 shadow-sm">
          <Button variant="ghost" size="sm" asChild className="mb-6">
            <Link href="/cart"><ArrowLeft className="mr-2 h-4 w-4" />Back to Cart</Link>
          </Button>
          <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
            <LockKeyhole className="h-6 w-6 text-primary" />
          </div>
          <h1 className="text-3xl font-extrabold">Secure checkout</h1>
          <p className="mt-3 text-muted-foreground">
            Your amount and stock are checked on our server. Your order is marked paid only after Paystack independently verifies the transaction.
          </p>
          {error && <p role="alert" className="mt-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
          <Button className="mt-6 w-full" size="lg" onClick={pay} disabled={loading}>
            {loading ? "Connecting to Paystack…" : "Pay securely with Paystack"}
          </Button>
          <p className="mt-4 text-center text-xs text-muted-foreground">Payment details are handled securely by Paystack.</p>
        </div>
      </main>
      <Footer />
    </div>
  )
}
