/* ════════════════════════════════════════════════════════════
   SEREN RITUAL — main.js
   Security Engineer: no inline handlers · input sanitized
   UX Architect: smooth scroll · Intersection Observer
   ════════════════════════════════════════════════════════════ */

'use strict';

/* ── 1. THEME MANAGER ────────────────────────────────────────── */
class ThemeManager {
  static KEY = 'seren-theme';

  constructor() {
    this._current = this._stored() || 'system';
    this._apply(this._current, false); // no transition on init (prevents flash)
    this._bind();
  }

  _stored() {
    try { return localStorage.getItem(ThemeManager.KEY); } catch { return null; }
  }

  _save(val) {
    try { localStorage.setItem(ThemeManager.KEY, val); } catch {}
  }

  _resolved(theme) {
    if (theme === 'system') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return theme;
  }

  _apply(theme, animate = true) {
    this._current = theme;
    this._save(theme);
    const resolved = this._resolved(theme);
    if (!animate) {
      document.documentElement.style.transition = 'none';
      document.documentElement.setAttribute('data-theme', resolved);
      // Force reflow to flush transition suppression
      document.documentElement.offsetHeight; // eslint-disable-line
      document.documentElement.style.transition = '';
    } else {
      document.documentElement.setAttribute('data-theme', resolved);
    }
    this._updateUI();
  }

  _updateUI() {
    document.querySelectorAll('[data-theme-val]').forEach(btn => {
      const isActive = btn.dataset.themeVal === this._current;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });
  }

  _bind() {
    document.querySelectorAll('[data-theme-val]').forEach(btn => {
      btn.addEventListener('click', () => this._apply(btn.dataset.themeVal));
    });

    // Sync when system preference changes
    window.matchMedia('(prefers-color-scheme: dark)')
      .addEventListener('change', () => {
        if (this._current === 'system') this._apply('system');
      });
  }
}

/* ── 2. NAVIGATION ───────────────────────────────────────────── */
function initNav() {
  const nav = document.querySelector('.nav');
  if (!nav) return;

  // Scroll shadow
  let rafPending = false;
  window.addEventListener('scroll', () => {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      nav.classList.toggle('is-scrolled', window.scrollY > 16);
      rafPending = false;
    });
  }, { passive: true });

  // Mobile hamburger
  const btn  = document.querySelector('.nav__hamburger');
  const menu = document.querySelector('.nav__menu');
  if (!btn || !menu) return;

  btn.addEventListener('click', () => {
    const open = btn.getAttribute('aria-expanded') === 'true';
    btn.setAttribute('aria-expanded', String(!open));
    menu.classList.toggle('is-open', !open);

    // Trap focus inside open menu (a11y)
    if (!open) {
      const firstLink = menu.querySelector('.nav__link');
      firstLink?.focus();
    }
  });

  // Close on link click
  menu.querySelectorAll('.nav__link').forEach(link => {
    link.addEventListener('click', () => {
      btn.setAttribute('aria-expanded', 'false');
      menu.classList.remove('is-open');
    });
  });

  // Close on Escape key
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && menu.classList.contains('is-open')) {
      btn.setAttribute('aria-expanded', 'false');
      menu.classList.remove('is-open');
      btn.focus();
    }
  });
}

/* ── 3. SCROLL ANIMATIONS ────────────────────────────────────── */
function initAnimations() {
  // Respect user's motion preferences (Security/UX best practice)
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, {
    threshold: 0.1,
    rootMargin: '0px 0px -36px 0px',
  });

  document.querySelectorAll('.fade-in').forEach(el => observer.observe(el));
}

/* ── 4. NEWSLETTER FORM ──────────────────────────────────────── */

/** Sanitize input — prevent XSS when displaying user input in DOM */
function sanitize(str) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' };
  return String(str).trim().replace(/[&<>"']/g, ch => map[ch]);
}

/** RFC 5322-simplified email check (no exec, not for authentication) */
function isEmail(val) {
  return /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/.test(val) && val.length <= 254;
}

function setMsg(el, text, kind) {
  el.textContent = text;
  el.className = `form-message ${kind ? 'is-' + kind : ''}`;
}

function initNewsletterForm() {
  const form = document.getElementById('newsletter-form');
  if (!form) return;

  const msgEl    = document.getElementById('form-message');
  const nameEl   = document.getElementById('sub-name');
  const emailEl  = document.getElementById('sub-email');
  const honeypot = document.getElementById('hp-field');
  const submitEl = form.querySelector('.form-submit');
  const submitTxt= form.querySelector('.form-submit__text');

  let busy       = false;
  let lastSubmit = 0;

  form.addEventListener('submit', async e => {
    e.preventDefault();

    /* ── Security checks ─────────────────────────────────────── */
    // 1. Honeypot — bot filled it, silently reject
    if (honeypot && honeypot.value !== '') return;

    // 2. Rate limiting (client-side supplement to server-side)
    const now = Date.now();
    if (now - lastSubmit < 30_000 && lastSubmit !== 0) {
      setMsg(msgEl, 'Please wait a moment before trying again.', 'error');
      return;
    }

    // 3. Prevent double-submit
    if (busy) return;

    /* ── Validation ──────────────────────────────────────────── */
    const name  = nameEl?.value.trim()  || '';
    const email = emailEl?.value.trim() || '';

    if (!name || name.length < 1) {
      setMsg(msgEl, 'Please enter your first name.', 'error');
      nameEl?.focus();
      nameEl?.classList.add('is-error');
      return;
    }
    nameEl?.classList.remove('is-error');

    if (!isEmail(email)) {
      setMsg(msgEl, 'Please enter a valid email address.', 'error');
      emailEl?.focus();
      emailEl?.classList.add('is-error');
      return;
    }
    emailEl?.classList.remove('is-error');

    /* ── Submit ──────────────────────────────────────────────── */
    busy       = true;
    lastSubmit = now;
    setMsg(msgEl, '', '');

    if (submitEl)  submitEl.disabled  = true;
    if (submitTxt) submitTxt.textContent = '…';

    try {
      /*
       * TODO: replace with real endpoint when backend is ready.
       * Example:
       *   const res = await fetch('/api/subscribe', {
       *     method: 'POST',
       *     headers: { 'Content-Type': 'application/json' },
       *     body: JSON.stringify({ name: sanitize(name), email }),
       *   });
       *   if (!res.ok) throw new Error();
       */
      await new Promise(resolve => setTimeout(resolve, 700)); // stub

      const safeName = sanitize(name);
      setMsg(msgEl, `Welcome, ${safeName}. Your ritual begins now. ✦`, 'success');
      form.reset();
    } catch {
      setMsg(msgEl, 'Something went wrong. Please try again.', 'error');
    } finally {
      busy = false;
      if (submitEl)  submitEl.disabled  = false;
      if (submitTxt) submitTxt.textContent = 'Begin';
    }
  });

  // Clear error state on input
  [nameEl, emailEl].forEach(el => {
    el?.addEventListener('input', () => el.classList.remove('is-error'));
  });
}

/* ── 5. COPYRIGHT YEAR ───────────────────────────────────────── */
function setYear() {
  const el = document.getElementById('copyright-year');
  if (el) el.textContent = new Date().getFullYear();
}

/* ── 6. SMOOTH SCROLL POLYFILL (Safari < 15.4) ───────────────── */
function initSmoothScroll() {
  if ('scrollBehavior' in document.documentElement.style) return;
  document.querySelectorAll('a[href^="#"]').forEach(a => {
    a.addEventListener('click', e => {
      const target = document.querySelector(a.getAttribute('href'));
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}

/* ── INIT ────────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  new ThemeManager();
  initNav();
  initAnimations();
  initNewsletterForm();
  initSmoothScroll();
  setYear();
});
