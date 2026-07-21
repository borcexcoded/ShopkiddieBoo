import "server-only"

const PAYSTACK_API = "https://api.paystack.co"

export type PaystackTransaction = {
  status: boolean
  message: string
  data: {
    reference: string
    status: string
    amount: number
    currency: string
    customer?: { email?: string }
    metadata?: Record<string, unknown>
  }
}

function secretKey() {
  const key = process.env.PAYSTACK_SECRET_KEY
  if (!key) throw new Error("PAYSTACK_SECRET_KEY is not configured")
  return key
}

async function paystackFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${PAYSTACK_API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${secretKey()}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
    cache: "no-store",
  })
  const body = await response.json().catch(() => null)
  if (!response.ok || !body?.status) {
    throw new Error(body?.message || "Paystack request failed")
  }
  return body as T
}

export function initializePaystackPayment(input: {
  email: string
  amount: number
  reference: string
  callbackUrl: string
  metadata: Record<string, unknown>
}) {
  return paystackFetch<{ status: true; data: { authorization_url: string; access_code: string; reference: string } }>(
    "/transaction/initialize",
    {
      method: "POST",
      body: JSON.stringify({
        email: input.email,
        amount: input.amount,
        currency: "GHS",
        reference: input.reference,
        callback_url: input.callbackUrl,
        metadata: input.metadata,
      }),
    },
  )
}

export function verifyPaystackPayment(reference: string) {
  return paystackFetch<PaystackTransaction>(
    `/transaction/verify/${encodeURIComponent(reference)}`,
  )
}
