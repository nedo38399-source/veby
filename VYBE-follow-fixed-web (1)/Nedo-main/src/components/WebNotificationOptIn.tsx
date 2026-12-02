import React, { useEffect, useState } from 'react';
import { Bell, BellRing, X } from 'lucide-react';
import { enableWebPushForUser } from '../services/webPush';

interface WebNotificationOptInProps {
  userId: string;
  isArabic: boolean;
}

export const WebNotificationOptIn: React.FC<WebNotificationOptInProps> = ({ userId, isArabic }) => {
  const storageKey = `vybe_web_notification_prompt_${userId}`;
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission === 'granted') {
      // Upgrade browsers that had already granted permission before FCM was configured.
      void enableWebPushForUser(userId);
      return;
    }
    if (Notification.permission !== 'default') return;
    if (localStorage.getItem(storageKey)) return;
    setVisible(true);
  }, [storageKey, userId]);

  const dismiss = () => {
    localStorage.setItem(storageKey, 'dismissed');
    setVisible(false);
  };

  const enable = async () => {
    if (!('Notification' in window)) {
      setMessage(isArabic ? 'المتصفح الحالي لا يدعم إشعارات سطح المكتب.' : 'This browser does not support desktop notifications.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        const result = await enableWebPushForUser(userId);
        if (result.ok) {
          localStorage.setItem(storageKey, 'enabled');
          setVisible(false);
          new Notification('VYBE', {
            body: isArabic ? 'تم تسجيل هذا المتصفح لاستقبال إشعارات VYBE.' : 'This browser is registered for VYBE notifications.',
            icon: '/pwa-192x192.png',
            tag: 'vybe-notifications-enabled',
          });
        } else {
          setVisible(false);
          const messages = {
            unsupported: isArabic ? 'الإشعارات غير مدعومة في هذا المتصفح.' : 'Push notifications are not supported in this browser.',
            'missing-vapid': isArabic ? 'يلزم إعداد مفتاح إشعارات Firebase أولًا.' : 'Firebase VAPID key must be configured first.',
            permission: isArabic ? 'إذن الإشعارات غير متاح.' : 'Notification permission is not granted.',
            'token-unavailable': isArabic ? 'تعذر تسجيل هذا الجهاز للإشعارات.' : 'Could not register this device for notifications.',
            error: isArabic ? 'حدث خطأ أثناء إعداد الإشعارات. حاول مرة أخرى.' : 'Push setup failed. Please try again.',
          };
          setMessage(messages[result.reason]);
        }
      } else {
        localStorage.setItem(storageKey, 'dismissed');
        setMessage(isArabic ? 'لم يتم السماح بالإشعارات. يمكنك تغيير ذلك من إعدادات المتصفح.' : 'Notifications were not allowed. You can change this in your browser settings.');
        setVisible(false);
      }
    } catch {
      setMessage(isArabic ? 'تعذر تفعيل الإشعارات من هذا المتصفح.' : 'Could not enable notifications in this browser.');
    } finally {
      setBusy(false);
    }
  };

  if (!visible && !message) return null;

  return (
    <section className="mb-4 rounded-2xl border border-violet-200 dark:border-violet-900/60 bg-gradient-to-r from-violet-50 to-cyan-50 dark:from-[#17152F] dark:to-[#10202D] p-4 flex items-start gap-3" aria-live="polite">
      <div className="w-10 h-10 shrink-0 rounded-xl bg-violet-100 dark:bg-violet-900/40 text-violet-700 dark:text-cyan-300 flex items-center justify-center">
        {visible ? <BellRing className="w-5 h-5" /> : <Bell className="w-5 h-5" />}
      </div>
      <div className="min-w-0 flex-1">
        {visible ? (
          <>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">{isArabic ? 'فعّل إشعارات VYBE' : 'Enable VYBE notifications'}</h2>
            <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">
              {isArabic ? 'استقبل تنبيهات VYBE عن المتابعات والتعليقات والرسائل على هذا الجهاز.' : 'Get VYBE alerts about follows, comments, and messages on this device.'}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => void enable()} className="rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white">
                {busy ? (isArabic ? 'جارٍ التفعيل...' : 'Enabling...') : (isArabic ? 'السماح بالإشعارات' : 'Allow notifications')}
              </button>
              <button type="button" onClick={dismiss} className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                {isArabic ? 'ليس الآن' : 'Not now'}
              </button>
            </div>
          </>
        ) : (
          <p className="text-xs text-slate-600 dark:text-slate-300">{message}</p>
        )}
      </div>
      {!visible && <button type="button" aria-label="Dismiss" onClick={() => setMessage('')} className="p-1 text-slate-400"><X className="w-4 h-4" /></button>}
    </section>
  );
};
