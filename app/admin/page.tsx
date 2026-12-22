'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import * as XLSX from 'xlsx'
import NorthstarLogo from '@/components/NorthstarLogo'
import { buildOrderDetailRows, buildProductCountRows } from '@/lib/export-orders'
import { fetchAllRows } from '@/lib/fetch-all-rows'
import { formatStars } from '@/lib/products'
import { getUserRole, isAdminSession, setAdminSession } from '@/lib/session'
import { supabase } from '@/lib/supabase'
import { roleCanAccessAdmin, roleLabel, toNsrUser, USER_ROLES } from '@/lib/users'
import type { NsrUser, NsrUserRole, Order, OrderItem, OrderStatus } from '@/types'

type Tab = 'orders' | 'users' | 'settings'

const STATUSES: OrderStatus[] = ['Pending', 'Fulfillment', 'Delivered', 'Cancelled']
/** Roster can grow past 300; keep the Users table to one screen. */
const USER_PAGE_SIZE = 25
/** Small grow on hover for table and toolbar action buttons. */
const ACTION_HOVER = 'inline-flex transition-transform duration-150 hover:scale-110'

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
  /** Checked roster rows. Bulk edit unlocks at 2 or more. */
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([])
  const [bulkEditOpen, setBulkEditOpen] = useState(false)
  /** Blank bulk fields mean leave that value unchanged. */
  const [bulkStars, setBulkStars] = useState('')
  const [bulkRole, setBulkRole] = useState('')
  const [bulkActive, setBulkActive] = useState('')
  /** Add / edit user form opens from the Users toolbar or Edit action. */
  const [userFormOpen, setUserFormOpen] = useState(false)
  /** Inline star edit: click the Stars cell, then Enter or blur to save. */
  const [editingStarsId, setEditingStarsId] = useState<string | null>(null)
  const [starsDraft, setStarsDraft] = useState('')

  useEffect(() => {
    // Admin gate email, or a roster Manager. Employee role cannot open this page.
    if (!isAdminSession() && !roleCanAccessAdmin(getUserRole())) {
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
      setUserFormOpen(false)
    } finally {
      setBusy(false)
    }
  }

  function openAddUser() {
    setEditEmail('')
    setEditName('')
    setEditStars('10')
    setEditNote('')
    setUserFormOpen(true)
    setTab('users')
  }

  function fillUser(u: NsrUser) {
    setEditEmail(u.email)
    setEditName(u.name || '')
    setEditStars(String(u.star_balance))
    setEditNote('')
    setUserFormOpen(true)
    setTab('users')
  }

  /** Save one roster field from the users table without opening the full form. */
  async function patchUser(user: NsrUser, patch: { star_balance?: number; role?: NsrUserRole }) {
    setBusy(true)
    setMessage('')
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: user.email,
          name: user.name,
          star_balance: patch.star_balance ?? user.star_balance,
          role: patch.role ?? user.role,
          active: user.active,
          note: patch.star_balance != null ? 'Inline star edit' : 'Inline role edit',
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setMessage(data.error || 'Save failed')
        return
      }
      const saved = data.user as NsrUser
      setUsers((prev) => prev.map((row) => (row.id === saved.id ? saved : row)))
    } finally {
      setBusy(false)
      setEditingStarsId(null)
    }
  }

  async function commitStarsEdit(user: NsrUser) {
    if (editingStarsId !== user.id) return
    const next = Math.max(0, Math.floor(Number(starsDraft)))
    setEditingStarsId(null)
    if (!Number.isFinite(next) || next === user.star_balance) return
    await patchUser(user, { star_balance: next })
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

  const selectedCount = selectedUserIds.length
  const pageIds = pagedUsers.map((u) => u.id)
  const pageAllSelected = pageIds.length > 0 && pageIds.every((id) => selectedUserIds.includes(id))

  function toggleUserSelected(id: string) {
    setSelectedUserIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
  }

  /** Header checkbox selects or clears the users on the current page. */
  function togglePageSelected() {
    setSelectedUserIds((prev) => {
      if (pageAllSelected) return prev.filter((id) => !pageIds.includes(id))
      return Array.from(new Set([...prev, ...pageIds]))
    })
  }

  function openBulkEdit() {
    if (selectedCount < 2) return
    setBulkStars('')
    setBulkRole('')
    setBulkActive('')
    setBulkEditOpen(true)
  }

  async function saveBulkEdit() {
    const starValue = bulkStars.trim() === '' ? null : Math.max(0, Math.floor(Number(bulkStars)))
    if (starValue != null && !Number.isFinite(starValue)) {
      setMessage('Stars must be a whole number.')
      return
    }
    if (starValue == null && !bulkRole && !bulkActive) {
      setMessage('Choose stars, a role, or active status to update.')
      return
    }
    setBusy(true)
    setMessage('')
    try {
      const res = await fetch('/api/admin/users/bulk-edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ids: selectedUserIds,
          star_balance: starValue,
          role: bulkRole || undefined,
          active: bulkActive === '' ? undefined : bulkActive === 'active',
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setMessage(data.error || 'Bulk edit failed')
        return
      }
      setBulkEditOpen(false)
      setSelectedUserIds([])
      await load()
      // load() clears the banner, so set the result after the roster refresh.
      setMessage(`Updated ${data.users_updated} users.`)
    } finally {
      setBusy(false)
    }
  }

  const exportStamp = () => new Date().toISOString().slice(0, 10)

  /** Write one Excel workbook with a single sheet. */
  function downloadSheet(filename: string, sheetName: string, rows: Record<string, string | number>[]) {
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), sheetName)
    XLSX.writeFile(wb, filename)
  }

  function exportUsers() {
    downloadSheet(
      `nsr-users-${exportStamp()}.xlsx`,
      'Users',
      users.map((u) => ({
        Name: u.name || '',
        Email: u.email,
        'Star Balance': u.star_balance,
        Role: u.role,
        Active: u.active ? 'Y' : 'N',
      }))
    )
  }

  function exportOrders() {
    downloadSheet(`nsr-orders-${exportStamp()}.xlsx`, 'Orders', buildOrderDetailRows(orders, itemsByOrder))
  }

  function exportProductSales() {
    // Cancelled orders do not count toward product usage / sales quantity.
    const soldItems = items.filter((i) => {
      const o = orders.find((x) => x.id === i.order_id)
      return o && o.status !== 'Cancelled'
    })
    downloadSheet(`nsr-products-${exportStamp()}.xlsx`, 'Products', buildProductCountRows(soldItems))
  }

  if (!authed) {
    return <main className="flex min-h-screen items-center justify-center text-[#435A7E]">Loading…</main>
  }

  return (
    <main className="min-h-screen" style={{ background: '#F4F7FA' }}>
      <header className="border-b border-[#A5BDD1]/40 bg-white px-4 py-3">
        {/* Desktop: logo left, tabs centered, sign-out right. Mobile stacks so the logo stays readable. */}
        <div className="mx-auto flex max-w-6xl flex-col gap-3 md:grid md:grid-cols-[1fr_auto_1fr] md:items-center">
          <div className="flex items-center justify-between md:contents">
            <NorthstarLogo size={40} showWordmark />
            <div className="md:order-3 md:justify-self-end">
              <button
                type="button"
                aria-label="Sign out"
                title="Sign out"
                onClick={() => {
                  setAdminSession(false)
                  router.push('/')
                }}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#435A7E]/40 text-[#435A7E]"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M10 7V5a2 2 0 0 1 2-2h7v18h-7a2 2 0 0 1-2-2v-2"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                  <path
                    d="M15 12H3m0 0 3.5-3.5M3 12l3.5 3.5"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </div>
          </div>
          <div className="flex items-center justify-center gap-2 md:order-2">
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
              onClick={() => setTab('settings')}
              className={`rounded-lg px-3 py-2 text-sm font-semibold ${tab === 'settings' ? 'bg-[#D97437] text-white' : 'bg-[#E8EEF4] text-[#435A7E]'}`}
            >
              Settings
            </button>
            {/* Opens the shop so an admin can place an order when needed. */}
            <button
              type="button"
              onClick={() => router.push('/products')}
              className="rounded-lg bg-[#E8EEF4] px-3 py-2 text-sm font-semibold text-[#435A7E]"
            >
              Store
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
            <div className="mb-4 flex flex-wrap items-center gap-2">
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
              {/* Refresh sits on the filter row, top right — not inside the table card. */}
              <button
                type="button"
                onClick={load}
                disabled={busy}
                aria-label="Refresh orders"
                title="Refresh orders"
                className={`${ACTION_HOVER} ml-auto h-9 w-9 items-center justify-center rounded-lg bg-[#E8EEF4] text-[#435A7E] disabled:opacity-50`}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M20 12a8 8 0 1 1-2.2-5.5"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                  <path
                    d="M20 5v5h-5"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </div>

            <div className="overflow-hidden rounded-xl bg-white shadow">
              <div className="overflow-x-auto">
                <table className="min-w-full text-center text-sm text-slate-800">
                  <thead className="bg-slate-100 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2 text-center">Order</th>
                      <th className="px-3 py-2 text-center">Email</th>
                      <th className="px-3 py-2 text-center">Stars</th>
                      <th className="px-3 py-2 text-center">Status</th>
                      <th className="px-3 py-2 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map((o) => (
                      <tr key={o.id} className="border-t border-slate-100">
                        <td className="px-3 py-2 text-center font-semibold">{o.order_number}</td>
                        <td className="px-3 py-2 text-center">
                          {o.first_name} {o.last_name}
                          <div className="text-xs text-slate-500">{o.email}</div>
                        </td>
                        <td className="px-3 py-2 text-center">{o.stars_spent}</td>
                        <td className="px-3 py-2 text-center">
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
                        <td className="px-3 py-2 text-center">
                          <button
                            type="button"
                            className={`${ACTION_HOVER} text-[#435A7E] underline`}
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
            </div>
          </>
        )}

        {tab === 'users' && (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <input
                value={userSearch}
                onChange={(e) => {
                  setUserSearch(e.target.value)
                  setUserPage(1)
                  setSelectedUserIds([])
                }}
                placeholder="Search users…"
                aria-label="Search users"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
              <div className="ml-auto flex items-center gap-2">
                {/* Grey until 2 or more roster rows are checked. */}
                <button
                  type="button"
                  onClick={openBulkEdit}
                  disabled={selectedCount < 2 || busy}
                  aria-label="Bulk edit users"
                  title={selectedCount < 2 ? 'Select 2 or more users' : 'Bulk edit users'}
                  className={`h-9 w-9 items-center justify-center rounded-lg ${
                    selectedCount < 2
                      ? 'inline-flex cursor-not-allowed bg-slate-200 text-slate-400'
                      : `${ACTION_HOVER} bg-[#435A7E] text-white`
                  }`}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3z"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                    />
                    <path d="M13.5 6.5l3 3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                </button>
                {/* Add user mirrors the orders refresh control: icon, top right of the toolbar. */}
                <button
                  type="button"
                  onClick={openAddUser}
                  aria-label="Add user"
                  title="Add user"
                  className={`${ACTION_HOVER} h-9 w-9 items-center justify-center rounded-lg bg-[#D97437] text-white`}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl bg-white shadow">
              <div className="overflow-x-auto">
                <table className="min-w-full text-center text-sm text-slate-800">
                  <thead className="bg-slate-100 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2 text-center">
                        <input
                          type="checkbox"
                          checked={pageAllSelected}
                          onChange={togglePageSelected}
                          aria-label="Select users on this page"
                          className="h-4 w-4 accent-[#435A7E]"
                        />
                      </th>
                      <th className="px-3 py-2 text-center">Name</th>
                      <th className="px-3 py-2 text-center">Email</th>
                      <th className="px-3 py-2 text-center">Stars</th>
                      <th className="px-3 py-2 text-center">Role</th>
                      <th className="px-3 py-2 text-center">Active</th>
                      <th className="px-3 py-2 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedUsers.map((u) => (
                      <tr key={u.id} className="border-t border-slate-100">
                        <td className="px-3 py-2 text-center">
                          <input
                            type="checkbox"
                            checked={selectedUserIds.includes(u.id)}
                            onChange={() => toggleUserSelected(u.id)}
                            aria-label={`Select ${u.name || u.email}`}
                            className="h-4 w-4 accent-[#435A7E]"
                          />
                        </td>
                        <td className="px-3 py-2 text-center">{u.name || '—'}</td>
                        <td className="px-3 py-2 text-center">{u.email}</td>
                        <td className="px-3 py-2 text-center font-semibold">
                          {editingStarsId === u.id ? (
                            <input
                              type="number"
                              min={0}
                              autoFocus
                              value={starsDraft}
                              aria-label={`Stars for ${u.email}`}
                              onChange={(e) => setStarsDraft(e.target.value)}
                              onBlur={() => commitStarsEdit(u)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault()
                                  commitStarsEdit(u)
                                }
                                if (e.key === 'Escape') setEditingStarsId(null)
                              }}
                              className="w-16 rounded border border-slate-300 px-2 py-1 text-center"
                            />
                          ) : (
                            <button
                              type="button"
                              className={`${ACTION_HOVER} font-semibold text-slate-800`}
                              title="Click to edit stars"
                              onClick={() => {
                                setEditingStarsId(u.id)
                                setStarsDraft(String(u.star_balance))
                              }}
                            >
                              {u.star_balance}
                            </button>
                          )}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <select
                            value={u.role}
                            aria-label={`Role for ${u.email}`}
                            disabled={busy}
                            onChange={(e) => patchUser(u, { role: e.target.value as NsrUserRole })}
                            className="rounded border border-slate-300 px-2 py-1"
                          >
                            {USER_ROLES.map((role) => (
                              <option key={role} value={role}>
                                {roleLabel(role)}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2 text-center">{u.active ? 'Y' : 'N'}</td>
                        <td className="px-3 py-2 text-center space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            className={`${ACTION_HOVER} text-[#435A7E] underline`}
                            onClick={() => fillUser(u)}
                          >
                            Edit
                          </button>
                          {u.active && (
                            <button
                              type="button"
                              className={`${ACTION_HOVER} text-red-600 underline`}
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
                  className={`${ACTION_HOVER} rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 disabled:opacity-40`}
                >
                  Previous
                </button>
                <span className="text-center text-xs text-slate-500">
                  <span className="block">Page {safeUserPage} of {userPageCount}</span>
                  <span className="block">
                    {filteredUsers.length === 0
                      ? 'No matching users'
                      : `Showing ${userRangeStart}–${userRangeEnd} of ${filteredUsers.length}`}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={safeUserPage >= userPageCount}
                  onClick={() => setUserPage((p) => Math.min(userPageCount, p + 1))}
                  className={`${ACTION_HOVER} rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 disabled:opacity-40`}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}

        {tab === 'settings' && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl bg-white p-5 shadow">
              <h2 className="font-display text-lg font-bold text-slate-900">Store status</h2>
              <p className="mb-4 text-sm text-slate-500">
                Open lets roster shoppers log in. Closed blocks shopper logins; admin still works.
              </p>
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
            </div>

            <div className="rounded-xl bg-white p-5 shadow">
              <h2 className="font-display text-lg font-bold text-slate-900">Reports</h2>
              <p className="mb-4 text-sm text-slate-500">
                Download Excel files for the roster, orders, and product sales by quantity.
              </p>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={exportUsers}
                  className="w-full rounded-lg bg-[#435A7E] px-3 py-3 text-sm font-semibold text-white"
                >
                  Export users
                </button>
                <button
                  type="button"
                  onClick={exportOrders}
                  className="w-full rounded-lg bg-[#435A7E] px-3 py-3 text-sm font-semibold text-white"
                >
                  Export orders
                </button>
                <button
                  type="button"
                  onClick={exportProductSales}
                  className="w-full rounded-lg bg-[#435A7E] px-3 py-3 text-sm font-semibold text-white"
                >
                  Export products
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {userFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <h3 className="font-display text-lg font-bold text-slate-900">
              {editEmail && users.some((u) => u.email === editEmail.trim().toLowerCase())
                ? 'Update user'
                : 'Add user'}
            </h3>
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
            </div>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                className="flex-1 rounded-lg border border-slate-300 py-2 font-semibold text-slate-700"
                onClick={() => setUserFormOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveUser}
                disabled={!editEmail || busy}
                className="flex-1 rounded-lg py-2 font-semibold text-white disabled:opacity-40"
                style={{ background: '#D97437', color: '#ffffff' }}
              >
                Save user
              </button>
            </div>
          </div>
        </div>
      )}

      {bulkEditOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <h3 className="font-display text-lg font-bold text-slate-900">Bulk edit users</h3>
            <p className="mb-3 text-sm text-slate-500">
              Updating {selectedCount} users. Leave a field blank to keep each person’s current value.
            </p>
            <div className="space-y-2">
              <input
                type="number"
                min={0}
                placeholder="Stars (leave blank to keep)"
                value={bulkStars}
                onChange={(e) => setBulkStars(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
              <select
                value={bulkRole}
                onChange={(e) => setBulkRole(e.target.value)}
                aria-label="Role"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              >
                <option value="">Role (leave unchanged)</option>
                {USER_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {roleLabel(role)}
                  </option>
                ))}
              </select>
              <select
                value={bulkActive}
                onChange={(e) => setBulkActive(e.target.value)}
                aria-label="Active status"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              >
                <option value="">Active status (leave unchanged)</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                className="flex-1 rounded-lg border border-slate-300 py-2 font-semibold text-slate-700"
                onClick={() => setBulkEditOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveBulkEdit}
                disabled={busy}
                className="flex-1 rounded-lg py-2 font-semibold text-white disabled:opacity-40"
                style={{ background: '#D97437', color: '#ffffff' }}
              >
                Save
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
