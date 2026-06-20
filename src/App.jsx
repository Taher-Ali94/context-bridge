import { useState, useRef, useCallback, useEffect } from 'react'
import {
  AI_STATUS,
  detectOnDeviceAI,
  generateWithOnDeviceAI,
  generateContextSummary,
  formatMarkdown,
} from './contextProcessor'
import './App.css'

const PLACEHOLDER_TEXT = `You: I'm building a REST API in Node.js with Express. I want it to follow RESTful conventions strictly. Always use camelCase for JSON keys. Never expose internal database IDs directly — use UUIDs instead.

ChatGPT: Sure! Here's a basic Express setup for a REST API. First, install express and uuid...

You: Make sure to add proper error handling middleware. I prefer 422 for validation errors, not 400. Also, can you show me how to structure the routes folder?

ChatGPT: Great point on the status codes. Here's how to set up the error middleware and routes structure...

You: What's the best way to handle JWT auth in this setup? Should I use a separate auth middleware or integrate it per-route?`

export default function App() {
  const [input, setInput] = useState('')
  const [output, setOutput] = useState('')
  const [summary, setSummary] = useState(null)
  const [copied, setCopied] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [error, setError] = useState('')
  const [aiStatus, setAiStatus] = useState(null)      // AI_STATUS value or null (detecting)
  const [usingAI, setUsingAI] = useState(false)       // true when current run uses AI path
  const outputRef = useRef(null)

  // ── Detect on-device AI availability on mount ──────────────
  useEffect(() => {
    detectOnDeviceAI().then(status => setAiStatus(status))
  }, [])

  // ── Handle Generate ────────────────────────────────────────
  const handleGenerate = useCallback(async () => {
    const text = input.trim()
    if (!text) {
      setError('Please paste a conversation before generating.')
      return
    }

    setError('')
    setOutput('')
    setSummary(null)
    setIsProcessing(true)

    const isAIAvailable = aiStatus === AI_STATUS.AVAILABLE ||
                          aiStatus === AI_STATUS.DOWNLOADABLE

    if (isAIAvailable) {
      // ── AI PATH ────────────────────────────────────────────
      setUsingAI(true)

      await generateWithOnDeviceAI(
        text,
        // onChunk — stream token-by-token into output
        (accumulated) => {
          setOutput(accumulated)
          // Auto-scroll output into view on first chunk
          if (!output) {
            setTimeout(() => {
              outputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }, 80)
          }
        },
        // onDone — finalize
        (finalText) => {
          setOutput(finalText)
          setIsProcessing(false)
        },
        // onError — fall back to rule-based
        (err) => {
          console.warn('[Context Bridge] On-device AI error, falling back:', err)
          setUsingAI(false)
          runFallback(text)
        }
      )
    } else {
      // ── FALLBACK PATH ──────────────────────────────────────
      setUsingAI(false)
      // Small delay for UX feedback feel
      setTimeout(() => runFallback(text), 320)
    }
  }, [input, aiStatus, output])

  const runFallback = useCallback((text) => {
    const result = generateContextSummary(text)
    setSummary(result)
    const markdown = formatMarkdown(result)
    setOutput(markdown)
    setIsProcessing(false)
    setTimeout(() => {
      outputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 100)
  }, [])

  const handleCopy = useCallback(() => {
    if (!output) return
    navigator.clipboard.writeText(output).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }, [output])

  const handleClear = useCallback(() => {
    setInput('')
    setOutput('')
    setSummary(null)
    setError('')
    setCopied(false)
    setUsingAI(false)
  }, [])

  const handleKeyDown = useCallback((e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      handleGenerate()
    }
  }, [handleGenerate])

  // ── Compute AI badge label ─────────────────────────────────
  const aiBadgeLabel = (() => {
    if (aiStatus === null) return null                           // still detecting
    if (aiStatus === AI_STATUS.AVAILABLE)    return 'AI Enhanced'
    if (aiStatus === AI_STATUS.DOWNLOADABLE) return 'AI (needs download)'
    if (aiStatus === AI_STATUS.DOWNLOADING)  return 'AI downloading…'
    return null                                                 // unavailable — no badge
  })()

  return (
    <div className="app">
      {/* ── Header ── */}
      <header className="header">
        <div className="header-inner">
          <div className="logo-mark">
            <span className="logo-icon">⇄</span>
          </div>
          <div className="header-text">
            <h1 className="app-title">
              Context Bridge
              {aiBadgeLabel && (
                <span className="ai-badge" title="Using Chrome's on-device Gemini Nano model">
                  {aiBadgeLabel}
                </span>
              )}
            </h1>
            <p className="app-tagline">
              Save your AI conversation context and continue it seamlessly in any other LLM.
            </p>
          </div>
          <a
            href="https://digitalheroesco.com"
            target="_blank"
            rel="noopener noreferrer"
            className="dh-button"
            id="built-for-digital-heroes"
          >
            <span className="dh-icon">🦸</span>
            Built for Digital Heroes
          </a>
        </div>
      </header>

      {/* ── Main ── */}
      <main className="main">

        {/* Step 1 — Input */}
        <section className="card" id="input-section">
          <div className="card-header">
            <span className="step-badge">Step 1</span>
            <h2 className="section-title">Paste Your Conversation</h2>
          </div>
          <p className="section-hint">
            Copy your chat from ChatGPT, Claude, Gemini, or any AI — then paste it here.
            Works best with labeled turns like <code>You:</code> or <code>ChatGPT:</code>, but plain paragraphs work too.
          </p>
          <textarea
            id="conversation-input"
            className="textarea"
            value={input}
            onChange={e => { setInput(e.target.value); setError('') }}
            onKeyDown={handleKeyDown}
            placeholder={PLACEHOLDER_TEXT}
            rows={14}
            spellCheck={false}
            aria-label="Paste your conversation here"
          />
          {error && <p className="error-msg" role="alert">{error}</p>}
          <div className="action-row">
            <button
              id="generate-btn"
              className={`btn btn-primary ${isProcessing ? 'btn-loading' : ''}`}
              onClick={handleGenerate}
              disabled={isProcessing}
              aria-busy={isProcessing}
            >
              {isProcessing ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  {usingAI ? 'Generating with AI…' : 'Generating…'}
                </>
              ) : (
                <>
                  <span aria-hidden="true">{aiStatus === AI_STATUS.AVAILABLE ? '🧠' : '✨'}</span>
                  Generate Context Summary
                </>
              )}
            </button>
            <button
              id="clear-btn"
              className="btn btn-ghost"
              onClick={handleClear}
              disabled={isProcessing}
              aria-label="Clear all fields"
            >
              <span aria-hidden="true">✕</span>
              Clear
            </button>
            <span className="kbd-hint">or <kbd>Ctrl+Enter</kbd></span>
          </div>
        </section>

        {/* Stats bar — rule-based path only (AI path shows raw markdown) */}
        {summary && !summary.error && !usingAI && (
          <div className="stats-bar" id="stats-bar" role="status" aria-live="polite">
            <div className="stat">
              <span className="stat-value">{summary.meta?.wordCount?.toLocaleString()}</span>
              <span className="stat-label">words processed</span>
            </div>
            <div className="stat-divider" />
            <div className="stat">
              <span className="stat-value">{summary.meta?.turnCount}</span>
              <span className="stat-label">turns detected</span>
            </div>
            <div className="stat-divider" />
            <div className="stat">
              <span className="stat-value">{summary.keyFacts?.length}</span>
              <span className="stat-label">key facts</span>
            </div>
            <div className="stat-divider" />
            <div className="stat">
              <span className="stat-value">{summary.preferences?.length}</span>
              <span className="stat-label">preferences</span>
            </div>
          </div>
        )}

        {/* Step 2 — Output */}
        {(output || (isProcessing && usingAI)) && (
          <section className="card output-card" id="output-section" ref={outputRef}>
            <div className="card-header">
              <span className="step-badge step-badge--green">Step 2</span>
              <h2 className="section-title">Your Context Summary</h2>
              {usingAI && (
                <span className="ai-source-badge" title="Generated by Chrome's on-device Gemini Nano">
                  ✦ Gemini Nano
                </span>
              )}
            </div>

            {/* Fallback notice — shown when rule-based path was used */}
            {!usingAI && output && aiStatus === AI_STATUS.UNAVAILABLE && (
              <p className="fallback-notice" id="fallback-notice">
                Using basic mode — for smarter summaries, open this in a recent version of Chrome with Gemini Nano enabled.
              </p>
            )}

            <p className="section-hint">
              Copy this block and paste it at the start of your new conversation in any AI tool.
            </p>

            <div className="output-wrapper" id="output-wrapper">
              {isProcessing && usingAI && !output && (
                <div className="ai-loading-placeholder" aria-live="polite">
                  <span className="spinner spinner--dark" aria-hidden="true" />
                  <span>Starting on-device model…</span>
                </div>
              )}
              {output && (
                <pre className="output-pre" id="output-display" aria-label="Generated context summary">
                  {output}
                </pre>
              )}
            </div>

            {output && (
              <div className="action-row">
                <button
                  id="copy-btn"
                  className={`btn ${copied ? 'btn-success' : 'btn-primary'}`}
                  onClick={handleCopy}
                  aria-live="polite"
                >
                  {copied ? (
                    <><span aria-hidden="true">✓</span> Copied!</>
                  ) : (
                    <><span aria-hidden="true">📋</span> Copy to Clipboard</>
                  )}
                </button>
                <button
                  id="start-over-btn"
                  className="btn btn-ghost"
                  onClick={handleClear}
                  aria-label="Start over with a new conversation"
                >
                  <span aria-hidden="true">↩</span>
                  Start Over
                </button>
              </div>
            )}
          </section>
        )}

        {/* How it works */}
        <section className="how-it-works" id="how-it-works">
          <h2 className="how-title">How It Works</h2>
          <div className="steps-grid">
            <div className="step-card">
              <div className="step-icon">📋</div>
              <h3>Paste</h3>
              <p>Copy your full chat from any LLM and paste it into the input area.</p>
            </div>
            <div className="step-card">
              <div className="step-icon">⚡</div>
              <h3>Process</h3>
              <p>On Chrome, on-device Gemini Nano generates a smart summary. On other browsers, a fast local processor handles it — no API calls either way.</p>
            </div>
            <div className="step-card">
              <div className="step-icon">🔀</div>
              <h3>Bridge</h3>
              <p>Copy the summary block and paste it into your new AI chat to pick up right where you left off.</p>
            </div>
          </div>
        </section>
      </main>

      {/* ── Footer ── */}
      <footer className="footer" id="footer">
        <div className="footer-inner">
          <div className="footer-brand">
            <span className="logo-icon footer-logo">⇄</span>
            <span className="footer-brand-name">Context Bridge</span>
          </div>
          <div className="footer-meta">
            <span>Built by</span>
            <strong className="footer-author">Taher Ali</strong>
            <span>—</span>
            <a
              href="mailto:tahermurtaza994@gmail.com"
              className="footer-email"
              id="footer-email"
            >
              tahermurtaza994@gmail.com
            </a>
          </div>
          <div className="footer-links">
            <a
              href="https://digitalheroesco.com"
              target="_blank"
              rel="noopener noreferrer"
              className="footer-link"
            >
              Digital Heroes Co. ↗
            </a>
          </div>
        </div>
        <p className="footer-note">
          100% client-side — your conversations never leave your browser.
        </p>
      </footer>
    </div>
  )
}
