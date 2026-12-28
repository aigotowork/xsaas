import "server-only"

import { isTurnstileEnabled } from "@xsaas/app/config/flags.ts"
import { getServerConfig } from "@xsaas/app/config/server.ts"

interface TurnstileResponse {
  success: boolean
  'error-codes'?: string[]
}

export async function validateTurnstileToken(token: string) {
  if (!(await isTurnstileEnabled())) {
    return true
  }

  const response = await fetch(
    'https://challenges.cloudflare.com/turnstile/v0/siteverify',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        secret: getServerConfig().turnstile.secretKey,
        response: token,
      }),
    }
  )

  if (!response.ok) {
    throw new Error(`Turnstile verification failed with HTTP ${response.status}`)
  }

  const data = await response.json() as TurnstileResponse

  return data.success
}
