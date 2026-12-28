import { useEffect, useRef, useState } from 'react'
import {
  Phone,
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

export function CallOverlay({
  call,
  phase, // 'calling' | 'incoming' | 'connected'
  localStream,
  remoteStream,
  mediaError,
  onAccept,
  onReject,
  onHangUp,
  onToggleMute,
  onToggleCam,
  muted,
  camOn,
}) {
  const [speaker, setSpeaker] = useState(true)
  const [elapsed, setElapsed] = useState(0)
  const localVideoRef = useRef(null)
  const remoteVideoRef = useRef(null)
  const remoteAudioRef = useRef(null)

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream
    }
  }, [localStream])

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream
    }
    if (remoteAudioRef.current && remoteStream) {
      remoteAudioRef.current.srcObject = remoteStream
      remoteAudioRef.current.muted = !speaker
    }
  }, [remoteStream, speaker])

  useEffect(() => {
    if (phase !== 'connected') return
    const timer = setInterval(() => setElapsed((s) => s + 1), 1000)
    return () => {
      clearInterval(timer)
      setElapsed(0)
    }
  }, [phase])

  if (!call) return null

  const isVideo = call.type === 'video'
  const showRemoteVideo = isVideo && remoteStream && remoteStream.getVideoTracks().length > 0
  const showLocalVideo = isVideo && localStream && camOn && localStream.getVideoTracks().length > 0

  return (
    <div className="call-overlay" role="dialog" aria-modal="true" aria-label="Call window">
      <div className={`call-card ${isVideo ? 'video' : ''}`}>
        <audio ref={remoteAudioRef} autoPlay playsInline />

        {showRemoteVideo && (
          <video ref={remoteVideoRef} className="call-remote-video" autoPlay playsInline />
        )}

        {showLocalVideo && (
          <video
            ref={localVideoRef}
            className="call-local-video"
            autoPlay
            playsInline
            muted
          />
        )}

        <div className="call-encrypted">
          <ShieldCheck size={14} />
          <span>WebRTC encrypted {call.type} call</span>
        </div>

        <div className="call-center">
          {!showRemoteVideo && (
            <div className={`call-avatar-wrap ${phase !== 'connected' ? 'ringing' : ''}`}>
              <Avatar
                name={call.name}
                src={call.avatarUrl}
                color={call.avatarColor}
                size={112}
              />
            </div>
          )}
          <h2 className="call-name">{call.name}</h2>
          <p className="call-status tabular-nums">
            {phase === 'incoming'
              ? `Incoming ${call.type} call…`
              : phase === 'calling'
                ? 'Ringing…'
                : formatDuration(elapsed)}
          </p>
          {mediaError && <p className="call-media-note">{mediaError}</p>}
        </div>

        <div className="call-controls">
          {phase === 'incoming' ? (
            <>
              <button
                id="btn-reject-call"
                className="call-ctrl hangup"
                onClick={() => onReject(call)}
                aria-label="Decline call"
                title="Decline"
              >
                <PhoneOff size={22} />
              </button>
              <button
                id="btn-accept-call"
                className="call-ctrl accept"
                onClick={() => onAccept(call)}
                aria-label="Accept call"
                title="Answer"
              >
                <Phone size={22} />
              </button>
            </>
          ) : (
            <>
              <button
                className={`call-ctrl ${muted ? 'toggled' : ''}`}
                onClick={onToggleMute}
                aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
                title={muted ? 'Unmute' : 'Mute'}
              >
                {muted ? <MicOff size={21} /> : <Mic size={21} />}
              </button>

              {isVideo && (
                <button
                  className={`call-ctrl ${!camOn ? 'toggled' : ''}`}
                  onClick={onToggleCam}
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
            </>
          )}
        </div>
      </div>
    </div>
  )
}
