import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  RefreshCw,
  X,
  ArrowUpRight,
  Sparkles,
} from 'lucide-react';
import { useNotifications } from '../context/NotificationsContext';
import { getCategoryMeta } from '../lib/domain';
import { formatRelativeTimeBs, type ResolvedNotification } from '../lib/notifications';
import CategoryIcon from './CategoryIcon';

type FilterTab = 'all' | 'unread' | 'mine';

const SUPPORTS_POPOVER =
  typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');

export default function NotificationSidebar() {
  const navigate = useNavigate();
  const {
    notifications,
    readIds,
    unreadCount,
    loading,
    isOpen,
    toasts,
    openSidebar,
    closeSidebar,
    markAsRead,
    markAllAsRead,
    dismissToast,
    refresh,
  } = useNotifications();

  const [filter, setFilter] = useState<FilterTab>('all');
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [toastPaused, setToastPaused] = useState(false);

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const toastRegionRef = useRef<HTMLDivElement | null>(null);
  const phaseRef = useRef<'closed' | 'opening' | 'open' | 'closing'>('closed');
  const lastAnnouncedIdRef = useRef<string | null>(null);

  const triggerSlideClose = useCallback(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    if (!dialog || !dialog.open) {
      phaseRef.current = 'closed';
      closeSidebar();
      return;
    }
    phaseRef.current = 'closing';
    if (scroller) {
      scroller.scrollTo({ left: 0, behavior: 'auto' });
      // Safety net in case scroll-snap/observer doesn't fire (e.g. reduced motion or hidden tab)
      window.setTimeout(() => {
        if (phaseRef.current === 'closing' && dialog.open) {
          phaseRef.current = 'closed';
          dialog.close();
          closeSidebar();
        }
      }, 450);
    } else {
      phaseRef.current = 'closed';
      dialog.close();
      closeSidebar();
    }
  }, [closeSidebar]);

  // Open / close native top-layer <dialog> with horizontal scroll-snap animation
  useEffect(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    const sheet = sheetRef.current;
    if (!dialog || !scroller || !sheet) return;

    let cancelled = false;

    if (isOpen && !dialog.open) {
      phaseRef.current = 'opening';
      dialog.showModal();

      const scrollIntoView = async () => {
        if (!CSS.supports('scroll-initial-target', 'nearest') || scroller.scrollLeft !== 0) {
          scroller.scrollTo({ left: 0, behavior: 'instant' as ScrollBehavior });
          await new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
          );
        }
        if (cancelled || !dialog.open) return;
        scroller.scrollTo({ left: sheet.offsetWidth, behavior: 'auto' });
      };

      void scrollIntoView();
    } else if (!isOpen && dialog.open && phaseRef.current !== 'closing') {
      triggerSlideClose();
    }

    return () => {
      cancelled = true;
    };
  }, [isOpen, triggerSlideClose]);

  // IntersectionObserver + fallback backdrop scroll + dialog cancel/close listeners
  useEffect(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    const sheet = sheetRef.current;
    if (!dialog || !scroller || !sheet) return;

    const visibleThreshold = Math.min(0.05, 1 / Math.max(window.innerWidth, 320));

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (!entry || !dialog.open) return;

        if (entry.intersectionRatio >= 0.98) {
          phaseRef.current = 'open';
        } else if (
          entry.intersectionRatio < visibleThreshold &&
          (phaseRef.current === 'open' || phaseRef.current === 'closing')
        ) {
          phaseRef.current = 'closed';
          dialog.close();
          closeSidebar();
        }
      },
      { root: dialog, threshold: [visibleThreshold, 0.98] }
    );
    observer.observe(sheet);

    const onCancel = (event: Event) => {
      if (event.cancelable) {
        event.preventDefault();
        triggerSlideClose();
      } else {
        phaseRef.current = 'closed';
        closeSidebar();
      }
    };

    const onNativeClose = () => {
      phaseRef.current = 'closed';
      closeSidebar();
    };

    const onDialogClick = (event: MouseEvent) => {
      if (!sheet.contains(event.target as Node)) {
        triggerSlideClose();
      }
    };

    const supportsScrollTimeline = CSS.supports('animation-timeline: scroll()');
    const onScrollFallback = () => {
      if (sheet.offsetWidth <= 0) return;
      const ratio = Math.min(1, Math.max(0, scroller.scrollLeft / sheet.offsetWidth));
      dialog.style.setProperty('--drawer-backdrop', String(ratio));
    };

    dialog.addEventListener('cancel', onCancel);
    dialog.addEventListener('close', onNativeClose);
    dialog.addEventListener('click', onDialogClick);
    if (!supportsScrollTimeline) {
      scroller.addEventListener('scroll', onScrollFallback, { passive: true });
    }

    return () => {
      observer.disconnect();
      dialog.removeEventListener('cancel', onCancel);
      dialog.removeEventListener('close', onNativeClose);
      dialog.removeEventListener('click', onDialogClick);
      if (!supportsScrollTimeline) {
        scroller.removeEventListener('scroll', onScrollFallback);
      }
    };
  }, [closeSidebar, triggerSlideClose]);

  // Top-layer manual popover sync for live resolution toasts
  useEffect(() => {
    const region = toastRegionRef.current;
    if (!region || !SUPPORTS_POPOVER) return;

    const hasToasts = toasts.length > 0 && !isOpen;
    try {
      if (hasToasts && !region.matches(':popover-open')) {
        region.showPopover();
      } else if (!hasToasts && region.matches(':popover-open')) {
        region.hidePopover();
      }
    } catch {
      // ignore if detached
    }
  }, [toasts.length, isOpen]);

  // Announce newly resolved toast to assistive tech via ariaNotify() or aria-live fallback
  useEffect(() => {
    const newest = toasts[0];
    if (!newest || newest.id === lastAnnouncedIdRef.current) return;
    lastAnnouncedIdRef.current = newest.id;

    const cat = getCategoryMeta(newest.kategorija);
    const announcement = `Prijava riješena: ${cat.name}. ${newest.opis.slice(0, 120)}. Dostupne su akcije.`;

    const docWithNotify = document as Document & {
      ariaNotify?: (message: string) => void;
    };
    if (typeof docWithNotify.ariaNotify === 'function') {
      docWithNotify.ariaNotify(announcement);
    } else {
      setLiveAnnouncement(announcement);
    }
  }, [toasts]);

  // Pause toast auto-dismiss whenever keyboard focus or pointer is inside the toast region
  useEffect(() => {
    if (toasts.length === 0 || toastPaused) return;
    const oldest = toasts[toasts.length - 1];
    const timer = window.setTimeout(() => {
      dismissToast(oldest.id);
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [toasts, toastPaused, dismissToast]);

  const handleOpenReport = (item: ResolvedNotification) => {
    markAsRead(item.id);
    triggerSlideClose();
    navigate(`/?report=${encodeURIComponent(item.reportId)}`);
  };

  const handleDismissToast = (id: string) => {
    const activeInsideToast = Boolean(
      toastRegionRef.current &&
        document.activeElement &&
        toastRegionRef.current.contains(document.activeElement)
    );
    const remainingCount = toasts.filter((t) => t.id !== id).length;
    dismissToast(id);

    if (activeInsideToast) {
      requestAnimationFrame(() => {
        if (remainingCount > 0) {
          const nextBtn = toastRegionRef.current?.querySelector<HTMLButtonElement>(
            'button[data-toast-dismiss]'
          );
          nextBtn?.focus();
        } else {
          document.getElementById('notif-drawer-trigger')?.focus();
        }
      });
    }
  };

  const hasOwnNotifications = useMemo(
    () => notifications.some((n) => n.isOwnReport),
    [notifications]
  );

  const visibleNotifications = useMemo(() => {
    if (filter === 'unread') {
      return notifications.filter((n) => !readIds.has(n.id));
    }
    if (filter === 'mine') {
      return notifications.filter((n) => n.isOwnReport);
    }
    return notifications;
  }, [notifications, readIds, filter]);

  return (
    <>
      {/* Accessible Screen Reader Live Region Fallback */}
      <p className="sr-only">Najave obavještenja</p>
      <div aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      {/* Right-Side Bento Notification Sidebar (<dialog> top-layer drawer) */}
      <dialog
        ref={dialogRef}
        id="notif-drawer"
        className="NotifDrawer text-base-content"
        aria-label="Obavještenja o riješenim prijavama"
      >
        <div ref={scrollerRef} className="NotifDrawer-scroller">
          <aside
            ref={sheetRef}
            className="NotifDrawer-sheet bg-base-200 border-l border-base-300 shadow-2xl flex flex-col"
          >
            {/* Sidebar Header */}
            <div className="sticky top-0 z-10 bg-base-100/95 backdrop-blur-md border-b border-base-300 px-5 py-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="inline-flex items-center justify-center w-10 h-10 rounded-2xl bg-primary/15 text-primary shrink-0">
                    <Bell className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="font-extrabold text-lg tracking-tight truncate">
                        Obavještenja
                      </h2>
                      {unreadCount > 0 && (
                        <span className="badge badge-accent badge-sm font-extrabold rounded-full">
                          {unreadCount}
                        </span>
                      )}
                    </div>
                    <p className="text-xs opacity-65">Automatske obavijesti o riješenim prijavama</p>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void refresh()}
                    className="btn btn-ghost btn-circle btn-sm"
                    title="Osvježi obavještenja"
                    aria-label="Osvježi obavještenja"
                  >
                    <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    ref={closeBtnRef}
                    type="button"
                    autoFocus
                    onClick={triggerSlideClose}
                    className="btn btn-ghost btn-circle btn-sm"
                    aria-label="Zatvori obavještenja"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Filter Chips + Mark All Read */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFilter('all')}
                    className={`btn btn-xs rounded-full px-3 ${
                      filter === 'all' ? 'btn-primary' : 'btn-ghost bg-base-200/80'
                    }`}
                  >
                    Sve ({notifications.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilter('unread')}
                    className={`btn btn-xs rounded-full px-3 ${
                      filter === 'unread' ? 'btn-primary' : 'btn-ghost bg-base-200/80'
                    }`}
                  >
                    Nepročitano ({unreadCount})
                  </button>
                  {hasOwnNotifications && (
                    <button
                      type="button"
                      onClick={() => setFilter('mine')}
                      className={`btn btn-xs rounded-full px-3 ${
                        filter === 'mine' ? 'btn-primary' : 'btn-ghost bg-base-200/80'
                      }`}
                    >
                      Moje
                    </button>
                  )}
                </div>

                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllAsRead}
                    className="btn btn-ghost btn-xs rounded-full text-primary gap-1"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Označi sve
                  </button>
                )}
              </div>
            </div>

            {/* Notification Cards List */}
            <div className="flex-1 p-4 space-y-3">
              {loading && notifications.length === 0 ? (
                <div className="flex justify-center py-12">
                  <span className="loading loading-spinner loading-md text-primary" />
                </div>
              ) : visibleNotifications.length === 0 ? (
                <div className="rounded-3xl bg-base-100 border border-base-300 p-8 text-center space-y-2.5">
                  <span className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-primary/12 text-primary mx-auto">
                    <Sparkles className="w-6 h-6" />
                  </span>
                  <p className="font-bold text-sm">
                    {filter === 'unread'
                      ? 'Sve ste pregledali!'
                      : 'Još nema riješenih prijava'}
                  </p>
                  <p className="text-xs opacity-65 leading-relaxed">
                    Čim nadležne službe označe neku prijavu kao riješenu, obavijest će se
                    automatski pojaviti ovdje.
                  </p>
                </div>
              ) : (
                visibleNotifications.map((item) => {
                  const cat = getCategoryMeta(item.kategorija);
                  const unread = !readIds.has(item.id);

                  return (
                    <article
                      key={item.id}
                      className={`rounded-3xl border p-4 transition-all ${
                        unread
                          ? 'bg-base-100 border-primary/45 shadow-sm ring-1 ring-primary/15'
                          : 'bg-base-100/70 border-base-300 opacity-85 hover:opacity-100'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="relative shrink-0">
                          <CategoryIcon categoryId={item.kategorija} size="sm" />
                          {unread && (
                            <span
                              className="w-2.5 h-2.5 rounded-full bg-accent ring-2 ring-base-100 absolute -top-0.5 -right-0.5"
                              aria-label="Nepročitano"
                            />
                          )}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="badge badge-xs badge-soft badge-success gap-1 font-bold">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Riješeno
                                </span>
                                {item.isOwnReport && (
                                  <span className="badge badge-xs badge-soft badge-primary font-bold">
                                    Moja prijava
                                  </span>
                                )}
                              </div>
                              <h3 className="font-bold text-sm mt-1 truncate">{cat.name}</h3>
                            </div>
                            <span className="text-[11px] opacity-60 whitespace-nowrap shrink-0">
                              {formatRelativeTimeBs(item.resolvedAt)}
                            </span>
                          </div>

                          <p className="text-xs opacity-80 line-clamp-2 leading-relaxed">
                            {item.opis}
                          </p>

                          {item.resolutionNote && (
                            <p className="text-[11px] bg-primary/8 text-primary rounded-xl px-2.5 py-1.5 leading-snug">
                              Napomena: {item.resolutionNote}
                            </p>
                          )}

                          <div className="flex items-center justify-between gap-2 pt-1.5">
                            <span className="text-[11px] opacity-55 truncate">
                              {item.institution}
                            </span>

                            <div className="flex items-center gap-1 shrink-0">
                              {unread && (
                                <button
                                  type="button"
                                  onClick={() => markAsRead(item.id)}
                                  className="btn btn-ghost btn-xs btn-circle text-primary"
                                  title="Označi kao pročitano"
                                  aria-label="Označi kao pročitano"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleOpenReport(item)}
                                className="btn btn-soft btn-primary btn-xs rounded-full gap-1"
                              >
                                Detalji
                                <ArrowUpRight className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </aside>
        </div>
      </dialog>

      {/* Non-intrusive Live Toast Stack (top-layer popover="manual") */}
      <div
        ref={toastRegionRef}
        role="region"
        aria-label="Obavještenja o riješenim prijavama"
        {...(SUPPORTS_POPOVER ? ({ popover: 'manual' } as Record<string, string>) : {})}
        onMouseEnter={() => setToastPaused(true)}
        onMouseLeave={() => setToastPaused(false)}
        onFocusCapture={() => setToastPaused(true)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setToastPaused(false);
          }
        }}
        className={
          SUPPORTS_POPOVER
            ? 'NotifToastRegion space-y-2.5'
            : toasts.length > 0 && !isOpen
              ? 'fixed bottom-4 right-4 z-50 max-w-sm space-y-2.5'
              : 'hidden'
        }
      >
        {toasts.map((item) => {
          const cat = getCategoryMeta(item.kategorija);
          return (
            <div
              key={item.id}
              className="rounded-3xl bg-base-100 border border-primary/40 shadow-xl p-4 flex items-start gap-3 text-base-content"
            >
              <CategoryIcon categoryId={item.kategorija} size="sm" />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5">
                  <span className="badge badge-xs badge-success gap-1 font-bold">
                    <CheckCircle2 className="w-3 h-3" />
                    Riješeno
                  </span>
                  <span className="text-xs font-extrabold truncate">{cat.name}</span>
                </div>
                <p className="text-xs opacity-80 line-clamp-2">{item.opis}</p>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleOpenReport(item)}
                    className="btn btn-primary btn-xs rounded-full"
                  >
                    Pogledaj prijavu
                  </button>
                  <button
                    type="button"
                    onClick={openSidebar}
                    className="btn btn-ghost btn-xs rounded-full"
                  >
                    Sva obavještenja
                  </button>
                </div>
              </div>
              <button
                type="button"
                data-toast-dismiss="true"
                onClick={() => handleDismissToast(item.id)}
                className="btn btn-ghost btn-circle btn-xs shrink-0"
                aria-label="Zatvori obavještenje"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}
