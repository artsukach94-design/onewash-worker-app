// ============================================================
// Ті самі дані Supabase, що й у застосунку мийника
// ============================================================
const SUPABASE_URL = 'https://elrmeekxaxcyxdyzqtzg.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVscm1lZWt4YXhjeXhkeXpxdHpnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM2MDA4MTIsImV4cCI6MjA5OTE3NjgxMn0.XfLB_ZPMbnnlK-TJX05vVipk6XxZPZlq95sbIAwDwFs';

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ============================================================
// Транслітерація + унікальний slug для адреси мийки (mage-wash.online/{slug})
// За офіційним українським стандартом транслітерації (Постанова КМУ №55, 2010).
// ============================================================
const TRANSLIT_MAP = {
  'а':'a','б':'b','в':'v','г':'h','ґ':'g','д':'d','е':'e','є':'ie','ж':'zh','з':'z',
  'и':'y','і':'i','ї':'i','й':'i','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p',
  'р':'r','с':'s','т':'t','у':'u','ф':'f','х':'kh','ц':'ts','ч':'ch','ш':'sh','щ':'shch',
  'ю':'iu','я':'ia','ь':'','ъ':'',
};

export function transliterate(str) {
  return str.toLowerCase().split('').map(ch => TRANSLIT_MAP[ch] ?? ch).join('');
}

export function slugify(name) {
  const translit = transliterate(name || '');
  return translit
    .replace(/['’ʼ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'myika';
}

// Якщо базовий slug вже зайнятий іншою мийкою — додає -2, -3 і т.д.
export async function ensureUniqueSlug(baseName, excludeLocationId = null) {
  const base = slugify(baseName);
  let candidate = base;
  let n = 2;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    let query = supabase.from('locations').select('id').eq('slug', candidate);
    if (excludeLocationId) query = query.neq('id', excludeLocationId);
    const { data } = await query.maybeSingle();
    if (!data) return candidate;
    candidate = `${base}-${n}`;
    n++;
  }
}

// Створює новий логін (email+пароль) у Supabase Auth і повертає його User UID.
// Використовує ОКРЕМИЙ тимчасовий клієнт (persistSession:false), щоб не втратити
// сесію адміністратора, який зараз залогінений у цьому вікні браузера.
export async function createAuthUser(email, password) {
  const tempClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data, error } = await tempClient.auth.signUp({ email, password });
  if (error) throw error;
  if (!data.user) throw new Error('Не вдалося створити користувача');
  return data.user.id;
}

export function generatePassword() {
  return Math.random().toString(36).slice(-6) + Math.floor(10 + Math.random() * 90);
}

// Динамічно виставляє назву "{Мийка} Admin", іконку (кастомне лого, якщо є) і favicon
export function setAppIdentity(locationName, logoUrl) {
  const title = locationName ? `${locationName} Admin` : 'Mage Wash Admin';
  document.title = title;

  const iconHref = logoUrl || 'icon-192.png';

  let favicon = document.querySelector('link[rel="icon"]');
  if (!favicon) { favicon = document.createElement('link'); favicon.rel = 'icon'; document.head.appendChild(favicon); }
  favicon.href = iconHref;

  let appleIcon = document.querySelector('link[rel="apple-touch-icon"]');
  if (!appleIcon) { appleIcon = document.createElement('link'); appleIcon.rel = 'apple-touch-icon'; document.head.appendChild(appleIcon); }
  appleIcon.href = iconHref;

  let metaTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
  if (!metaTitle) {
    metaTitle = document.createElement('meta');
    metaTitle.name = 'apple-mobile-web-app-title';
    document.head.appendChild(metaTitle);
  }
  metaTitle.content = title;

  // Динамічний manifest.json (для Android "Встановити застосунок")
  const manifest = {
    name: title,
    short_name: title,
    // Абсолютні адреси: маніфест живе за blob:-URL, відносні шляхи від нього не працюють
    id: new URL('./', document.baseURI).href,
    start_url: new URL('index.html', document.baseURI).href,
    scope: new URL('./', document.baseURI).href,
    display: 'standalone',
    background_color: '#0A1E30',
    theme_color: '#0A1E30',
    icons: [
      { src: new URL(iconHref, document.baseURI).href, sizes: '192x192', type: 'image/png' },
      { src: new URL(logoUrl || 'icon-512.png', document.baseURI).href, sizes: '512x512', type: 'image/png' }
    ]
  };
  const blob = new Blob([JSON.stringify(manifest)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  let manifestLink = document.querySelector('link[rel="manifest"]');
  if (!manifestLink) {
    manifestLink = document.createElement('link');
    manifestLink.rel = 'manifest';
    document.head.appendChild(manifestLink);
  }
  manifestLink.href = url;
}

export async function getSession() {
  const { data: { session } } = await supabase.auth.getSession();
  return session;
}

export async function login(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function logout() {
  await supabase.auth.signOut();
  localStorage.removeItem('washos_location_id');
  window.location.href = 'index.html';
}

export function wireLoginForm() {
  const form = document.getElementById('login-form');
  if (!form) return;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    const errorBox = document.getElementById('login-error');
    errorBox.textContent = '';
    try {
      await login(email, password);
      window.location.reload();
    } catch (err) {
      errorBox.textContent = 'Невірний email або пароль';
    }
  });
}

// Профіль адміністратора, прив'язаний до залогіненого користувача
export async function getCurrentAdmin() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data, error } = await supabase
    .from('platform_admins')
    .select('*')
    .eq('auth_user_id', user.id)
    .single();
  if (error) {
    console.error('Профіль адміністратора не знайдено:', error.message);
    return null;
  }
  return data;
}

// Список мийок, доступних цьому адміну (усі — якщо суперадмін)
export async function getAccessibleLocations(admin) {
  if (admin.is_superadmin) {
    const { data, error } = await supabase.from('locations').select('*').order('name');
    if (error) { console.error(error); return []; }
    return data || [];
  }
  const { data, error } = await supabase
    .from('admin_location_access')
    .select('locations(*)')
    .eq('admin_id', admin.id);
  if (error) { console.error(error); return []; }
  return (data || []).map(r => r.locations).filter(Boolean);
}

export function getSelectedLocationId() {
  return localStorage.getItem('washos_location_id');
}
export function setSelectedLocationId(id) {
  localStorage.setItem('washos_location_id', id);
}

// Головна функція ініціалізації сторінки адмінки.
// onReady(admin, locations, selectedLocationId) викликається,
// коли адмін залогінений і мийку для перегляду обрано.
export async function initAdminPage(onReady, opts = {}) {
  const loginView = document.getElementById('login-view');
  const appView = document.getElementById('app-view');

  const session = await getSession();
  if (!session) {
    loginView.style.display = 'block';
    appView.style.display = 'none';
    return;
  }

  const admin = await getCurrentAdmin();
  if (!admin) {
    loginView.style.display = 'none';
    appView.style.display = 'block';
    document.getElementById('page-content').innerHTML =
      '<div class="empty-state">Цей акаунт не має доступу до адмін-панелі. Зверніться до власника платформи.</div>';
    return;
  }

  const locations = await getAccessibleLocations(admin);
  if (locations.length === 0) {
    loginView.style.display = 'none';
    appView.style.display = 'block';
    document.getElementById('page-content').innerHTML =
      '<div class="empty-state">До цього акаунта ще не підключено жодної мийки.</div>';
    return;
  }

  let selectedId = getSelectedLocationId();
  if (!selectedId || !locations.find(l => l.id === selectedId)) {
    selectedId = locations[0].id;
    setSelectedLocationId(selectedId);
  }

  loginView.style.display = 'none';
  appView.style.display = 'block';

  const currentLocation = locations.find(l => l.id === selectedId);
  setAppIdentity(currentLocation?.name, currentLocation?.logo_url);

  const nameEl = document.getElementById('admin-name');
  if (nameEl) nameEl.textContent = admin.is_superadmin ? 'Суперадмін' : 'Адміністратор мийки';

  renderLocationSwitcher(locations, selectedId);
  setupMobileNav();
  setupTableCards();
  if (!opts.skipSubscriptionBanner) {
    await setupSubscriptionBanner(selectedId);
  }

  await onReady(admin, locations, selectedId);
}

// Банер стану платформної підписки — інжектиться під топбар на КОЖНІЙ
// сторінці адмінки (крім тих, що самі викликають initAdminPage з
// { skipSubscriptionBanner: true }, як-от subscription.html, де вже є повна
// картина, чи суперадмінські платформні сторінки, не прив'язані до однієї
// мийки). Функціонал лишається доступним — це лише нагадування, а не блок:
// зникає само собою на кожній сторінці, щойно платіж проходить успішно.
async function setupSubscriptionBanner(locationId) {
  // Банер вставляємо ПЕРШИМ у .content (не після .topbar) — там уже є
  // потрібні бокові відступи (.content{padding}), інакше він притулиться
  // впритул до країв, на відміну від решти вмісту сторінки.
  const content = document.getElementById('page-content');
  if (!content) return;

  let banner = document.getElementById('global-sub-banner');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'global-sub-banner';
    banner.className = 'push';
    banner.style.cssText = 'display:none;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;border-left-color:var(--red-600);margin:0 0 18px;';
    banner.innerHTML = `
      <div style="display:flex;gap:10px;align-items:flex-start;">
        <div class="ic" style="color:var(--red-600);">💳</div>
        <div><b id="global-sub-banner-title"></b><br><span id="global-sub-banner-sub"></span></div>
      </div>
      <button class="btn btn-sm" id="global-sub-banner-btn" style="background:var(--cyan-500);border-color:var(--cyan-500);color:#04202F;font-weight:600;white-space:nowrap;"></button>
    `;
    content.prepend(banner);
  }

  const { data: sub, error } = await supabase
    .from('platform_subscriptions')
    .select('status, manually_blocked, next_charge_date')
    .eq('location_id', locationId)
    .maybeSingle();

  // Не вдалось перевірити — не показуємо зайвий банер поверх робочого екрана.
  if (error) { banner.style.display = 'none'; return; }

  const title = banner.querySelector('#global-sub-banner-title');
  const subEl = banner.querySelector('#global-sub-banner-sub');
  const btn = banner.querySelector('#global-sub-banner-btn');

  if (!sub) {
    banner.style.display = 'flex';
    btn.style.display = 'inline-block';
    title.textContent = 'Підключіть оплату підписки';
    subEl.textContent = '1000 грн/міс — мийка не видима клієнтам, поки не оплачено';
    btn.textContent = 'Оплатити';
    btn.onclick = () => paySubscriptionNow(locationId, btn);
    return;
  }

  if (sub.manually_blocked) {
    banner.style.display = 'flex';
    btn.style.display = 'none';
    title.textContent = 'Мийку заблоковано адміністрацією платформи';
    subEl.textContent = 'Зверніться в підтримку Mage Wash, якщо вважаєте це помилкою';
    return;
  }

  if (sub.status === 'active') {
    banner.style.display = 'none';
    return;
  }

  banner.style.display = 'flex';
  btn.style.display = 'inline-block';

  if (sub.status === 'past_due') {
    title.textContent = 'Підписку призупинено';
    subEl.textContent = 'Оплата не пройшла, мийку приховано з застосунку — оплатіть, щоб знову з\'явитись клієнтам';
    btn.textContent = 'Оплатити';
    btn.onclick = () => paySubscriptionNow(locationId, btn);
  } else if (sub.status === 'canceled') {
    const dateLabel = sub.next_charge_date ? new Date(sub.next_charge_date).toLocaleDateString('uk-UA') : '';
    title.textContent = 'Підписку скасовано';
    subEl.textContent = `Доступ триває до ${dateLabel} — керуйте підпискою в розділі "Підписка"`;
    btn.textContent = 'Підписка →';
    btn.onclick = () => { window.location.href = 'subscription.html'; };
  } else {
    title.textContent = 'Підключіть оплату підписки';
    subEl.textContent = '1000 грн/міс — мийка не видима клієнтам, поки не оплачено';
    btn.textContent = 'Оплатити';
    btn.onclick = () => paySubscriptionNow(locationId, btn);
  }
}

async function paySubscriptionNow(locationId, btn) {
  btn.disabled = true;
  const original = btn.textContent;
  btn.textContent = 'Готуємо оплату...';
  try {
    const { data, error } = await supabase.functions.invoke('create-subscription-invoice', {
      body: { locationId },
    });
    if (error || !data?.pageUrl) throw new Error(data?.error || error?.message || 'Не вдалося створити рахунок');
    window.open(data.pageUrl, '_blank');
  } catch (err) {
    alert('Помилка: ' + (err.message || 'спробуйте ще раз'));
  } finally {
    btn.disabled = false;
    btn.textContent = original;
  }
}

// Гамбургер-кнопка й висувна sidebar-панель на вузьких екранах. Інжектиться
// звідси централізовано (не в кожен HTML-файл окремо) — .topbar і .sidebar
// вже є на кожній адмін-сторінці, тож досить одного місця для всіх.
function setupMobileNav() {
  const app = document.querySelector('.app');
  const topbar = document.querySelector('.topbar');
  const sidebar = document.querySelector('.sidebar');
  if (!app || !topbar || !sidebar || document.querySelector('.mobile-menu-btn')) return;

  const menuBtn = document.createElement('button');
  menuBtn.className = 'mobile-menu-btn';
  menuBtn.setAttribute('aria-label', 'Меню');
  menuBtn.textContent = '☰';
  topbar.prepend(menuBtn);

  const backdrop = document.createElement('div');
  backdrop.className = 'sidebar-backdrop';
  app.appendChild(backdrop);

  function closeNav() { app.classList.remove('sidebar-open'); }

  menuBtn.addEventListener('click', () => app.classList.toggle('sidebar-open'));
  backdrop.addEventListener('click', closeNav);
  sidebar.querySelectorAll('.nav-item').forEach((item) => item.addEventListener('click', closeNav));
}

// На телефоні рядок таблиці показується карткою (див. style.css), тож кожна
// клітинка має знати назву своєї колонки. Таблиці перемальовуються після
// завантаження даних, тому стежимо за змінами вмісту.
function setupTableCards() {
  const content = document.getElementById('page-content');
  if (!content) return;

  function labelCells() {
    content.querySelectorAll('table').forEach((table) => {
      const headRow = [...table.rows].find((row) => row.querySelector('th'));
      const labels = headRow ? [...headRow.cells].map((cell) => cell.textContent.trim()) : [];
      [...table.rows].forEach((row) => {
        if (row === headRow) { row.classList.add('head-row'); return; }
        [...row.cells].forEach((cell, i) => {
          if (cell.colSpan === 1 && labels[i]) cell.dataset.label = labels[i];
        });
      });
    });
  }

  labelCells();
  new MutationObserver(labelCells).observe(content, { childList: true, subtree: true });
}

function renderLocationSwitcher(locations, selectedId) {
  const box = document.getElementById('loc-switcher');
  if (!box) return;

  if (locations.length === 1) {
    box.textContent = locations[0].name;
    return;
  }

  box.innerHTML = '';
  const select = document.createElement('select');
  locations.forEach(l => {
    const opt = document.createElement('option');
    opt.value = l.id;
    opt.textContent = l.name;
    if (l.id === selectedId) opt.selected = true;
    select.appendChild(opt);
  });
  select.addEventListener('change', () => {
    setSelectedLocationId(select.value);
    window.location.reload();
  });
  box.appendChild(select);
}

export function formatTime(dateStr) {
  return new Date(dateStr).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
}

// Повний перелік послуг запису: основна (wash_types) + всі додаткові
// (booking_extras → extra_services.name). Очікує booking із select-запиту,
// що містить wash_types(name) і booking_extras(extra_services(name)).
export function formatServicesLabel(booking) {
  const main = booking.wash_types?.name || 'Послугу не вказано';
  const extras = (booking.booking_extras || [])
    .map((be) => be.extra_services?.name)
    .filter(Boolean);
  return extras.length ? `${main} + ${extras.join(', ')}` : main;
}

export function subscribeToTable(channelName, table, filter, onChange) {
  return supabase
    .channel(channelName)
    .on('postgres_changes', { event: '*', schema: 'public', table, filter }, onChange)
    .subscribe();
}

// ============================================================
// PUSH-СПОВІЩЕННЯ (для адмінів; той самий VAPID-ключ, що й у застосунку мийника)
// ============================================================

const VAPID_PUBLIC_KEY = 'BGn0uHVbBekOFhfzogg8ciGvlOZ_LHLe3JsrEAUOqCpXQR4W3evzojpcUF9r1AEslpsP3XNCfbX6PVnvKCAPJp0';

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}

export function isPushSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window;
}

export function isStandaloneApp() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

export function isIos() {
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
}

export async function getPushSubscriptionStatus() {
  if (!isPushSupported()) return 'unsupported';
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) return 'not-subscribed';
  const sub = await registration.pushManager.getSubscription();
  return sub ? 'subscribed' : 'not-subscribed';
}

export async function enablePushNotifications(adminId) {
  if (!isPushSupported()) {
    throw new Error('Цей браузер не підтримує push-сповіщення');
  }
  if (isIos() && !isStandaloneApp()) {
    throw new Error('На iPhone спочатку додайте застосунок на головний екран, потім увімкніть сповіщення');
  }

  const registration = await navigator.serviceWorker.register('sw.js');
  await navigator.serviceWorker.ready;

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Дозвіл на сповіщення не надано');
  }

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
    });
  }

  const subJson = subscription.toJSON();
  const { error } = await supabase.from('push_subscriptions').upsert({
    admin_id: adminId,
    endpoint: subJson.endpoint,
    p256dh: subJson.keys.p256dh,
    auth: subJson.keys.auth
  }, { onConflict: 'endpoint' });
  if (error) throw error;

  return true;
}

export async function disablePushNotifications() {
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) return;
  const subscription = await registration.pushManager.getSubscription();
  if (subscription) {
    await supabase.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint);
    await subscription.unsubscribe();
  }
}

// ==== ВНУТРІШНІ КОМЕНТАРІ ДО ЗАПИСУ ====
// Бачить лише персонал (адмін, суперадмін, мийники цієї мийки) — КЛІЄНТ не
// бачить ніколи (в мобільному застосунку цієї таблиці просто немає). Головний
// коментар може створити лише адмін (закріплено CHECK-обмеженням у БД, не
// лише тут) — мийники можуть тільки відповідати в гілці під ним.
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str == null ? '' : String(str);
  return div.innerHTML;
}

let commentsCurrentAdmin = null;

function ensureCommentsModal() {
  if (document.getElementById('bc-modal')) return;
  const div = document.createElement('div');
  div.id = 'bc-modal';
  div.style.cssText = 'display:none;position:fixed;inset:0;background:rgba(10,30,48,0.45);align-items:center;justify-content:center;z-index:50;padding:20px;';
  div.innerHTML = `
    <div style="background:#fff;border-radius:12px;padding:20px;width:min(460px,92vw);max-height:85vh;overflow-y:auto;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <h3 style="margin:0;font-size:15px;">Коментарі до запису</h3>
        <span id="bc-close" style="cursor:pointer;font-size:20px;color:var(--text-3);line-height:1;">×</span>
      </div>
      <div id="bc-list"></div>
      <div id="bc-root-form" style="margin-top:14px;">
        <textarea id="bc-root-text" placeholder="Написати коментар для мийників..." style="width:100%;min-height:70px;padding:10px;border:1px solid var(--border);border-radius:8px;font-family:inherit;font-size:13px;box-sizing:border-box;"></textarea>
        <button class="btn btn-primary btn-sm" id="bc-root-submit" style="margin-top:8px;">Додати коментар</button>
      </div>
      <div id="bc-reply-form" style="margin-top:14px;display:none;">
        <textarea id="bc-reply-text" placeholder="Написати відповідь..." style="width:100%;min-height:60px;padding:10px;border:1px solid var(--border);border-radius:8px;font-family:inherit;font-size:13px;box-sizing:border-box;"></textarea>
        <button class="btn btn-sm" id="bc-reply-submit" style="margin-top:8px;">Відповісти</button>
      </div>
    </div>
  `;
  document.body.appendChild(div);

  document.getElementById('bc-close').addEventListener('click', () => { div.style.display = 'none'; });
  div.addEventListener('click', (e) => { if (e.target === div) div.style.display = 'none'; });

  document.getElementById('bc-root-submit').addEventListener('click', async () => {
    const bookingId = div.dataset.bookingId;
    const text = document.getElementById('bc-root-text').value.trim();
    if (!text || !commentsCurrentAdmin) return;
    const { error } = await supabase.from('booking_comments').insert({
      booking_id: bookingId, parent_id: null, author_kind: 'admin',
      author_admin_id: commentsCurrentAdmin.id,
      author_name: commentsCurrentAdmin.full_name || 'Адміністратор',
      body: text,
    });
    if (error) { console.error(error); alert('Не вдалося додати коментар'); return; }
    document.getElementById('bc-root-text').value = '';
    await openBookingComments(bookingId, commentsCurrentAdmin);
  });

  document.getElementById('bc-reply-submit').addEventListener('click', async () => {
    const bookingId = div.dataset.bookingId;
    const rootId = div.dataset.rootId;
    const text = document.getElementById('bc-reply-text').value.trim();
    if (!text || !rootId || !commentsCurrentAdmin) return;
    const { error } = await supabase.from('booking_comments').insert({
      booking_id: bookingId, parent_id: rootId, author_kind: 'admin',
      author_admin_id: commentsCurrentAdmin.id,
      author_name: commentsCurrentAdmin.full_name || 'Адміністратор',
      body: text,
    });
    if (error) { console.error(error); alert('Не вдалося додати відповідь'); return; }
    document.getElementById('bc-reply-text').value = '';
    await openBookingComments(bookingId, commentsCurrentAdmin);
  });
}

function renderBookingComments(comments) {
  const modal = document.getElementById('bc-modal');
  const root = comments.find(c => !c.parent_id);
  const replies = comments.filter(c => c.parent_id);
  const list = document.getElementById('bc-list');
  const fmtDate = (iso) => new Date(iso).toLocaleString('uk-UA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

  if (!root) {
    list.innerHTML = '<p style="font-size:13px;color:var(--text-2);">Ще немає коментаря. Додайте перший — мийники його побачать.</p>';
    document.getElementById('bc-root-form').style.display = 'block';
    document.getElementById('bc-reply-form').style.display = 'none';
    return;
  }

  modal.dataset.rootId = root.id;
  document.getElementById('bc-root-form').style.display = 'none';
  document.getElementById('bc-reply-form').style.display = 'block';

  let html = `
    <div style="background:#FFF8E6;border-left:3px solid var(--cyan-600);border-radius:8px;padding:10px 12px;margin-bottom:10px;">
      <div style="font-size:11.5px;color:var(--text-2);margin-bottom:3px;">${escapeHtml(root.author_name)} · ${fmtDate(root.created_at)}</div>
      <div style="font-size:13.5px;white-space:pre-wrap;">${escapeHtml(root.body)}</div>
    </div>
  `;

  if (replies.length === 0) {
    html += '<p style="font-size:12.5px;color:var(--text-3);margin:0 0 8px;">Ще немає відповідей</p>';
  } else {
    html += replies.map(r => `
      <div style="margin:0 0 8px 16px;padding:8px 12px;background:#F5F6F8;border-radius:8px;">
        <div style="font-size:11px;color:var(--text-2);margin-bottom:2px;">${escapeHtml(r.author_name)}${r.author_kind === 'staff' ? ' (мийник)' : ''} · ${fmtDate(r.created_at)}</div>
        <div style="font-size:13px;white-space:pre-wrap;">${escapeHtml(r.body)}</div>
      </div>
    `).join('');
  }

  list.innerHTML = html;
}

// admin — рядок з getCurrentAdmin()/адмінського initAdminPage.
export async function openBookingComments(bookingId, admin) {
  ensureCommentsModal();
  commentsCurrentAdmin = admin;
  const modal = document.getElementById('bc-modal');
  modal.dataset.bookingId = bookingId;
  modal.style.display = 'flex';
  document.getElementById('bc-list').innerHTML = '<p style="font-size:13px;color:var(--text-2);">Завантаження...</p>';

  const { data, error } = await supabase
    .from('booking_comments')
    .select('*')
    .eq('booking_id', bookingId)
    .order('created_at', { ascending: true });

  if (error) {
    console.error(error);
    document.getElementById('bc-list').innerHTML = '<p style="font-size:13px;color:var(--red-600);">Не вдалося завантажити коментарі</p>';
    return;
  }
  renderBookingComments(data || []);
}
