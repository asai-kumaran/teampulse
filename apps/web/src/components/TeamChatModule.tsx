import { useEffect, useState, useRef } from 'react'
import {
  MessageCircle, Send, Sparkles, RefreshCw, Bot
} from 'lucide-react'
import type { ChatMessage } from '../types.ts'

const API_BASE_URL = 'http://localhost:4000'

export function TeamChatModule() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [inputText, setInputText] = useState('')
  const [senderName] = useState('Asai Kumaran')
  const [sending, setSending] = useState(false)
  const [loading, setLoading] = useState(true)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const cardStyle = {
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: 18,
    boxShadow: 'var(--shadow)',
  } as const

  useEffect(() => {
    let isMounted = true
    fetch(`${API_BASE_URL}/api/chat/messages`)
      .then(res => res.json())
      .then(data => {
        if (isMounted && data.success && Array.isArray(data.messages)) {
          setMessages(data.messages)
        }
      })
      .catch(err => console.error('Chat load error:', err))
      .finally(() => {
        if (isMounted) setLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const handleSendMessage = async (textToSend = inputText) => {
    const trimmed = textToSend.trim()
    if (!trimmed) return

    setSending(true)
    setInputText('')

    try {
      const response = await fetch(`${API_BASE_URL}/api/chat/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sender: senderName,
          message: trimmed,
        }),
      })

      const data = await response.json()
      if (data.success) {
        if (data.message) {
          setMessages(prev => [...prev, data.message])
        }
        if (data.aiReply) {
          setMessages(prev => [...prev, data.aiReply])
        }
      }
    } catch (err) {
      console.error('Send message error:', err)
    } finally {
      setSending(false)
    }
  }

  const quickPrompts = [
    'Ask AI: Summarize our group project progress',
    'Ask AI: Who has done testing contributions?',
    'Ask AI: What are our project risks before demo?',
  ]

  return (
    <div style={{ padding: 30, maxWidth: 1000, margin: '0 auto', color: 'var(--text)' }}>
      {/* HEADER */}
      <section style={{ marginBottom: 24 }}>
        <div className="eyebrow">
          <span className="live-dot" />
          TEAM COMMUNICATION & AI STANDUP
        </div>
        <h1 style={{ margin: '12px 0 7px', fontSize: 30, letterSpacing: -1 }}>Team Chat</h1>
        <p style={{ color: 'var(--muted)', fontSize: 13, lineHeight: 1.6 }}>
          Coordinate sprint deliverables, discuss pull requests, and query the TeamPulse AI Assistant.
        </p>
      </section>

      {/* QUICK AI PROMPT PILLS */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        {quickPrompts.map((prompt, idx) => (
          <button
            key={idx}
            type="button"
            className="secondary-button"
            disabled={sending}
            onClick={() => handleSendMessage(prompt)}
            style={{ fontSize: 11, padding: '7px 12px' }}
          >
            <Sparkles size={12} color="#8879e9" />
            {prompt}
          </button>
        ))}
      </div>

      {/* CHAT CONTAINER */}
      <div style={{
        ...cardStyle,
        display: 'flex',
        flexDirection: 'column',
        height: '62vh',
        minHeight: 480,
      }}>
        {/* MESSAGES SCROLL AREA */}
        <div style={{
          flex: 1,
          overflowY: 'auto',
          padding: 24,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}>
          {loading ? (
            <p style={{ color: 'var(--muted)', fontSize: 12, textAlign: 'center' }}>Loading team messages...</p>
          ) : messages.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--muted)' }}>
              <MessageCircle size={36} style={{ margin: '0 auto 12px', opacity: 0.5 }} />
              <strong style={{ display: 'block', fontSize: 14, color: 'var(--text)' }}>No messages yet</strong>
              <span style={{ fontSize: 12 }}>Start the conversation with your team or prompt the AI Assistant.</span>
            </div>
          ) : (
            messages.map(msg => {
              const isAssistant = msg.role === 'assistant'
              const isSystem = msg.role === 'system'
              const isMe = msg.sender === senderName

              if (isSystem) {
                return (
                  <div key={msg.id} style={{
                    textAlign: 'center',
                    padding: '8px 14px',
                    borderRadius: 20,
                    background: 'var(--surface-soft)',
                    fontSize: 11,
                    color: 'var(--muted)',
                    margin: '6px auto',
                    maxWidth: 550,
                  }}>
                    {msg.message}
                  </div>
                )
              }

              return (
                <div
                  key={msg.id}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: isMe ? 'flex-end' : 'flex-start',
                    maxWidth: '82%',
                    alignSelf: isMe ? 'flex-end' : 'flex-start',
                  }}
                >
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    marginBottom: 4,
                    fontSize: 11,
                    color: 'var(--muted)',
                  }}>
                    {isAssistant && <Bot size={13} color="#8879e9" />}
                    <strong style={{ color: isAssistant ? '#8879e9' : 'var(--text)' }}>
                      {msg.sender}
                    </strong>
                    <span>· {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>

                  <div style={{
                    padding: '12px 16px',
                    borderRadius: 14,
                    fontSize: 13,
                    lineHeight: 1.6,
                    background: isMe
                      ? 'linear-gradient(120deg, #8878ed, #7060d8)'
                      : isAssistant
                        ? 'rgba(135,121,233,0.12)'
                        : 'var(--surface-soft)',
                    color: isMe ? '#fff' : 'var(--text)',
                    border: isMe ? 'none' : isAssistant ? '1px solid rgba(135,121,233,0.25)' : '1px solid var(--border)',
                  }}>
                    {msg.message}
                  </div>
                </div>
              )
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* INPUT BAR */}
        <form
          onSubmit={e => {
            e.preventDefault()
            handleSendMessage()
          }}
          style={{
            padding: 16,
            borderTop: '1px solid var(--border)',
            display: 'flex',
            gap: 10,
            alignItems: 'center',
            background: 'var(--surface)',
            borderBottomLeftRadius: 18,
            borderBottomRightRadius: 18,
          }}
        >
          <input
            value={inputText}
            onChange={e => setInputText(e.target.value)}
            disabled={sending}
            placeholder="Type a team update or question for AI Assistant..."
            style={{
              flex: 1,
              padding: '12px 16px',
              borderRadius: 10,
              border: '1px solid var(--border)',
              background: 'var(--surface)',
              color: 'var(--text)',
              fontSize: 13,
              outline: 'none',
            }}
          />

          <button
            type="submit"
            className="primary-button"
            disabled={sending || !inputText.trim()}
            style={{ padding: '12px 18px' }}
          >
            {sending ? <RefreshCw size={15} className="animate-spin" /> : <Send size={15} />}
            {sending ? 'Sending...' : 'Send'}
          </button>
        </form>
      </div>
    </div>
  )
}
