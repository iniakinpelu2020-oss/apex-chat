import { Check, CheckCheck, Clock } from 'lucide-react'

export function Ticks({ status = 'read', size = 15 }) {
  if (status === 'pending') {
    return <Clock size={size - 2} className="tick tick-muted" aria-label="Sending" />
  }
  if (status === 'sent') {
    return <Check size={size} className="tick tick-muted" aria-label="Sent" />
  }
  if (status === 'delivered') {
    return <CheckCheck size={size} className="tick tick-muted" aria-label="Delivered" />
  }
  return <CheckCheck size={size} className="tick tick-read" aria-label="Read" />
}
