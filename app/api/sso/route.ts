import { NextRequest, NextResponse } from 'next/server'
import { fetchStoreOpen } from '@/lib/store-settings'
import { ensureSsoRosterUser, normalizeEmail } from '@/lib/users'

/**
 * First SSO visit lands here after the identity provider has verified the user.
 * Creates a roster row with DEFAULT_SSO_STARS when the email is new.
 * The shared secret stays on the server so the public email form cannot mint accounts.
 */
export async function POST(request: NextRequest) {
  try {
    const secret = process.env.NSR_SSO_SECRET
    if (!secret) {
      return NextResponse.json({ error: 'SSO is not connected yet.' }, { status: 503 })
    }

    const auth = request.headers.get('authorization') || ''
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: 'SSO identity was not verified.' }, { status: 401 })
    }

    const storeOpen = await fetchStoreOpen()
    if (!storeOpen) {
      return NextResponse.json(
        { error: 'The store is currently closed. Please check back later.' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const email = normalizeEmail(String(body.email || ''))
    const name = body.name != null ? String(body.name) : null
    if (!email || !email.includes('@')) {
      return NextResponse.json({ error: 'Enter a valid email.' }, { status: 400 })
    }

    const user = await ensureSsoRosterUser(email, name)
    if (!user.active) {
      return NextResponse.json({ error: 'That account is inactive.' }, { status: 403 })
    }

    return NextResponse.json({
      email: user.email,
      name: user.name,
      star_balance: user.star_balance,
      role: user.role,
    })
  } catch (err) {
    console.error('sso login error', err)
    return NextResponse.json({ error: 'SSO login failed. Please try again.' }, { status: 500 })
  }
}
