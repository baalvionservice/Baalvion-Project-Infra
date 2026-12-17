"use client"

import React, { use, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  CheckCircle2,
  Package,
  ArrowRight,
  Truck,
  Loader2,
  XCircle
} from 'lucide-react'
import { NexusCard } from '@/components/ui/nexus-card'
import { NexusButton } from '@/components/ui/nexus-button'
import { useRouter } from 'next/navigation'
import { getOrder, listShipments, type Order, type Shipment } from '@/lib/api/orders'
import { MARKET_UNDERWORLD_STORE_ID, getStorePaymentSettings } from '@/lib/api/commerce'
import { getPointsWallet, payOrderWithPoints, usdToPoints, type PointsWallet } from '@/lib/api/points'
import Link from 'next/link'
import posthog from 'posthog-js'

export default function OrderConfirmationPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = use(params)
  const router = useRouter()
  const [order, setOrder] = useState<Order | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [shipments, setShipments] = useState<Shipment[]>([])
  const [wallet, setWallet] = useState<PointsWallet | null>(null)
  const [paying, setPaying] = useState(false)
  const [payError, setPayError] = useState<string | null>(null)

  useEffect(() => {
    getStorePaymentSettings()
      .then((s) => (s.paymentMode === 'points' ? getPointsWallet().then(setWallet) : undefined))
      .catch(() => {}) // signed out, or no wallet: the order still shows
  }, [])

  const payNow = async () => {
    setPaying(true)
    setPayError(null)
    try {
      await payOrderWithPoints(MARKET_UNDERWORLD_STORE_ID, orderId)
      setOrder(await getOrder(MARKET_UNDERWORLD_STORE_ID, orderId))
    } catch (e) {
      setPayError(e instanceof Error ? e.message : 'Could not pay this order')
    } finally {
      setPaying(false)
    }
  }

  useEffect(() => {
    // Tracking is extra: the order still shows if it cannot be read.
    listShipments(MARKET_UNDERWORLD_STORE_ID, orderId).then(setShipments).catch(() => {})
    getOrder(MARKET_UNDERWORLD_STORE_ID, orderId)
      .then((o) => {
        setOrder(o);
        
        // Prevent double tracking if the user refreshes the page
        const trackedKey = `tracked_order_${o.id}`;
        if (!sessionStorage.getItem(trackedKey)) {
          sessionStorage.setItem(trackedKey, 'true');
          try {
            posthog.capture("purchase_completed", { 
              order_id: o.id, 
              value: Number(o.totalAmount) 
            });
          } catch { /* analytics must never break confirmation */ }
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Order not found'))
      .finally(() => setLoading(false))
  }, [orderId])

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050508] text-white flex items-center justify-center gap-3 text-gray-500">
        <Loader2 className="w-5 h-5 animate-spin" /> Loading order…
      </div>
    )
  }

  if (error || !order) {
    return (
      <div className="min-h-screen bg-[#050508] text-white flex flex-col items-center justify-center gap-6 p-6 text-center">
        <XCircle className="w-16 h-16 text-red-400" />
        <p className="text-gray-400">{error || 'Order not found.'}</p>
        <NexusButton onClick={() => router.push('/')}>Return Home</NexusButton>
      </div>
    )
  }

  const itemCount = order.items.reduce((n, i) => n + i.quantity, 0);
  const closed = order.status === 'cancelled' || order.status === 'refunded';
  const paid = order.paymentStatus === 'paid';
  const heading = closed ? `Order ${order.status}` : paid ? 'Order Confirmed! 🎉' : 'Order placed, not paid yet';
  const reached = ['pending', 'confirmed', 'processing', 'shipped', 'delivered'].indexOf(order.status);
  const needed = wallet && !paid && !closed && order.currencyCode === 'USD' ? usdToPoints(Number(order.totalAmount), wallet.pointsPerUsd) : null;
  const steps = [
    { label: 'Seller Processing', done: reached >= 1 },
    { label: 'Shipped', done: reached >= 3 },
    { label: 'Delivered', done: reached >= 4 },
  ];

  return (
    <div className="min-h-screen bg-[#050508] text-white pt-32 pb-32">
      <div className="max-w-4xl mx-auto px-6 space-y-12">
        <div className="text-center space-y-6">
          <motion.div
            initial={{ scale: 0, rotate: -45 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', damping: 15 }}
            className="w-24 h-24 bg-emerald-500/10 rounded-3xl flex items-center justify-center text-[#00E676] mx-auto shadow-2xl shadow-emerald-500/20 border border-emerald-500/30"
          >
            <CheckCircle2 className="w-12 h-12" />
          </motion.div>
          <div className="space-y-2">
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight">{heading}</h1>
            <p className="text-gray-500 text-lg">
              {closed
                ? 'Nothing more will be sent for this order.'
                : paid
                  ? `Thank you for your purchase${order.shippingAddress?.firstName ? `, ${order.shippingAddress.firstName}` : ''}. Your invoice is under My money and orders.`
                  : 'The seller sends it after your payment is complete.'}
            </p>
          </div>
          <div className="font-mono text-sm bg-white/5 border border-white/5 px-6 py-2 rounded-full inline-block text-gray-400">
            Order: <span className="text-white font-bold">{order.orderNumber}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <NexusCard className="p-8 border-white/10 bg-white/[0.02] space-y-8">
            <h3 className="text-xl font-bold flex items-center gap-3"><Package className="w-5 h-5 text-blue-400" /> Order Details</h3>
            <div className="space-y-4">
              <div className="flex justify-between text-sm">
                <span className="text-gray-500 font-medium">Payment Status</span>
                <span className="font-bold capitalize">{order.paymentStatus}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500 font-medium">Total Amount</span>
                <span className="font-bold text-emerald-400">{order.totalAmount} {order.currencyCode}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500 font-medium">Items</span>
                <span className="font-bold">{itemCount} {itemCount === 1 ? 'Product' : 'Products'}</span>
              </div>
              <ul className="space-y-1 text-sm text-gray-300">
                {order.items.map((i, n) => <li key={n} className="flex justify-between gap-3"><span className="min-w-0 break-words">{i.name}</span><span className="text-gray-500">× {i.quantity}</span></li>)}
              </ul>
              {order.payments[0]?.transactionId && (
                <div className="pt-4 border-t border-white/5 text-xs font-mono text-gray-600 break-all">
                  TX: {order.payments[0].transactionId}
                </div>
              )}
            </div>
          </NexusCard>

          <NexusCard className="p-8 border-white/10 bg-white/[0.02] space-y-8">
            <h3 className="text-xl font-bold flex items-center gap-3"><Truck className="w-5 h-5 text-purple-400" /> Status</h3>
            <div className="space-y-6">
              <div className="relative pl-8 space-y-8 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-px before:bg-white/10">
                <div className="relative">
                  <div className="absolute -left-8 w-4 h-4 rounded-full bg-emerald-500 border-4 border-[#050508]" />
                  <div className="font-bold text-sm">Order Placed</div>
                  <div className="text-xs text-gray-500 uppercase">{new Date(order.createdAt).toLocaleString()}</div>
                </div>
                {closed ? (
                  <div className="relative">
                    <div className="absolute -left-8 w-4 h-4 rounded-full bg-red-500 border-4 border-[#050508]" />
                    <div className="font-bold text-sm capitalize">{order.status}</div>
                  </div>
                ) : steps.map((step) => (
                  <div key={step.label} className="relative">
                    <div className={`absolute -left-8 w-4 h-4 rounded-full border-4 border-[#050508] ${step.done ? 'bg-emerald-500' : 'bg-white/10'}`} />
                    <div className={`font-bold text-sm ${step.done ? '' : 'text-gray-500'}`}>{step.label}</div>
                  </div>
                ))}
              </div>
            </div>
          </NexusCard>
        </div>

        {wallet && needed != null && (
          <NexusCard className="p-8 border-white/10 bg-white/[0.02] space-y-4 text-center">
            <p className="text-sm text-gray-300">This order costs {needed.toLocaleString()} points. Your wallet has {wallet.points.toLocaleString()}.</p>
            {payError && <p role="alert" className="text-sm text-red-400">{payError}</p>}
            {wallet.points >= needed ? (
              <NexusButton onClick={payNow} disabled={paying}>{paying ? 'Paying…' : `Pay ${needed.toLocaleString()} points`}</NexusButton>
            ) : (
              <p className="text-sm text-amber-300">You need {(needed - wallet.points).toLocaleString()} more. <Link href="/wallet" className="underline text-white">Load your wallet</Link>, then come back to this order.</p>
            )}
          </NexusCard>
        )}

        {shipments.length > 0 && (
          <NexusCard className="p-8 border-white/10 bg-white/[0.02] space-y-4">
            <h3 className="text-xl font-bold">Tracking</h3>
            {shipments.map((shipment) => (
              <p key={shipment.id} className="text-sm text-gray-300 break-all">
                {shipment.carrier}: <span className="font-mono font-bold text-white">{shipment.trackingNumber || 'no number given'}</span>
              </p>
            ))}
          </NexusCard>
        )}

        <div className="text-center">
          <NexusButton onClick={() => router.push('/shop')} className="gap-2">
            Continue Shopping <ArrowRight className="w-4 h-4" />
          </NexusButton>
        </div>
      </div>
    </div>
  )
}
