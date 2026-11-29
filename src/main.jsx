import { createRoot } from 'react-dom/client';
import './styles.css';
import App from './App';

createRoot(document.getElementById('root')).render(<App />);

// PWA: registra o service worker (só no site publicado)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

// Atualização automática: o app instalado (principalmente no iPhone/iPad) fica aberto em segundo plano
// e não recarrega sozinho. Ao voltar para o app, conferimos se saiu versão nova e recarregamos.
if (import.meta.env.PROD) {
  const atual = () => [...document.scripts].map((s) => s.src).find((x) => x.includes('/assets/'));
  let checando = false;
  async function checar() {
    if (checando || document.visibilityState !== 'visible') return;
    checando = true;
    try {
      const html = await fetch('/?v=' + Date.now(), { cache: 'no-store' }).then((r) => r.text());
      const novo = html.match(/src="\.?(\/assets\/[^"]+\.js)"/)?.[1];
      if (novo && atual() && !atual().endsWith(novo)) location.reload();
    } catch { /* sem internet: segue com a versão atual */ }
    checando = false;
  }
  document.addEventListener('visibilitychange', checar);
  window.addEventListener('focus', checar);
  setInterval(checar, 10 * 60 * 1000);
}
