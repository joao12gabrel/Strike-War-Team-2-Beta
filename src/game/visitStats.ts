// Estatística de visita simples e privada: um ID anónimo aleatório em
// localStorage (para novos vs. repetidos) e o tipo de dispositivo.
// Sem anúncios, sem terceiros, sem IP. Se não houver servidor (versão
// estática contra bots), falha em silêncio e o jogo continua igual.
const VISITOR_KEY = 'swt2-visitor-id';
const SESSION_KEY = 'swt2-visit-counted';

function anonymousId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_KEY);
    if (existing) return existing;
    const id =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(VISITOR_KEY, id);
    return id;
  } catch {
    return '';
  }
}

function deviceKind(): 'telemovel' | 'tablet' | 'computador' {
  const ua = navigator.userAgent || '';
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  const width = Math.min(window.innerWidth || 0, window.innerHeight || 0);
  if (/iPad|Tablet/i.test(ua) || (coarse && width >= 600 && width < 1024)) return 'tablet';
  if (/Android|iPhone|iPod|Mobile/i.test(ua) || (coarse && width < 600)) return 'telemovel';
  return 'computador';
}

export function reportVisitOnce(): void {
  try {
    if (sessionStorage.getItem(SESSION_KEY)) return;
    sessionStorage.setItem(SESSION_KEY, '1');
  } catch {
    // Sem sessionStorage conta na mesma; o servidor tem rate limit.
  }
  let referrerHost = '';
  try {
    if (document.referrer) referrerHost = new URL(document.referrer).hostname;
  } catch {
    referrerHost = '';
  }
  const body = JSON.stringify({
    visitorId: anonymousId(),
    device: deviceKind(),
    referrerHost,
  });
  try {
    fetch('/api/stats/visit', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {
      // Versão estática sem servidor: ignorar.
    });
  } catch {
    // Ignorar: estatística nunca pode partir o jogo.
  }
}
