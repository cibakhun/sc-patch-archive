// Account-Dashboard-Logik — ausgelagert aus AccountDashboard.astro.
// Wird vom <script> der Komponente importiert; Astro bündelt es mit.

import { supabase } from '../lib/supabase';
import { escapeHtml as escHtml } from '../lib/escape';
import { cssUrl } from '../lib/cssUrl';
import { refineryValue, refinerySpark, jobTimers, fmtCountdown, stationShort, latestJobEvent } from '../lib/refineryJobs';
import { mergeFeed, type FeedItem } from '../lib/activityFeed';
import { layoutList, shipLabel } from './account-layouts';

// Eine Stilvariable in px. Maße stehen als calc(Nrem / 18) da: N px bei
// 18-px-Wurzel, auf großen Schirmen wachsen sie mit (verify:skala).
// parseInt las daraus NaN.
function cssPx(v: string): number {
  const m = /^\s*calc\(\s*(-?[\d.]+)rem\s*\/\s*18\s*\)\s*$/.exec(v);
  return m ? Number(m[1]) * parseFloat(getComputedStyle(document.documentElement).fontSize) / 18 : parseFloat(v);
}
  import { CITIZEN_ROLES, STATUS_STATES } from '../lib/profilePresets';
  import { AUTH_URL } from '../lib/supabase';
  import { resolveStatusKey } from '../lib/presence';
  import { SOCIALS, normalizeSocial, renderSocialLinks } from '../lib/socials';
  import { clearAccountTraces, browserStores } from '../lib/account-cleanup';
  import { needsCode, needsAal2Error } from '../lib/mfa';
  import { askCode } from '../lib/mfa-dialog';
  import { imTerminal } from '../lib/im-terminal';

  const dash = document.getElementById('dash');
  if (dash) {
    const D = (dash as HTMLElement).dataset;
    const lang = D.lang === 'de' ? 'de' : 'en';
    const loadingEl = document.getElementById('dashLoading')!;

    // Übersicht-Panel: trägt die dynamischen i18n-Templates als data-l-* Attribute
    const ovPanel = document.getElementById('tab-panel-overview');
    const ovTpl = (k: string) => (ovPanel && ovPanel.dataset[k]) || '';
    const fmtAuec = (n: number) => {
      if (n >= 1_000_000) return (n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1) + '<small>M aUEC</small>';
      if (n >= 1000) return Math.round(n / 1000) + '<small>k aUEC</small>';
      return Math.round(n) + '<small> aUEC</small>';
    };

    const show = (el: HTMLElement, msg: string, ok = false) => {
      el.textContent = msg;
      el.classList.toggle('acx-status--ok', ok);
      el.hidden = false;
    };

    // Im Terminal der Halle steht diese Seite in einem Rahmen (lib/im-terminal.ts),
    // und Discord lässt sich nicht rahmen. Bestätigen und Verbinden mit Discord
    // kehren außerdem in DIESES Fenster zurück (Merker in sessionStorage): Dort
    // öffnet das Konto in einem eigenen Tab, und die Zeile sagt, wie es weitergeht.
    // Ob der Tab aufging, sagt der Browser hier nicht (mit noopener kommt nie
    // ein Fenster zurück): Derselbe Weg steht deshalb als Link in der Zeile.
    const discordImTab = (zeile: HTMLElement | null, sagen: (msg: string) => void): boolean => {
      if (!imTerminal()) return false;
      window.open(location.href, '_blank', 'noopener');
      sagen(D.msgTermTab || '');
      if (zeile) {
        const a = document.createElement('a');
        a.href = location.href;
        a.target = '_blank';
        a.rel = 'noopener';
        a.textContent = D.msgTermTabLink || '';
        zeile.append(' ', a);
      }
      return true;
    };

    // Subtiler 3D-Tilt auf der Profilkarte (nur Desktop mit Maus, kein Reduced-Motion)
    const tiltCard = document.querySelector('.vp-card') as HTMLElement | null;
    const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (tiltCard && canHover && !reducedMotion) {
      tiltCard.style.transition = 'transform 0.18s ease-out';
      tiltCard.addEventListener('mousemove', (e: MouseEvent) => {
        const r = tiltCard.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        tiltCard.style.transform =
          `perspective(1200px) rotateX(${(-py * 2.5).toFixed(2)}deg) rotateY(${(px * 2.5).toFixed(2)}deg)`;
      });
      tiltCard.addEventListener('mouseleave', () => {
        tiltCard.style.transform = 'perspective(1200px) rotateX(0deg) rotateY(0deg)';
      });
    }

    // Copy-Handle-Button (kopiert "@handle" ins Clipboard, kurzes ✓-Feedback)
    const btnCopyHandle = document.getElementById('pcCopyHandle');
    if (btnCopyHandle) {
      btnCopyHandle.addEventListener('click', async () => {
        const handleTxt = document.getElementById('pcHandle')?.textContent || '';
        try { await navigator.clipboard.writeText(handleTxt); } catch {}
        btnCopyHandle.classList.add('copied');
        setTimeout(() => btnCopyHandle.classList.remove('copied'), 1500);
      });
    }

    // Section-Navigation: Top-Tabs (data-tab) schalten die Panels; die
    // Schnellsprung-/Metrik-Karten der Übersicht (data-tab-jump) springen in
    // dieselben Panels. Übersicht ist Default (im Markup aktiv/sichtbar gerendert).
    const navItems = document.querySelectorAll<HTMLElement>('.tab[data-tab]');
    const tabPanels = document.querySelectorAll<HTMLElement>('.acx-tab-panel');
    const activateSection = (target: string | undefined) => {
      if (!target) return;
      if (!document.getElementById(`tab-panel-${target}`)) return;
      navItems.forEach(b => b.setAttribute('aria-selected', b.dataset.tab === target ? 'true' : 'false'));
      tabPanels.forEach(p => { p.hidden = p.id !== `tab-panel-${target}`; });
      // Bereich in der Adresse merken (#friends …): Neu laden und Links von
      // außen landen im selben Bereich.
      try { history.replaceState(null, '', target === 'overview' ? location.pathname + location.search : '#' + target); } catch { /* egal */ }
      // Breite Schirme: der Bereich scrollt in seinem Kasten, also dort nach
      // oben. Handy: die Seite scrollt — zum Bereich springen, wenn man
      // darunter steht.
      const main = document.querySelector('.acc-main') as HTMLElement | null;
      if (!main) return;
      main.scrollTop = 0;
      const navH = cssPx(getComputedStyle(document.documentElement).getPropertyValue('--nav')) || 64;
      const y = Math.max(0, main.getBoundingClientRect().top + window.pageYOffset - navH - 8);
      if (window.pageYOffset > y + 4) { try { window.scrollTo({ top: y, behavior: 'smooth' }); } catch { window.scrollTo(0, y); } }
    };
    navItems.forEach(btn => btn.addEventListener('click', () => activateSection(btn.dataset.tab)));
    if (location.hash.length > 1) activateSection(location.hash.slice(1));
    // Am Reiter „Freunde" steht nur, was wartet: offene Anfragen an mich und
    // ungelesene Nachrichten (dieselbe Zahl wie am Konto-Knopf). Reine Anzahlen
    // (Freunde, Gespeichertes) sahen wie Hinweise aus und stehen nicht mehr da.
    let newReq = 0, newMsg = 0;
    const paintFriendsNew = () => {
      const el = document.getElementById('navFriendsNew');
      if (!el) return;
      const n = newReq + newMsg;
      el.textContent = n > 99 ? '99+' : String(n);
      el.hidden = n <= 0;
    };
    document.addEventListener('vb:chat-unread', (e) => { newMsg = Number((e as CustomEvent).detail) || 0; paintFriendsNew(); });
    // Freundesliste merken: der Aktivitäts-Feed liest sie, wenn er so weit ist
    type FriendSeen = { since?: string; p?: { display_name?: string | null; handle?: string | null } };
    let friendsSeen: FriendSeen[] | null = null;
    let onFriends: (() => void) | null = null;
    document.addEventListener('vb:friends', (e) => {
      const d = (e as CustomEvent).detail || {};
      newReq = (d.incoming || []).length;
      paintFriendsNew();
      friendsSeen = d.friends || [];
      onFriends?.();
    });

    // Pfeil-/Home-/End-Navigation der ARIA-Tablist (a11y)
    const tablistEl = document.querySelector('[role="tablist"]');
    if (tablistEl) tablistEl.addEventListener('keydown', (e) => {
      const ev = e as KeyboardEvent;
      const arr = Array.from(navItems);
      const i = arr.indexOf(document.activeElement as HTMLElement);
      if (i < 0) return;
      let n = -1;
      if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') n = (i + 1) % arr.length;
      else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') n = (i - 1 + arr.length) % arr.length;
      else if (ev.key === 'Home') n = 0;
      else if (ev.key === 'End') n = arr.length - 1;
      else return;
      ev.preventDefault(); arr[n].focus(); arr[n].click();
    });

    // Sprung aus dem Cockpit (Profil-Check): Bereich öffnen und das Feld
    // zeigen, das fehlt. Ohne Bereich (Discord-Karte am Rand) nur hinzeigen.
    document.addEventListener('vb:tab', (e) => {
      const d = ((e as CustomEvent).detail || {}) as { tab?: string; el?: string };
      if (d.tab) activateSection(d.tab);
      const el = d.el ? document.getElementById(d.el) : null;
      if (!el) return;
      requestAnimationFrame(() => {
        try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch { el.scrollIntoView(); }
        const f = el.matches('input,textarea,select,button') ? el : el.querySelector<HTMLElement>('input:not([type=hidden]),textarea,select,button');
        f?.focus({ preventScroll: true });
        el.classList.remove('ck-flash');
        void el.offsetWidth;
        el.classList.add('ck-flash');
        setTimeout(() => el.classList.remove('ck-flash'), 1600);
      });
    });

    document.querySelectorAll<HTMLElement>('[data-tab-jump]').forEach(btn => {
      btn.addEventListener('click', () => activateSection(btn.dataset.tabJump));
      // Klickbare Metrik-Karten (role=button) auch per Enter/Space bedienen
      if (btn.getAttribute('role') === 'button') {
        btn.addEventListener('keydown', (e) => {
          const ev = e as KeyboardEvent;
          if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); activateSection(btn.dataset.tabJump); }
        });
      }
    });

    const init = async () => {
      const { data } = await supabase.auth.getSession();
      const session = data.session;
      if (!session) {
        const here = location.pathname + location.search;
        location.replace(D.login! + '?next=' + encodeURIComponent(here));
        return;
      }

      const { data: userData, error: userErr } = await supabase.auth.getUser();
      if (userErr) {
        const st = (userErr as { status?: number }).status;
        if (st === 401 || st === 403) {
          clearAccountTraces(session.user.id, 'signout', browserStores());
          await supabase.auth.signOut({ scope: 'local' });
          location.replace(D.login!);
          return;
        }
        throw userErr;
      }
      if (!userData.user) {
        clearAccountTraces(session.user.id, 'signout', browserStores());
        await supabase.auth.signOut({ scope: 'local' });
        location.replace(D.login!);
        return;
      }
      const user = userData.user;

      // Zweiter Faktor: hat das Konto einen bestätigten Authenticator und
      // steht diese Sitzung noch ohne Code (z. B. nach „Mit Discord
      // bestätigen“ oder dem Verbinden von Discord), kommt zuerst der Code.
      // Abbruch meldet ab — wie auf der Anmeldeseite.
      if (await needsCode(supabase, true)) {
        if (!(await askCode(supabase))) {
          await supabase.auth.signOut({ scope: 'local' });
          location.replace(D.login! + '?next=' + encodeURIComponent(location.pathname + location.search));
          return;
        }
        document.dispatchEvent(new CustomEvent('vb:aal2'));
      }

      // Header Identity
      document.getElementById('idEmail')!.textContent = user.email || '—';
      if (user.created_at) {
        const sinceTxt = new Date(user.created_at).toLocaleDateString(
          lang === 'de' ? 'de-DE' : 'en-US',
          { month: 'long', year: 'numeric' },
        );
        document.getElementById('idSince')!.textContent = sinceTxt;
        const statSinceEl = document.getElementById('pcStatSince');
        if (statSinceEl) statSinceEl.textContent = sinceTxt;
      }

      // Registry-ID: erste 8 Hex-Zeichen der User-ID (uppercase)
      const regHex = (user.id || '').replace(/[^a-f0-9]/gi, '').toUpperCase();
      const regId = 'VB-' + (regHex.slice(0, 8) || '00000000');
      const regEl = document.getElementById('pcRegistryId');
      if (regEl) regEl.textContent = regId;
      const ovRegEl = document.getElementById('ovRegId');
      if (ovRegEl) ovRegEl.textContent = regId;

      // Profile State
      let profileState: Record<string, any> = {
        display_name: '',
        handle: '',
        bio: '',
        banner_url: '/assets/t-pyro-2.jpg',
        avatar_url: '',
        avatar_icon: '◆',
        avatar_color: '#2dd4ff',
        status_state: 'online',
        status_text: '',
        role: '',
        rsi_handle: '',
        rsi_verified: false,
        discord_tag: '',
        org_name: '',
        is_tester: false,
        tester_credit: false,
        share_activity: true,
        show_favorites: true,
        presence_visibility: 'friends',
        social_twitch: '',
        social_youtube: '',
        social_x: '',
      };

      // Zähler für den Stats-Readout (werden nach dem jeweiligen Load gesetzt)
      let favCount = 0;
      let friendCount = 0;

      // Load Profile from LocalStorage + Supabase with schema fault-tolerance
      const localKey = `vb_profile_${user.id}`;
      const savedLocal = localStorage.getItem(localKey);
      if (savedLocal) {
        try {
          const parsed = JSON.parse(savedLocal);
          delete parsed.rsi_verified;
          Object.assign(profileState, parsed);
        } catch {}
      }

      // Spalten der geladenen Zeile: daran sieht das Formular, ob die
      // Datenbank eine neuere Einstellung (presence_visibility) schon kennt.
      let profileCols: string[] | null = null;
      try {
        const { data: profile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .maybeSingle();

        if (profile) { Object.assign(profileState, profile); profileCols = Object.keys(profile); }
      } catch (err) {
        const { data: basicProfile } = await supabase
          .from('profiles')
          .select('display_name, handle, rsi_verified')
          .eq('id', user.id)
          .maybeSingle();
        if (basicProfile) Object.assign(profileState, basicProfile);
      }

      // Enforce DB value: rsi_verified is only true if explicitly boolean true in DB
      profileState.rsi_verified = profileState.rsi_verified === true;
      // Testpilot-Spiegelspalten (D-19/D-22): is_tester ist ausschliesslich
      // gelesen (siehe Speicherstellen-Kommentar weiter unten, der es NIE
      // mitsendet); tester_credit ist die eigene Zustimmung des Nutzers und
      // wird beim Speichern mitgesendet.
      profileState.is_tester = profileState.is_tester === true;
      profileState.tester_credit = profileState.tester_credit === true;

      // Serverseitige RSI-Bio-Prüfung über die Supabase Edge Function
      // 'verify-rsi' — die Site ist statisch (Docker/nginx auf Coolify) und
      // kann selbst keinen Server-Code ausführen; Browser-Aufrufe auf RSI
      // werden von Cloudflare CORS/Bot-Protection blockiert. supabase-js hängt
      // das Session-JWT automatisch an. Den Prüfcode stellt der Server aus
      // ({ action: 'challenge', rsi_handle }) und bindet ihn an Konto und
      // Handle; geprüft wird mit { action: 'verify', rsi_handle? } — Handle und
      // Code liest die Function dann selbst aus der Datenbank, und sie hält das
      // Ergebnis auch selbst fest (Abzeichen setzen oder entziehen).
      // Rückgabe: HTTP-Status und JSON. status 0 = nicht erreichbar. Nur 200
      // ist ein Prüfergebnis; alles andere (429 gedrosselt, 502/504 RSI nicht
      // erreichbar, 409/410 kein oder abgelaufener Code) ändert nichts.
      const RSI_HANDLE_RE = /^[A-Za-z0-9_-]{3,60}$/;
      const cleanRsiHandle = (v: string) => v.trim().replace(/^@+/, '');
      const rsiCall = async (body: Record<string, unknown>): Promise<{ status: number; data: any }> => {
        try {
          const { data, error } = await supabase.functions.invoke('verify-rsi', { body, timeout: 20000 });
          if (!error) return { status: 200, data };
          const ctx = (error as { context?: unknown }).context;
          if (ctx instanceof Response) {
            let payload: any = null;
            try { payload = await ctx.json(); } catch {}
            return { status: ctx.status, data: payload };
          }
        } catch (efErr) {
          console.warn('verify-rsi edge function call failed:', efErr);
        }
        return { status: 0, data: null };
      };
      // Altlast des früheren Ablaufs (Code im Browser erzeugt) aufräumen.
      try { localStorage.removeItem('vb_rsi_code'); } catch {}

      // Populate Inputs
      const nameInput = document.getElementById('pfName') as HTMLInputElement;
      const handleInput = document.getElementById('pfHandle') as HTMLInputElement;
      const bioInput = document.getElementById('pfBio') as HTMLTextAreaElement;
      const bannerUrlInput = document.getElementById('pfBannerUrl') as HTMLInputElement;
      const avatarUrlInput = document.getElementById('pfAvatarUrl') as HTMLInputElement;
      const statusStateSelect = document.getElementById('pfStatusState') as HTMLSelectElement;
      const statusTextInput = document.getElementById('pfStatusText') as HTMLInputElement;
      const roleSelect = document.getElementById('pfRole') as HTMLSelectElement;
      const rsiHandleInput = document.getElementById('pfRsiHandle') as HTMLInputElement;
      const discordInput = document.getElementById('pfDiscord') as HTMLInputElement;
      const orgInput = document.getElementById('pfOrg') as HTMLInputElement;
      const shareActInput = document.getElementById('pfShareActivity') as HTMLInputElement | null;
      const showFavsInput = document.getElementById('pfShowFavs') as HTMLInputElement | null;
      const presVisSelect = document.getElementById('pfPresenceVis') as HTMLSelectElement | null;
      const socialInputs = {
        social_twitch: document.getElementById('pfTwitch') as HTMLInputElement | null,
        social_youtube: document.getElementById('pfYoutube') as HTMLInputElement | null,
        social_x: document.getElementById('pfX') as HTMLInputElement | null,
      };

      nameInput.value = profileState.display_name || '';
      handleInput.value = profileState.handle || '';
      bioInput.value = profileState.bio || '';
      bannerUrlInput.value = profileState.banner_url || '';
      avatarUrlInput.value = profileState.avatar_url || '';
      // Aktivität: nur ingame/mission sind gültige manuelle Werte; alles andere
      // (Alt-Präsenz online/away/offline oder leer) => "Automatisch" ('').
      statusStateSelect.value = (profileState.status_state === 'ingame' || profileState.status_state === 'mission')
        ? profileState.status_state : '';
      statusTextInput.value = profileState.status_text || '';
      roleSelect.value = profileState.role || '';
      rsiHandleInput.value = profileState.rsi_handle || '';
      discordInput.value = profileState.discord_tag || '';
      orgInput.value = profileState.org_name || '';
      if (shareActInput) shareActInput.checked = profileState.share_activity !== false;
      if (showFavsInput) showFavsInput.checked = profileState.show_favorites !== false;
      // Wer den Online-Status sieht (profiles.presence_visibility); alles
      // Unbekannte gilt als Vorgabe "Nur Freunde", wie die Spalte selbst.
      const presVisOf = (v: unknown): string => (v === 'all' || v === 'none' ? v : 'friends');
      // Kennt die Datenbank die Einstellung noch nicht (der geladenen Zeile
      // fehlt die Spalte), bleibt die Auswahl verborgen und wird nicht
      // gesendet: eine Wahl, die nichts bewirkt, darf nicht wie gespeichert
      // aussehen.
      let presVisKnown = !profileCols || profileCols.includes('presence_visibility');
      // Bei "Niemand" sieht auch kein Freund die Aktivität: Schalter ausgegraut.
      const syncShareAct = () => { if (shareActInput && presVisSelect) shareActInput.disabled = presVisKnown && presVisSelect.value === 'none'; };
      const hidePresVis = () => {
        presVisKnown = false;
        const field = presVisSelect ? presVisSelect.closest<HTMLElement>('.field') : null;
        if (field) field.style.display = 'none';
        syncShareAct();
      };
      if (presVisSelect) {
        presVisSelect.value = presVisOf(profileState.presence_visibility);
        presVisSelect.addEventListener('change', syncShareAct);
      }
      if (!presVisKnown) hidePresVis();
      syncShareAct();
      SOCIALS.forEach((s) => { const el = socialInputs[s.key]; if (el) el.value = profileState[s.key] || ''; });
      const ovSoc = document.getElementById('ovSocials');
      if (ovSoc) renderSocialLinks(ovSoc, profileState);

      // Öffentliches Profil am Rand: ein Link mit der Adresse, sobald ein
      // Handle gespeichert ist. Ohne Handle führt er zum Feld Handle.
      const pubLink = document.getElementById('ovBtnShare') as HTMLAnchorElement | null;
      const paintShare = () => {
        if (!pubLink) return;
        const lbl = document.getElementById('ovPubLbl');
        const url = document.getElementById('ovPubUrl');
        const h = /^[a-z0-9_]{3,24}$/.test(profileState.handle || '') ? String(profileState.handle) : '';
        if (h) {
          const path = (lang === 'de' ? '/de/pilot/' : '/pilot/') + encodeURIComponent(h);
          pubLink.href = path;
          pubLink.dataset.state = 'open';
          if (lbl) lbl.textContent = pubLink.dataset.open || '';
          // Umbruch erst vor dem Handle: in der schmalen Leiste steht die
          // Adresse dann auf zwei Zeilen, und das Handle bleibt ganz lesbar.
          if (url) url.replaceChildren(location.host + path.slice(0, -h.length), document.createElement('wbr'), h);
        } else {
          pubLink.href = '#profile';
          pubLink.dataset.state = 'setup';
          if (lbl) lbl.textContent = pubLink.dataset.setup || '';
          if (url) url.textContent = pubLink.dataset.noHandle || '';
        }
      };
      if (pubLink) {
        pubLink.addEventListener('click', (e) => {
          if (pubLink.dataset.state === 'open') return;
          e.preventDefault();
          document.dispatchEvent(new CustomEvent('vb:tab', { detail: { tab: 'profile', el: 'pfHandle' } }));
        });
        document.addEventListener('vb:profile-saved', paintShare);
        paintShare();
      }

      // Testpilot-Zustimmungsschalter (D-22): nur sichtbar, wenn das Konto
      // die Eigenschaft traegt. Wer die Rolle nicht hat, sieht keinen
      // Schalter fuer eine Liste, in die er ohnehin nicht kaeme.
      const testerPanel = document.getElementById('pfTesterPanel');
      const testerCreditInput = document.getElementById('pfTesterCredit') as HTMLInputElement | null;
      if (testerPanel) testerPanel.hidden = profileState.is_tester !== true;
      if (testerCreditInput) testerCreditInput.checked = profileState.tester_credit === true;

      // Visual Pickers Binding
      const bannerButtons = document.querySelectorAll('.banner-thumb-card');
      bannerButtons.forEach(btn => {
        btn.addEventListener('click', () => {
          bannerButtons.forEach(b => b.classList.remove('selected'));
          btn.classList.add('selected');
          const bUrl = (btn as HTMLElement).dataset.bannerUrl || '';
          bannerUrlInput.value = bUrl;
          profileState.banner_url = bUrl;
          updateCard();
        });
      });

      const avatarButtons = document.querySelectorAll('.avatar-thumb-card');
      avatarButtons.forEach(btn => {
        btn.addEventListener('click', () => {
          avatarButtons.forEach(a => a.classList.remove('selected'));
          btn.classList.add('selected');
          const icon = (btn as HTMLElement).dataset.avatarIcon || '◆';
          const defaultColor = (btn as HTMLElement).dataset.avatarColor || '#2dd4ff';
          profileState.avatar_icon = icon;
          profileState.avatar_color = defaultColor;
          // Icon gewählt → ein evtl. hochgeladenes/URL-Avatarbild weichen lassen,
          // damit das Icon sichtbar wird.
          avatarUrlInput.value = '';
          profileState.avatar_url = '';
          const avRemoveBtn = document.getElementById('pfAvatarRemove');
          if (avRemoveBtn) avRemoveBtn.hidden = true;
          // Farbschwatch-Highlight passend zur Icon-Standardfarbe mitziehen
          colorSwatches.forEach(s => s.classList.toggle('selected', ((s as HTMLElement).dataset.color || '').toLowerCase() === defaultColor.toLowerCase()));
          updateCard();
        });
      });

      const colorSwatches = document.querySelectorAll('.color-swatch');
      colorSwatches.forEach(sw => {
        sw.addEventListener('click', () => {
          colorSwatches.forEach(s => s.classList.remove('selected'));
          sw.classList.add('selected');
          const col = (sw as HTMLElement).dataset.color || '#2dd4ff';
          profileState.avatar_color = col;
          updateCard();
        });
      });

      // Live Profile Card Renderer
      const updateCard = () => {
        // Wie die oeffentliche Seite (display_name, sonst Handle); nie ein
        // Teil der Mailadresse, auch nicht in der Vorschau.
        const dName = nameInput.value.trim() || handleInput.value.trim() || 'Citizen';
        const dHandle = handleInput.value.trim() ? `@${handleInput.value.trim()}` : '@citizen';

        document.getElementById('pcName')!.textContent = dName;
        document.getElementById('pcHandle')!.textContent = dHandle;
        
        // Avatar Icon & Accent Color
        const initial = profileState.avatar_icon || dName.trim().charAt(0).toUpperCase() || '◆';
        const avColor = profileState.avatar_color || '#2dd4ff';
        
        { const idAvHead = document.getElementById('idAvatar'); if (idAvHead) idAvHead.textContent = dName.trim().charAt(0).toUpperCase() || '◆'; }
        const pcAvTxt = document.getElementById('pcAvatarText')!;
        pcAvTxt.textContent = initial;

        const pcAvBox = document.getElementById('pcAvatarBox')!;
        pcAvBox.style.color = avColor;
        pcAvBox.style.borderColor = avColor;
        pcAvBox.style.boxShadow = `0 0 25px ${avColor}55`;

        // Custom Avatar Image
        const avUrl = avatarUrlInput.value.trim();
        const pcAvImg = document.getElementById('pcAvatarImg') as HTMLImageElement;
        if (avUrl) {
          pcAvImg.src = avUrl;
          pcAvImg.hidden = false;
          pcAvTxt.hidden = true;
        } else {
          pcAvImg.hidden = true;
          pcAvTxt.hidden = false;
        }

        // Banner Image
        const bUrl = bannerUrlInput.value.trim() || profileState.banner_url || '/assets/t-pyro-2.jpg';
        const bannerImgEl = document.getElementById('pcBannerImg');
        const bCss = cssUrl(bUrl);
        if (bannerImgEl && bCss) bannerImgEl.style.backgroundImage = bCss;

        // Bio
        const bioTxt = bioInput.value.trim();
        const pcBioEl = document.getElementById('pcBio')!;
        if (bioTxt) {
          pcBioEl.textContent = bioTxt;
        } else {
          pcBioEl.innerHTML = `<em class="bio-empty">${lang === 'de' ? 'Noch keine Biografie angegeben.' : 'No bio provided yet.'}</em>`;
        }

        // Status Indicator
        // Präsenz auf dem eigenen Dashboard = online (der Nutzer schaut aktiv zu);
        // eine manuelle Aktivität (ingame/mission) überschreibt nur das Label.
        // Andere sehen die echte Auto-Präsenz aus last_seen (Views public/social_profiles).
        const stState = resolveStatusKey('online', statusStateSelect.value);
        const stInfo = (STATUS_STATES as any)[stState] || STATUS_STATES.online;
        const statusDot = document.getElementById('pcStatusDot')!;
        statusDot.style.background = stInfo.color;
        statusDot.style.boxShadow = `0 0 10px ${stInfo.color}`;
        statusDot.classList.toggle('pulse', !!stInfo.pulse);
        statusDot.title = `Status: ${lang === 'de' ? stInfo.labelDe : stInfo.labelEn}`;

        document.getElementById('pcStatusStateLabel')!.textContent = lang === 'de' ? stInfo.labelDe : stInfo.labelEn;
        const cStatusText = statusTextInput.value.trim();
        const customStatusEl = document.getElementById('pcStatusCustomText')!;
        const sepEl = document.getElementById('pcStatusSep')!;
        if (cStatusText) {
          customStatusEl.textContent = cStatusText;
          customStatusEl.hidden = false;
          sepEl.hidden = false;
        } else {
          customStatusEl.hidden = true;
          sepEl.hidden = true;
        }

        // Role Badge
        const selectedRoleKey = roleSelect.value;
        const roleObj = CITIZEN_ROLES.find(r => r.id === selectedRoleKey);
        const roleBadge = document.getElementById('pcRoleBadge')!;
        if (roleObj) {
          document.getElementById('pcRoleIcon')!.textContent = roleObj.symbol;
          document.getElementById('pcRoleText')!.textContent = lang === 'de' ? roleObj.labelDe : roleObj.labelEn;
          roleBadge.hidden = false;
        } else {
          roleBadge.hidden = true;
        }

        // RSI Verified Badge & Link
        const rsiHandle = rsiHandleInput.value.trim();
        const rsiBadge = document.getElementById('pcRsiVerified')!;
        const rsiLink = document.getElementById('pcLinkRsi') as HTMLAnchorElement;
        const rsiVerifyIndicator = document.getElementById('rsiVerifiedStatus')!;

        // Badge nur, wenn das eingetragene Handle dem serverseitig verifizierten
        // Handle entspricht (Handle-Wechsel entzieht das Badge; RSI-Handles sind
        // case-insensitiv, daher Case-frei vergleichen).
        const isVerified = profileState.rsi_verified === true && !!rsiHandle
          && rsiHandle.toLowerCase() === (profileState.rsi_handle || '').toLowerCase();
        rsiBadge.hidden = !isVerified;
        if (rsiVerifyIndicator) rsiVerifyIndicator.hidden = !isVerified;
        const rsiDot = document.getElementById('pcRsiDot');
        if (rsiDot) rsiDot.hidden = !isVerified;

        if (rsiHandle) {
          rsiLink.href = `https://robertsspaceindustries.com/citizens/${encodeURIComponent(rsiHandle)}`;
          document.getElementById('pcTxtRsi')!.textContent = rsiHandle;
          rsiLink.hidden = false;
        } else {
          rsiLink.hidden = true;
        }

        // Discord & Org Pills
        const discordTxt = discordInput.value.trim();
        const pillDiscord = document.getElementById('pcPillDiscord')!;
        if (discordTxt) {
          document.getElementById('pcTxtDiscord')!.textContent = discordTxt;
          pillDiscord.hidden = false;
        } else {
          pillDiscord.hidden = true;
        }

        const orgTxt = orgInput.value.trim();
        const pillOrg = document.getElementById('pcPillOrg')!;
        if (orgTxt) {
          document.getElementById('pcTxtOrg')!.textContent = orgTxt;
          pillOrg.hidden = false;
        } else {
          pillOrg.hidden = true;
        }

        // Stats-Readout: Freunde (echt aus der DB), Favoriten, Vollständigkeit
        const setStat = (id: string, val: string) => {
          const el = document.getElementById(id);
          if (el) el.textContent = val;
        };
        setStat('pcStatFriends', String(friendCount));
        setStat('pcStatFavs', String(favCount));

        // Dieselben zehn Felder prüft die View public.profile_badges für das
        // Abzeichen auf der Pilotenseite und auf Discord. Nur gemeinsam ändern.
        const completeFields = [
          nameInput.value.trim(),
          handleInput.value.trim(),
          bioInput.value.trim(),
          bannerUrlInput.value.trim() || profileState.banner_url,
          avatarUrlInput.value.trim() || profileState.avatar_icon,
          roleSelect.value,
          rsiHandleInput.value.trim(),
          discordInput.value.trim(),
          orgInput.value.trim(),
          statusTextInput.value.trim(),
        ];
        const pct = Math.round(
          (completeFields.filter(v => !!v).length / completeFields.length) * 100,
        );
        setStat('pcStatComplete', pct + '%');
        const statBar = document.getElementById('pcStatBar') as HTMLElement | null;
        if (statBar) statBar.style.width = pct + '%';

        // Mini-Pilotenseite neben dem Formular (account-profile-view.ts):
        // dieselben Werte, wie sie ein Besucher von /pilot/<handle> sähe.
        document.dispatchEvent(new CustomEvent('vb:profile-view', { detail: {
          name: dName,
          handle: handleInput.value.trim().toLowerCase(),
          savedHandle: profileState.handle || '',
          icon: initial, color: avColor, avatar: avUrl, banner: bUrl,
          state: lang === 'de' ? stInfo.labelDe : stInfo.labelEn, stateColor: stInfo.color, pulse: !!stInfo.pulse,
          statusText: cStatusText,
          role: roleObj ? `${roleObj.symbol} ${lang === 'de' ? roleObj.labelDe : roleObj.labelEn}` : '',
          verified: isVerified, rsi: rsiHandle, org: orgTxt, bio: bioTxt,
          socials: Object.fromEntries(SOCIALS.map((s) => [s.key, normalizeSocial(s.key, socialInputs[s.key]?.value || '') || ''])),
          tester: profileState.is_tester === true,
          complete: pct === 100,
          since: user.created_at || '',
          showFavs: showFavsInput ? showFavsInput.checked : true,
        } }));

        // ---- Übersicht spiegeln (identische Werte wie die Profilkarte) ----
        const ovTxt = (id: string, val: string) => { const el = document.getElementById(id); if (el) el.textContent = val; };
        ovTxt('ovHeadName', dName);
        ovTxt('ovName', dName);
        ovTxt('navWho', dName);
        ovTxt('ovHandle', dHandle);

        const ovBox = document.getElementById('ovAvatarBox') as HTMLElement | null;
        if (ovBox) { ovBox.style.color = avColor; ovBox.style.borderColor = avColor; ovBox.style.boxShadow = `0 0 25px ${avColor}55`; }
        const ovAvTxt = document.getElementById('ovAvatarText') as HTMLElement | null;
        const ovAvImg = document.getElementById('ovAvatarImg') as HTMLImageElement | null;
        if (ovAvTxt) ovAvTxt.textContent = initial;
        if (ovAvImg && ovAvTxt) {
          if (avUrl) { ovAvImg.src = avUrl; ovAvImg.hidden = false; ovAvTxt.hidden = true; }
          else { ovAvImg.hidden = true; ovAvTxt.hidden = false; }
        }
        // Sidebar-Mini-Avatar (Bild oder Initiale)
        const navMini = document.getElementById('idAvatar') as HTMLElement | null;
        if (navMini) {
          if (avUrl) { navMini.innerHTML = ''; const im = document.createElement('img'); im.src = avUrl; im.alt = ''; navMini.appendChild(im); }
          else { navMini.textContent = dName.trim().charAt(0).toUpperCase() || '◆'; navMini.style.color = avColor; navMini.style.borderColor = avColor; }
        }

        const ovBanner = document.getElementById('ovBanner') as HTMLElement | null;
        const ovCss = cssUrl(bUrl);
        if (ovBanner && ovCss) ovBanner.style.backgroundImage = ovCss;

        const ovDot = document.getElementById('ovStatusDot') as HTMLElement | null;
        if (ovDot) { ovDot.style.background = stInfo.color; ovDot.classList.toggle('pulse', !!stInfo.pulse); }
        ovTxt('ovStatusLabel', (lang === 'de' ? stInfo.labelDe : stInfo.labelEn) + (cStatusText ? ' · ' + cStatusText : ''));

        const ovRolePill = document.getElementById('ovRolePill') as HTMLElement | null;
        if (ovRolePill) {
          ovRolePill.hidden = !roleObj;
          if (roleObj) { ovTxt('ovRoleIcon', roleObj.symbol); ovTxt('ovRoleText', lang === 'de' ? roleObj.labelDe : roleObj.labelEn); }
        }
        const ovVer = document.getElementById('ovVerified') as HTMLElement | null;
        if (ovVer) ovVer.hidden = !isVerified;
        const ovOrgPill = document.getElementById('ovOrgPill') as HTMLElement | null;
        if (ovOrgPill) { ovOrgPill.hidden = !orgTxt; if (orgTxt) ovTxt('ovOrgText', orgTxt); }

        // Hero-Lede aus der Bio (erste Zeile), sonst ausblenden
        const ovLede = document.getElementById('ovLede') as HTMLElement | null;
        if (ovLede) { ovLede.textContent = bioTxt; ovLede.hidden = !bioTxt; }

        // Vollständigkeits-Ring + Resttext
        ovTxt('ovComplete', pct + '%');
        const ovRing = document.getElementById('ovRing') as unknown as SVGCircleElement | null;
        if (ovRing) ovRing.style.strokeDashoffset = String(113 * (1 - pct / 100));
        const missing = completeFields.filter(v => !v).length;
        ovTxt('ovCompleteSub', missing === 0 ? ovTpl('lComplete')
          : missing === 1 ? ovTpl('lMissing1') : ovTpl('lMissing').replace('%n%', String(missing)));

        // RSI-Kachel
        const ovRsi = document.getElementById('ovRsi') as HTMLElement | null;
        if (ovRsi) {
          ovRsi.textContent = isVerified ? ovTpl('lRsiYes') : ovTpl('lRsiNo');
          ovRsi.classList.toggle('no', !isVerified);
        }
        ovTxt('ovRsiSub', rsiHandle ? '@' + rsiHandle : '');

        // Profil-Check im Cockpit (account-cockpit.ts): dieselben zehn Felder
        // wie der Ring, je mit dem Ort, an dem man es ausfüllt.
        const ck = (k: string, i: number, tab: string, el: string) => ({ k, ok: !!completeFields[i], tab, el });
        document.dispatchEvent(new CustomEvent('vb:profile-check', { detail: [
          ck('handle', 1, 'profile', 'pfHandle'),
          ck('avatar', 4, 'profile', 'avatarGridPicker'),
          ck('bio', 2, 'profile', 'pfBio'),
          ck('status', 9, 'profile', 'pfStatusText'),
          ck('role', 5, 'profile', 'pfRole'),
          ck('org', 8, 'profile', 'pfOrg'),
          ck('rsi', 6, 'security', 'pfRsiHandle'),
          ck('discord', 7, '', 'discordLinkCard'),
          ck('banner', 3, 'profile', 'bannerGridPicker'),
          ck('name', 0, 'profile', 'pfName'),
        ] }));
      };

      [nameInput, handleInput, bioInput, bannerUrlInput, avatarUrlInput, statusStateSelect, statusTextInput, roleSelect, rsiHandleInput, discordInput, orgInput, ...Object.values(socialInputs), showFavsInput].forEach(el => {
        if (!el) return;
        el.addEventListener('input', updateCard);
        el.addEventListener('change', updateCard);
      });

      updateCard();

      // Stille Nachprüfung, wenn das Konto verifiziert ist. Nur ein eindeutiges
      // "Code steht nicht mehr in der Bio" (200, verified:false) nimmt das
      // Abzeichen — die Function hat es dann schon serverseitig entzogen.
      // Steht HINTER der Deklaration von updateCard: vorher rief der Block die
      // Funktion vor ihrer `const`-Zeile auf (TS2448). Das ging nur gut, weil
      // zwischen beiden Stellen kein await lag.
      if (profileState.rsi_verified === true && profileState.rsi_handle) {
        (async () => {
          const r = await rsiCall({ action: 'verify' });
          if (r.status === 200 && r.data && r.data.verified === false) {
            console.warn('Re-verification: RSI bio code missing, badge revoked server-side.');
            profileState.rsi_verified = false;
            updateCard();
          }
        })();
      }

      // ---- Preset-Highlights an den geladenen Profil-Zustand angleichen ----
      // (früher hart auf idx===0; jetzt spiegeln sie den echten gespeicherten Wert)
      document.querySelectorAll('.banner-thumb-card').forEach(b =>
        b.classList.toggle('selected', (b as HTMLElement).dataset.bannerUrl === (profileState.banner_url || '')));
      document.querySelectorAll('.avatar-thumb-card').forEach(b =>
        b.classList.toggle('selected', (b as HTMLElement).dataset.avatarIcon === (profileState.avatar_icon || '')));
      colorSwatches.forEach(s =>
        s.classList.toggle('selected', ((s as HTMLElement).dataset.color || '').toLowerCase() === (profileState.avatar_color || '').toLowerCase()));

      // ---- Bild-Zuschnitt: Vorschau, Verschieben, Zoomen vor dem Upload ----
      // Der Rahmen zeigt exakt den spaeter sichtbaren Ausschnitt; beim Uebernehmen
      // wird genau dieser Bereich auf die Zielgroesse gerendert (WebP) und NUR der
      // zugeschnittene Blob hochgeladen — nicht das Original.
      const CROP_OUT: Record<string, { w: number; h: number }> = {
        avatar: { w: 512, h: 512 },
        banner: { w: 1600, h: 450 },
      };
      const cropModal = document.getElementById('cropModal') as HTMLDialogElement | null;
      const cropStage = document.getElementById('cropStage') as HTMLElement | null;
      const cropImg = document.getElementById('cropImg') as HTMLImageElement | null;
      const cropZoomEl = document.getElementById('cropZoom') as HTMLInputElement | null;
      const cropApplyBtn = document.getElementById('cropApply') as HTMLButtonElement | null;
      const cropCancelBtn = document.getElementById('cropCancel') as HTMLButtonElement | null;
      const cropResetBtn = document.getElementById('cropReset') as HTMLButtonElement | null;
      const cropTitleEl = document.getElementById('cropTitle');
      const cropPreviewsEl = document.getElementById('cropPreviews');
      const cropPvLg = document.getElementById('cropPvLg') as HTMLCanvasElement | null;
      const cropPvSm = document.getElementById('cropPvSm') as HTMLCanvasElement | null;
      const cropZoomVal = document.getElementById('cropZoomVal');
      const cropZoomIn = document.getElementById('cropZoomIn');
      const cropZoomOut = document.getElementById('cropZoomOut');
      const cropRotL = document.getElementById('cropRotL');
      const cropRotR = document.getElementById('cropRotR');
      const cropFlipBtn = document.getElementById('cropFlip');
      const cropInfoSrc = document.getElementById('cropInfoSrc');
      const cropInfoOut = document.getElementById('cropInfoOut');
      const cropInfoSize = document.getElementById('cropInfoSize');
      const cropWarn = document.getElementById('cropWarn');

      // Vorschau-Groessen je Art — gleiches Seitenverhaeltnis wie die Ausgabe
      const CROP_PV: Record<string, Array<{ w: number; h: number }>> = {
        avatar: [{ w: 96, h: 96 }, { w: 40, h: 40 }],
        banner: [{ w: 232, h: 65 }, { w: 116, h: 33 }],
      };

      const cropState = {
        nw: 0, nh: 0, sw: 0, sh: 0, base: 1, zoom: 1, tx: 0, ty: 0,
        rot: 0, flip: false, kind: 'avatar' as 'avatar' | 'banner',
      };

      // Sichtbare Bildmasse nach Drehung (bei 90/270 vertauscht)
      const cropEff = () => (cropState.rot % 180 === 0
        ? { w: cropState.nw, h: cropState.nh }
        : { w: cropState.nh, h: cropState.nw });

      // Zeichnet den aktuellen Ausschnitt in ein Canvas beliebiger Groesse und
      // spiegelt dabei exakt die CSS-Transform der Buehne — dadurch ist die
      // Vorschau garantiert identisch mit dem spaeteren Ergebnis.
      const cropDrawTo = (canvas: HTMLCanvasElement, ow: number, oh: number) => {
        if (!cropImg || !cropState.sw) return;
        canvas.width = ow; canvas.height = oh;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const k = cropState.base * cropState.zoom;
        const s = ow / cropState.sw;
        ctx.clearRect(0, 0, ow, oh);
        ctx.imageSmoothingQuality = 'high';
        ctx.save();
        ctx.translate(ow / 2, oh / 2);
        ctx.scale(s, s);
        ctx.translate(cropState.tx, cropState.ty);
        ctx.rotate((cropState.rot * Math.PI) / 180);
        ctx.scale(cropState.flip ? -k : k, k);
        ctx.drawImage(cropImg, -cropState.nw / 2, -cropState.nh / 2, cropState.nw, cropState.nh);
        ctx.restore();
      };

      let cropSizeTimer = 0;
      const cropUpdateInfo = () => {
        const out = CROP_OUT[cropState.kind];
        if (cropInfoSrc) cropInfoSrc.textContent = cropState.nw ? `${cropState.nw} × ${cropState.nh}` : '—';
        if (cropInfoOut) cropInfoOut.textContent = `${out.w} × ${out.h}`;
        // Warnen, wenn der gewaehlte Ausschnitt kleiner ist als die Zielgroesse
        const k = cropState.base * cropState.zoom;
        const srcPx = k > 0 ? cropState.sw / k : 0;
        if (cropWarn) cropWarn.hidden = !(srcPx > 0 && srcPx < out.w * 0.9);
        // Dateigroesse verzoegert schaetzen — Encoding ist zu teuer fuer jeden Frame
        if (cropInfoSize) {
          cropInfoSize.textContent = D.cropCalc || '…';
          clearTimeout(cropSizeTimer);
          cropSizeTimer = window.setTimeout(() => {
            const c = document.createElement('canvas');
            cropDrawTo(c, out.w, out.h);
            c.toBlob((b) => {
              if (cropInfoSize) cropInfoSize.textContent = b ? `~ ${Math.max(1, Math.round(b.size / 1024))} KB` : '—';
            }, 'image/webp', 0.9);
          }, 450);
        }
      };

      const renderCrop = () => {
        if (!cropImg) return;
        const k = cropState.base * cropState.zoom;
        const eff = cropEff();
        // Verschiebung so begrenzen, dass nie ein Rand frei liegt
        const maxDx = Math.max(0, (eff.w * k - cropState.sw) / 2);
        const maxDy = Math.max(0, (eff.h * k - cropState.sh) / 2);
        cropState.tx = Math.min(maxDx, Math.max(-maxDx, cropState.tx));
        cropState.ty = Math.min(maxDy, Math.max(-maxDy, cropState.ty));
        cropImg.style.width = cropState.nw + 'px';
        cropImg.style.height = cropState.nh + 'px';
        cropImg.style.transform =
          `translate(-50%, -50%) translate(${cropState.tx}px, ${cropState.ty}px) ` +
          `rotate(${cropState.rot}deg) scale(${cropState.flip ? -k : k}, ${k})`;
        if (cropZoomVal) cropZoomVal.textContent = Math.round(cropState.zoom * 100) + '%';
        const pv = CROP_PV[cropState.kind];
        if (cropPvLg) cropDrawTo(cropPvLg, pv[0].w, pv[0].h);
        if (cropPvSm) cropDrawTo(cropPvSm, pv[1].w, pv[1].h);
        cropUpdateInfo();
      };

      const cropSetZoom = (z: number) => {
        cropState.zoom = Math.min(4, Math.max(1, z));
        if (cropZoomEl) cropZoomEl.value = String(cropState.zoom);
        renderCrop();
      };

      // Drehen: Basis-Zoom neu berechnen, da sich die effektiven Masse tauschen
      const cropRotate = (deg: number) => {
        cropState.rot = (((cropState.rot + deg) % 360) + 360) % 360;
        const eff = cropEff();
        if (cropState.sw && eff.w && eff.h) {
          cropState.base = Math.max(cropState.sw / eff.w, cropState.sh / eff.h);
        }
        cropState.tx = 0; cropState.ty = 0;
        renderCrop();
      };

      if (cropStage) {
        const pts = new Map<number, { x: number; y: number }>();
        let pinchStart = 0, pinchZoom = 1;

        cropStage.addEventListener('pointerdown', (e: PointerEvent) => {
          pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
          cropStage.classList.add('dragging');
          try { cropStage.setPointerCapture(e.pointerId); } catch {}
          if (pts.size === 2) {
            const [a, b] = [...pts.values()];
            pinchStart = Math.hypot(a.x - b.x, a.y - b.y);
            pinchZoom = cropState.zoom;
          }
        });
        cropStage.addEventListener('pointermove', (e: PointerEvent) => {
          const prev = pts.get(e.pointerId);
          if (!prev) return;
          const cur = { x: e.clientX, y: e.clientY };
          pts.set(e.pointerId, cur);
          if (pts.size === 2) {
            const [a, b] = [...pts.values()];
            const dist = Math.hypot(a.x - b.x, a.y - b.y);
            if (pinchStart > 0) cropSetZoom(pinchZoom * (dist / pinchStart));
            return;
          }
          cropState.tx += cur.x - prev.x;
          cropState.ty += cur.y - prev.y;
          renderCrop();
        });
        const endDrag = (e: PointerEvent) => {
          pts.delete(e.pointerId);
          if (pts.size < 2) pinchStart = 0;
          if (pts.size === 0) cropStage.classList.remove('dragging');
          try { cropStage.releasePointerCapture(e.pointerId); } catch {}
        };
        cropStage.addEventListener('pointerup', endDrag);
        cropStage.addEventListener('pointercancel', endDrag);
        cropStage.addEventListener('wheel', (e: WheelEvent) => {
          e.preventDefault();
          cropSetZoom(cropState.zoom + (e.deltaY < 0 ? 0.12 : -0.12));
        }, { passive: false });
      }

      if (cropZoomEl) cropZoomEl.addEventListener('input', () => cropSetZoom(parseFloat(cropZoomEl.value) || 1));
      if (cropZoomIn) cropZoomIn.addEventListener('click', () => cropSetZoom(cropState.zoom + 0.15));
      if (cropZoomOut) cropZoomOut.addEventListener('click', () => cropSetZoom(cropState.zoom - 0.15));
      if (cropRotL) cropRotL.addEventListener('click', () => cropRotate(-90));
      if (cropRotR) cropRotR.addEventListener('click', () => cropRotate(90));
      if (cropFlipBtn) cropFlipBtn.addEventListener('click', () => { cropState.flip = !cropState.flip; renderCrop(); });
      if (cropResetBtn) {
        cropResetBtn.addEventListener('click', () => {
          cropState.rot = 0; cropState.flip = false;
          const eff = cropEff();
          if (cropState.sw && eff.w && eff.h) {
            cropState.base = Math.max(cropState.sw / eff.w, cropState.sh / eff.h);
          }
          cropState.tx = 0; cropState.ty = 0;
          cropSetZoom(1);
        });
      }

      // Tastatur: Pfeile verschieben (Shift = grosse Schritte), +/- zoomen, Enter uebernimmt
      if (cropModal) {
        cropModal.addEventListener('keydown', (e: KeyboardEvent) => {
          const step = e.shiftKey ? 20 : 6;
          if (e.key === 'ArrowLeft') { cropState.tx -= step; renderCrop(); e.preventDefault(); }
          else if (e.key === 'ArrowRight') { cropState.tx += step; renderCrop(); e.preventDefault(); }
          else if (e.key === 'ArrowUp') { cropState.ty -= step; renderCrop(); e.preventDefault(); }
          else if (e.key === 'ArrowDown') { cropState.ty += step; renderCrop(); e.preventDefault(); }
          else if (e.key === '+' || e.key === '=') { cropSetZoom(cropState.zoom + 0.15); e.preventDefault(); }
          else if (e.key === '-' || e.key === '_') { cropSetZoom(cropState.zoom - 0.15); e.preventDefault(); }
          else if (e.key === 'Enter') { cropApplyBtn?.click(); e.preventDefault(); }
        });
      }

      // Oeffnet den Zuschnitt-Dialog und loest mit dem fertigen Blob auf
      // (null = abgebrochen). Fehlt der Dialog, wird das Original durchgereicht.
      const openCropper = (file: File, kind: 'avatar' | 'banner'): Promise<Blob | null> =>
        new Promise((resolve) => {
          if (!cropModal || !cropStage || !cropImg || !cropApplyBtn || !cropCancelBtn) { resolve(file); return; }
          const out = CROP_OUT[kind];
          cropState.kind = kind;
          cropStage.dataset.shape = kind === 'avatar' ? 'circle' : 'wide';
          if (cropPreviewsEl) cropPreviewsEl.dataset.shape = kind === 'avatar' ? 'circle' : 'wide';
          if (cropTitleEl) cropTitleEl.textContent = (kind === 'avatar' ? D.cropTitleAvatar : D.cropTitleBanner) || '';
          const url = URL.createObjectURL(file);

          const finish = (blob: Blob | null) => {
            cropApplyBtn.removeEventListener('click', onApply);
            cropCancelBtn.removeEventListener('click', onCancel);
            cropModal.removeEventListener('cancel', onCancel);
            URL.revokeObjectURL(url);
            if (cropModal.open) cropModal.close();
            resolve(blob);
          };
          const onApply = () => {
            // Exakt dieselbe Zeichenfunktion wie die Live-Vorschau -> WYSIWYG
            const canvas = document.createElement('canvas');
            cropDrawTo(canvas, out.w, out.h);
            canvas.toBlob((b) => finish(b), 'image/webp', 0.9);
          };
          const onCancel = () => finish(null);

          cropApplyBtn.addEventListener('click', onApply);
          cropCancelBtn.addEventListener('click', onCancel);
          cropModal.addEventListener('cancel', onCancel);

          cropImg.onload = () => {
            const r = cropStage.getBoundingClientRect();
            cropState.nw = cropImg.naturalWidth;
            cropState.nh = cropImg.naturalHeight;
            cropState.sw = r.width;
            cropState.sh = r.height;
            cropState.rot = 0; cropState.flip = false;
            const eff0 = cropEff();
            cropState.base = Math.max(r.width / eff0.w, r.height / eff0.h);
            cropState.zoom = 1; cropState.tx = 0; cropState.ty = 0;
            if (cropZoomEl) cropZoomEl.value = '1';
            renderCrop();
          };
          cropModal.showModal();
          cropImg.src = url;
        });

      // ---- Echte Bild-Uploads (Avatar + Banner) zu Supabase Storage ----
      const UPLOAD_MAX: Record<string, number> = { avatar: 5 * 1024 * 1024, banner: 8 * 1024 * 1024 };
      const UPLOAD_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

      const wireUpload = (o: {
        kind: 'avatar' | 'banner'; bucket: string;
        fileId: string; btnId: string; removeId: string; statusId: string;
        urlInput: HTMLInputElement; stateKey: 'avatar_url' | 'banner_url';
      }) => {
        const fileEl = document.getElementById(o.fileId) as HTMLInputElement | null;
        const btnEl = document.getElementById(o.btnId) as HTMLButtonElement | null;
        const removeEl = document.getElementById(o.removeId) as HTMLButtonElement | null;
        const statusEl = document.getElementById(o.statusId);
        if (!fileEl || !btnEl) return;

        const setStatus = (msg: string, cls = '') => {
          if (!statusEl) return;
          statusEl.textContent = msg;
          statusEl.className = 'acx-upload__status' + (cls ? ' ' + cls : '');
        };
        const syncRemove = () => { if (removeEl) removeEl.hidden = !o.urlInput.value.trim(); };
        syncRemove();

        const zone = btnEl.closest('.acx-upload') as HTMLElement | null;

        const handleFile = async (file: File | null | undefined) => {
          if (!file) return;
          if (!UPLOAD_TYPES.includes(file.type)) {
            setStatus(D.msgUploadBadtype || 'Invalid image type.', 'err');
            return;
          }
          const max = UPLOAD_MAX[o.kind];
          if (file.size > max) {
            setStatus((D.msgUploadToobig || 'Image too large.').replace('%max%', String(Math.round(max / 1024 / 1024))), 'err');
            return;
          }

          // Erst zuschneiden lassen — hochgeladen wird NUR der bestaetigte Ausschnitt
          setStatus('');
          const blob = await openCropper(file, o.kind);
          if (!blob) return; // abgebrochen

          btnEl.disabled = true;
          setStatus(D.msgUploading || 'Uploading …');
          try {
            // Stabiler Pfad je Nutzer+Art -> überschreibt (upsert), kein Datei-Wildwuchs.
            // Cache-Busting per ?v= im gespeicherten URL.
            const path = `${user.id}/${o.kind}`;
            const { error: upErr } = await supabase.storage.from(o.bucket).upload(path, blob, {
              upsert: true, contentType: blob.type || 'image/webp', cacheControl: '3600',
            });
            if (upErr) throw upErr;
            const { data: pub } = supabase.storage.from(o.bucket).getPublicUrl(path);
            const url = `${pub.publicUrl}?v=${Date.now()}`;
            o.urlInput.value = url;
            profileState[o.stateKey] = url;
            updateCard();
            syncRemove();
            setStatus('✓', 'ok');
            setTimeout(() => setStatus(''), 1600);
          } catch (err) {
            console.warn('image upload failed', err);
            setStatus(D.msgUploadErr || 'Upload failed.', 'err');
          } finally {
            btnEl.disabled = false;
          }
        };

        btnEl.addEventListener('click', () => fileEl.click());
        fileEl.addEventListener('change', async () => {
          await handleFile(fileEl.files && fileEl.files[0]);
          fileEl.value = '';
        });

        // Drag & Drop direkt auf den Upload-Bereich
        if (zone) {
          ['dragenter', 'dragover'].forEach((ev) =>
            zone.addEventListener(ev, (e: Event) => { e.preventDefault(); zone.classList.add('dragover'); }));
          ['dragleave', 'drop'].forEach((ev) =>
            zone.addEventListener(ev, (e: Event) => { e.preventDefault(); zone.classList.remove('dragover'); }));
          zone.addEventListener('drop', async (e: DragEvent) => {
            const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
            if (f) await handleFile(f);
          });
        }

        // Entfernen loescht die hochgeladene Datei, nicht nur den Verweis:
        // erst die Profilzeile leeren (keine Seite zeigt dann mehr auf das
        // Bild), dann <uid>/<art> im Bucket entfernen. Steht im Feld eine
        // fremde Adresse (Discord-Bild, Vorlage), gibt es dort meist nichts zu
        // loeschen; remove() meldet das nicht als Fehler.
        if (removeEl) {
          removeEl.addEventListener('click', async () => {
            removeEl.disabled = true;
            setStatus('');
            let cleared = false;
            try {
              const { error: dbErr } = await supabase.from('profiles')
                .update({ [o.stateKey]: null }).eq('id', user.id);
              if (dbErr) throw dbErr;
              cleared = true;
              o.urlInput.value = '';
              profileState[o.stateKey] = '';
              try { localStorage.setItem(localKey, JSON.stringify(profileState)); } catch {}
              // change: die Discord-Bild-Auswahl (markDcAvatar) sieht das leere Feld
              o.urlInput.dispatchEvent(new Event('change'));
              updateCard();
              syncRemove();
              const { error: rmErr } = await supabase.storage.from(o.bucket).remove([`${user.id}/${o.kind}`]);
              if (rmErr) throw rmErr;
              setStatus('✓', 'ok');
              setTimeout(() => setStatus(''), 1600);
            } catch (err) {
              console.warn('image remove failed', err);
              // Verweis schon weg, Datei noch da: Knopf sichtbar lassen, damit
              // "erneut versuchen" auch geht.
              if (cleared) removeEl.hidden = false;
              setStatus(D.msgRemoveErr || 'Could not remove the image.', 'err');
            } finally {
              removeEl.disabled = false;
            }
          });
        }
      };

      wireUpload({ kind: 'avatar', bucket: 'avatars', fileId: 'pfAvatarFile', btnId: 'pfAvatarUploadBtn', removeId: 'pfAvatarRemove', statusId: 'pfAvatarUploadStatus', urlInput: avatarUrlInput, stateKey: 'avatar_url' });
      wireUpload({ kind: 'banner', bucket: 'banners', fileId: 'pfBannerFile', btnId: 'pfBannerUploadBtn', removeId: 'pfBannerRemove', statusId: 'pfBannerUploadStatus', urlInput: bannerUrlInput, stateKey: 'banner_url' });

      // Direkt-Upload über die Live-Vorschau: Avatar anklicken bzw. Banner-Edit-
      // Button lösen denselben Datei-Dialog → Zuschnitt → Upload aus wie die
      // regulären Upload-Buttons (dieselben file-Inputs, via wireUpload verdrahtet).
      const avatarFileTrigger = document.getElementById('pfAvatarFile') as HTMLInputElement | null;
      const pcAvatarBoxEl = document.getElementById('pcAvatarBox');
      if (avatarFileTrigger && pcAvatarBoxEl) {
        pcAvatarBoxEl.addEventListener('click', () => avatarFileTrigger.click());
        pcAvatarBoxEl.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); avatarFileTrigger.click(); }
        });
      }
      const bannerFileTrigger = document.getElementById('pfBannerFile') as HTMLInputElement | null;
      const pcBannerEditEl = document.getElementById('pcBannerEdit');
      if (bannerFileTrigger && pcBannerEditEl) {
        pcBannerEditEl.addEventListener('click', () => bannerFileTrigger.click());
      }

      // RSI Verification Modal Logic
      const rsiModal = document.getElementById('rsiModal') as HTMLDialogElement;
      const btnRsiVerifyModal = document.getElementById('btnRsiVerifyModal')!;
      const btnCloseRsiModal = document.getElementById('btnCloseRsiModal')!;
      const rsiCodeEl = document.getElementById('rsiVerifyCode')!;
      const btnCopyRsiCode = document.getElementById('btnCopyRsiCode')!;
      const btnCheckRsiNow = document.getElementById('btnCheckRsiNow')!;
      const rsiVerifyMsg = document.getElementById('rsiVerifyMsg')!;

      // Der Prüfcode kommt vom Server und gilt für Konto + Handle. Für dasselbe
      // Handle gibt der Server denselben Code wieder aus (bestätigt: dauerhaft,
      // offen: 24 Stunden), damit ein schon in die Bio kopierter Code gilt.
      let rsiChallenge: { handle: string; code: string } | null = null;
      const rsiMsg = (text: string, kind: '' | 'ok' | 'err' = '') => {
        rsiVerifyMsg.textContent = text;
        rsiVerifyMsg.className = 'acx-status' + (kind ? ' acx-status--' + kind : '');
        rsiVerifyMsg.hidden = false;
      };
      const rsiErrText = (r: { status: number; data: any }) =>
        r.status === 429 ? D.msgRsiRate!
          : (r.status === 400 && r.data && r.data.error === 'invalid_handle') ? D.msgRsiBadHandle!
            : D.msgRsiServerErr!;
      const loadRsiChallenge = async (handle: string): Promise<boolean> => {
        rsiChallenge = null;
        rsiCodeEl.textContent = '…';
        (btnCopyRsiCode as HTMLButtonElement).disabled = true;
        (btnCheckRsiNow as HTMLButtonElement).disabled = true;
        const r = await rsiCall({ action: 'challenge', rsi_handle: handle });
        if (r.status === 200 && r.data && typeof r.data.code === 'string') {
          rsiChallenge = { handle: typeof r.data.rsi_handle === 'string' ? r.data.rsi_handle : handle, code: r.data.code };
          rsiCodeEl.textContent = rsiChallenge.code;
          (btnCopyRsiCode as HTMLButtonElement).disabled = false;
          (btnCheckRsiNow as HTMLButtonElement).disabled = false;
          return true;
        }
        rsiCodeEl.textContent = '—';
        rsiMsg(rsiErrText(r), 'err');
        return false;
      };

      btnRsiVerifyModal.addEventListener('click', () => {
        const handle = cleanRsiHandle(rsiHandleInput.value);
        const targetHandleEl = document.getElementById('rsiModalTargetHandle');
        const profileLinkEl = document.getElementById('rsiModalProfileLink') as HTMLAnchorElement;

        if (!handle) {
          show(pfStatus as HTMLElement, D.msgRsiEnterHandle!);
          return;
        }
        if (!RSI_HANDLE_RE.test(handle)) {
          show(pfStatus as HTMLElement, D.msgRsiBadHandle!);
          return;
        }

        if (targetHandleEl) targetHandleEl.textContent = `@${handle}`;
        if (profileLinkEl) {
          profileLinkEl.href = `https://robertsspaceindustries.com/account/profile`;
        }

        rsiVerifyMsg.hidden = true;
        rsiVerifyMsg.className = 'acx-status';
        if (rsiModal.showModal) rsiModal.showModal();
        loadRsiChallenge(handle);
      });

      btnCloseRsiModal.addEventListener('click', () => rsiModal.close());

      // Public Profile Preview Modal — befüllt eine statische Read-only-Kopie
      // der Karte aus den aktuellen updateCard()-Werten (eigene pv*-IDs, keine
      // Duplikate der echten Karten-IDs).
      const previewModal = document.getElementById('previewModal') as HTMLDialogElement | null;
      const btnPreviewModal = document.getElementById('btnPreviewModal');
      const btnClosePreviewModal = document.getElementById('btnClosePreviewModal');

      const fillPreview = () => {
        const copyTxt = (srcId: string, dstId: string) => {
          const s = document.getElementById(srcId);
          const d = document.getElementById(dstId);
          if (s && d) d.textContent = s.textContent;
        };
        copyTxt('pcName', 'pvName');
        copyTxt('pcHandle', 'pvHandle');
        copyTxt('pcRegistryId', 'pvRegistryId');
        copyTxt('pcBio', 'pvBio');

        // Rolle (Icon + Text zusammen)
        const roleBadgeEl = document.getElementById('pcRoleBadge');
        const pvRoleEl = document.getElementById('pvRole');
        if (roleBadgeEl && pvRoleEl) {
          pvRoleEl.hidden = roleBadgeEl.hidden;
          pvRoleEl.textContent =
            `${document.getElementById('pcRoleIcon')?.textContent || ''} ${document.getElementById('pcRoleText')?.textContent || ''}`.trim();
        }

        // Status-Zeile (State + optionaler Custom-Text)
        const pvStatusEl = document.getElementById('pvStatus');
        if (pvStatusEl) {
          const stateTxt = document.getElementById('pcStatusStateLabel')?.textContent || '';
          const custEl = document.getElementById('pcStatusCustomText');
          const custTxt = custEl && !custEl.hidden ? (custEl.textContent || '') : '';
          pvStatusEl.textContent = stateTxt + (custTxt ? ' · ' + custTxt : '');
        }

        // RSI-Verified-Badge
        const pcVerified = document.getElementById('pcRsiVerified');
        const pvVerifiedEl = document.getElementById('pvVerified');
        if (pcVerified && pvVerifiedEl) pvVerifiedEl.hidden = pcVerified.hidden;

        // Avatar (Icon/Farbe/Bild) inkl. Inline-Farbwerten der echten Karte
        const srcBox = document.getElementById('pcAvatarBox') as HTMLElement | null;
        const dstBox = document.getElementById('pvAvatarBox') as HTMLElement | null;
        if (srcBox && dstBox) {
          dstBox.style.color = srcBox.style.color;
          dstBox.style.borderColor = srcBox.style.borderColor;
          dstBox.style.boxShadow = srcBox.style.boxShadow;
        }
        const srcAvTxt = document.getElementById('pcAvatarText');
        const dstAvTxt = document.getElementById('pvAvatarText');
        if (srcAvTxt && dstAvTxt) {
          dstAvTxt.textContent = srcAvTxt.textContent;
          dstAvTxt.hidden = srcAvTxt.hidden;
        }
        const srcAvImg = document.getElementById('pcAvatarImg') as HTMLImageElement | null;
        const dstAvImg = document.getElementById('pvAvatarImg') as HTMLImageElement | null;
        if (srcAvImg && dstAvImg) {
          dstAvImg.hidden = srcAvImg.hidden;
          if (!srcAvImg.hidden) dstAvImg.src = srcAvImg.src;
        }

        // Banner
        const srcBanner = document.getElementById('pcBannerImg') as HTMLElement | null;
        const dstBanner = document.getElementById('pvBanner') as HTMLElement | null;
        if (srcBanner && dstBanner) dstBanner.style.backgroundImage = srcBanner.style.backgroundImage;

        // Social-Chips (Text + Sichtbarkeit + Link-Ziel)
        const copyChip = (srcId: string, dstId: string) => {
          const s = document.getElementById(srcId);
          const d = document.getElementById(dstId);
          if (!s || !d) return;
          d.hidden = s.hidden;
          d.textContent = (s.textContent || '').replace(/\s+/g, ' ').trim();
          if (d instanceof HTMLAnchorElement && s instanceof HTMLAnchorElement) d.href = s.href;
        };
        copyChip('pcLinkRsi', 'pvChipRsi');
        copyChip('pcPillDiscord', 'pvChipDiscord');
        copyChip('pcPillOrg', 'pvChipOrg');

        // Öffentliche Seite: /pilot/<handle> — nur mit gesetztem, gültigem
        // Handle (gleicher Regex wie beim Speichern). Ohne Handle stattdessen
        // der Aktivierungs-Hinweis.
        const pvPublicRow = document.getElementById('pvPublicRow');
        const pvPublicNoHandle = document.getElementById('pvPublicNoHandle');
        const pvPublicLink = document.getElementById('pvPublicLink') as HTMLAnchorElement | null;
        const pubHandle = /^[a-z0-9_]{3,24}$/.test(profileState.handle || '') ? profileState.handle : '';
        if (pvPublicRow && pvPublicNoHandle && pvPublicLink) {
          pvPublicRow.hidden = !pubHandle;
          pvPublicNoHandle.hidden = !!pubHandle;
          if (pubHandle) {
            const publicPath = (lang === 'de' ? '/de/pilot/' : '/pilot/') + pubHandle;
            pvPublicLink.href = publicPath;
            pvPublicLink.textContent = publicPath;
          }
        }
      };

      // Vorschau öffnen: Profilkarten-Button + der Übersicht-Trigger
      [btnPreviewModal, document.getElementById('ovBtnShare2')].forEach((b) => {
        if (b && previewModal) b.addEventListener('click', () => {
          fillPreview();
          if (previewModal.showModal) previewModal.showModal();
        });
      });
      if (btnClosePreviewModal && previewModal) {
        btnClosePreviewModal.addEventListener('click', () => previewModal.close());
      }
      if (previewModal) {
        previewModal.addEventListener('click', (e: MouseEvent) => {
          if (e.target === previewModal) previewModal.close();
        });
      }

      // Copy-Link-Button der öffentlichen Seite (kopiert die absolute URL)
      const pvPublicCopy = document.getElementById('pvPublicCopy') as HTMLButtonElement | null;
      if (pvPublicCopy) {
        pvPublicCopy.addEventListener('click', async () => {
          const link = document.getElementById('pvPublicLink') as HTMLAnchorElement | null;
          const hrefVal = link?.getAttribute('href') || '';
          if (!hrefVal || hrefVal === '#') return;
          try { await navigator.clipboard.writeText(new URL(hrefVal, location.origin).href); } catch {}
          const lbl = pvPublicCopy.dataset.label || 'Copy link';
          pvPublicCopy.textContent = pvPublicCopy.dataset.done || 'Copied! ✓';
          setTimeout(() => { pvPublicCopy.textContent = lbl; }, 2000);
        });
      }

      btnCopyRsiCode.addEventListener('click', () => {
        if (!rsiChallenge) return;
        navigator.clipboard.writeText(rsiChallenge.code);
        btnCopyRsiCode.textContent = D.rsiCopied || 'Copied! ✓';
        setTimeout(() => btnCopyRsiCode.textContent = D.rsiCopy || 'Copy', 2000);
      });

      btnCheckRsiNow.addEventListener('click', async () => {
        const ch = rsiChallenge;
        if (!ch) {
          rsiMsg(D.msgRsiNoHandle!, 'err');
          return;
        }

        (btnCheckRsiNow as HTMLButtonElement).disabled = true;
        rsiMsg(D.msgRsiChecking!.replace('%handle%', ch.handle));

        // Ausschließlich serverseitige Prüfung (Supabase Edge Function).
        // KEIN Client-Fallback: Browser-Fetches auf RSI werden von Cloudflare
        // CORS/Bot-Protection blockiert bzw. liefern gecachte Seiten ohne Bio.
        const r = await rsiCall({ action: 'verify', rsi_handle: ch.handle });

        if (r.status === 200 && r.data && r.data.verified === true) {
          // Gesetzt hat das Abzeichen die Function (Service Role); der Client
          // schreibt rsi_verified NICHT selbst, ein DB-Trigger verbietet das.
          const verifiedHandle = typeof r.data.rsi_handle === 'string' ? r.data.rsi_handle : ch.handle;
          profileState.rsi_verified = true;
          profileState.rsi_handle = verifiedHandle;
          rsiHandleInput.value = verifiedHandle;
          rsiMsg('✓ ' + D.msgRsiSuccess!, 'ok');
          updateCard();

          setTimeout(() => {
            rsiModal.close();
            (btnCheckRsiNow as HTMLButtonElement).disabled = false;
          }, 1200);
          return;
        }

        if (r.status === 200 || (r.status === 409 && r.data && r.data.error === 'code_outside_bio')) {
          // 409 code_outside_bio: der Code steht auf der RSI-Seite, aber nicht
          // in der Bio -- für den Nutzer dasselbe wie "nicht gefunden".
          if (r.data && r.data.revoked === true) {
            // Der Code, an dem das Abzeichen hing, steht nicht mehr in der Bio.
            profileState.rsi_verified = false;
            updateCard();
          }
          rsiMsg(D.msgRsiNotFound!.replace('%code%', ch.code).replace('%handle%', ch.handle), 'err');
        } else if (r.status === 410 || (r.status === 409 && r.data
          && (r.data.error === 'challenge_changed' || r.data.error === 'no_challenge'))) {
          // Code abgelaufen oder inzwischen ersetzt: neuen holen und anzeigen.
          if (await loadRsiChallenge(ch.handle)) rsiMsg(D.msgRsiNewCode!, 'err');
          return;
        } else {
          rsiMsg(rsiErrText(r), 'err');
        }
        (btnCheckRsiNow as HTMLButtonElement).disabled = false;
      });

      // Reset RSI Verification Handler
      const btnResetRsiVerify = document.getElementById('btnResetRsiVerify');
      if (btnResetRsiVerify) {
        btnResetRsiVerify.addEventListener('click', async () => {
          profileState.rsi_verified = false;
          updateCard();

          if (user) {
            try {
              await supabase.from('profiles').upsert({
                id: user.id,
                rsi_verified: false
              });
            } catch (e) { console.warn('Supabase reset error:', e); }
          }

          try {
            const saved = localStorage.getItem(localKey);
            let parsed = saved ? JSON.parse(saved) : {};
            parsed.rsi_verified = false;
            localStorage.setItem(localKey, JSON.stringify(parsed));
          } catch (e) {
            localStorage.removeItem(localKey);
          }

          show(pfStatus as HTMLElement, D.msgRsiResetOk!, true);
        });
      }

      // Save Profile Form
      const pfForm = document.getElementById('profileForm') as HTMLFormElement;
      const pfStatus = document.getElementById('pfStatus')!;
      const pfBtn = document.getElementById('pfBtn') as HTMLButtonElement;

      // Fehler beim Speichern: zum Feld springen. Das Formular steht in
      // Reitern, ein verdecktes Feld bekäme sonst keinen Fokus.
      const goField = (id: string) => document.dispatchEvent(new CustomEvent('vb:tab', { detail: { tab: 'profile', el: id } }));

      pfForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        pfStatus.hidden = true;
        const display_name = nameInput.value.trim() || null;
        const handle = handleInput.value.trim().toLowerCase() || null;
        if (handle && !/^[a-z0-9_]{3,24}$/.test(handle)) {
          show(pfStatus as HTMLElement, D.msgHandleFormat!);
          goField('pfHandle');
          return;
        }
        // Socials: eingefügte Adressen auf den Namen kürzen; was nicht passt,
        // wird nicht gespeichert, sondern beim Feld gemeldet.
        const socialVals: Record<string, string> = {};
        for (const s of SOCIALS) {
          const el = socialInputs[s.key];
          if (!el) { socialVals[s.key] = profileState[s.key] || ''; continue; }
          const v = normalizeSocial(s.key, el.value);
          if (v === null) {
            show(pfStatus as HTMLElement, (D.msgSocialBad || '%s').replace('%s', s.label));
            goField(el.id);
            return;
          }
          el.value = v;
          socialVals[s.key] = v;
        }
        const shareActVal = shareActInput ? shareActInput.checked : profileState.share_activity !== false;
        const showFavsVal = showFavsInput ? showFavsInput.checked : profileState.show_favorites !== false;
        const presVisVal = presVisOf(presVisSelect ? presVisSelect.value : profileState.presence_visibility);

        // WICHTIG: rsi_verified UND is_tester werden hier NIEMALS mitgesendet.
        // rsi_verified darf ausschließlich nach erfolgreicher serverseitiger
        // Prüfung (bzw. durch Auto-Revocation auf false) gesetzt werden, sonst
        // wäre der Speichern-Button ein manueller Bypass der Verifizierung.
        // is_tester spiegelt die Discord-Rolle (D-19) und ist grundsätzlich
        // NIE eine Client-Entscheidung — der DB-Trigger guard_is_tester()
        // sperrt einen Schreibversuch ohnehin, dieser Client sendet das Feld
        // aber erst gar nicht. tester_credit ist der Unterschied dazu: das
        // ist die eigene Zustimmung des Nutzers (D-22) und wird unten bewusst
        // MITgesendet.
        // Das RSI-Handle wird normal persistiert; weicht es vom verifizierten
        // Handle ab, erlischt die Verknüpfung (Revoke in Richtung false).
        const rsiHandleVal = cleanRsiHandle(rsiHandleInput.value) || null;
        if (rsiHandleVal && !RSI_HANDLE_RE.test(rsiHandleVal)) {
          show(pfStatus as HTMLElement, D.msgRsiBadHandle!);
          rsiHandleInput.focus();
          return;
        }
        // Handle-Wechsel nimmt das Abzeichen (die Datenbank tut das selbst,
        // guard_rsi_verified). Der Vergleich steht VOR dem Object.assign
        // darunter, das profileState.rsi_handle überschreibt.
        if (profileState.rsi_verified === true
          && (rsiHandleVal || '').toLowerCase() !== (profileState.rsi_handle || '').toLowerCase()) {
          profileState.rsi_verified = false;
        }
        const testerCreditVal = testerCreditInput ? testerCreditInput.checked : profileState.tester_credit === true;

        // Alle sichtbaren Profilfelder aus Inputs + Picker-State übernehmen,
        // damit DB-Persistenz UND der localStorage-Cache konsistent sind.
        // (avatar_icon/avatar_color liegen bereits im profileState via Picker.)
        Object.assign(profileState, {
          display_name: display_name || '',
          handle: handle || '',
          bio: bioInput.value.trim(),
          banner_url: bannerUrlInput.value.trim(),
          avatar_url: avatarUrlInput.value.trim(),
          status_state: statusStateSelect.value || 'online',
          status_text: statusTextInput.value.trim(),
          role: roleSelect.value,
          rsi_handle: rsiHandleVal || '',
          discord_tag: discordInput.value.trim(),
          org_name: orgInput.value.trim(),
          tester_credit: testerCreditVal,
          share_activity: shareActVal,
          show_favorites: showFavsVal,
          presence_visibility: presVisVal,
          ...socialVals,
        });

        const payload: Record<string, any> = {
          id: user.id,
          display_name,
          handle,
          bio: profileState.bio || null,
          banner_url: profileState.banner_url || null,
          avatar_url: profileState.avatar_url || null,
          avatar_icon: profileState.avatar_icon || null,
          avatar_color: profileState.avatar_color || null,
          status_state: profileState.status_state || null,
          status_text: profileState.status_text || null,
          role: profileState.role || null,
          discord_tag: profileState.discord_tag || null,
          org_name: profileState.org_name || null,
          rsi_handle: rsiHandleVal,
          tester_credit: testerCreditVal,
          share_activity: shareActVal,
          show_favorites: showFavsVal,
          presence_visibility: presVisVal,
          social_twitch: socialVals.social_twitch || null,
          social_youtube: socialVals.social_youtube || null,
          social_x: socialVals.social_x || null,
        };
        // Abgeschaltet: die zuletzt geschriebene Angabe sofort mit leeren,
        // nicht erst beim naechsten Puls.
        if (!shareActVal) payload.activity = null;
        if (!presVisKnown) delete payload.presence_visibility;
        // Niemand: die Zeitpunkte gleich mit leeren (die Datenbank tut es bei
        // 'none' ohnehin), damit der Status sofort verschwindet.
        if (presVisKnown && presVisVal === 'none') Object.assign(payload, { last_seen: null, last_active: null, activity: null, activity_at: null });

        pfBtn.disabled = true;
        try { localStorage.setItem(localKey, JSON.stringify(profileState)); } catch {}
        { const sb = document.getElementById('ovSocials'); if (sb) renderSocialLinks(sb, profileState); }

        // stored: die volle Nutzlast ist in der Datenbank. Nur dann gilt die
        // Einstellung als gespeichert; der Rueckfall unten rettet bloss Name
        // und Handle.
        let stored = false;
        try {
          let { error } = await supabase
            .from('profiles')
            .upsert(payload);
          // Kennt die Datenbank presence_visibility noch nicht (PGRST204:
          // Spalte fehlt im Schema-Cache): ohne die Einstellung speichern,
          // statt alle anderen Eingaben zu verlieren, und die Auswahl
          // ausblenden. Jeder andere Fehler laesst die Einstellung in der
          // Nutzlast, sonst stuende eine nie gespeicherte Wahl als gespeichert da.
          if (error && error.code === 'PGRST204' && 'presence_visibility' in payload
            && String(error.message || '').includes('presence_visibility')) {
            hidePresVis();
            delete payload.presence_visibility;
            ({ error } = await supabase.from('profiles').upsert(payload));
          }
          pfBtn.disabled = false;

          if (error) {
            if (error.code === '23505') {
              show(pfStatus as HTMLElement, D.msgHandleTaken!);
              goField('pfHandle');
              return;
            }
            // Wert ausserhalb der Regeln der Datenbank (CHECK, 23514): melden,
            // statt still nur Name und Handle zu sichern.
            if (error.code === '23514') {
              show(pfStatus as HTMLElement, /profiles_handle_reserved/.test(error.message || '')
                ? D.msgHandleReserved! : D.msgProfileInvalid!);
              return;
            }
            await supabase.from('profiles').upsert({ id: user.id, display_name, handle });
          } else {
            stored = true;
          }
        } catch {
          await supabase.from('profiles').upsert({ id: user.id, display_name, handle });
          pfBtn.disabled = false;
        }

        if (!stored) {
          show(pfStatus as HTMLElement, D.msgNet!);
          return;
        }
        // Der Puls (account-lite.js) in diesem Tab richtet sich sofort danach;
        // andere Tabs erfahren es über den Profil-Cache (storage).
        window.dispatchEvent(new CustomEvent('vb-account-prefs', {
          detail: 'presence_visibility' in payload
            ? { presence_visibility: presVisVal, share_activity: shareActVal }
            : { share_activity: shareActVal },
        }));
        show(pfStatus as HTMLElement, D.msgSaved!, true);
        document.dispatchEvent(new CustomEvent('vb:profile-saved'));
      });

      // Favoriten: gezeichnet (mit Filter, Suche, Rückgängig) werden sie in
      // account-saved.ts; hier nur die Zahl und der Aktivitäts-Feed.
      const { data: favs } = await supabase
        .from('favorites')
        .select('id, kind, slug, label, created_at')
        .order('created_at', { ascending: false });
      // Die Profilkarte nennt die Zahl „Flotte“: nur Schiffe (andere Arten stehen unter „Gemerkt“).
      favCount = (favs || []).filter((f: { kind?: string }) => f.kind === 'ship').length;

      // Echte Freundes-Anzahl aus der DB (ersetzt den frueheren localStorage-Zaehler)
      try {
        const { count: fc } = await supabase
          .from('friends')
          .select('id', { count: 'exact', head: true });
        friendCount = fc || 0;
      } catch {}
      updateCard();

      // ---- Übersicht: Kennzahlen und Aktivitäts-Feed ----
      document.addEventListener('vb:saved', (e) => {
        const n = (e as CustomEvent).detail?.favs;
        if (typeof n !== 'number') return;
        favCount = n;
        updateCard();
      });

      // Mini-Timer je laufendem Refinery-Auftrag (wie im Tracker, nur kompakt).
      // Station kommt aus refinery_jobs, also vom Konto: nur als Text ins DOM.
      const REF_TIMERS = 3;
      let refTick = 0;
      const renderRefTimers = (jobs: Array<{ station: string; method: string; status: string; started_at: string; ready_at: string }>) => {
        const list = document.getElementById('ovRefJobs');
        if (!list) return;
        const shown = jobTimers(jobs, Date.now()).slice(0, REF_TIMERS);
        const more = jobs.filter((j) => j.status === 'active').length - shown.length;
        const fmtAt = (iso: string) => {
          const d = new Date(iso);
          const time = d.toLocaleTimeString(lang === 'de' ? 'de-DE' : 'en-US', { hour: '2-digit', minute: '2-digit' });
          return d.toDateString() === new Date().toDateString() ? time : d.toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-US', { day: '2-digit', month: 'short' }) + ' ' + time;
        };
        list.replaceChildren(...shown.map(({ job }) => {
          const li = document.createElement('li');
          li.className = 'ck-job';
          li.dataset.started = job.started_at;
          li.dataset.ready = job.ready_at;
          li.title = [job.station, job.method, ovTpl('lJobAt').replace('%t%', fmtAt(job.ready_at))].filter(Boolean).join(' · ');
          const name = document.createElement('small');
          name.textContent = stationShort(job.station);
          const t = document.createElement('time');
          t.dateTime = job.ready_at;
          const bar = document.createElement('i');
          bar.className = 'ck-job__bar';
          bar.appendChild(document.createElement('i'));
          li.append(name, t, bar);
          return li;
        }));
        if (more > 0) {
          const li = document.createElement('li');
          li.className = 'ck-job ck-job--more';
          li.textContent = ovTpl('lJobMore').replace('%n%', String(more));
          list.appendChild(li);
        }
        list.hidden = !shown.length;
        // Mit Timern sagt die Zeile rechts nichts Neues mehr
        const sub = document.getElementById('ovRefSub');
        if (sub && shown.length) sub.textContent = '';
        const tick = () => {
          const now = Date.now();
          list.querySelectorAll<HTMLElement>('.ck-job[data-ready]').forEach((li) => {
            const [{ left, pct, ready }] = jobTimers([{ status: 'active', started_at: li.dataset.started!, ready_at: li.dataset.ready! }], now);
            li.classList.toggle('is-ready', ready);
            const t = li.querySelector('time');
            if (t) t.textContent = ready ? ovTpl('lJobReady') : fmtCountdown(left / 1000);
            const fill = li.querySelector<HTMLElement>('.ck-job__bar > i');
            if (fill) fill.style.width = pct.toFixed(1) + '%';
          });
        };
        tick();
        clearInterval(refTick);
        if (shown.some((x) => !x.ready)) refTick = window.setInterval(() => { if (!document.hidden) tick(); }, 1000);
      };

      // Letzte Aktivität: jede Quelle legt ihre Einträge unter ihrem Namen ab,
      // gemalt wird alles zusammen, neueste zuerst. Loadouts und Freunde kommen
      // nach (vb:layouts, vb:friends), daher neu malen statt einmal.
      type Act = FeedItem;
      const ACT_MAX = 12, ACT_PER = 4;
      const actSrc: Record<string, Act[]> = {};
      const em = (x: string) => `<em>${escHtml(x)}</em>`;
      const renderActivity = () => {
        const ovAct = document.getElementById('ovActivity');
        const ovActEmpty = document.getElementById('ovActEmpty');
        if (!ovAct) return;
        const all = mergeFeed(actSrc, ACT_PER, ACT_MAX);
        ovAct.hidden = !all.length;
        if (ovActEmpty) ovActEmpty.hidden = !!all.length;
        const loc = lang === 'de' ? 'de-DE' : 'en-US';
        const today = new Date().toDateString();
        const fmtWhen = (ts: number) => {
          if (!(ts > 0)) return '';
          const d = new Date(ts);
          return d.toDateString() === today ? d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString(loc, { day: 'numeric', month: 'short' });
        };
        ovAct.innerHTML = all.map(it =>
          `<div class="logrow"><span class="lnode"><span class="ldot"></span></span><span class="ltext">${it.html}</span><span class="ltime">${fmtWhen(it.ts)}</span></div>`
        ).join('');
      };

      // Offene eingehende Freundschaftsanfragen
      let pendingCount = 0;
      try {
        const { count: pc } = await supabase.from('friend_requests')
          .select('id', { count: 'exact', head: true })
          .eq('receiver_id', user.id).eq('status', 'pending');
        pendingCount = pc || 0;
      } catch {}
      const pendingLbl = pendingCount === 1 ? ovTpl('lPending1') : ovTpl('lPending').replace('%n%', String(pendingCount));
      if (pendingCount > 0) actSrc.req = [{ html: pendingLbl, ts: Date.now() }];

      // Refinery: Gesamtwert (verkauft, sonst geschätzt) + aktive Jobs
      try {
        const { data: rjobs } = await supabase.from('refinery_jobs')
          .select('station, method, status, est_value, sold_value, started_at, ready_at, collected_at')
          .order('started_at', { ascending: false });
        const jobs = rjobs || [];
        const { total, active } = refineryValue(jobs);
        const ovRefValue = document.getElementById('ovRefValue');
        if (ovRefValue) ovRefValue.innerHTML = fmtAuec(total);
        const ovRefSub = document.getElementById('ovRefSub');
        if (ovRefSub) ovRefSub.textContent = active <= 0 ? ovTpl('lNoactive')
          : active === 1 ? ovTpl('lActive1') : ovTpl('lActive').replace('%n%', String(active));
        renderRefTimers(jobs);

        const spark = document.getElementById('ovRefSpark');
        if (spark) spark.innerHTML = refinerySpark(jobs, 'sparkg');

        // Je Auftrag nur sein neuester Stand: abgeholt, fertig oder gestartet
        const now = Date.now();
        const tpl = { collected: 'lActCollected', ready: 'lActReady', started: 'lActJob' } as const;
        actSrc.ref = jobs.map((j): Act => {
          const { kind, ts } = latestJobEvent(j, now);
          return { html: ovTpl(tpl[kind]).replace('%x%', em(j.station || '')), ts };
        });
      } catch {}

      // Neueste Schiffe der Flotte (ältere Merkzeilen anderer Art als „Gemerkt")
      actSrc.fav = (favs || []).slice(0, 5).map((f) => ({ html: ovTpl(f.kind === 'ship' ? 'lActFav' : 'lActMark').replace('%x%', em(f.label || f.slug)), ts: Date.parse(f.created_at) || 0 }));

      // Gespeicherte Loadouts (Hangar-Ablage, kommt nach)
      const layoutActs = () => {
        actSrc.lay = layoutList().filter((e) => e.updated).map((e) => ({ html: ovTpl('lActLayout').replace('%x%', em(e.name || shipLabel(e.ship))), ts: e.updated || 0 }));
      };
      layoutActs();
      document.addEventListener('vb:layouts', () => { layoutActs(); renderActivity(); });

      // Neue Freunde (FriendsManager meldet die Liste samt „seit")
      const friendActs = () => {
        actSrc.friend = (friendsSeen || []).filter((f) => f.since && f.p).map((f) => ({
          html: ovTpl('lActFriend').replace('%x%', em(f.p!.display_name || (f.p!.handle ? '@' + f.p!.handle : ''))),
          ts: Date.parse(f.since!) || 0,
        }));
      };
      friendActs();
      onFriends = () => { friendActs(); renderActivity(); };

      renderActivity();

      // ── Erneute Bestätigung vor heiklen Änderungen ─────────────────────
      // E-Mail-Wechsel, Passwortwechsel und Löschen verlangen das aktuelle
      // Passwort: eine frische Anmeldung per signInWithPassword gegen die
      // eigene Adresse (beim Passwortwechsel geht es zusätzlich als
      // current_password mit, das prüft Supabase selbst, sobald „Require
      // current password" eingeschaltet ist). Konten ohne Passwort (nur
      // Discord) bestätigen stattdessen mit einer frischen Discord-Anmeldung.
      // Gezählt wird dann der Anmelde-Zeitstempel im Token (amr), den der
      // Server signiert hat, kein Wert aus dem Browser.
      const hasPassword = (user.identities || []).some((i) => i.provider === 'email')
        || ((user.app_metadata?.providers as string[] | undefined) || []).includes('email');
      document.querySelectorAll<HTMLElement>('[data-reauth="pw"]').forEach((el) => { el.hidden = !hasPassword; });
      document.querySelectorAll<HTMLElement>('[data-reauth="dc"]').forEach((el) => { el.hidden = hasPassword; });
      const reauthWindow = Number(D.reauthWindow) || 600;
      const minPass = Number(D.minPass) || 12;
      const reauthStatus = document.getElementById('seReauthStatus') as HTMLElement | null;

      const signedInRecently = (token: string): boolean => {
        try {
          const b = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
          const claims = JSON.parse(atob(b + '='.repeat((4 - (b.length % 4)) % 4)));
          const now = Date.now() / 1000;
          return Array.isArray(claims.amr) &&
            claims.amr.some((m: { timestamp?: number }) => m && now - Number(m.timestamp) < reauthWindow);
        } catch { return false; }
      };

      /** Leerer Text = bestätigt, sonst die Meldung für den Nutzer. */
      const confirmIdentity = async (current: string): Promise<string> => {
        if (hasPassword) {
          if (!current) return D.msgCurPass!;
          try {
            const { data, error } = await supabase.auth.signInWithPassword({ email: user.email || '', password: current });
            if (error) {
              const code = (error as { code?: string }).code || '';
              return code === 'invalid_credentials' ? D.msgCurWrong!
                : code.includes('rate_limit') ? D.msgRate! : D.msgNet!;
            }
            if (!data.user || data.user.id !== user.id) return D.msgNet!;
          } catch { return D.msgNet!; }
        } else {
          const { data } = await supabase.auth.getSession();
          const s = data.session;
          if (!(s && s.user.id === user.id && signedInRecently(s.access_token))) return D.msgReauthNeed!;
        }
        // Die frische Anmeldung steht auf aal1. Für ein Konto mit
        // Authenticator nimmt Supabase E-Mail und Passwort nur aus einer
        // Sitzung mit Code an (insufficient_aal) — also gleich nachfragen.
        if ((await needsCode(supabase)) && !(await askCode(supabase))) return D.msgMfaNeed!;
        return '';
      };

      // Bestätigen mit Discord: frische Anmeldung (PKCE), Rücksprung hierher.
      document.querySelectorAll<HTMLButtonElement>('.js-reauth-dc').forEach((b) => {
        b.addEventListener('click', async () => {
          if (discordImTab(reauthStatus, (m) => { if (reauthStatus) show(reauthStatus, m, true); })) return;
          b.disabled = true;
          b.textContent = b.dataset.busy || '';
          try { sessionStorage.setItem('vb.reauth', user.id); } catch { /* dann ohne Hinweis */ }
          const { error } = await supabase.auth.signInWithOAuth({
            provider: 'discord',
            options: { redirectTo: location.origin + location.pathname },
          });
          if (!error) return; // Weiterleitung zu Discord läuft
          try { sessionStorage.removeItem('vb.reauth'); } catch { /* egal */ }
          b.disabled = false;
          b.textContent = b.dataset.idle || '';
          if (reauthStatus) show(reauthStatus, D.msgReauthErr!);
        });
      });
      // Zurück von dieser Bestätigung?
      let reauthFor = '';
      try { reauthFor = sessionStorage.getItem('vb.reauth') || ''; sessionStorage.removeItem('vb.reauth'); } catch { /* egal */ }
      if (reauthFor) {
        activateSection('security');
        if (reauthStatus) {
          if (AUTH_URL.error) show(reauthStatus, D.msgReauthErr!);
          else if (reauthFor !== user.id) show(reauthStatus, D.msgReauthOther!);
          else show(reauthStatus, D.msgReauthOk!, true);
        }
      }

      const curValue = (id: string) => {
        const el = document.getElementById(id) as HTMLInputElement | null;
        return el ? el.value : '';
      };
      const clearValue = (id: string) => {
        const el = document.getElementById(id) as HTMLInputElement | null;
        if (el) el.value = '';
      };

      // Security Forms
      const emailForm = document.getElementById('emailForm') as HTMLFormElement;
      const emailStatus = document.getElementById('seEmailStatus')!;
      const emailBtn = document.getElementById('seEmailBtn') as HTMLButtonElement;
      emailForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        emailStatus.hidden = true;
        const email = (document.getElementById('seEmail') as HTMLInputElement).value.trim();
        if (!email || email === user.email) return;
        emailBtn.disabled = true;
        emailBtn.textContent = emailBtn.dataset.busy!;
        const idle = () => { emailBtn.disabled = false; emailBtn.textContent = emailBtn.dataset.idle!; };
        const why = await confirmIdentity(curValue('seEmailCur'));
        if (why) { idle(); show(emailStatus as HTMLElement, why); return; }
        const { error } = await supabase.auth.updateUser(
          { email },
          { emailRedirectTo: location.origin + D.confirmRedirect! },
        );
        idle();
        if (error) {
          const code = (error as { code?: string }).code || '';
          show(emailStatus as HTMLElement, code.includes('rate_limit') ? D.msgRate!
            : needsAal2Error(error) ? D.msgMfaNeed! : D.msgNet!);
          return;
        }
        clearValue('seEmailCur');
        show(emailStatus as HTMLElement, D.msgEmailSent!, true);
      });

      const passForm = document.getElementById('passForm') as HTMLFormElement;
      const passStatus = document.getElementById('sePassStatus')!;
      const passBtn = document.getElementById('sePassBtn') as HTMLButtonElement;
      passForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        passStatus.hidden = true;
        const p1 = (document.getElementById('sePass') as HTMLInputElement).value;
        const p2 = (document.getElementById('sePass2') as HTMLInputElement).value;
        if (p1.length < minPass) { show(passStatus as HTMLElement, D.msgShort!); return; }
        if (p1 !== p2) { show(passStatus as HTMLElement, D.msgMatch!); return; }
        passBtn.disabled = true;
        passBtn.textContent = passBtn.dataset.busy!;
        const idle = () => { passBtn.disabled = false; passBtn.textContent = passBtn.dataset.idle!; };
        const current = curValue('sePassCur');
        const why = await confirmIdentity(current);
        if (why) { idle(); show(passStatus as HTMLElement, why); return; }
        const attrs: { password: string; current_password?: string } = { password: p1 };
        if (hasPassword) attrs.current_password = current;
        const { error } = await supabase.auth.updateUser(attrs);
        idle();
        if (error) {
          const code = (error as { code?: string }).code || '';
          show(passStatus as HTMLElement,
            code === 'same_password' ? D.msgSame!
            : code === 'weak_password' ? D.msgWeak!
            : code.includes('current_password') ? D.msgCurWrong!
            : code === 'reauthentication_needed' ? (hasPassword ? D.msgCurPass! : D.msgReauthNeed!)
            : needsAal2Error(error) ? D.msgMfaNeed!
            : D.msgNet!);
          return;
        }
        clearValue('sePassCur');
        clearValue('sePass');
        clearValue('sePass2');
        show(passStatus as HTMLElement, D.msgPassSaved!, true);
      });

      // Abmelden und Löschen räumen auch die Kopien weg, die dieses Konto im
      // Browser ablegt: Profilzeile (samt RSI-Code und Discord-Tag), RSI-Code,
      // Rolle, Schalterstand des Pulses und die Konto-Spiegel der Werkzeuge
      // (Flotte, Crafting, Hangar-Layouts). Bis 29.10.2026 blieben sie nach
      // Abmeldung UND Kontolöschung liegen — die Datenschutzerklärung (#storage)
      // sagt, was mit dem Konto geht, ist weg. Welche Schlüssel das sind,
      // steht an einer Stelle: src/lib/account-cleanup.ts.
      const forgetLocalCopies = () => { clearAccountTraces(user.id, 'signout', browserStores()); };
      // „Überall abmelden" (account-security.ts) räumt denselben Bestand weg.
      document.addEventListener('vb:forget-local', forgetLocalCopies);

      // Logout — Präsenz sofort auf offline setzen (last_seen leeren), DANN abmelden.
      // So erscheint man beim expliziten Abmelden gleich offline statt erst nach
      // dem 15-min-Fenster (das nur fürs stille Verlassen/Tab-Schließen greift).
      // Danach die Spuren des Kontos im Browser entfernen (Profil-Cache,
      // RSI-Code, gemerkte Rolle; lib/account-cleanup.ts), fuer geteilte Geraete.
      document.getElementById('btnLogout')!.addEventListener('click', async () => {
        try { await supabase.from('profiles').update({ last_seen: null, last_active: null, activity: null, activity_at: null }).eq('id', user.id); } catch { /* egal */ }
        clearAccountTraces(user.id, 'signout', browserStores());
        await supabase.auth.signOut({ scope: 'local' });
        location.href = D.home!;
      });

      // Delete Account
      const delForm = document.getElementById('deleteForm') as HTMLFormElement;
      const delConfirm = document.getElementById('delConfirm') as HTMLInputElement;
      const delBtn = document.getElementById('delBtn') as HTMLButtonElement;
      const delStatus = document.getElementById('delStatus')!;
      delConfirm.addEventListener('input', () => {
        delBtn.disabled = delConfirm.value.trim().toUpperCase() !== D.dangerWord!;
      });
      delForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (delBtn.disabled) return;
        delStatus.hidden = true;
        delBtn.disabled = true;
        delBtn.textContent = delBtn.dataset.busy!;
        const why = await confirmIdentity(curValue('delCur'));
        if (why) {
          show(delStatus as HTMLElement, why);
          delBtn.textContent = delBtn.dataset.idle!;
          delBtn.disabled = false;
          return;
        }
        try {
          const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
          if (error) throw error;
          clearAccountTraces(user.id, 'delete', browserStores());
          await supabase.auth.signOut({ scope: 'local' });
          location.href = D.home!;
        } catch (err) {
          // Verlangt delete-account serverseitig eine frische Anmeldung
          // (401 reauth_required) oder den Code (401 mfa_required), den
          // passenden Hinweis statt "hat nicht geklappt" zeigen.
          let code = '';
          const ctx = (err as { context?: Response }).context;
          if (ctx && ctx.status === 401) {
            try { code = ((await ctx.json()) as { error?: string }).error || ''; } catch { /* noop */ }
          }
          show(delStatus as HTMLElement, code === 'reauth_required'
            ? (hasPassword ? D.msgCurPass! : D.msgReauthNeed!)
            : code === 'mfa_required' ? D.msgMfaNeed! : D.msgNet!);
          delBtn.textContent = delBtn.dataset.idle!;
          delBtn.disabled = false;
        }
      });


      // Testpiloten-Uebersicht (D-13) — nur fuer admin-Konten. Die
      // Rechtepruefung sitzt IN tester_overview() (siehe Migration), aber der
      // Aufruf wird fuer Nicht-Admins gar nicht erst abgesetzt: dieselbe
      // Bedingung, die assets/account-lite.js schon ueber die Klasse
      // is-admin ausdrueckt — hier direkt gegen user_roles gepruft, weil
      // account-lite.js auf /account/-Seiten nicht laeuft (volles
      // supabase-js). Fire-and-forget, blockiert die Dashboard-Anzeige nicht.
      const loadTesterOverview = async () => {
        const overviewCard = document.getElementById('testerOverviewCard');
        const overviewBody = document.getElementById('testerOverviewBody');
        if (!overviewCard || !overviewBody) return;
        try {
          const { data: roleRow } = await supabase
            .from('user_roles')
            .select('role')
            .eq('user_id', user.id)
            .maybeSingle();
          if (!roleRow || roleRow.role !== 'admin') return; // Karte bleibt verborgen, KEIN Aufruf von tester_overview()

          const { data: rows, error } = await supabase.rpc('tester_overview');
          // Admin ohne Code (seit 20261030142000_admin_second_factor): Hinweis
          // statt Liste. Jeder andere Fehler (Rolle waehrenddessen entzogen
          // o.ae.) laesst die Karte verborgen statt eine Meldung zu zeigen.
          if (error && (error as { hint?: string }).hint === 'aal2') {
            overviewBody.textContent = D.testerNeedsCode || '';
            overviewCard.hidden = false;
            // Code in der Zwei-Faktor-Karte eingegeben: Liste neu laden.
            document.addEventListener('vb:aal2', () => { void loadTesterOverview(); }, { once: true });
            return;
          }
          if (error) return;
          const list: Array<{ handle: string; display_name: string | null; discord_user_id: string | null; last_staging_seen: string | null }> =
            Array.isArray(rows) ? rows : [];

          if (list.length === 0) {
            overviewBody.textContent = D.testerOverviewEmpty || '';
          } else {
            // Sortierung kommt unveraendert aus tester_overview() (zuletzt
            // gesehen absteigend, Nie-Erschienene am Ende) — hier NICHT
            // umsortieren, sonst gaebe es zwei Wahrheiten ueber dieselbe
            // Reihenfolge.
            const neverSeen = D.testerNeverSeen || '';
            const bodyRows = list.map((r) => {
              const seen = r.last_staging_seen
                ? new Date(r.last_staging_seen).toLocaleString(lang === 'de' ? 'de-DE' : 'en-US')
                : neverSeen;
              return `<tr><td>${escHtml(r.display_name || r.handle)}</td><td class="mono">@${escHtml(r.handle)}</td><td class="mono">${escHtml(r.discord_user_id || '—')}</td><td>${escHtml(seen)}</td></tr>`;
            }).join('');
            overviewBody.innerHTML =
              `<table class="tbl-tester"><thead><tr>` +
              `<th>${escHtml(D.testerColName || '')}</th><th>${escHtml(D.testerColHandle || '')}</th>` +
              `<th>${escHtml(D.testerColDiscord || '')}</th><th>${escHtml(D.testerColSeen || '')}</th>` +
              `</tr></thead><tbody>${bodyRows}</tbody></table>`;
          }
          overviewCard.hidden = false;
        } catch { /* verborgen bei jedem Fehler -- keine Fehlermeldung */ }
      };
      void loadTesterOverview();

      // ── Discord-Verbindung (linkIdentity) ──────────────────────────────
      // Warum nicht "mit Discord anmelden": das verknuepft nur, wenn die
      // E-Mail-Adresse auf BEIDEN Seiten dieselbe ist (Supabase' automatisches
      // Linking). Das ist bei fast niemandem der Fall -- Discord-Adresse und
      // Seiten-Adresse sind normalerweise verschieden, und dann versucht
      // Supabase ein NEUES Konto anzulegen, was der Riegel in
      // handle_new_user() zurecht abweist. linkIdentity() haengt die
      // Discord-Identitaet dagegen an das GERADE ANGEMELDETE Konto, ohne
      // Adressvergleich. Der Rest der Kette existiert schon: der Trigger
      // sync_discord_identity auf auth.identities traegt die discord_user_id
      // in discord_role_state ein, und erst daran findet der Bot das Konto.
      await (async () => {
        const dcCard = document.getElementById('discordLinkCard');
        const dcState = document.getElementById('dcLinkState');
        const dcBtn = document.getElementById('btnDiscordLink') as HTMLButtonElement | null;
        const dcOff = document.getElementById('btnDiscordUnlink') as HTMLButtonElement | null;
        const dcStatus = document.getElementById('dcLinkStatus');
        if (!dcCard || !dcState || !dcBtn || !dcOff) return;

        const dcSay = (msg: string, cls = '') => {
          if (!dcStatus) return;
          dcStatus.textContent = msg;
          dcStatus.className = 'acx-status' + (cls ? ' ' + cls : '');
          dcStatus.hidden = !msg;
        };
        const dcBusy = (b: HTMLButtonElement, on: boolean) => {
          b.disabled = on;
          b.textContent = on ? (b.dataset.busy || '') : (b.dataset.idle || '');
        };

        const dcIdentities = async (): Promise<any[]> => {
          try {
            const { data, error } = await (supabase.auth as any).getUserIdentities();
            if (error) return [];
            return (data && data.identities) || [];
          } catch { return []; }
        };

        // Anzeigename aus den Discord-Rohdaten. Reihenfolge nach Brauchbarkeit;
        // faellt am Ende auf die reine ID zurueck, damit die Zeile nie leer ist.
        const dcName = (idn: any): string => {
          const d = (idn && idn.identity_data) || {};
          return String(d.user_name || d.preferred_username || d.full_name || d.name || idn.id || '?');
        };

        // Eigenes Discord-Bild der Identität. Discords Standardbild
        // (cdn.discordapp.com/embed/avatars/…) ist das blaue Logo, das jeder
        // ohne eigenes Bild hat — als Profilbild taugt es nicht. Das Muster
        // ist wortgleich mit der Regel profiles_avatar_url_source der
        // Datenbank: was hier durchgeht, nimmt sie auch an, sonst scheitert
        // der gemeinsame Patch mit dem Anzeigenamen.
        const DC_AVATAR_RE = /^https:\/\/cdn\.discordapp\.com\/avatars\/[0-9]{5,25}\/[A-Za-z0-9_]{1,80}\.(png|jpe?g|webp|gif)(\?[A-Za-z0-9=&_-]{0,60})?$/;
        const dcAvatarOf = (idn: any): string => {
          const u = String(((idn && idn.identity_data) || {}).avatar_url || '');
          return DC_AVATAR_RE.test(u) ? u : '';
        };
        // Discord-Benutzername (full_name in den Supabase-Rohdaten) und der
        // Anzeigename, den man bei Discord selbst gewählt hat (global_name).
        const dcUserOf = (idn: any): string => String(((idn && idn.identity_data) || {}).full_name || '').trim();
        const dcGlobalOf = (idn: any): string =>
          String((((idn && idn.identity_data) || {}).custom_claims || {}).global_name || '').trim();

        // Schreibt nur die genannten Felder; derselbe Cache wie beim Speichern.
        const dcSave = async (patch: Record<string, any>) => {
          Object.assign(profileState, patch);
          try { localStorage.setItem(localKey, JSON.stringify(profileState)); } catch {}
          try { await supabase.from('profiles').update(patch).eq('id', user.id); } catch {}
        };

        const pfDcBtn = document.getElementById('pfAvatarDiscord') as HTMLButtonElement | null;
        const pfDcImg = document.getElementById('pfAvatarDiscordImg') as HTMLImageElement | null;
        const markDcAvatar = () => {
          if (pfDcBtn) pfDcBtn.classList.toggle('is-on', !!pfDcImg && !!pfDcImg.src && avatarUrlInput.value.trim() === pfDcBtn.dataset.url);
        };
        pfDcBtn?.addEventListener('click', () => {
          const url = pfDcBtn.dataset.url || '';
          if (!url) return;
          avatarUrlInput.value = url;
          profileState.avatar_url = url;
          const rm = document.getElementById('pfAvatarRemove');
          if (rm) rm.hidden = false;
          updateCard();
          markDcAvatar();
        });
        avatarUrlInput.addEventListener('change', markDcAvatar);
        document.getElementById('pfAvatarRemove')?.addEventListener('click', () => setTimeout(markDcAvatar));

        const dcRender = async () => {
          const ids = await dcIdentities();
          const dc = ids.find((i) => i.provider === 'discord');
          // Discord-Bild als Profilbild anbieten (ein Klick, Speichern wie sonst).
          const dcPic = dc ? dcAvatarOf(dc) : '';
          if (pfDcBtn && pfDcImg) {
            pfDcBtn.hidden = !dcPic;
            pfDcBtn.dataset.url = dcPic;
            if (dcPic) pfDcImg.src = dcPic;
            markDcAvatar();
          }
          // Discord-Name im Profil kommt aus der Verbindung, nicht von Hand:
          // ein getippter Name kann jeder sein, der verbundene ist bestätigt.
          const dcUser = dc ? dcUserOf(dc) : '';
          discordInput.readOnly = !!dcUser;
          discordInput.classList.toggle('is-linked', !!dcUser);
          discordInput.title = dcUser ? (D.dcFromLink || '') : '';
          if (dcUser) {
            const tag = '@' + dcUser;
            const was = discordInput.value;
            discordInput.value = tag;
            if ((profileState.discord_tag || '') !== tag) await dcSave({ discord_tag: tag });
            // Programmatisch gesetzt löst kein input aus: Karte, Ring und
            // Profil-Check im Cockpit sonst erst beim nächsten Tippen aktuell.
            if (was !== tag) updateCard();
          }
          // Discord-Avatar statt Logo, sobald verbunden (kommt aus den
          // OAuth-Rohdaten, kein zusätzlicher Discord-Aufruf).
          const dcAv = document.getElementById('dcAvatar') as HTMLImageElement | null;
          const dcLogo = document.getElementById('dcLogo');
          const avUrl = dc ? String((dc.identity_data || {}).avatar_url || '') : '';
          if (dcAv && dcLogo) {
            if (avUrl) { dcAv.src = avUrl; dcAv.hidden = false; dcLogo.hidden = true; }
            else { dcAv.hidden = true; dcLogo.hidden = false; }
          }
          dcCard.classList.toggle('is-linked', !!dc);
          document.dispatchEvent(new CustomEvent('vb:discord', { detail: { linked: !!dc } }));
          if (dc) {
            dcState.textContent = (D.dcLinkOne || 'Connected as %name%').replace('%name%', dcName(dc));
            dcBtn.hidden = true;
            dcOff.hidden = false;
          } else {
            dcState.textContent = D.dcLinkNone || 'Not connected';
            dcBtn.hidden = false;
            dcOff.hidden = true;
          }
        };
        await dcRender();

        // „Anderes Konto?" (DiscordElsewhere, mode link): verbunden wird im
        // privaten Fenster. Kommt man hierher zurück, fragt die Karte neu.
        document.addEventListener('vb:discord-recheck', () => { void dcRender(); });
        // Im privaten Fenster angekommen (?dc=1 aus Schritt 2): den Knopf
        // zeigen, den man jetzt drücken soll, und den Merker aus der Adresse.
        if (new URLSearchParams(location.search).get('dc') === '1') {
          const u = new URL(location.href);
          u.searchParams.delete('dc');
          history.replaceState(history.state, '', u.pathname + u.search + u.hash);
          if (!dcBtn.hidden) {
            dcCard.classList.add('is-hint');
            dcBtn.focus({ preventScroll: true });
            dcCard.scrollIntoView({ block: 'nearest' });
            setTimeout(() => dcCard.classList.remove('is-hint'), 6000);
          }
        }

        // Zurück von Discord nach dem Verbinden: Bild und Name übernehmen,
        // aber nur dort, wo noch nichts Eigenes steht. Ein selbst
        // hochgeladenes Bild oder ein gewählter Name bleibt unangetastet.
        let justLinked = false;
        try { justLinked = sessionStorage.getItem('vb.dcLinking') === '1'; sessionStorage.removeItem('vb.dcLinking'); } catch {}
        // Abgewiesenes Verbinden: der Fehler kommt bei PKCE als ?error=… in
        // der Query (lib/auth-url.ts hat ihn gelesen und weggeräumt).
        if (justLinked && AUTH_URL.error) {
          const c = AUTH_URL.errorCode.toLowerCase();
          dcSay(c === 'identity_already_exists' ? (D.dcLinkErrTaken || '')
            : c === 'manual_linking_disabled' ? (D.dcLinkErrDisabled || '')
            : (D.dcLinkErr || ''), 'err');
          justLinked = false;
        }
        if (justLinked) {
          const dc = (await dcIdentities()).find((i) => i.provider === 'discord');
          if (dc) {
            const patch: Record<string, any> = {};
            const pic = dcAvatarOf(dc);
            if (pic && !(profileState.avatar_url || '').trim()) patch.avatar_url = pic;
            const nick = dcGlobalOf(dc) || dcUserOf(dc);
            // Vorgabename ersetzen: 'Pilot' (handle_new_user seit
            // 20261030132000) bzw. bei aelteren Konten der Mail-Lokalteil.
            const mailName = (user.email || '').split('@')[0];
            const curName = (profileState.display_name || '').trim();
            if (nick && (!curName || curName === 'Pilot' || curName === mailName)) patch.display_name = nick.slice(0, 60);
            if (Object.keys(patch).length) {
              await dcSave(patch);
              if (patch.avatar_url) {
                avatarUrlInput.value = patch.avatar_url;
                const rm = document.getElementById('pfAvatarRemove');
                if (rm) rm.hidden = false;
              }
              if (patch.display_name) nameInput.value = patch.display_name;
              updateCard();
              markDcAvatar();
            }
          }
        }

        // Verbinden und Lösen wirken auf das Konto der Sitzung, nicht auf das,
        // das diese Seite zeigt. Hat die Anmeldung in diesem Browser inzwischen
        // gewechselt (anderer Tab), geschieht nichts, und die Zeile sagt es.
        const selbesKonto = async (): Promise<boolean> => {
          let sitzt = '';
          try { sitzt = (await supabase.auth.getSession()).data.session?.user.id ?? ''; } catch { /* dann gilt: nicht dasselbe Konto */ }
          if (sitzt === user.id) return true;
          dcSay(D.dcOtherSession || '', 'err');
          return false;
        };

        dcBtn.addEventListener('click', async () => {
          dcSay('');
          if (discordImTab(dcStatus, (m) => dcSay(m, 'acx-status--ok'))) return;
          if (!(await selbesKonto())) return;
          dcBusy(dcBtn, true);
          try {
            // redirectTo ausdruecklich auf DIESE Seite: ohne Angabe landet der
            // Rueckweg auf der Site-URL, und der Nutzer stuende nach dem
            // Verbinden woanders als dort, wo er den Knopf gedrueckt hat.
            try { sessionStorage.setItem('vb.dcLinking', '1'); } catch {}
            const { error } = await (supabase.auth as any).linkIdentity({
              provider: 'discord',
              options: { redirectTo: window.location.origin + window.location.pathname },
            });
            if (!error) return; // Erfolg = Weiterleitung zu Discord, hier geht es nicht weiter
            try { sessionStorage.removeItem('vb.dcLinking'); } catch {}
            dcBusy(dcBtn, false);
            const m = String(error.message || '').toLowerCase();
            if (m.includes('manual linking') || m.includes('not enabled') || m.includes('disabled')) dcSay(D.dcLinkErrDisabled || '', 'err');
            else if (m.includes('already') || m.includes('exists') || m.includes('taken')) dcSay(D.dcLinkErrTaken || '', 'err');
            else dcSay(D.dcLinkErr || '', 'err');
          } catch {
            dcBusy(dcBtn, false);
            dcSay(D.dcLinkErr || '', 'err');
          }
        });

        dcOff.addEventListener('click', async () => {
          dcSay('');
          if (!(await selbesKonto())) return;
          const ids = await dcIdentities();
          // Supabase verweigert das Loesen der LETZTEN Identitaet -- sonst
          // koennte sich jemand selbst aussperren. Das hier vorweg zu pruefen
          // ist der Unterschied zwischen einem verstaendlichen Hinweis und
          // einer rohen englischen Fehlermeldung.
          if (ids.length < 2) { dcSay(D.dcUnlinkNeedsTwo || '', 'err'); return; }
          const dc = ids.find((i) => i.provider === 'discord');
          if (!dc) { await dcRender(); return; }
          dcBusy(dcOff, true);
          try {
            const { error } = await (supabase.auth as any).unlinkIdentity(dc);
            dcBusy(dcOff, false);
            if (error) { dcSay(D.dcLinkErr || '', 'err'); return; }
            // Aus Discord uebernommene Felder auch im Formular leeren. Die
            // Datenbank tut dasselbe per Trigger (trg_unsync_discord_identity);
            // ohne das hier schriebe das naechste Speichern sie zurueck.
            const unlinkPatch: Record<string, any> = { discord_tag: null };
            if (/^https:\/\/cdn\.discordapp\.com\//.test(avatarUrlInput.value.trim())) unlinkPatch.avatar_url = null;
            await dcSave(unlinkPatch);
            discordInput.value = '';
            if ('avatar_url' in unlinkPatch) {
              avatarUrlInput.value = '';
              const rm = document.getElementById('pfAvatarRemove');
              if (rm) rm.hidden = true;
            }
            updateCard();
            dcSay(D.dcUnlinkDone || '', 'ok');
            await dcRender();
          } catch {
            dcBusy(dcOff, false);
            dcSay(D.dcLinkErr || '', 'err');
          }
        });
      })();

      // Show Dashboard
      loadingEl.hidden = true;
      (dash as HTMLElement).hidden = false;
    };

    init().catch((e) => {
      console.error('dashboard init failed', e);
      loadingEl.textContent = D.msgLoaderr || 'Could not load your account.';
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'acx-submit acx-submit--ghost';
      retry.style.marginTop = '1.1rem';
      retry.textContent = D.retry || 'Reload';
      retry.addEventListener('click', () => location.reload());
      loadingEl.appendChild(document.createElement('br'));
      loadingEl.appendChild(retry);
    });
  }
