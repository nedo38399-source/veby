import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  Bell,
  CheckCheck,
  Heart,
  MessageCircle,
  Scale,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  filterNotificationsByPrefs,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/vybeData';
import type { NotificationItem, NotificationType, UserPublic } from '../types/vybe';
import { formatRelativeTime } from '../utils/imageCompressor';
import { UserAvatar } from './MediaImage';

interface NotificationsViewProps {
  notifications: NotificationItem[];
  usersMap?: Record<string, UserPublic>;
  onOpenProfile: (uid: string) => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  notifications,
  usersMap,
  onOpenProfile,
}) => {
  const { privateData } = useAuth();
  const { t, language } = useLanguage();
  const [filter, setFilter] = useState<'all' | NotificationType>('all');

  const smartNotifications = useMemo(
    () => filterNotificationsByPrefs(notifications, privateData?.notificationPrefs),
    [notifications, privateData?.notificationPrefs]
  );

  const filtered =
    filter === 'all'
      ? smartNotifications
      : smartNotifications.filter((n) => n.type === filter);

  const iconForType = (type: NotificationType) => {
    switch (type) {
      case 'follow':
        return <UserPlus className="w-4 h-4 text-blue-600" />;
      case 'like':
        return <Heart className="w-4 h-4 text-rose-500" />;
      case 'comment':
      case 'mention':
        return <MessageCircle className="w-4 h-4 text-violet-600" />;
      case 'community':
        return <Users className="w-4 h-4 text-cyan-600" />;
      case 'verification':
        return <BadgeCheck className="w-4 h-4 text-blue-600" />;
      case 'appeal':
        return <Scale className="w-4 h-4 text-amber-600" />;
      case 'system':
        return <ShieldCheck className="w-4 h-4 text-emerald-600" />;
      default:
        return <Bell className="w-4 h-4 text-slate-500" />;
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          {t('notificationsTitle')}
        </h1>
        <button
          type="button"
          onClick={() => markAllNotificationsRead(smartNotifications)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
        >
          <CheckCheck className="w-4 h-4 text-violet-600 dark:text-cyan-400" />
          <span>{t('markAllRead')}</span>
        </button>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {(['all', 'follow', 'like', 'comment', 'message', 'verification', 'appeal'] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilter(cat)}
            className={`px-3.5 py-2 rounded-xl text-xs font-medium capitalize whitespace-nowrap min-h-[38px] ${
              filter === cat
                ? 'bg-violet-600 text-white'
                : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {t(cat === 'all' ? 'allNotifications' : cat === 'follow' ? 'filterFollow' : cat === 'like' ? 'filterLike' : cat === 'comment' ? 'filterComment' : cat === 'message' ? 'filterMessage' : cat === 'verification' ? 'filterVerification' : 'filterAppeal')}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-10 text-center">
          <p className="text-sm text-slate-500">{t('noNotifications')}</p>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] divide-y divide-slate-100 dark:divide-slate-800">
          {filtered.map((n) => {
            const liveActor = usersMap?.[n.actorId];
            const actorPhoto = liveActor ? liveActor.photoURL : n.actorPhoto;
            const actorName = liveActor?.displayName || n.actorName || 'User';
            return (
              <button
                key={n.id}
                type="button"
                onClick={async () => {
                  if (!n.read) await markNotificationRead(n.id);
                  onOpenProfile(n.actorId);
                }}
                className={`w-full p-4 flex items-center gap-3 text-start transition-colors ${
                  !n.read ? 'bg-violet-50/50 dark:bg-violet-950/20' : ''
                }`}
              >
                <UserAvatar src={actorPhoto} name={actorName} sizeClass="w-10 h-10" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-slate-900 dark:text-white">{n.message}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    <span dir="ltr">{formatRelativeTime(n.createdAt, language)}</span>
                  </p>
                </div>
                <div className="shrink-0">{iconForType(n.type)}</div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
