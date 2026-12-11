import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { normalizeEmail, toNsrUser } from '@/lib/users'

/** Server-side roster lookup — avoids flaky browser→Supabase hangs on login. */
export async function POST(request: NextRequest) {
  try {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      return NextResponse.json({ error: 'Supabase is not configured.' }, { status: 500 })
    }

    const body = await request.json()
    const email = normalizeEmail(String(body.email || ''))
    if (!email || !email.includes('@')) {
      return NextResponse.json({ error: 'Enter a valid email.' }, { status: 400 })
    }

    const { data, error } = await supabase
      .from('nsr_users')
      .select('*')
      .eq('email', email)
      .eq('active', true)
      .maybeSingle()

    if (error) {
      console.error('login lookup error', error)
      return NextResponse.json({ error: 'Could not verify email.' }, { status: 500 })
    }
    if (!data) {
      return NextResponse.json(
        { error: 'That email is not on the Northstar roster. Ask an admin to add you.' },
        { status: 404 }
      )
    }

    const user = toNsrUser(data as Record<string, unknown>)
    return NextResponse.json({
      email: user.email,
      name: user.name,
      star_balance: user.star_balance,
    })
  } catch (err) {
    console.error('login error', err)
    return NextResponse.json({ error: 'Login failed. Please try again.' }, { status: 500 })
  }
}
