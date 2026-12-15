'use client'

import { useParams } from 'next/navigation'
import { useAccount, useReadContract, useWriteContract } from 'wagmi'
import { formatEther, parseEther } from 'viem'
import { motion, AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import confetti from 'canvas-confetti'
import { Swords, Clock, Trophy, AlertTriangle, CheckCircle, XCircle, ExternalLink, Zap } from 'lucide-react'
import Link from 'next/link'
import { useState, useCallback, useEffect } from 'react'
import { CONTRACTS, GET_COMMITTED_ABI, DUEL_STATUS } from '@/lib/contracts'
import { GAS_LIMITS } from '@/lib/gas'
import { useNow } from '@/lib/use-now'
import { usePageVisibility, useDeviceMotion, useWakeLock, useSprintTimer } from '@/lib/mobile-apis'

// ── Spinner ────────────────────────────────────────────
const Spin = () => (
  <div style={{ width: 16, height: 16, borderRadius: '50%', border: '2px solid currentColor', borderTopColor: 'transparent', animation: 'spin 0.7s linear infinite' }} />
)

// ── Player card ────────────────────────────────────────
function PlayerCard({ label, address, failed, isYou }: {
  label: string; address: string; failed: boolean; isYou: boolean
}) {
  return (
    <div style={{
      flex: 1, padding: '16px 18px', borderRadius: 12,
      background: failed ? 'var(--red-bg)' : isYou ? 'var(--sage-faint)' : 'var(--surface2)',
      border: `1.5px solid ${failed ? '#F3C5C0' : isYou ? 'var(--sage-ring)' : 'var(--border)'}`,
      textAlign: 'center',
    }}>
      <p style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}{isYou ? ' (you)' : ''}</p>
      <p style={{ fontFamily: 'monospace', fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 10 }}>
        {address.slice(0, 8)}…{address.slice(-6)}
      </p>
      <div style={{ fontSize: '1.4rem' }}>{failed ? '💀' : '🎯'}</div>
      <p style={{ fontSize: '0.78rem', fontWeight: 600, marginTop: 6, color: failed ? 'var(--red)' : 'var(--green)' }}>
        {failed ? 'Slashed' : 'Focused'}
      </p>
    </div>
  )
}

export default function DuelDetailPage() {
  const params = useParams()
  const duelId = BigInt(params.id as string)
  const { address, isConnected } = useAccount()
  const [txPending, setTxPending] = useState(false)
  const [isSprintMode, setIsSprintMode] = useState(false)
  const [isSlashed, setIsSlashed] = useState(false)
  const [showSlashOverlay, setShowSlashOverlay] = useState(false)
  const now = useNow()

  const { data: duel, refetch } = useReadContract({
    address: CONTRACTS.GET_COMMITTED,
    abi: GET_COMMITTED_ABI,
    functionName: 'duels',
    args: [duelId],
    query: { refetchInterval: 4000 },
  })

  const { writeContractAsync } = useWriteContract()
  const { isLocked, acquire: acquireWakeLock, release: releaseWakeLock } = useWakeLock()

  if (!duel) return (
    <div style={{ maxWidth: 700, margin: '60px auto', textAlign: 'center', padding: '0 16px' }}>
      <div style={{ width: 36, height: 36, borderRadius: '50%', border: '2px solid var(--sage)', borderTopColor: 'transparent', animation: 'spin 0.8s linear infinite', margin: '0 auto 16px' }} />
      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
      <p style={{ color: 'var(--text-muted)' }}>Loading duel…</p>
    </div>
  )

  const [id, challenger, opponent, stakeAmount, deadline, acceptDeadline,
         challengerFailed, opponentFailed, challengerClaimed, opponentClaimed, status] = duel

  const myAddr = address?.toLowerCase() ?? ''
  const isChallenger = challenger.toLowerCase() === myAddr
  const isOpponent   = opponent.toLowerCase() === myAddr
  const isParticipant = isChallenger || isOpponent
  const myFailed     = isChallenger ? challengerFailed : opponentFailed
  const theirFailed  = isChallenger ? opponentFailed : challengerFailed
  const myClaimed    = isChallenger ? challengerClaimed : opponentClaimed

  const timeLeft = (ts: number) => {
    if (now === 0) return '…'
    const s = Number(ts) - now
    if (s <= 0) return 'Ended'
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60)
    return h > 0 ? `${h}h ${m}m left` : `${m}m left`
  }

  const statusLabel = ['Pending — awaiting acceptance', 'Active — sprint running', 'Settled', 'Cancelled'][status]
  const statusColor = ['var(--amber)', 'var(--green)', 'var(--sage-dark)', 'var(--text-muted)'][status]

  // ── Sprint mode slash handler ──────────────────────────
  const handleSlash = useCallback(async (reason: string) => {
    if (!isConnected || isSlashed || status !== 1) return
    setIsSlashed(true)
    setShowSlashOverlay(true)
    toast.error(`Slashed! ${reason}`)
    try {
      await writeContractAsync({
        address: CONTRACTS.GET_COMMITTED,
        abi: GET_COMMITTED_ABI,
        functionName: 'reportDuelFailure',
        args: [duelId, address!],
        gas: GAS_LIMITS.REPORT_DUEL_FAILURE,
      })
      toast.error('Stake forfeited — opponent wins.')
      refetch()
    } catch (err: any) {
      toast.error(err?.shortMessage ?? 'Failed to report')
    }
  }, [isConnected, isSlashed, status, duelId, address, writeContractAsync, refetch])

  const { isVisible } = usePageVisibility(
    isSprintMode && !isSlashed ? () => handleSlash('You switched tabs') : undefined
  )
  const { isPhoneDown } = useDeviceMotion(
    isSprintMode && !isSlashed ? () => handleSlash('Phone picked up') : undefined,
    isSprintMode && !isSlashed
  )
  const { remaining, formattedRemaining, isExpired } = useSprintTimer(Number(deadline) || 0)

  useEffect(() => {
    if (isExpired && isSprintMode && !isSlashed) {
      releaseWakeLock()
      confetti({ particleCount: 160, spread: 80, origin: { y: 0.5 }, colors: ['#5A7A5A', '#3D6B3D', '#B45309'] })
      toast.success('Duel timer ended! Settle the duel to claim your payout.')
      setIsSprintMode(false)
      refetch()
    }
  }, [isExpired, isSprintMode, isSlashed])

  // ── Tx helpers ─────────────────────────────────────────
  async function handleAccept() {
    setTxPending(true)
    try {
      await writeContractAsync({
        address: CONTRACTS.GET_COMMITTED,
        abi: GET_COMMITTED_ABI,
        functionName: 'acceptDuel',
        args: [duelId],
        value: stakeAmount,
        gas: GAS_LIMITS.ACCEPT_DUEL,
      })
      toast.success('Duel accepted! Sprint mode starts now — stay focused.')
      refetch()
    } catch (err: any) {
      toast.error(err?.shortMessage ?? 'Transaction failed')
    } finally { setTxPending(false) }
  }

  async function handleSettle() {
    setTxPending(true)
    try {
      await writeContractAsync({
        address: CONTRACTS.GET_COMMITTED,
        abi: GET_COMMITTED_ABI,
        functionName: 'settleDuel',
        args: [duelId],
        gas: GAS_LIMITS.SETTLE_DUEL,
      })
      toast.success('Duel settled!')
      refetch()
    } catch (err: any) {
      toast.error(err?.shortMessage ?? 'Settle failed')
    } finally { setTxPending(false) }
  }

  async function handleClaim() {
    setTxPending(true)
    try {
      await writeContractAsync({
        address: CONTRACTS.GET_COMMITTED,
        abi: GET_COMMITTED_ABI,
        functionName: 'claimDuelPayout',
        args: [duelId],
        gas: GAS_LIMITS.CLAIM_DUEL_PAYOUT,
      })
      const won = theirFailed
      if (won) confetti({ particleCount: 200, spread: 100, origin: { y: 0.5 }, colors: ['#5A7A5A', '#3D6B3D', '#B45309'] })
      toast.success(won ? `You won ${formatEther(stakeAmount * 2n)} MON!` : `Draw — ${formatEther(stakeAmount)} MON returned.`)
      refetch()
    } catch (err: any) {
      toast.error(err?.shortMessage ?? 'Claim failed')
    } finally { setTxPending(false) }
  }

  async function handleCancel() {
    setTxPending(true)
    try {
      await writeContractAsync({
        address: CONTRACTS.GET_COMMITTED,
        abi: GET_COMMITTED_ABI,
        functionName: 'cancelExpiredDuel',
        args: [duelId],
        gas: GAS_LIMITS.CANCEL_EXPIRED_DUEL,
      })
      toast.success('Duel cancelled — stake refunded.')
      refetch()
    } catch (err: any) {
      toast.error(err?.shortMessage ?? 'Cancel failed')
    } finally { setTxPending(false) }
  }

  return (
    <div style={{ maxWidth: 700, margin: '0 auto', padding: '40px 16px', display: 'flex', flexDirection: 'column', gap: 20 }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>

      {/* ── Slash overlay ──────────────────────────────── */}
      <AnimatePresence>
        {showSlashOverlay && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="focus-overlay slash-flash-overlay"
            style={{ position: 'fixed', inset: 0, zIndex: 40, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}
          >
            <motion.div initial={{ scale: 0.5, rotate: -10 }} animate={{ scale: 1, rotate: 0 }} style={{ fontSize: '5rem', marginBottom: 16 }}>⚡</motion.div>
            <h2 style={{ fontSize: '2.4rem', fontWeight: 900, color: 'var(--red)', marginBottom: 8 }}>SLASHED</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '1rem', marginBottom: 28 }}>Opponent wins the duel.</p>
            <button className="btn-danger" style={{ padding: '12px 28px' }} onClick={() => setShowSlashOverlay(false)}>Close</button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Header ─────────────────────────────────────── */}
      <div className="card" style={{ padding: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Swords style={{ width: 20, height: 20, color: 'var(--sage)' }} />
            <div>
              <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>Duel #{id.toString()}</p>
              <h1 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>1v1 Focus Duel</h1>
            </div>
          </div>
          <span style={{ fontSize: '0.8rem', fontWeight: 600, padding: '4px 12px', borderRadius: 999, background: statusColor + '18', color: statusColor, border: `1px solid ${statusColor}30` }}>
            {statusLabel}
          </span>
        </div>

        {/* Players */}
        <div style={{ display: 'flex', gap: 12, marginBottom: 20 }}>
          <PlayerCard label="Challenger" address={challenger} failed={challengerFailed} isYou={isChallenger} />
          <div style={{ display: 'flex', alignItems: 'center', flexShrink: 0, fontSize: '1.2rem', color: 'var(--text-muted)' }}>VS</div>
          <PlayerCard label="Opponent" address={opponent} failed={opponentFailed} isYou={isOpponent} />
        </div>

        {/* Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10 }}>
          {[
            { label: 'Stake each', value: `${formatEther(stakeAmount)} MON`, color: 'var(--sage-dark)' },
            { label: 'Winner gets', value: `${formatEther(stakeAmount * 2n)} MON`, color: 'var(--green)' },
            { label: status === 0 ? 'Accept by' : 'Deadline', value: timeLeft(status === 0 ? Number(acceptDeadline) : Number(deadline)), color: 'var(--text-secondary)' },
          ].map(({ label, value, color }) => (
            <div key={label} style={{ background: 'var(--surface2)', borderRadius: 10, padding: '10px 8px', textAlign: 'center' }}>
              <p style={{ fontSize: '1rem', fontWeight: 700, color }}>{value}</p>
              <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 3 }}>{label}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ── Sprint Mode (active duel) ───────────────────── */}
      {status === 1 && isParticipant && !myFailed && !isSlashed && (
        <div className="card" style={{ padding: 24 }}>
          {!isSprintMode ? (
            <div style={{ textAlign: 'center' }}>
              <p style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>Your duel is active</p>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: 20 }}>Start sprint mode to activate anti-cheat monitoring.</p>
              <button className="btn-primary" style={{ gap: 8 }} onClick={() => { setIsSprintMode(true); acquireWakeLock() }}>
                <Zap style={{ width: 15, height: 15 }} />
                Start Sprint Mode
              </button>
            </div>
          ) : (
            <div style={{ textAlign: 'center' }}>
              <p style={{ fontSize: '0.75rem', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 12 }}>Time Remaining</p>
              <div style={{ fontSize: 'clamp(3rem, 12vw, 5rem)', fontWeight: 900, fontFamily: 'monospace', color: 'var(--text-primary)', letterSpacing: '-0.03em', lineHeight: 1, marginBottom: 20 }}>
                {formattedRemaining}
              </div>

              {/* Status indicators */}
              <div style={{ display: 'flex', justifyContent: 'center', gap: 16, marginBottom: 20 }}>
                {[
                  { label: 'Tab', ok: isVisible,   okText: '✓', failText: '✗' },
                  { label: 'Phone', ok: isPhoneDown, okText: '✓', failText: '⚠' },
                ].map(({ label, ok, okText, failText }) => (
                  <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                    <span style={{ fontWeight: 700, color: ok ? 'var(--green)' : 'var(--red)' }}>{ok ? okText : failText}</span>
                    {label}
                  </div>
                ))}
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--sage)' }} className="pulse-sage" />
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Live</span>
                </div>
              </div>

              <button onClick={() => handleSlash('DEMO: Manual slash triggered')} className="btn-danger" style={{ gap: 8 }}>
                <AlertTriangle style={{ width: 14, height: 14 }} />
                DEMO: Trigger Slash
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── Actions card ───────────────────────────────── */}
      <div className="card" style={{ padding: 24 }}>
        <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 16 }}>Actions</h2>

        {/* Accept */}
        {status === 0 && isOpponent && (
          <div style={{ marginBottom: 12 }}>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: 10 }}>
              You've been challenged! Match the stake of <strong style={{ color: 'var(--text-primary)' }}>{formatEther(stakeAmount)} MON</strong> to accept.
            </p>
            <button id="accept-duel-btn" onClick={handleAccept} disabled={txPending} className="btn-primary" style={{ width: '100%', gap: 8 }}>
              {txPending ? <Spin /> : <Swords style={{ width: 15, height: 15 }} />}
              Accept Duel ({formatEther(stakeAmount)} MON)
            </button>
          </div>
        )}

        {/* Waiting for acceptance */}
        {status === 0 && isChallenger && (
          <div style={{ padding: '12px 16px', borderRadius: 10, background: 'var(--amber-bg)', border: '1px solid #FDE68A', fontSize: '0.875rem', color: 'var(--amber)', marginBottom: 12 }}>
            ⏳ Waiting for opponent to accept — {timeLeft(Number(acceptDeadline))} remaining.
          </div>
        )}

        {/* Settle after deadline */}
        {status === 1 && now > 0 && Number(deadline) <= now && (
          <button id="settle-duel-btn" onClick={handleSettle} disabled={txPending} className="btn-secondary" style={{ width: '100%', gap: 8, marginBottom: 10 }}>
            {txPending ? <Spin /> : <Trophy style={{ width: 15, height: 15 }} />}
            Settle Duel
          </button>
        )}

        {/* Claim */}
        {status === 2 && isParticipant && !myFailed && !myClaimed && (
          <button id="claim-duel-btn" onClick={handleClaim} disabled={txPending} className="btn-primary" style={{ width: '100%', gap: 8, background: 'var(--green)', borderColor: '#BBE0BB', marginBottom: 10 }}>
            {txPending ? <Spin /> : <Trophy style={{ width: 15, height: 15 }} />}
            Claim {theirFailed ? `${formatEther(stakeAmount * 2n)} MON (Win!)` : `${formatEther(stakeAmount)} MON (Draw)`}
          </button>
        )}

        {/* Loser state */}
        {status === 2 && isParticipant && myFailed && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 16px', borderRadius: 10, background: 'var(--red-bg)', border: '1px solid #F3C5C0', color: 'var(--red)', fontWeight: 600, fontSize: '0.875rem', marginBottom: 10 }}>
            <XCircle style={{ width: 16, height: 16 }} /> You were slashed — opponent wins.
          </div>
        )}

        {/* Already claimed */}
        {status === 2 && isParticipant && !myFailed && myClaimed && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 16px', borderRadius: 10, background: 'var(--green-bg)', border: '1px solid #BBE0BB', color: 'var(--green)', fontWeight: 600, fontSize: '0.875rem', marginBottom: 10 }}>
            <CheckCircle style={{ width: 16, height: 16 }} /> Payout claimed!
          </div>
        )}

        {/* Cancel expired */}
        {status === 0 && isChallenger && now > 0 && Number(acceptDeadline) < now && (
          <button onClick={handleCancel} disabled={txPending} className="btn-secondary" style={{ width: '100%', gap: 8 }}>
            {txPending ? <Spin /> : null}
            Cancel & Reclaim Stake
          </button>
        )}

        {!isConnected && (
          <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '10px 0', fontSize: '0.875rem' }}>
            Connect wallet to participate
          </p>
        )}
      </div>

      {/* ── Explorer links ──────────────────────────────── */}
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        {[challenger, opponent].map((addr, i) => (
          <a key={addr} href={`https://testnet.monadscan.com/address/${addr}`} target="_blank" rel="noopener noreferrer"
            style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.78rem', color: 'var(--sage-dark)', textDecoration: 'none' }}>
            <ExternalLink style={{ width: 12, height: 12 }} />
            {i === 0 ? 'Challenger' : 'Opponent'} on MonadScan
          </a>
        ))}
      </div>
    </div>
  )
}
