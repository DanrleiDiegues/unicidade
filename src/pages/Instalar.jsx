import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Smartphone, X, Share, SquarePlus, MoreVertical } from 'lucide-react';

// Botão "Instalar app" (PWA). Android/Chrome: usa o convite nativo do navegador.
// iPhone/iPad: mostra o passo a passo (Compartilhar → Adicionar à Tela de Início).
let promptGuardado = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); promptGuardado = e; window.dispatchEvent(new Event('uc-pode-instalar')); });
}
const instalado = () => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
const ehIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const ehCelular = () => /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent) || ehIOS();

export function InstalarBotao() {
  const [pode, setPode] = useState(!!promptGuardado);
  const [ajuda, setAjuda] = useState(false);
  const [feito, setFeito] = useState(instalado());

  useEffect(() => {
    const on = () => setPode(true);
    const ok = () => { setFeito(true); promptGuardado = null; };
    window.addEventListener('uc-pode-instalar', on);
    window.addEventListener('appinstalled', ok);
    return () => { window.removeEventListener('uc-pode-instalar', on); window.removeEventListener('appinstalled', ok); };
  }, []);

  if (feito) return null;
  if (!pode && !ehCelular()) return null; // no computador só aparece se o navegador permitir instalar

  async function instalar() {
    if (promptGuardado) {
      promptGuardado.prompt();
      const r = await promptGuardado.userChoice.catch(() => null);
      if (r?.outcome === 'accepted') setFeito(true);
      promptGuardado = null; setPode(false);
    } else setAjuda(true);
  }

  return (
    <>
      <button className="btn ghost sm inst-btn" onClick={instalar} title="Instalar o UNIcidade no celular" data-tour="instalar">
        <Smartphone size={16} /><span className="hide-sm">Instalar app</span>
      </button>
      {ajuda && createPortal(
        <div className="modal-bg" onClick={() => setAjuda(false)}>
          <div className="modal inst-modal" onClick={(e) => e.stopPropagation()}>
            <button className="icon-btn inst-x" onClick={() => setAjuda(false)} aria-label="Fechar"><X size={18} /></button>
            <img src="/icons/icon-192.png" alt="" className="inst-ico" />
            <h3>Instalar o UNIcidade</h3>
            {ehIOS() ? (
              <ol className="inst-passos">
                <li>Abra este site no <b>Safari</b>.</li>
                <li>Toque em <b>Compartilhar</b> <Share size={15} /> na barra de baixo.</li>
                <li>Escolha <b>Adicionar à Tela de Início</b> <SquarePlus size={15} />.</li>
                <li>Toque em <b>Adicionar</b>. O ícone aparece junto dos seus apps.</li>
              </ol>
            ) : (
              <ol className="inst-passos">
                <li>Abra este site no <b>Chrome</b>.</li>
                <li>Toque no menu <MoreVertical size={15} /> no canto de cima.</li>
                <li>Escolha <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</li>
              </ol>
            )}
            <p className="muted inst-nota">Depois é só abrir pelo ícone: o sistema abre em tela cheia, como um aplicativo.</p>
            <button className="btn primary" onClick={() => setAjuda(false)}>Entendi</button>
          </div>
        </div>, document.body)}
    </>
  );
}
