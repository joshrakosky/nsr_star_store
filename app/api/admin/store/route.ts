import { NextRequest, NextResponse } from 'next/server'
import { fetchStoreOpen, setStoreOpen } from '@/lib/store-settings'

function msg(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message
  }
  return 'Request failed'
}

/** Current store open/closed flag. */
export async function GET() {
  try {
    const storeOpen = await fetchStoreOpen()
    return NextResponse.json({ store_open: storeOpen })
  } catch (error: unknown) {
    return NextResponse.json({ error: msg(error) }, { status: 500 })
  }
}

/** Admin toggles store open/closed. */
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json()
    if (typeof body.store_open !== 'boolean') {
      return NextResponse.json({ error: 'store_open boolean required' }, { status: 400 })
    }
    const storeOpen = await setStoreOpen(body.store_open)
    return NextResponse.json({ store_open: storeOpen })
  } catch (error: unknown) {
    return NextResponse.json({ error: msg(error) }, { status: 500 })
  }
}
