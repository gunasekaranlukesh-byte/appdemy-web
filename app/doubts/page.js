'use client'
import { Suspense, useState, useEffect, useRef } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { useAppStore } from '../../lib/store'
import { doubts, supabase } from '../../lib/supabase'
import { Send, ChevronRight, MessageCircle, Clock, CheckCircle, Plus, Mic } from 'lucide-react'

function DoubtsContent() {
  const { t } = useTranslation()
  const router = useRouter()
  const searchParams = useSearchParams()
  const sessionParam = searchParams.get('session')
  const { profile } = useAppStore()

  const [doubtList, setDoubtList] = useState([])
  const [activeSession, setActiveSession] = useState(null)
  const [messages, setMessages] = useState([])
  const [newMessage, setNewMessage] = useState('')
  const [newDoubt, setNewDoubt] = useState('')
  const [showNewForm, setShowNewForm] = useState(false)
  const [loading, setLoading] = useState(true)
  const messagesEndRef = useRef(null)
  const subscriptionRef = useRef(null)

  const isTeacher = ['teacher', 'admin', 'super_admin'].includes(profile?.role)

  useEffect(() => {
    const load = async () => {
      try {
        if (isTeacher) {
          const queue = await doubts.getTeacherQueue(profile.id)
          setDoubtList(queue || [])
        } else {
          const list = await doubts.getStudentDoubts(profile.id)
          setDoubtList(list || [])
        }
        if (sessionParam) {
          const { data: s } = await supabase.from('doubt_sessions').select('*, subjects(name_en, name_ta)').eq('id', sessionParam).maybeSingle()
          if (s) openSession(s)
        }
      } catch (err) {
        console.error('Doubts load error:', err)
      } finally {
        setLoading(false)
      }
    }
    if (profile?.id) load()
  }, [profile?.id])

  // Open a session
  const openSession = async (session) => {
    if (session.mode === 'ai' && !isTeacher) {
      router.push(`/ask?session=${session.id}`)
      return
    }
    setActiveSession(session)
    const msgs = await doubts.getMessages(session.id)
    setMessages(msgs || [])

    // Subscribe to real-time messages
    if (subscriptionRef.current) subscriptionRef.current.unsubscribe()
    subscriptionRef.current = doubts.subscribeToMessages(session.id, (payload) => {
      setMessages(prev => [...prev, payload.new])
    })
  }

  // Accept doubt (teacher)
  const handleAccept = async (doubt) => {
    await doubts.acceptDoubt(doubt.id, profile.id)
    openSession({ ...doubt, status: 'active', teacher_id: profile.id })
  }

  // Mark resolved (teacher or student)
  const handleResolve = async () => {
    if (!activeSession) return
    const { error } = await supabase
      .from('doubt_sessions')
      .update({ status: 'resolved', resolved_at: new Date().toISOString() })
      .eq('id', activeSession.id)
    if (!error) {
      setActiveSession({ ...activeSession, status: 'resolved' })
      setDoubtList((prev) => prev.map((d) => (d.id === activeSession.id ? { ...d, status: 'resolved' } : d)))
    }
  }

  // Send message
  const handleSend = async (e) => {
    e.preventDefault()
    if (!newMessage.trim() || !activeSession) return

    const content = newMessage.trim()
    setNewMessage('')
    const { error } = await doubts.sendMessage(activeSession.id, profile.id, content)
    if (error) setNewMessage(content)
  }

  // Create new doubt (student)
  const handleCreateDoubt = async (e) => {
    e.preventDefault()
    if (!newDoubt.trim()) return

    const { data } = await doubts.createDoubt(profile.id, null, null, newDoubt.trim())
    if (data) {
      setDoubtList(prev => [data, ...prev])
      setNewDoubt('')
      setShowNewForm(false)
    }
  }

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  useEffect(() => {
    return () => {
      if (subscriptionRef.current) subscriptionRef.current.unsubscribe()
    }
  }, [])

  const displayDoubts = doubtList

  return (
    <>
        <div className="max-w-6xl mx-auto">
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-2xl font-bold text-brand-granite">{t('doubts')}</h1>
              <p className="text-sm text-brand-clay mt-1">
                {isTeacher ? 'Help students with their questions' : 'Get help from qualified teachers'}
              </p>
            </div>
            {!isTeacher && (
              <div className="flex gap-2">
                <Link
                  href="/ask"
                  className="px-4 py-2.5 bg-brand-orange text-white rounded-lg font-semibold text-sm hover:bg-brand-clay transition-colors flex items-center gap-2"
                >
                  <Mic className="w-4 h-4" />
                  Ask AI Teacher
                </Link>
                <button
                  onClick={() => setShowNewForm(true)}
                  className="px-4 py-2.5 bg-white border border-brand-grey text-brand-granite rounded-lg font-semibold text-sm hover:border-brand-orange transition-colors flex items-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  Ask a teacher
                </button>
              </div>
            )}
          </div>

          {/* New Doubt Form */}
          {showNewForm && (
            <form onSubmit={handleCreateDoubt} className="bg-white rounded-xl border border-brand-grey p-4 mb-6">
              <textarea
                value={newDoubt}
                onChange={(e) => setNewDoubt(e.target.value)}
                placeholder="Type your question here... (Tamil or English)"
                className="w-full p-3 border border-brand-grey rounded-lg text-sm resize-none focus:ring-2 focus:ring-brand-orange outline-none"
                rows={3}
                autoFocus
              />
              <div className="flex justify-end gap-2 mt-3">
                <button type="button" onClick={() => setShowNewForm(false)} className="px-4 py-2 text-sm text-brand-clay hover:text-brand-granite">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newDoubt.trim()}
                  className="px-4 py-2 bg-brand-orange text-white rounded-lg text-sm font-medium hover:bg-brand-clay disabled:opacity-50"
                >
                  Submit Doubt
                </button>
              </div>
            </form>
          )}

          <div className="grid lg:grid-cols-3 gap-6">
            {/* Doubt List */}
            <div className={`lg:col-span-1 ${activeSession ? 'hidden lg:block' : ''}`}>
              <div className="space-y-2">
                {!loading && displayDoubts.length === 0 && (
                  <div className="bg-white rounded-xl border border-brand-grey p-6 text-center text-sm text-brand-clay">
                    {isTeacher ? 'No doubts in queue. All students are doing well!' : 'No doubts yet. Tap "Ask a Doubt" to get help.'}
                  </div>
                )}
                {displayDoubts.map((doubt) => (
                  <button
                    key={doubt.id}
                    onClick={() => isTeacher && doubt.status === 'queued' ? handleAccept(doubt) : openSession(doubt)}
                    className={`w-full text-left p-4 rounded-xl border transition-all ${
                      activeSession?.id === doubt.id
                        ? 'border-brand-orange bg-orange-50'
                        : 'border-brand-grey bg-white hover:border-brand-blue'
                    }`}
                  >
                    <p className="text-sm font-medium text-brand-granite line-clamp-2">{doubt.question_text}</p>
                    <div className="flex items-center gap-2 mt-2">
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                        doubt.status === 'queued' ? 'bg-yellow-100 text-yellow-700' :
                        doubt.status === 'active' ? 'bg-green-100 text-green-700' :
                        'bg-gray-100 text-gray-600'
                      }`}>
                        {doubt.status === 'queued' ? t('queued') : doubt.status === 'active' ? t('liveNow') : t('resolved')}
                      </span>
                      {doubt.mode === 'ai' && <span className="px-2 py-0.5 rounded text-xs font-medium bg-orange-100 text-brand-orange">AI</span>}
                      <span className="text-xs text-brand-clay">{doubt.subjects?.name_en}</span>
                    </div>
                    {isTeacher && doubt.status === 'queued' && (
                      <span className="block mt-2 text-xs text-brand-orange font-medium">Click to accept</span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Chat Area */}
            <div className="lg:col-span-2">
              {activeSession ? (
                <div className="bg-white rounded-xl border border-brand-grey flex flex-col h-[500px]">
                  {/* Chat Header */}
                  <div className="p-4 border-b border-brand-grey flex items-start gap-3">
                    <button onClick={() => setActiveSession(null)} className="lg:hidden text-sm text-brand-orange font-medium">Back</button>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-brand-granite text-sm">{activeSession.question_text}</p>
                      <p className="text-xs text-brand-clay mt-0.5">
                        {activeSession.subjects?.name_en || 'General'} &middot; {activeSession.status}
                      </p>
                    </div>
                    {activeSession.status === 'active' && (
                      <button onClick={handleResolve} className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-green-50 text-green-700 hover:bg-green-100 flex items-center gap-1">
                        <CheckCircle className="w-4 h-4" /> Mark resolved
                      </button>
                    )}
                  </div>

                  {/* Messages */}
                  <div className="flex-1 overflow-y-auto p-4 space-y-3">
                    {messages.length === 0 && (
                      <div className="text-center py-8">
                        <MessageCircle className="w-10 h-10 text-brand-blue mx-auto mb-2" />
                        <p className="text-sm text-brand-clay">Start the conversation</p>
                      </div>
                    )}
                    {messages.map((msg, i) => {
                      const isMe = msg.sender_id === profile?.id
                      return (
                        <div key={msg.id || i} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                          <div className={`max-w-[75%] px-4 py-2.5 rounded-2xl text-sm ${
                            isMe
                              ? 'bg-brand-orange text-white rounded-br-sm'
                              : 'bg-brand-grey text-brand-granite rounded-bl-sm'
                          }`}>
                            {!isMe && <p className="text-xs font-medium mb-1 opacity-70">{msg.type === 'ai' ? 'AI Teacher' : msg.profiles?.name_en || 'User'}</p>}
                            <p>{msg.content}</p>
                          </div>
                        </div>
                      )
                    })}
                    <div ref={messagesEndRef} />
                  </div>

                  {/* Input */}
                  {activeSession.status === 'resolved' ? (
                    <p className="p-3 border-t border-brand-grey text-center text-xs text-brand-clay">This doubt is resolved.</p>
                  ) : activeSession.status === 'queued' && !isTeacher ? (
                    <p className="p-3 border-t border-brand-grey text-center text-xs text-brand-clay">Waiting for a teacher to accept your doubt…</p>
                  ) : (
                  <form onSubmit={handleSend} className="p-3 border-t border-brand-grey">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newMessage}
                        onChange={(e) => setNewMessage(e.target.value)}
                        placeholder="Type your message..."
                        className="flex-1 px-4 py-2.5 border border-brand-grey rounded-xl text-sm focus:ring-2 focus:ring-brand-orange outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!newMessage.trim()}
                        className="p-2.5 bg-brand-orange text-white rounded-xl hover:bg-brand-clay disabled:opacity-50 transition-colors"
                      >
                        <Send className="w-5 h-5" />
                      </button>
                    </div>
                  </form>
                  )}
                </div>
              ) : (
                <div className="bg-white rounded-xl border border-brand-grey p-12 text-center">
                  <MessageCircle className="w-14 h-14 text-brand-blue mx-auto mb-4" />
                  <h3 className="font-bold text-brand-granite">Select a doubt to start chatting</h3>
                  <p className="text-sm text-brand-clay mt-1">
                    {isTeacher ? 'Pick a question from the queue to help a student' : 'Choose from your doubts or ask a new one'}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
    </>
  )
}

export default function DoubtsPage() {
  return (
    <Suspense fallback={null}>
      <DoubtsContent />
    </Suspense>
  )
}
