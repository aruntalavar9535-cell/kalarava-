import React, { useState } from 'react';
import { MessageSquare, Send, X, Bot } from 'lucide-react';
import { advancedService } from '../services/advancedService';

const QUICK_PROMPTS = [
  'What events are upcoming?',
  'How do I register for an event?',
  'How do payments work?',
  'How do I get my certificate?',
];

export default function ChatbotWidget() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState([
    {
      sender: 'bot',
      text: 'Hi! I am the KALARAVA Smart Assistant. Ask me about upcoming events, dates, fees, QR passes, or certificates.',
    },
  ]);

  const sendMessage = async (textToSend) => {
    const msg = (textToSend ?? input).trim();
    if (!msg || busy) return;
    setMessages((prev) => [...prev, { sender: 'user', text: msg }]);
    if (textToSend === undefined) setInput('');
    setBusy(true);
    try {
      const res = await advancedService.askChatbot(msg);
      setMessages((prev) => [...prev, { sender: 'bot', text: res.reply }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { sender: 'bot', text: 'Sorry, I could not reach the assistant right now. Please try again.' },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="chatbot-root">
      {open && (
        <div className="chatbot-window" role="dialog" aria-label="KALARAVA AI Assistant">
          <div className="chatbot-head">
            <div>
              <strong><Bot size={16} /> KALARAVA AI Assistant</strong>
              <small>Events · Registrations · Certificates</small>
            </div>
            <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="Close chat">
              <X size={15} />
            </button>
          </div>

          <div className="chatbot-messages">
            {messages.map((m, i) => (
              <div key={i} className={`chat-bubble ${m.sender}`}>
                {m.text.split('\n').map((line, idx) => (
                  <div key={idx}>{line}</div>
                ))}
              </div>
            ))}
            {busy && <div className="chat-bubble bot">Thinking…</div>}
          </div>

          <div className="chatbot-chips">
            {QUICK_PROMPTS.map((q) => (
              <button key={q} type="button" onClick={() => sendMessage(q)} disabled={busy}>
                {q}
              </button>
            ))}
          </div>

          <form
            className="chatbot-input"
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about events, fees, certificates..."
            />
            <button type="submit" className="btn btn-primary btn-small" disabled={busy || !input.trim()}>
              <Send size={14} />
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        className="chatbot-fab"
        onClick={() => setOpen((v) => !v)}
        aria-label="Open KALARAVA AI Assistant"
      >
        {open ? <X size={20} /> : <MessageSquare size={20} />}
        <span>AI Help</span>
      </button>
    </div>
  );
}
