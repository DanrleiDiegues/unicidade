import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Maximize2, X } from 'lucide-react';
import { api } from '../lib/api';
import { available } from '../../supabase/functions/iris/metrics';
import './iris.css';

function Orb() {
  return <span aria-hidden="true" className="iris-orb">{[0, 35, 70, 105, 140].map(angle => <i key={angle} style={{transform: 'rotate('+angle+'deg) scaleX(.52)'}} />)}</span>;
}

export default function Iris({ tenant, role, view, onExpand, onReturn }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const field = useRef(null);
  const log = useRef(null);
  const launcher = useRef(null);
  const full = view === 'intel';
  const options = available(role, tenant.modules);
  const sorted = [...options].sort((a,b) => Number(b.module === view) - Number(a.module === view));
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [messages,busy,full,open]);
  useEffect(() => { if (open && !full) field.current?.focus(); }, [open, full]);
  function close() { setOpen(false); requestAnimationFrame(() => launcher.current?.focus()); }
  async function send(question) {
    question = question.trim();
    if (!question || pending.current) return;
    pending.current = true;
    setBusy(true);
    setDraft('');
    const topic = messages.filter(m => m.topic).at(-1)?.topic;
    setMessages(prev => [...prev, { from:'Você', text:question }]);
    try {
      const answer = await api.askIris(tenant.id, question, topic);
      setMessages(prev => [...prev, { from:'Íris', ...answer }]);
    } catch {
      setMessages(prev => [...prev, { from:'Íris', text:'Não consegui concluir a consulta. Tente novamente em instantes.' }]);
    } finally { pending.current = false; setBusy(false); }
  }
  if (!open && !full) return <button ref={launcher} className="iris-launch" onClick={() => setOpen(true)} aria-label="Conversar com a Íris"><Orb/>Íris</button>;
  return <section className={'iris-chat ' + (full ? 'iris-full' : 'iris-side')} aria-label="Conversa com Íris" onKeyDown={e => { if (e.key === 'Escape' && !full) close(); }}>
    <header><Orb/><div><strong>Íris</strong><small>Inteligência municipal · {tenant.name}</small></div>
      {!full && <button title="Ampliar na Central de Inteligência" aria-label="Ampliar conversa" onClick={() => { setOpen(false); onExpand(); }}><Maximize2 size={17}/></button>}
      {(!full || role !== 'geral') && <button title="Fechar conversa" aria-label="Fechar conversa" onClick={full ? onReturn : close}><X size={18}/></button>}
    </header>
    <div className="iris-log" ref={log} role="log" aria-live="polite">
      {!messages.length && <div className="iris-intro"><h3>O que você quer consultar?</h3><p>Explore os indicadores disponíveis para o seu perfil.</p></div>}
      {messages.map((m,i) => <article className={m.from === 'Você' ? 'iris-user' : ''} key={i}><small>{m.from}</small><p>{m.text}</p>{m.source && <small>Fonte · {m.source}</small>}</article>)}
      {busy && <small role="status">Consultando…</small>}
    </div>
    {!!sorted.length && <details className="iris-options" open={!messages.length || undefined}><summary>Consultas disponíveis</summary><div>{sorted.map(m => <button key={m.key} disabled={busy} onClick={() => send(m.question)}>{m.label}</button>)}</div></details>}
    <form onSubmit={e => { e.preventDefault(); send(draft); }}>
      <label className="iris-note" htmlFor="iris-question">{api.mode === 'demo' ? 'Demonstração local · Use as consultas sugeridas.' : 'O Gemini interpreta a pergunta. Evite nomes e dados pessoais.'}</label>
      <div><input id="iris-question" ref={field} maxLength={600} autoComplete="off" placeholder="Pergunte à Íris…" value={draft} onChange={e => setDraft(e.target.value)}/><button disabled={busy || !draft.trim()} aria-label="Enviar pergunta"><ArrowUp size={18}/></button></div>
    </form>
  </section>;
}
