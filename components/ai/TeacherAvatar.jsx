'use client'
import { GraduationCap } from 'lucide-react'

/** Animated teacher avatar. state: idle | listening | thinking | speaking */
export default function TeacherAvatar({ state = 'idle', size = 96 }) {
  return (
    <div className="relative flex items-center justify-center" style={{ width: size * 1.6, height: size * 1.6 }}>
      {state === 'speaking' && (
        <>
          <span className="absolute rounded-full bg-brand-orange/20 animate-ping" style={{ width: size * 1.35, height: size * 1.35 }} />
          <span className="absolute rounded-full bg-brand-orange/10 animate-pulse" style={{ width: size * 1.6, height: size * 1.6 }} />
        </>
      )}
      {state === 'listening' && (
        <span className="absolute rounded-full border-4 border-green-400/60 animate-pulse" style={{ width: size * 1.3, height: size * 1.3 }} />
      )}
      <div
        className={`relative rounded-full flex items-center justify-center shadow-lg transition-transform ${state === 'speaking' ? 'scale-105' : ''}`}
        style={{ width: size, height: size, background: 'linear-gradient(135deg, #FF4A13 0%, #B8563B 100%)' }}
      >
        <GraduationCap className="text-white" style={{ width: size * 0.5, height: size * 0.5 }} />
        {state === 'thinking' && (
          <span className="absolute -bottom-1 flex gap-1 bg-white rounded-full px-2 py-1 shadow">
            {[0, 1, 2].map((i) => (
              <span key={i} className="w-1.5 h-1.5 rounded-full bg-brand-orange animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />
            ))}
          </span>
        )}
      </div>
    </div>
  )
}
