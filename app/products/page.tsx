'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import CatalogImage from '@/components/CatalogImage'
import NorthstarLogo from '@/components/NorthstarLogo'
import StarBalanceBadge from '@/components/StarBalanceBadge'
import { PRODUCT_LOGO_OPTIONS } from '@/lib/logos'
import {
  categoriesInCatalog,
  fetchActiveProducts,
  formatStars,
  productRequiresSize,
} from '@/lib/products'
import {
  cartItemCount,
  cartLineKey,
  cartStarTotal,
  getCachedStarBalance,
  getCart,
  getUserEmail,
  getUserName,
  isAdminSession,
  setAdminSession,
  setCachedStarBalance,
  setCart,
  setUserEmail,
  setUserName,
  setUserRole,
} from '@/lib/session'
import { fetchActiveUserByEmail, normalizeEmail, roleCanAccessAdmin } from '@/lib/users'
import type { CartLine, NsrProduct } from '@/types'

export default function ProductsPage() {
  const router = useRouter()
  const [email, setEmail] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [products, setProducts] = useState<NsrProduct[]>([])
  const [cart, setCartState] = useState<CartLine[]>([])
  const [balance, setBalance] = useState(0)
  const [displayName, setDisplayName] = useState<string | null>(null)
  /** Admin gate or an elevated roster role shows the Admin link. */
  const [canAdmin, setCanAdmin] = useState(false)
  /** Admin gate has no wallet; shop as a roster email to place an order. */
  const [shopAs, setShopAs] = useState('')
  const [shopError, setShopError] = useState('')
  const [shopBusy, setShopBusy] = useState(false)
  const [category, setCategory] = useState('all')
  /** Exact star cost filter; 'all' shows every cost. */
  const [starFilter, setStarFilter] = useState('all')
  const [affordableOnly, setAffordableOnly] = useState(true)
  const [search, setSearch] = useState('')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [modalProduct, setModalProduct] = useState<NsrProduct | null>(null)
  const [pickSize, setPickSize] = useState('')
  const [pickLogo, setPickLogo] = useState<string>(PRODUCT_LOGO_OPTIONS[0])
  const [pickQty, setPickQty] = useState(1)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    const stored = getUserEmail()
    // Admin shortcut can open the store before a roster wallet is chosen.
    if (!stored && !isAdminSession()) {
      router.replace('/')
      return
    }
    setEmail(stored)
    setCanAdmin(isAdminSession())
    setReady(true)
  }, [router])

  /** Use a roster wallet so the admin gate can add items and check out. */
  async function startShopAs(e: FormEvent) {
    e.preventDefault()
    setShopError('')
    const normalized = normalizeEmail(shopAs)
    if (!normalized.includes('@')) {
      setShopError('Enter a roster email.')
      return
    }
    setShopBusy(true)
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalized }),
      })
      const data = await res.json()
      if (!res.ok) {
        setShopError(data.error || 'That email is not on the roster.')
        return
      }
      setUserEmail(data.email)
      setUserName(data.name)
      setCachedStarBalance(Number(data.star_balance) || 0)
      setUserRole(data.role)
      setAdminSession(true)
      setEmail(data.email)
    } catch (err) {
      console.error(err)
      setShopError('Could not open that roster wallet.')
    } finally {
      setShopBusy(false)
    }
  }

  useEffect(() => {
    if (!ready || !email) return
    setCartState(getCart())
    setDisplayName(getUserName())
    const cached = getCachedStarBalance()
    if (cached != null) setBalance(cached)

    ;(async () => {
      try {
        const [catalog, user] = await Promise.all([
          fetchActiveProducts(),
          fetchActiveUserByEmail(email),
        ])
        setProducts(catalog)
        if (user) {
          setBalance(user.star_balance)
          setCachedStarBalance(user.star_balance)
          setUserRole(user.role)
          const elevated = roleCanAccessAdmin(user.role)
          // Keep the admin-gate session while shopping as a roster user.
          setCanAdmin(elevated || isAdminSession())
          if (elevated) setAdminSession(true)
          if (user.name) {
            setDisplayName(user.name)
            setUserName(user.name)
          }
        }
      } catch (err) {
        console.error(err)
        setLoadError('Could not load catalog.')
      }
    })()
  }, [ready, email])

  const remaining = Math.max(0, balance - cartStarTotal(cart))
  const categories = useMemo(() => categoriesInCatalog(products), [products])
  const starOptions = useMemo(() => {
    const set = new Set(products.map((p) => p.star_cost))
    return Array.from(set).sort((a, b) => a - b)
  }, [products])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    const starCost = starFilter === 'all' ? null : Number(starFilter)
    return products.filter((p) => {
      if (category !== 'all' && p.category !== category) return false
      if (starCost != null && p.star_cost !== starCost) return false
      if (affordableOnly && p.star_cost > remaining) return false
      if (q) {
        const hay = `${p.name} ${p.sku} ${p.brand || ''} ${p.category}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [products, category, starFilter, affordableOnly, remaining, search])

  function persistCart(next: CartLine[]) {
    setCartState(next)
    setCart(next)
  }

  function openProduct(p: NsrProduct) {
    setModalProduct(p)
    setPickSize(p.available_sizes?.[0] || '')
    setPickLogo(PRODUCT_LOGO_OPTIONS[0])
    setPickQty(1)
  }

  function addToCart() {
    if (!modalProduct) return
    if (productRequiresSize(modalProduct) && !pickSize) return
    if (!pickLogo) return
    const line: CartLine = {
      productId: modalProduct.id,
      name: modalProduct.name,
      sku: modalProduct.sku,
      imageUrl: modalProduct.image_url || '',
      size: productRequiresSize(modalProduct) ? pickSize : undefined,
      logo: pickLogo,
      unitStars: modalProduct.star_cost,
      qty: pickQty,
    }
    const key = cartLineKey(line)
    const next = [...cart]
    const idx = next.findIndex((l) => cartLineKey(l) === key)
    if (idx >= 0) {
      next[idx] = { ...next[idx], qty: next[idx].qty + pickQty }
    } else {
      next.push(line)
    }
    const total = cartStarTotal(next)
    if (total > balance) {
      alert(`Not enough stars. Cart would be ${total}; you have ${balance}.`)
      return
    }
    persistCart(next)
    setModalProduct(null)
  }

  function updateQty(key: string, qty: number) {
    let next = cart.map((l) => (cartLineKey(l) === key ? { ...l, qty } : l))
    next = next.filter((l) => l.qty > 0)
    if (cartStarTotal(next) > balance) {
      alert('Not enough stars for that quantity.')
      return
    }
    persistCart(next)
  }

  if (!ready) {
    return (
      <main className="flex min-h-screen items-center justify-center text-[#435A7E]">
        Loading…
      </main>
    )
  }

  if (!email) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4" style={{ background: '#F4F7FA' }}>
        <form onSubmit={startShopAs} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
          <h1 className="font-display text-xl font-bold text-slate-900">Shop as a roster user</h1>
          <p className="mt-2 text-sm text-slate-500">
            The admin login has no star wallet. Enter a roster email to place an order.
          </p>
          <input
            value={shopAs}
            onChange={(e) => setShopAs(e.target.value)}
            placeholder="Roster email"
            aria-label="Roster email"
            className="mt-4 w-full rounded-lg border border-slate-300 px-3 py-2"
          />
          {shopError && (
            <p className="mt-2 text-sm text-red-600" role="alert">
              {shopError}
            </p>
          )}
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => router.push('/admin')}
              className="flex-1 rounded-lg border border-slate-300 py-2 font-semibold text-slate-700"
            >
              Back to admin
            </button>
            <button
              type="submit"
              disabled={shopBusy}
              className="flex-1 rounded-lg py-2 font-semibold text-white disabled:opacity-40"
              style={{ background: '#D97437', color: '#ffffff' }}
            >
              {shopBusy ? 'Checking…' : 'Open store'}
            </button>
          </div>
        </form>
      </main>
    )
  }

  return (
    <main className="min-h-screen" style={{ background: '#F4F7FA' }}>
      <header className="sticky top-0 z-20 border-b border-[#A5BDD1]/40 bg-white/95 backdrop-blur">
        {/* Phone/small tablet: logo + stars/cart only — Welcome name crowds the sticky header. */}
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 md:grid md:grid-cols-[1fr_auto_1fr]">
          <div className="justify-self-start">
            <NorthstarLogo size={44} showWordmark />
          </div>
          <h1 className="hidden justify-self-center text-center font-display text-lg font-bold text-[#435A7E] md:block md:text-2xl">
            {displayName ? `Welcome, ${displayName}` : 'Welcome'}
          </h1>
          <div className="flex items-center justify-end gap-3 text-sm text-[#435A7E] md:justify-self-end">
            {canAdmin && (
              <Link href="/admin" className="font-semibold underline">
                Admin
              </Link>
            )}
            <StarBalanceBadge count={remaining} />
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="rounded-lg bg-[#435A7E] px-3 py-2 font-semibold text-white"
            >
              Cart ({cartItemCount(cart)})
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-6">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search…"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:max-w-xs"
            aria-label="Search catalog"
          />
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              aria-label="Category"
            >
              <option value="all">All categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={starFilter}
              onChange={(e) => setStarFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              aria-label="Stars"
            >
              <option value="all">All stars</option>
              {starOptions.map((n) => (
                <option key={n} value={String(n)}>
                  {formatStars(n)}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 rounded-lg border border-[#A5BDD1] bg-white px-3 py-2 text-sm text-[#435A7E]">
              <input
                type="checkbox"
                checked={affordableOnly}
                onChange={(e) => setAffordableOnly(e.target.checked)}
              />
              Affordable only
            </label>
          </div>
        </div>

        {loadError && <p className="mb-4 text-red-600">{loadError}</p>}

        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          {visible.map((p) => {
            const unaffordable = p.star_cost > remaining
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => openProduct(p)}
                disabled={unaffordable && affordableOnly}
                className="group overflow-hidden rounded-xl bg-white text-left shadow transition disabled:opacity-50"
              >
                <div className="aspect-square overflow-hidden">
                  <CatalogImage
                    src={p.image_url}
                    alt={p.name}
                    className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-105"
                  />
                </div>
                <div className="p-3">
                  <div className="text-xs uppercase tracking-wide text-slate-500">{p.category}</div>
                  <div className="font-display font-semibold text-slate-900 line-clamp-2">{p.name}</div>
                  <div className="mt-1 text-sm font-semibold text-[#D97437]">{formatStars(p.star_cost)}</div>
                  {p.gender && <div className="text-xs text-slate-500">{p.gender}</div>}
                </div>
              </button>
            )
          })}
        </div>

        {visible.length === 0 && (
          <p className="mt-10 text-center text-[#435A7E]/80">
            No products match. Try another category or turn off “Affordable only”.
          </p>
        )}
      </div>

      {/* Add modal */}
      {modalProduct && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 p-4 sm:items-center">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <h2 className="font-display text-xl font-bold text-slate-900">{modalProduct.name}</h2>
            <p className="text-sm text-slate-500">
              {modalProduct.brand} · {formatStars(modalProduct.star_cost)}
            </p>
            {productRequiresSize(modalProduct) && (
              <label className="mt-4 block text-sm font-semibold text-slate-700">
                Size
                <select
                  value={pickSize}
                  onChange={(e) => setPickSize(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  {modalProduct.available_sizes!.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="mt-3 block text-sm font-semibold text-slate-700">
              Logo
              <select
                value={pickLogo}
                onChange={(e) => setPickLogo(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                aria-label="Logo"
              >
                {PRODUCT_LOGO_OPTIONS.map((logo) => (
                  <option key={logo} value={logo}>
                    {logo}
                  </option>
                ))}
              </select>
            </label>
            <label className="mt-3 block text-sm font-semibold text-slate-700">
              Qty
              <input
                type="number"
                min={1}
                value={pickQty}
                onChange={(e) => setPickQty(Math.max(1, Number(e.target.value) || 1))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setModalProduct(null)}
                className="flex-1 rounded-lg border border-slate-300 py-2 font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={addToCart}
                className="flex-1 rounded-lg py-2 font-semibold text-white"
                style={{ background: '#D97437' }}
              >
                Add to cart
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cart drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/40">
          <button
            type="button"
            className="flex-1"
            aria-label="Close cart"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <h2 className="font-display text-lg font-bold text-slate-900">Cart</h2>
              <button type="button" onClick={() => setDrawerOpen(false)} className="text-slate-500">
                Close
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              {cart.length === 0 && <p className="text-slate-500">Cart is empty.</p>}
              {cart.map((line) => {
                const key = cartLineKey(line)
                return (
                  <div key={key} className="mb-4 border-b border-slate-100 pb-3">
                    <div className="font-semibold text-slate-900">{line.name}</div>
                    <div className="text-sm text-slate-500">
                      {line.size ? `Size ${line.size} · ` : ''}
                      {line.logo ? `Logo ${line.logo} · ` : ''}
                      {formatStars(line.unitStars)} each
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        value={line.qty}
                        onChange={(e) => updateQty(key, Math.max(0, Number(e.target.value) || 0))}
                        className="w-20 rounded border border-slate-300 px-2 py-1"
                      />
                      <span className="text-sm font-semibold text-[#D97437]">
                        {formatStars(line.unitStars * line.qty)}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
            <div className="border-t p-4">
              <div className="mb-3 flex justify-between font-semibold text-slate-900">
                <span>Total</span>
                <span>{formatStars(cartStarTotal(cart))}</span>
              </div>
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => router.push('/shipping')}
                className="w-full rounded-lg py-3 font-semibold text-white disabled:opacity-40"
                style={{ background: '#435A7E' }}
              >
                Continue to shipping
              </button>
            </div>
          </aside>
        </div>
      )}
    </main>
  )
}
