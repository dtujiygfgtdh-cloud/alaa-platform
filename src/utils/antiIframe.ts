/**
 * Anti-Iframe / Anti-Clickjacking Protection
 * Blocks rendering when the platform is embedded inside unauthorized external websites
 * while preserving normal direct access, same-origin frames, and trusted preview hosts.
 */

const EXACT_TRUSTED_PARENT_HOSTS = new Set<string>([
  'localhost',
  '127.0.0.1',
  'aistudio.google.com',
  'alaa-platform-37f88.firebaseapp.com',
  'alaa-platform-37f88.web.app',
]);

const TRUSTED_PARENT_SUFFIXES = [
  '.aistudio.google.com',
  '.google.com',
  '.googleusercontent.com',
];

function extractHostname(originOrUrl: string): string | null {
  if (!originOrUrl) return null;
  try {
    return new URL(originOrUrl).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function isTrustedHostname(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase();
  if (!normalized) return false;

  const currentHost = window.location.hostname.toLowerCase();
  if (normalized === currentHost) {
    return true;
  }
  if (EXACT_TRUSTED_PARENT_HOSTS.has(normalized)) {
    return true;
  }
  return TRUSTED_PARENT_SUFFIXES.some((suffix) => normalized.endsWith(suffix));
}

export function isUnauthorizedIframe(): boolean {
  let inIframe = false;
  try {
    inIframe = window.self !== window.top;
  } catch {
    // Accessing window.top threw a cross-origin SecurityError -> definitely framed externally
    inIframe = true;
  }

  if (!inIframe) {
    return false;
  }

  // Prefer ancestorOrigins (Chromium / Safari) to inspect the entire frame chain
  const ancestorOrigins = window.location.ancestorOrigins;
  if (ancestorOrigins && ancestorOrigins.length > 0) {
    for (let i = 0; i < ancestorOrigins.length; i += 1) {
      const host = extractHostname(ancestorOrigins[i]);
      if (!host || !isTrustedHostname(host)) {
        return true;
      }
    }
    return false;
  }

  // Fallback to document.referrer (Firefox / older browsers)
  const referrerHost = extractHostname(document.referrer);
  if (referrerHost) {
    return !isTrustedHostname(referrerHost);
  }

  // Framed with hidden/stripped referrer and no ancestorOrigins -> treat as unauthorized
  return true;
}

function renderBlockedNotice(): void {
  const root = document.getElementById('root') || document.body;
  root.replaceChildren();

  document.body.className = 'bg-[#090D14] text-[#F1F5F9] antialiased';

  const wrapper = document.createElement('div');
  wrapper.setAttribute('dir', 'rtl');
  wrapper.className =
    'min-h-screen flex items-center justify-center p-6 bg-[#090D14] text-[#F1F5F9]';

  const card = document.createElement('div');
  card.className =
    'max-w-md w-full rounded-xl border border-white/10 bg-[#111726] p-7 text-center shadow-2xl space-y-4';

  const badge = document.createElement('div');
  badge.className =
    'inline-flex items-center justify-center w-12 h-12 rounded-xl bg-[#E5B338]/15 border border-[#E5B338]/30 text-[#E5B338] text-2xl font-black mx-auto';
  badge.textContent = '!';

  const heading = document.createElement('h1');
  heading.className = 'text-xl font-black text-white';
  heading.textContent = 'لا يُسمح بتضمين المنصة داخل مواقع خارجية';

  const message = document.createElement('p');
  message.className = 'text-sm text-[#8E9BB0] leading-relaxed';
  message.textContent =
    'لحماية حسابات الطلبة والمحتوى التعليمي، تم إيقاف تشغيل منصة الأستاذ علاء طويرش التعليمية داخل هذا الإطار الخارجي. يرجى فتح المنصة مباشرةً في نافذة مستقلة.';

  const openLink = document.createElement('a');
  openLink.href = window.self.location.href;
  openLink.target = '_top';
  openLink.rel = 'noopener noreferrer';
  openLink.className =
    'inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#E5B338] text-black font-extrabold text-sm hover:brightness-110 transition';
  openLink.textContent = 'فتح المنصة مباشرةً';

  card.append(badge, heading, message, openLink);
  wrapper.appendChild(card);
  root.appendChild(wrapper);
}

/**
 * Executes Anti-Iframe protection before React initializes.
 * Returns `true` when execution was blocked (caller must skip mounting the app).
 */
export function enforceAntiIframeProtection(): boolean {
  if (!isUnauthorizedIframe()) {
    return false;
  }

  renderBlockedNotice();

  try {
    if (window.top) {
      window.top.location.replace(window.self.location.href);
    }
  } catch {
    // Frame sandbox or cross-origin policy blocked automatic breakout; notice card remains active.
  }

  return true;
}
