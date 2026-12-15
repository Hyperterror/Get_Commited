'use client'

import { useState } from 'react'
import { useAccount, useReadContract, useWriteContract, useWaitForTransactionReceipt } from 'wagmi'
import { formatEther, parseEther, isAddress } from 'viem'
import { motion, AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import { Swords, Plus, Clock, ArrowRight, X, AlertTriangle, Trophy, Shield } from 'lucide-react'
import Link from 'next/link'
import { CONTRACTS, GET_COMMITTED_ABI, DUEL_STATUS } from '@/lib/contracts'
import { GAS_LIMITS } from '@/lib/gas'
import { useNow } from '@/lib/use-now'

const DURATION_PRESETS = [
  { label: '25 min', seconds: 25 * 60 },
  { label: '1 hr',   seconds: 60 * 60 },
  { label: '2 hr',   seconds: 2 * 60 * 60 },
  { label: '4 hr',   seconds: 4 * 60 * 60 },
]
const STAKE_PRESETS = ['0.1', '0.5', '1.0', '2.0']

// ── Selector Chip ──────────────────────────────────────
function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} style={{
      padding: '6px 14px', borderRadius: 8, fontSize: '0.82rem', fontWeight: 500,
      cursor: 'pointer', transition: 'all 0.15s',
      background: active ? 'var(--sage)' : 'var(--surface2)',
      border: `1px solid ${active ? 'var(--sage-dark)' : 'var(--border)'}`,
      color: active ? '#fff' : 'var(--text-secondary)',
    }}>
      {children}
    </button>
  )
}

// ── Challenge Modal ────────────────────────────────────
function ChallengeModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [opponent, setOpponent] = useState('')
  const [durationSec, setDuration] = useState(60 * 60)
  const [stakeEth, setStake] = useState('1.0')
  const [step, setStep] = useState<'form' | 'confirm' | 'pending' | 'done'>('form')
  const [txHash, setTxHash] = useState<`0x${string}` | undefined>()
  const { writeContractAsync } = useWriteContract()
  useWaitForTransactionReceipt({ hash: txHash })

  async function handleConfirm() {
    try {
      setStep('pending')
      const hash = await writeContractAsync({
        address: CONTRACTS.GET_COMMITTED,
        abi: GET_COMMITTED_ABI,
        functionName: 'createDuel',
        args: [opponent as `0x${string}`, BigInt(durationSec)],
        value: parseEther(stakeEth),
        gas: GAS_LIMITS.CREATE_DUEL,
      })
      setTxHash(hash)
      setStep('done')
      toast.success('Challenge sent! Opponent has 24 hours to accept.')
      onCreated()
    } catch (err: any) {
      toast.error(err?.shortMessage ?? 'Transaction failed')
      setStep('form')
    }
  }

  function handleReview() {
    if (!opponent.trim() || !isAddress(opponent)) { toast.error('Enter a valid wallet address'); return }
    setStep('confirm')
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.3)', backdropFilter: 'blur(4px)' }} onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96 }}
        className="card"
        style={{ position: 'relative', width: '100%', maxWidth: 460, zIndex: 10, padding: 28 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Swords style={{ width: 18, height: 18, color: 'var(--sage)' }} />
            <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>Challenge Someone</h2>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 4 }}>
            <X style={{ width: 18, height: 18 }} />
          </button>
        </div>

        {(step === 'form' || step === 'confirm') && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Opponent */}
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 8 }}>
                Opponent Wallet Address
              </label>
              <input
                value={opponent}
                onChange={e => setOpponent(e.target.value)}
                placeholder="0x..."
                className="input"
                style={{ fontFamily: 'monospace', fontSize: '0.82rem' }}
                disabled={step === 'confirm'}
              />
            </div>

            {/* Duration */}
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 8 }}>Duration</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {DURATION_PRESETS.map(({ label, seconds }) => (
                  <Chip key={label} active={durationSec === seconds} onClick={() => setDuration(seconds)}>{label}</Chip>
                ))}
              </div>
            </div>

            {/* Stake */}
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 8 }}>Your Stake (MON)</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                {STAKE_PRESETS.map(s => (
                  <Chip key={s} active={stakeEth === s} onClick={() => setStake(s)}>{s} MON</Chip>
                ))}
              </div>
              <input
                type="number"
                value={stakeEth}
                onChange={e => setStake(e.target.value)}
                min="0.001"
                step="0.1"
                className="input"
                disabled={step === 'confirm'}
              />
            </div>

            {/* Confirm summary */}
            {step === 'confirm' && (
              <div style={{ background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 10, padding: '14px 16px' }}>
                {[
                  ['Opponent', `${opponent.slice(0, 10)}…${opponent.slice(-6)}`],
                  ['Duration', DURATION_PRESETS.find(d => d.seconds === durationSec)?.label ?? '—'],
                  ['Your Stake', `${stakeEth} MON`],
                  ['Opponent Must Match', `${stakeEth} MON`],
                  ['Winner Gets', `${(parseFloat(stakeEth) * 2).toFixed(2)} MON`],
                ].map(([k, v]) => (
                  <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', fontSize: '0.85rem', borderBottom: '1px solid var(--border)' }}>
                    <span style={{ color: 'var(--text-muted)' }}>{k}</span>
                    <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{v}</span>
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, padding: '10px 14px', borderRadius: 9, background: 'var(--amber-bg)', border: '1px solid #FDE68A', fontSize: '0.8rem', color: 'var(--amber)' }}>
              <AlertTriangle style={{ width: 15, height: 15, flexShrink: 0, marginTop: 1 }} />
              Opponent has 24h to accept. If they don't, you're fully refunded.
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn-secondary" style={{ flex: 1 }} onClick={() => step === 'confirm' ? setStep('form') : onClose()}>
                {step === 'confirm' ? 'Back' : 'Cancel'}
              </button>
              <button className="btn-primary" style={{ flex: 1 }} onClick={() => step === 'form' ? handleReview() : handleConfirm()}>
                {step === 'form' ? 'Review →' : 'Send Challenge'}
              </button>
            </div>
          </div>
        )}

        {step === 'pending' && (
          <div style={{ textAlign: 'center', padding: '32px 0' }}>
            <div style={{ width: 44, height: 44, borderRadius: '50%', border: '2px solid var(--sage)', borderTopColor: 'transparent', animation: 'spin 0.8s linear infinite', margin: '0 auto 16px' }} />
            <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
            <p style={{ color: 'var(--text-primary)', fontWeight: 500 }}>Sending challenge…</p>
          </div>
        )}

        {step === 'done' && (
          <div style={{ textAlign: 'center', padding: '32px 0' }}>
            <div style={{ fontSize: '2.5rem', marginBottom: 16 }}>⚔️</div>
            <p style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>Challenge Sent!</p>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: 20 }}>Your opponent has 24 hours to accept.</p>
            <button className="btn-primary" onClick={onClose}>Done</button>
          </div>
        )}
      </motion.div>
    </div>
  )
}

// ── Duel Card ──────────────────────────────────────────
function DuelCard({ duelId, myAddress }: { duelId: bigint; myAddress: string }) {
  const now = useNow()
  const { data: duel } = useReadContract({
    address: CONTRACTS.GET_COMMITTED,
    abi: GET_COMMITTED_ABI,
    functionName: 'duels',
    args: [duelId],
    query: { refetchInterval: 5000 },
  })

  if (!duel) return (
    <div className="card" style={{ padding: 20 }}>
      <div style={{ height: 14, background: 'var(--surface3)', borderRadius: 6, width: '60%', marginBottom: 10 }} />
      <div style={{ height: 12, background: 'var(--surface3)', borderRadius: 6, width: '40%' }} />
    </div>
  )

  const [id, challenger, opponent, stakeAmount, deadline, acceptDeadline, challengerFailed, opponentFailed, , , status] = duel
  const isChallenger = challenger.toLowerCase() === myAddress?.toLowerCase()
  const opponent_addr = isChallenger ? opponent : challenger
  const myFailed = isChallenger ? challengerFailed : opponentFailed

  const statusLabel = ['Pending ⏳', 'Active ⚔️', 'Settled ✅', 'Cancelled ❌'][status] ?? '—'
  const statusColors = ['var(--amber)', 'var(--green)', 'var(--sage-dark)', 'var(--text-muted)']

  const timeLeft = (ts: number) => {
    if (now === 0) return '…'
    const s = ts - now
    if (s <= 0) return 'Expired'
    const h = Math.floor(s / 3600)
    const m = Math.floor((s % 3600) / 60)
    return h > 0 ? `${h}h ${m}m` : `${m}m`
  }

  return (
    <motion.div className="card card-hover" style={{ padding: 20 }} whileHover={{ y: -2 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14, gap: 10 }}>
        <div>
          <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: 4 }}>
            {isChallenger ? 'You challenged' : 'Challenged by'}
          </p>
          <p style={{ fontFamily: 'monospace', fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-primary)' }}>
            {opponent_addr.slice(0, 10)}…{opponent_addr.slice(-6)}
          </p>
        </div>
        <span style={{
          fontSize: '0.75rem', fontWeight: 600, padding: '3px 10px', borderRadius: 999,
          background: statusColors[status] + '18', color: statusColors[status],
          border: `1px solid ${statusColors[status]}30`, flexShrink: 0,
        }}>{statusLabel}</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8, marginBottom: 14 }}>
        {[
          { label: 'Stake each', value: `${formatEther(stakeAmount)} MON`, color: 'var(--sage-dark)' },
          { label: 'Win', value: `${formatEther(stakeAmount * 2n)} MON`, color: 'var(--green)' },
          { label: status === 0 ? 'Accept by' : 'Deadline', value: timeLeft(status === 0 ? Number(acceptDeadline) : Number(deadline)), color: 'var(--text-secondary)' },
        ].map(({ label, value, color }) => (
          <div key={label} style={{ background: 'var(--surface2)', borderRadius: 8, padding: '8px 6px', textAlign: 'center' }}>
            <p style={{ fontSize: '0.9rem', fontWeight: 700, color }}>{value}</p>
            <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 2 }}>{label}</p>
          </div>
        ))}
      </div>

      <Link href={`/duels/${duelId}`} style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        fontSize: '0.82rem', color: 'var(--sage-dark)', fontWeight: 600, textDecoration: 'none',
      }}>
        View Duel
        <ArrowRight style={{ width: 14, height: 14 }} />
      </Link>
    </motion.div>
  )
}

// ── Page ──────────────────────────────────────────────
export default function DuelsPage() {
  const { address, isConnected } = useAccount()
  const [modalOpen, setModalOpen] = useState(false)

  const { data: duelIds, refetch } = useReadContract({
    address: CONTRACTS.GET_COMMITTED,
    abi: GET_COMMITTED_ABI,
    functionName: 'getUserDuelIds',
    args: [address ?? '0x0000000000000000000000000000000000000000'],
    query: { enabled: !!address, refetchInterval: 8000 },
  })

  const ids = (duelIds ?? []) as bigint[]

  if (!isConnected) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', padding: '0 16px', textAlign: 'center' }}>
        <div style={{ fontSize: '2.8rem', marginBottom: 16 }}>⚔️</div>
        <h2 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>Connect to Duel</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Connect your wallet to challenge someone to a 1v1 focus duel.</p>
      </div>
    )
  }

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: '40px 16px' }}>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 32, gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
            <Swords style={{ width: 22, height: 22, color: 'var(--sage)' }} />
            <h1 style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-primary)' }}>Focus Duels</h1>
          </div>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
            Challenge anyone to a 1v1 sprint. First to get distracted loses their stake.
          </p>
        </div>
        <button onClick={() => setModalOpen(true)} className="btn-primary" style={{ gap: 8 }}>
          <Plus style={{ width: 15, height: 15 }} />
          Challenge Someone
        </button>
      </div>

      {/* How it works strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12, marginBottom: 32 }}>
        {[
          { icon: '⚔️', title: 'Challenge', desc: 'Send a duel invite with equal stake. Opponent has 24h to accept.' },
          { icon: '🎯', title: 'Sprint', desc: 'Both focus simultaneously. Switch tabs or pick up phone = instant slash.' },
          { icon: '🏆', title: 'Winner Takes All', desc: 'First to fail loses both stakes. Draw? Each gets their MON back.' },
        ].map(({ icon, title, desc }) => (
          <div key={title} className="card" style={{ padding: '16px 18px' }}>
            <div style={{ fontSize: '1.4rem', marginBottom: 8 }}>{icon}</div>
            <p style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>{title}</p>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{desc}</p>
          </div>
        ))}
      </div>

      {/* Duel list */}
      {ids.length === 0 ? (
        <div className="card" style={{ padding: '64px 24px', textAlign: 'center' }}>
          <div style={{ fontSize: '2.5rem', marginBottom: 16 }}>⚔️</div>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>No duels yet</h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginBottom: 24 }}>
            Challenge someone to a 1v1 focus sprint and settle it on-chain.
          </p>
          <button onClick={() => setModalOpen(true)} className="btn-primary">
            Send Your First Challenge
          </button>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...ids].reverse().map(id => (
            <DuelCard key={id.toString()} duelId={id} myAddress={address ?? ''} />
          ))}
        </div>
      )}

      <AnimatePresence>
        {modalOpen && (
          <ChallengeModal
            onClose={() => setModalOpen(false)}
            onCreated={() => { refetch(); setModalOpen(false) }}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
