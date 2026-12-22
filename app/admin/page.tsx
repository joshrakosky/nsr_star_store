'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import * as XLSX from 'xlsx'
import NorthstarLogo from '@/components/NorthstarLogo'
import { buildOrderDetailRows, buildProductCountRows } from '@/lib/export-orders'
import { fetchAllRows } from '@/lib/fetch-all-rows'
import { formatStars } from '@/lib/products'
import { isAdminSession, setAdminSession } from '@/lib/session'
import { supabase } from '@/lib/supabase'
import { toNsrUser } from '@/lib/users'
import type { NsrUser, Order, OrderItem, OrderStatus } from '@/types'

type Tab = 'orders' | 'users'

const STATUSES: OrderStatus[] = ['Pending', 'Fulfillment', 'Delivered', 'Cancelled']
/** Roster can grow past 300; keep the Users table to one screen. */
const USER_PAGE_SIZE = 25

export default function AdminPage() {
  const router = useRouter()
  const [authed, setAuthed] = useState(false)
  const [tab, setTab] = useState<Tab>('orders')
  const [orders, setOrders] = useState<Order[]>([])
  const [items, setItems] = useState<OrderItem[]>([])
  const [users, setUsers] = useState<NsrUser[]>([])
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [search, setSearch] = useState('')
  /** Users tab search (email or name); separate from order search. */
  const [userSearch, setUserSearch] = useState('')
  const [userPage, setUserPage] = useState(1)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [viewOrder, setViewOrder] = useState<Order | null>(null)

  // New / edit user form
  const [editEmail, setEditEmail] = useState('')
  const [editName, setEditName] = useState('')
  const [editStars, setEditStars] = useState('10')
  const [editNote, setEditNote] = useState('')
  /** Shopper login gate — Open allows roster logins; Closed blocks them. */
  const [storeOpen, setStoreOpen] = useState(true)
  const [storeToggleBusy, setStoreToggleBusy] = useState(false)
  const [bulkAmount, setBulkAmount] = useState('5')
  const [bulkNote, setBulkNote] = useState('')
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false)

  useEffect(() => {
    if (!isAdminSession()) {
      router.replace('/')
      return
    }
    setAuthed(true)
  }, [router])

  const load = useCallback(async () => {
    setBusy(true)
    setMessage('')
    try {
      const [orderRows, itemRows, userRows, storeRes] = await Promise.all([
        fetchAllRows<Order>((from, to) =>
          supabase.from('nsr_orders').select('*').order('created_at', { ascending: false }).range(from, to)
        ),
        fetchAllRows<OrderItem>((from, to) =>
          supabase.from('nsr_order_items').select('*').range(from, to)
        ),
        fetchAllRows<Record<string, unknown>>((from, to) =>
          supabase.from('nsr_users').select('*').order('email').range(from, to)
        ),
        fetch('/api/admin/store').then((r) => r.json()),
      ])
      setOrders(orderRows)
      setItems(itemRows)
      setUsers(userRows.map(toNsrUser))
      if (typeof storeRes.store_open === 'boolean') {
        setStoreOpen(storeRes.store_open)
      }
    } catch (err) {
      console.error(err)
      setMessage('Failed to load admin data.')
    } finally {
      setBusy(false)
    }
  }, [])

  async function toggleStoreOpen() {
    const next = !storeOpen
    setStoreToggleBusy(true)
    setMessage('')
    try {
      const res = await fetch('/api/admin/store', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ store_open: next }),
      })
      const data = await res.json()
      if (!res.ok) {
        setMessage(data.error || 'Could not update store status.')
        return
      }
      setStoreOpen(!!data.store_open)
      setMessage(data.store_open ? 'Store is Open — shoppers can log in.' : 'Store is Closed — shopper logins blocked.')
    } catch (err) {
      console.error(err)
      setMessage('Could not update store status.')
    } finally {
      setStoreToggleBusy(false)
    }
  }

  useEffect(() => {
    if (authed) load()
  }, [authed, load])

  const itemsByOrder = useMemo(() => {
    const map = new Map<string, OrderItem[]>()
    for (const item of items) {
      const list = map.get(item.order_id) || []
      list.push(item)
      map.set(item.order_id, list)
    }
    return map
  }, [items])

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase()
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false
      if (!q) return true
      return (
        o.order_number.toLowerCase().includes(q) ||
        o.email.toLowerCase().includes(q) ||
        `${o.first_name} ${o.last_name}`.toLowerCase().includes(q)
      )
    })
  }, [orders, statusFilter, search])

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase()
    if (!q) return users
    return users.filter(
      (u) => u.email.toLowerCase().includes(q) || (u.name || '').toLowerCase().includes(q)
    )
  }, [users, userSearch])

  const userPageCount = Math.max(1, Math.ceil(filteredUsers.length / USER_PAGE_SIZE))
  const safeUserPage = Math.min(userPage, userPageCount)
  const pagedUsers = filteredUsers.slice(
    (safeUserPage - 1) * USER_PAGE_SIZE,
    safeUserPage * USER_PAGE_SIZE
  )
  const userRangeStart = filteredUsers.length === 0 ? 0 : (safeUserPage - 1) * USER_PAGE_SIZE + 1
  const userRangeEnd = Math.min(safeUserPage * USER_PAGE_SIZE, filteredUsers.length)

  // Keep the current page valid after search or roster changes.
  useEffect(() => {
    if (userPage !== safeUserPage) setUserPage(safeUserPage)
  }, [userPage, safeUserPage])

  async function setStatus(orderId: string, status: OrderStatus) {
    setBusy(true)
    try {
      const res = await fetch('/api/admin/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, status }),
      })
      const data = await res.json()
      if (!res.ok) {
        setMessage(data.error || 'Update failed')
        return
      }
      await load()
    } finally {
      setBusy(false)
    }
  }

  async function saveUser() {
    setBusy(true)
    setMessage('')
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: editEmail,
          name: editName,
          star_balance: Number(editStars),
          note: editNote || undefined,
          active: true,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setMessage(data.error || 'Save failed')
        return
      }
      setEditEmail('')
      setEditName('')
      setEditStars('10')
      setEditNote('')
      await load()
      setMessage(`Saved ${data.user.email} (${formatStars(data.user.star_balance)})`)
    } finally {
      setBusy(false)
    }
  }

  function fillUser(u: NsrUser) {
    setEditEmail(u.email)
    setEditName(u.name || '')
    setEditStars(String(u.star_balance))
    setEditNote('')
    setTab('users')
  }

  async function deactivateUser(id: string) {
    if (!confirm('Deactivate this user?')) return
    setBusy(true)
    try {
      await fetch(`/api/admin/users?id=${id}`, { method: 'DELETE' })
      await load()
    } finally {
      setBusy(false)
    }
  }

  const activeUserCount = users.filter((u) => u.active).length
  const bulkStars = Math.floor(Number(bulkAmount) || 0)

  function requestBulkAdd() {
    if (bulkStars < 1) {
      setMessage('Enter a whole number of stars to add (1 or more).')
      return
    }
    setBulkConfirmOpen(true)
  }

  async function confirmBulkAdd() {
    setBusy(true)
    setMessage('')
    try {
      const res = await fetch('/api/admin/users/bulk-stars', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: bulkStars,
          note: bulkNote || `Bulk add ${bulkStars} stars`,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setMessage(data.error || 'Bulk add failed')
        return
      }
      setBulkConfirmOpen(false)
      await load()
      setMessage(`Added ${data.amount} stars to ${data.users_updated} active users.`)
    } finally {
      setBusy(false)
    }
  }

  function exportExcel() {
    const detail = buildOrderDetailRows(orders, itemsByOrder)
    const counts = buildProductCountRows(items.filter((i) => {
      const o = orders.find((x) => x.id === i.order_id)
      return o && o.status !== 'Cancelled'
    }))
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(detail), 'Order Details')
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(counts), 'Product Counts')
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        users.map((u) => ({
          Email: u.email,
          Name: u.name || '',
          'Star Balance': u.star_balance,
          Active: u.active ? 'Y' : 'N',
        }))
      ),
      'Users'
    )
    XLSX.writeFile(wb, `nsr-star-export-${new Date().toISOString().slice(0, 10)}.xlsx`)
  }

  if (!authed) {
    return <main className="flex min-h-screen items-center justify-center text-[#435A7E]">Loading…</main>
  }

  return (
    <main className="min-h-screen" style={{ background: '#F4F7FA' }}>
      <header className="border-b border-[#A5BDD1]/40 bg-white px-4 py-3">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <NorthstarLogo size={40} showWordmark />
          <div className="flex flex-wrap items-center gap-2">
            {/* Open = shoppers can log in; Closed blocks /api/login (admin gate still works). */}
            <button
              type="button"
              role="switch"
              aria-checked={storeOpen}
              disabled={storeToggleBusy}
              onClick={toggleStoreOpen}
              className="flex items-center gap-2 rounded-lg border border-[#A5BDD1] bg-white px-3 py-2 text-sm font-semibold text-[#435A7E] disabled:opacity-50"
              title={storeOpen ? 'Store is open to shoppers' : 'Store is closed to shoppers'}
            >
              <span
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  storeOpen ? 'bg-[#D97437]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    storeOpen ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                />
              </span>
              <span>{storeOpen ? 'Open' : 'Closed'}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('orders')}
              className={`rounded-lg px-3 py-2 text-sm font-semibold ${tab === 'orders' ? 'bg-[#D97437] text-white' : 'bg-[#E8EEF4] text-[#435A7E]'}`}
            >
              Orders
            </button>
            <button
              type="button"
              onClick={() => setTab('users')}
              className={`rounded-lg px-3 py-2 text-sm font-semibold ${tab === 'users' ? 'bg-[#D97437] text-white' : 'bg-[#E8EEF4] text-[#435A7E]'}`}
            >
              Users
            </button>
            <button
              type="button"
              onClick={exportExcel}
              className="rounded-lg bg-[#435A7E] px-3 py-2 text-sm font-semibold text-white"
            >
              Export Excel
            </button>
            <button
              type="button"
              onClick={() => {
                setAdminSession(false)
                router.push('/')
              }}
              className="rounded-lg border border-[#435A7E]/40 px-3 py-2 text-sm text-[#435A7E]"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-6">
        {message && (
          <p className="mb-4 rounded-lg bg-[#E8EEF4] px-3 py-2 text-sm text-[#435A7E]">{message}</p>
        )}
        {busy && <p className="mb-2 text-sm text-[#435A7E]/70">Working…</p>}

        {tab === 'orders' && (
          <>
            <div className="mb-4 flex flex-wrap gap-2">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search orders…"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="all">All statuses</option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={load}
                className="rounded-lg bg-[#E8EEF4] px-3 py-2 text-sm text-[#435A7E]"
              >
                Refresh
              </button>
            </div>

            <div className="overflow-x-auto rounded-xl bg-white shadow">
              <table className="min-w-full text-left text-sm text-slate-800">
                <thead className="bg-slate-100 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Order</th>
                    <th className="px-3 py-2">Email</th>
                    <th className="px-3 py-2">Stars</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.map((o) => (
                    <tr key={o.id} className="border-t border-slate-100">
                      <td className="px-3 py-2 font-semibold">{o.order_number}</td>
                      <td className="px-3 py-2">
                        {o.first_name} {o.last_name}
                        <div className="text-xs text-slate-500">{o.email}</div>
                      </td>
                      <td className="px-3 py-2">{o.stars_spent}</td>
                      <td className="px-3 py-2">
                        <select
                          value={o.status}
                          disabled={o.status === 'Cancelled'}
                          onChange={(e) => setStatus(o.id, e.target.value as OrderStatus)}
                          className="rounded border border-slate-300 px-2 py-1"
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          className="text-[#435A7E] underline"
                          onClick={() => setViewOrder(o)}
                        >
                          Lines
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredOrders.length === 0 && (
                <p className="p-6 text-center text-slate-500">No orders yet.</p>
              )}
            </div>
          </>
        )}

        {tab === 'users' && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-6">
            <div className="rounded-xl bg-white p-5 shadow">
              <h2 className="font-display text-lg font-bold text-slate-900">Add / update user</h2>
              <p className="mb-3 text-sm text-slate-500">
                Set email + star balance. Existing emails update in place (ledger records the delta).
              </p>
              <div className="space-y-2">
                <input
                  placeholder="Email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
                <input
                  placeholder="Name"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Star balance"
                  value={editStars}
                  onChange={(e) => setEditStars(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
                <input
                  placeholder="Note (optional)"
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
                <button
                  type="button"
                  onClick={saveUser}
                  disabled={!editEmail}
                  className="w-full rounded-lg py-3 font-semibold text-white disabled:opacity-40"
                  style={{ background: '#D97437' }}
                >
                  Save user
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-white p-5 shadow">
              <h2 className="font-display text-lg font-bold text-slate-900">Add stars to all users</h2>
              <p className="mb-3 text-sm text-slate-500">
                Adds the same star count to every active roster user. You will confirm before it runs.
              </p>
              <div className="space-y-2">
                <input
                  type="number"
                  min={1}
                  placeholder="Stars to add"
                  value={bulkAmount}
                  onChange={(e) => setBulkAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
                <input
                  placeholder="Note (optional)"
                  value={bulkNote}
                  onChange={(e) => setBulkNote(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
                <button
                  type="button"
                  onClick={requestBulkAdd}
                  disabled={bulkStars < 1 || activeUserCount === 0}
                  className="w-full rounded-lg py-3 font-semibold text-white disabled:opacity-40"
                  style={{ background: '#435A7E', color: '#ffffff' }}
                >
                  Add to all active users
                </button>
              </div>
            </div>
            </div>

            <div className="overflow-hidden rounded-xl bg-white shadow">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-3">
                <input
                  value={userSearch}
                  onChange={(e) => {
                    setUserSearch(e.target.value)
                    setUserPage(1)
                  }}
                  placeholder="Search users…"
                  aria-label="Search users"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:max-w-xs"
                />
                <p className="text-xs text-slate-500">
                  {filteredUsers.length === 0
                    ? 'No matching users'
                    : `Showing ${userRangeStart}–${userRangeEnd} of ${filteredUsers.length}`}
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm text-slate-800">
                  <thead className="bg-slate-100 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Email</th>
                      <th className="px-3 py-2">Stars</th>
                      <th className="px-3 py-2">Active</th>
                      <th className="px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {pagedUsers.map((u) => (
                      <tr key={u.id} className="border-t border-slate-100">
                        <td className="px-3 py-2">
                          {u.email}
                          {u.name && <div className="text-xs text-slate-500">{u.name}</div>}
                        </td>
                        <td className="px-3 py-2 font-semibold">{u.star_balance}</td>
                        <td className="px-3 py-2">{u.active ? 'Y' : 'N'}</td>
                        <td className="px-3 py-2 space-x-2 whitespace-nowrap">
                          <button type="button" className="text-[#435A7E] underline" onClick={() => fillUser(u)}>
                            Edit
                          </button>
                          {u.active && (
                            <button
                              type="button"
                              className="text-red-600 underline"
                              onClick={() => deactivateUser(u.id)}
                            >
                              Off
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filteredUsers.length === 0 && (
                  <p className="p-6 text-center text-slate-500">No users match that search.</p>
                )}
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-2">
                <button
                  type="button"
                  disabled={safeUserPage <= 1}
                  onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="text-xs text-slate-500">
                  Page {safeUserPage} of {userPageCount}
                </span>
                <button
                  type="button"
                  disabled={safeUserPage >= userPageCount}
                  onClick={() => setUserPage((p) => Math.min(userPageCount, p + 1))}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {bulkConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <h3 className="font-display text-lg font-bold text-slate-900">Confirm bulk star add</h3>
            <p className="mt-2 text-sm text-slate-600">
              Add <strong>{bulkStars}</strong> stars to <strong>{activeUserCount}</strong> active users
              ({bulkStars * activeUserCount} stars total)?
            </p>
            {bulkNote.trim() && (
              <p className="mt-2 text-sm text-slate-500">Note: {bulkNote.trim()}</p>
            )}
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                className="flex-1 rounded-lg border border-slate-300 py-2 font-semibold text-slate-700"
                onClick={() => setBulkConfirmOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="flex-1 rounded-lg py-2 font-semibold text-white"
                style={{ background: '#D97437', color: '#ffffff' }}
                onClick={confirmBulkAdd}
                disabled={busy}
              >
                Confirm add
              </button>
            </div>
          </div>
        </div>
      )}

      {viewOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
            <h3 className="font-display text-lg font-bold text-slate-900">
              {viewOrder.order_number}
            </h3>
            <p className="text-sm text-slate-500">
              {viewOrder.shipping_name} · {viewOrder.shipping_address}, {viewOrder.shipping_city}
            </p>
            <ul className="mt-4 space-y-2 text-sm text-slate-800">
              {(itemsByOrder.get(viewOrder.id) || []).map((item) => (
                <li key={item.id} className="flex justify-between border-b border-slate-100 pb-2">
                  <span>
                    {item.product_name}
                    {item.size ? ` (${item.size})` : ''}
                    {item.logo ? ` · ${item.logo}` : ''} × {item.quantity}
                  </span>
                  <span>{item.line_stars}★</span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="mt-4 w-full rounded-lg border border-slate-300 py-2 font-semibold text-slate-700"
              onClick={() => setViewOrder(null)}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </main>
  )
}
