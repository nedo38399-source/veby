import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  Check,
  CheckCheck,
  Flag,
  Image as ImageIcon,
  Loader2,
  Send,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  fetchUsersByIds,
  getConversationById,
  markConversationRead,
  sendDirectMessage,
  startOrOpenConversation,
  subscribeConversationMessages,
  subscribeConversations,
} from '../services/vybeData';
import type { Conversation, DirectMessage, UserPublic } from '../types/vybe';
import { compressImageFile, formatRelativeTime } from '../utils/imageCompressor';
import { ImageLightboxModal, MediaImage, UserAvatar } from './MediaImage';

interface MessagesViewProps {
  users: UserPublic[];
  usersMap?: Record<string, UserPublic>;
  initialConversationId?: string | null;
  initialConversationNonce?: number;
  blockedUserIds: string[];
  blockedMeIds?: string[];
  onOpenProfile?: (uid: string) => void;
  onBlockUser: (uid: string) => void;
  onReportUser: (uid: string) => void;
}

function extractReadableError(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) {
    try {
      const parsed = JSON.parse(err.message) as { error?: string };
      if (parsed.error) return parsed.error;
    } catch {
      return err.message;
    }
  }
  return fallback;
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  users,
  usersMap,
  initialConversationId,
  initialConversationNonce,
  blockedUserIds,
  blockedMeIds = [],
  onOpenProfile,
  onBlockUser,
  onReportUser,
}) => {
  const { profile } = useAuth();
  const { t, language, isRTL } = useLanguage();
  const BackIcon = isRTL ? ArrowRight : ArrowLeft;
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationsLoading, setConversationsLoading] = useState(true);
  const [conversationsError, setConversationsError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [activeId, setActiveId] = useState<string | null>(initialConversationId || null);
  const [directConv, setDirectConv] = useState<Conversation | null>(null);
  const [resolvingActive, setResolvingActive] = useState(false);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messagesError, setMessagesError] = useState('');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [openingPeerUid, setOpeningPeerUid] = useState<string | null>(null);
  const [msgError, setMsgError] = useState('');
  const [fetchedPeers, setFetchedPeers] = useState<Record<string, UserPublic>>({});
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  useEffect(() => {
    if (initialConversationId) {
      setActiveId(initialConversationId);
      setMsgError('');
    }
  }, [initialConversationId, initialConversationNonce]);

  useEffect(() => {
    if (!profile) return;
    setConversationsLoading(true);
    setConversationsError('');
    return subscribeConversations(
      profile.uid,
      (items) => {
        setConversations(items);
        setConversationsLoading(false);
        setConversationsError('');
        setActiveId((prev) => prev || (items.length > 0 ? items[0].id : null));
      },
      (err) => {
        setConversationsLoading(false);
        setConversationsError(extractReadableError(err, t('messagesLoadError')));
      }
    );
  }, [profile?.uid, retryKey]);

  const listActiveConv = conversations.find((c) => c.id === activeId) || null;
  const activeConv = listActiveConv || (directConv?.id === activeId ? directConv : null);

  // If activeId is set (e.g., opened straight from a profile) and not yet in the subscribed list,
  // fetch the conversation directly so the chat opens immediately without waiting.
  useEffect(() => {
    if (!activeId || listActiveConv) {
      setResolvingActive(false);
      return;
    }
    let active = true;
    setResolvingActive(true);
    getConversationById(activeId)
      .then((conv) => {
        if (!active) return;
        if (conv) {
          setDirectConv(conv);
          setConversations((prev) => (prev.some((c) => c.id === conv.id) ? prev : [conv, ...prev]));
        }
      })
      .catch((err) => {
        if (!active) return;
        setMsgError(extractReadableError(err, t('messageStartError')));
      })
      .finally(() => {
        if (active) setResolvingActive(false);
      });
    return () => {
      active = false;
    };
  }, [activeId, listActiveConv]);

  const activePeerUid = activeConv?.participantIds.find((id) => id !== profile?.uid) || '';
  const isActiveBlockedByMe = Boolean(activePeerUid && blockedUserIds.includes(activePeerUid));
  const isActiveBlockedByPeer = Boolean(activePeerUid && blockedMeIds.includes(activePeerUid));
  const isActiveBlockedEither = isActiveBlockedByMe || isActiveBlockedByPeer;

  useEffect(() => {
    if (!activeConv || !profile || isActiveBlockedEither) {
      setMessages([]);
      setMessagesLoading(false);
      setMessagesError('');
      return;
    }
    setMessagesLoading(true);
    setMessagesError('');
    return subscribeConversationMessages(
      activeConv.id,
      (msgs) => {
        setMessages(msgs);
        setMessagesLoading(false);
        setMessagesError('');
        markConversationRead(activeConv, profile.uid, msgs);
      },
      (err) => {
        setMessagesLoading(false);
        setMessagesError(extractReadableError(err, t('messagesLoadError')));
      }
    );
  }, [activeConv?.id, profile?.uid, isActiveBlockedEither]);

  useEffect(() => {
    if (!profile) return;
    const allConvs = activeConv && !conversations.some((c) => c.id === activeConv.id)
      ? [activeConv, ...conversations]
      : conversations;
    if (allConvs.length === 0) return;

    const missingIds = Array.from(
      new Set(
        allConvs
          .map((c) => c.participantIds.find((id) => id !== profile.uid) || '')
          .filter(
            (uid) =>
              uid &&
              !usersMap?.[uid] &&
              !users.some((u) => u.uid === uid) &&
              !fetchedPeers[uid]
          )
      )
    );
    if (missingIds.length === 0) return;
    let active = true;
    fetchUsersByIds(missingIds)
      .then((list) => {
        if (!active || list.length === 0) return;
        setFetchedPeers((prev) => {
          const next = { ...prev };
          list.forEach((u) => {
            next[u.uid] = u;
          });
          return next;
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [conversations, activeConv, profile?.uid, users, usersMap]);

  const getOtherInfo = (conv: Conversation) => {
    const otherUid = conv.participantIds.find((id) => id !== profile?.uid) || '';
    const sum = conv.participantSummary?.[otherUid];
    const fromUsers =
      usersMap?.[otherUid] || fetchedPeers[otherUid] || users.find((u) => u.uid === otherUid);
    return {
      uid: otherUid,
      displayName: fromUsers?.displayName || sum?.displayName || 'User',
      username: fromUsers?.username || sum?.username || 'vybe_user',
      photoURL: fromUsers ? fromUsers.photoURL : sum?.photoURL,
    };
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !activeConv || !text.trim() || sending) return;
    setSending(true);
    setMsgError('');
    try {
      await sendDirectMessage({
        conversation: activeConv,
        sender: profile,
        text,
      });
      setText('');
    } catch (err) {
      setMsgError(extractReadableError(err, t('errorGeneric')));
    } finally {
      setSending(false);
    }
  };

  const handleImageAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !profile || !activeConv) return;
    setSending(true);
    setMsgError('');
    try {
      const img = await compressImageFile(file, 960, 120000);
      await sendDirectMessage({
        conversation: activeConv,
        sender: profile,
        imageUrl: img,
      });
    } catch (err) {
      setMsgError(extractReadableError(err, t('errorGeneric')));
    } finally {
      setSending(false);
    }
  };

  const other = activeConv ? getOtherInfo(activeConv) : null;
  const isOtherBlockedByMe = other ? blockedUserIds.includes(other.uid) : false;
  const isBlockedByOther = other ? blockedMeIds.includes(other.uid) : false;
  const isConversationRestricted = isOtherBlockedByMe || isBlockedByOther;
  const showThreadMobile = Boolean(activeId && (activeConv || resolvingActive));

  return (
    <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] overflow-hidden grid md:grid-cols-12 min-h-[70vh]">
      {/* Left Conversation List */}
      <aside
        className={`md:col-span-5 lg:col-span-4 border-b md:border-b-0 md:border-e border-slate-200 dark:border-slate-800 flex-col ${
          showThreadMobile ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-slate-100 dark:border-slate-800">
          <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {t('messagesTitle')}
          </h1>
          {/* Quick start chat with active users */}
          {users.filter((u) => u.uid !== profile?.uid).length > 0 && (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {users
                .filter(
                  (u) =>
                    u.uid !== profile?.uid &&
                    !blockedUserIds.includes(u.uid) &&
                    !blockedMeIds.includes(u.uid)
                )
                .slice(0, 6)
                .map((u) => (
                  <button
                    key={u.uid}
                    type="button"
                    disabled={openingPeerUid === u.uid}
                    onClick={async () => {
                      if (!profile || openingPeerUid) return;
                      setOpeningPeerUid(u.uid);
                      setMsgError('');
                      try {
                        const id = await startOrOpenConversation(profile, u);
                        setActiveId(id);
                      } catch (err) {
                        setMsgError(extractReadableError(err, t('messageStartError')));
                      } finally {
                        setOpeningPeerUid(null);
                      }
                    }}
                    className="flex flex-col items-center gap-1 shrink-0 disabled:opacity-60"
                    title={u.displayName}
                  >
                    <UserAvatar src={u.photoURL} name={u.displayName} sizeClass="w-10 h-10" />
                    <span className="text-[10px] text-slate-600 dark:text-slate-300 max-w-[56px] truncate">
                      {openingPeerUid === u.uid ? '...' : u.displayName.split(' ')[0]}
                    </span>
                  </button>
                ))}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
          {conversationsLoading ? (
            <div className="p-6 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{t('loading')}</span>
            </div>
          ) : conversationsError ? (
            <div className="p-6 text-center space-y-2.5">
              <p className="text-xs text-rose-600">{conversationsError}</p>
              <button
                type="button"
                onClick={() => setRetryKey((k) => k + 1)}
                className="px-3.5 py-1.5 rounded-xl bg-violet-600 text-white text-xs font-semibold"
              >
                {t('retry')}
              </button>
            </div>
          ) : conversations.length === 0 ? (
            <p className="p-6 text-xs text-slate-500 text-center">{t('noConversations')}</p>
          ) : (
            conversations.map((conv) => {
              const info = getOtherInfo(conv);
              const unread = conv.unreadBy?.includes(profile?.uid || '');
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => {
                    setActiveId(conv.id);
                    setMsgError('');
                  }}
                  className={`w-full p-3.5 flex items-center gap-3 text-start transition-colors ${
                    conv.id === activeId
                      ? 'bg-violet-50/80 dark:bg-violet-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                  }`}
                >
                  <UserAvatar src={info.photoURL} name={info.displayName} sizeClass="w-11 h-11" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white min-w-0 break-words line-clamp-2">
                        {info.displayName}
                      </span>
                      <span className="text-[11px] text-slate-400 shrink-0" dir="ltr">
                        {formatRelativeTime(conv.lastMessageAt, language)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {conv.lastMessage || t('startConversationPrompt')}
                      </p>
                      {unread && (
                        <span className="px-1.5 py-0.5 rounded-full bg-violet-600 text-white text-[10px] font-bold">
                          1
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Active Chat Thread */}
      <section
        className={`md:col-span-7 lg:col-span-8 flex-col max-h-[75vh] ${
          showThreadMobile ? 'flex' : 'hidden md:flex'
        }`}
      >
        {resolvingActive && !activeConv ? (
          <div className="flex-1 flex items-center justify-center gap-2 p-8 text-center text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{t('openingChat')}</span>
          </div>
        ) : !activeConv || !other ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
            {msgError && <p className="text-xs text-rose-600">{msgError}</p>}
            <p className="text-sm text-slate-500">{t('selectConversation')}</p>
          </div>
        ) : (
          <>
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setActiveId(null)}
                  aria-label={t('allConversations')}
                  className="md:hidden p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                >
                  <BackIcon className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => other.uid && onOpenProfile?.(other.uid)}
                  className="flex items-center gap-3 min-w-0 text-start"
                >
                  <UserAvatar src={other.photoURL} name={other.displayName} sizeClass="w-10 h-10" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white min-w-0 break-words line-clamp-2">
                      {other.displayName}
                    </p>
                    <p className="text-xs text-slate-500 truncate" dir="ltr">@<span dir="ltr">{String(other.username || '').replace(/^@+/, '')}</span></p>
                  </div>
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onBlockUser(other.uid)}
                  title={isOtherBlockedByMe ? t('unblockUser') : t('blockUser')}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-rose-600"
                >
                  <Ban className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onReportUser(other.uid)}
                  title={t('report')}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-amber-600"
                >
                  <Flag className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messagesLoading ? (
                <div className="h-full flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t('loading')}</span>
                </div>
              ) : messagesError ? (
                <p className="text-xs text-rose-600 text-center py-6">{messagesError}</p>
              ) : messages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-center py-8">
                  <p className="text-xs text-slate-500">{t('startConversationPrompt')}</p>
                </div>
              ) : (
                messages.map((m) => {
                  const mine = m.senderId === profile?.uid;
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm ${
                          mine
                            ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                        }`}
                      >
                        {m.imageUrl && (
                          <button
                            type="button"
                            onClick={() => setLightboxImage(m.imageUrl!)}
                            aria-label={t('viewFullImage')}
                            className="mb-2 rounded-xl overflow-hidden max-w-[240px] max-h-[240px] bg-black/10 block cursor-zoom-in"
                          >
                            <MediaImage
                              src={m.imageUrl}
                              alt="Attachment"
                              className="w-auto h-auto max-w-full max-h-[240px] object-contain"
                            />
                          </button>
                        )}
                        {m.text && <p className="break-words">{m.text}</p>}
                      </div>
                      <div className="mt-1 flex items-center gap-1 text-[10px] text-slate-400">
                        <span>{formatRelativeTime(m.createdAt, language)}</span>
                        {mine &&
                          (m.read ? (
                            <CheckCheck className="w-3 h-3 text-cyan-500" />
                          ) : (
                            <Check className="w-3 h-3" />
                          ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {msgError && (
              <p className="px-4 py-1.5 text-xs text-rose-600 border-t border-slate-100 dark:border-slate-800">
                {msgError}
              </p>
            )}
            {isConversationRestricted ? (
              <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-center gap-3 text-xs text-rose-600">
                <span>
                  {isOtherBlockedByMe ? t('blockedCannotMessage') : t('blockedByOtherNotice')}
                </span>
                {isOtherBlockedByMe && other && (
                  <button
                    type="button"
                    onClick={() => onBlockUser(other.uid)}
                    className="px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    {t('unblockUser')}
                  </button>
                )}
              </div>
            ) : (
              <form
                onSubmit={handleSend}
                className="p-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2"
              >
                <label className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0">
                  <ImageIcon className="w-4 h-4" />
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageAttach}
                    className="hidden"
                  />
                </label>
                <input
                  type="text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={t('typeMessage')}
                  maxLength={2000}
                  className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500 min-h-[44px]"
                />
                <button
                  type="submit"
                  disabled={sending || !text.trim()}
                  className="w-11 h-11 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white flex items-center justify-center shrink-0"
                >
                  {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </button>
              </form>
            )}
          </>
        )}
      </section>
      <ImageLightboxModal
        src={lightboxImage}
        alt="Attachment"
        onClose={() => setLightboxImage(null)}
      />
    </div>
  );
};
