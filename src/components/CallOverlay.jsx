import { useState, useEffect } from 'react'
import {
  PhoneOff,
  Mic,
  MicOff,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  ShieldCheck,
} from 'lucide-react'
import { Avatar } from './Avatar'
import { formatDuration } from '../utils/helpers'

export function CallOverlay({ call, onHangUp }) {
  const [phase, setPhase] = useState('calling') // 'calling' | 'connected'
  const [elapsed, setElapsed] = useState(0)
  const [muted, setMuted] = useState(false)
  const [speaker, setSpeaker] = useState(true)
  const [camOn, setCamOn] = useState(call?.type === 'video')

  useEffect(() => {
    if (!call) return
    setPhase('calling')
    setElapsed(0)
    setMuted(false)
    setSpeaker(true)
    setCamOn(call.type === 'video')

    const connectTimer = setTimeout(() => {
      setPhase('connected')
    }, 2200)

    return () => clearTimeout(connectTimer)
  }, [call])

  useEffect(() => {
    if (phase !== 'connected') return
    const timer = setInterval(() => setElapsed((s) => s + 1), 1000)
    return () => clearInterval(timer)
  }, [phase])

  if (!call) return null

  return (
    <div className="call-overlay" role="dialog" aria-modal="true" aria-label="Call window">
      <div className={`call-card ${call.type === 'video' ? 'video' : ''}`}>
        <div className="call-encrypted">
          <ShieldCheck size={14} />
          <span>End-to-end encrypted {call.type} call</span>
        </div>

        <div className="call-center">
          <div className={`call-avatar-wrap ${phase === 'calling' ? 'ringing' : ''}`}>
            <Avatar
              name={call.name}
              src={call.avatarUrl}
              color={call.avatarColor}
              size={118}
            />
          </div>
          <h2 className="call-name">{call.name}</h2>
          <p className="call-status tabular-nums">
            {phase === 'calling' ? 'Ringing…' : formatDuration(elapsed)}
          </p>
        </div>

        <div className="call-controls">
          <button
            className={`call-ctrl ${muted ? 'toggled' : ''}`}
            onClick={() => setMuted((v) => !v)}
            aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
            title={muted ? 'Unmute' : 'Mute'}
          >
            {muted ? <MicOff size={21} /> : <Mic size={21} />}
          </button>

          {call.type === 'video' && (
            <button
              className={`call-ctrl ${!camOn ? 'toggled' : ''}`}
              onClick={() => setCamOn((v) => !v)}
              aria-label={camOn ? 'Turn off camera' : 'Turn on camera'}
              title={camOn ? 'Camera off' : 'Camera on'}
            >
              {camOn ? <Video size={21} /> : <VideoOff size={21} />}
            </button>
          )}

          <button
            className={`call-ctrl ${!speaker ? 'toggled' : ''}`}
            onClick={() => setSpeaker((v) => !v)}
            aria-label={speaker ? 'Mute speaker' : 'Enable speaker'}
            title={speaker ? 'Speaker on' : 'Speaker off'}
          >
            {speaker ? <Volume2 size={21} /> : <VolumeX size={21} />}
          </button>

          <button
            id="btn-hangup-call"
            className="call-ctrl hangup"
            onClick={() => onHangUp(call, phase === 'connected' ? elapsed : 0)}
            aria-label="End call"
            title="End call"
          >
            <PhoneOff size={22} />
          </button>
        </div>
      </div>
    </div>
  )
}
