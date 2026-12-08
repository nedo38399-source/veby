import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Heart,
  MessageCircle,
  Pause,
  Play,
  Send,
  Share2,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  addPostComment,
  deletePostComment,
  recordPostShare,
  subscribePostComments,
  togglePostLike,
} from '../services/vybeData';
import type { Post, PostComment, UserPublic } from '../types/vybe';
import { formatRelativeTime, sanitizeExternalUrl } from '../utils/imageCompressor';
import { UserAvatar } from './MediaImage';

interface ShortVideosViewProps {
  posts: Post[];
  usersMap?: Record<string, UserPublic>;
  isAdmin?: boolean;
  onNeedUsers?: (uids: string[]) => void;
  onOpenProfile: (uid: string) => void;
  onOpenCreateVideo: () => void;
}

export const ShortVideosView: React.FC<ShortVideosViewProps> = ({
  posts,
  usersMap,
  isAdmin = false,
  onNeedUsers,
  onOpenProfile,
  onOpenCreateVideo,
}) => {
  const { profile } = useAuth();
  const { t, language } = useLanguage();
  const videos = useMemo(
    () => posts.filter((p) => p.type === 'video' && p.mediaUrls && p.mediaUrls.length > 0),
    [posts]
  );

  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(true);
  const [likedIds, setLikedIds] = useState<string[]>([]);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState('');
  const [commentsRetryKey, setCommentsRetryKey] = useState(0);
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);
  const [commentActionError, setCommentActionError] = useState('');
  const [videoActionError, setVideoActionError] = useState('');
  const [videoFailed, setVideoFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const likingRef = useRef(false);
  const sharingRef = useRef(false);
  const tRef = useRef(t);
  tRef.current = t;
  const onNeedUsersRef = useRef(onNeedUsers);
  onNeedUsersRef.current = onNeedUsers;

  const current = videos.length > 0 ? videos[Math.min(index, videos.length - 1)] : null;

  useEffect(() => {
    setComments([]);
    setCommentActionError('');
    setVideoActionError('');
    setVideoFailed(false);
  }, [current?.id]);

  useEffect(() => {
    if (!commentsOpen || !current) return;
    setCommentsLoading(true);
    setCommentsError('');
    const unsub = subscribePostComments(
      current.id,
      (list) => {
        setComments(list);
        setCommentsLoading(false);
        setCommentsError('');
        if (onNeedUsersRef.current && list.length > 0) {
          onNeedUsersRef.current(list.map((c) => c.authorId));
        }
      },
      (err) => {
        setCommentsLoading(false);
        setCommentsError(err instanceof Error ? err.message : tRef.current('commentsLoadError'));
      }
    );
    return () => unsub();
  }, [commentsOpen, current?.id, commentsRetryKey]);

  if (!current) {
    return (
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-12 text-center space-y-4">
        <p className="text-sm text-slate-600 dark:text-slate-300">{t('noVideosYet')}</p>
        <button
          type="button"
          onClick={onOpenCreateVideo}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-semibold min-h-[44px]"
        >
          {t('createPost')}
        </button>
      </div>
    );
  }

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
      setPlaying(true);
    } else {
      el.pause();
      setPlaying(false);
    }
  };

  const handleLike = async () => {
    if (!profile || likingRef.current) return;
    likingRef.current = true;
    const isLiked = likedIds.includes(current.id);
    setVideoActionError('');
    setLikedIds((prev) =>
      isLiked ? prev.filter((id) => id !== current.id) : [...prev, current.id]
    );
    try {
      await togglePostLike(current, profile, isLiked);
    } catch (err) {
      setLikedIds((prev) =>
        isLiked ? [...prev, current.id] : prev.filter((id) => id !== current.id)
      );
      setVideoActionError(err instanceof Error ? err.message : t('errorGeneric'));
    } finally {
      likingRef.current = false;
    }
  };

  const handleShare = async () => {
    if (!profile || sharingRef.current) return;
    sharingRef.current = true;
    setVideoActionError('');
    try {
      await recordPostShare(current.id, profile.uid);
      try {
        await navigator.clipboard.writeText(`${window.location.origin}/?post=${current.id}`);
      } catch {
        // ignore clipboard restrictions
      }
    } catch (err) {
      setVideoActionError(err instanceof Error ? err.message : t('errorGeneric'));
    } finally {
      sharingRef.current = false;
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !commentText.trim() || submittingComment) return;
    setSubmittingComment(true);
    setCommentActionError('');
    try {
      await addPostComment(current, profile, commentText.trim());
      setCommentText('');
    } catch (err) {
      setCommentActionError(err instanceof Error ? err.message : t('errorGeneric'));
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (c: PostComment) => {
    if (!profile || deletingCommentId) return;
    const prev = comments;
    setDeletingCommentId(c.id);
    setCommentActionError('');
    setComments((list) => list.filter((item) => item.id !== c.id));
    try {
      await deletePostComment(current.id, c.id, current.commentsCount || prev.length);
    } catch (err) {
      setComments(prev);
      setCommentActionError(err instanceof Error ? err.message : t('errorGeneric'));
    } finally {
      setDeletingCommentId(null);
    }
  };

  const liveVideoAuthor = usersMap?.[current.authorId];
  const videoAuthorName = liveVideoAuthor?.displayName || current.authorName;
  const videoAuthorUsername = liveVideoAuthor?.username || current.authorUsername;
  const videoAuthorPhoto = liveVideoAuthor ? liveVideoAuthor.photoURL : current.authorPhoto;
  const effectiveCommentCount = commentsOpen
    ? comments.length < 100
      ? comments.length
      : Math.max(current.commentsCount || 0, comments.length)
    : current.commentsCount || 0;

  return (
    <div className="max-w-md mx-auto">
      <div className="relative rounded-3xl overflow-hidden bg-slate-950 border border-slate-800 aspect-[9/16] max-h-[78vh] w-full flex items-center justify-center">
        <video
          ref={videoRef}
          key={current.id}
          src={sanitizeExternalUrl(current.mediaUrls?.[0]) || undefined}
          poster={sanitizeExternalUrl((current as any).posterUrl || (current as any).thumbnailUrl || current.authorPhoto) || undefined}
          preload="metadata"
          onError={() => setVideoFailed(true)}
          onLoadedData={() => setVideoFailed(false)}
          autoPlay
          loop
          muted={muted}
          playsInline
          onClick={togglePlay}
          className="w-full h-full object-contain cursor-pointer"
        />
        {videoFailed && <div role="status" className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/90 p-6 text-center text-sm font-semibold text-white">{t('videoPlaybackError')}</div>}

        {/* Scrim */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/20" />

        {/* Top controls */}
        <div className="absolute top-4 inset-x-4 flex items-center justify-between">
          <span className="text-xs font-semibold text-white/90">
            {t('shortVideosTitle')} · {index + 1}/{videos.length}
          </span>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? t('unmute') : t('mute')}
            className="w-10 h-10 rounded-full bg-black/50 text-white flex items-center justify-center backdrop-blur-sm"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>

        {/* Center play toggle indicator */}
        <button
          type="button"
          onClick={togglePlay}
          aria-label={playing ? t('pause') : t('play')}
          className="absolute w-14 h-14 rounded-full bg-black/40 text-white flex items-center justify-center opacity-80 hover:opacity-100 transition-opacity"
        >
          {playing ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6" />}
        </button>

        {/* Bottom metadata + right action stack */}
        <div className="absolute bottom-4 inset-x-4 flex items-end justify-between gap-4">
          <div className="min-w-0 flex-1 text-white space-y-2">
            <button
              type="button"
              onClick={() => onOpenProfile(current.authorId)}
              className="flex items-center gap-2.5 text-start"
            >
              <UserAvatar
                src={videoAuthorPhoto}
                name={videoAuthorName}
                sizeClass="w-9 h-9"
              />
              <div>
                <p className="text-sm font-bold leading-tight">{videoAuthorName}</p>
                <p className="text-xs text-white/75" dir="ltr">@{videoAuthorUsername}</p>
              </div>
            </button>
            <p className="text-xs text-white/90 line-clamp-3">{current.content}</p>
          </div>

          <div className="flex flex-col items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleLike}
              className="w-11 h-11 rounded-full bg-black/50 text-white flex flex-col items-center justify-center backdrop-blur-sm"
            >
              <Heart
                className={`w-5 h-5 ${
                  likedIds.includes(current.id) ? 'fill-rose-500 text-rose-500' : ''
                }`}
              />
            </button>
            <span className="text-[11px] font-medium text-white tabular-nums">
              {current.likesCount}
            </span>

            <button
              type="button"
              onClick={() => setCommentsOpen(true)}
              aria-label={t('comments')}
              className="w-11 h-11 rounded-full bg-black/50 text-white flex items-center justify-center backdrop-blur-sm"
            >
              <MessageCircle className="w-5 h-5" />
            </button>
            <span className="text-[11px] font-medium text-white tabular-nums">
              {effectiveCommentCount}
            </span>

            <button
              type="button"
              onClick={handleShare}
              aria-label={t('shares')}
              className="w-11 h-11 rounded-full bg-black/50 text-white flex items-center justify-center backdrop-blur-sm"
            >
              <Share2 className="w-5 h-5" />
            </button>

            <div className="flex flex-col gap-1 pt-1">
              <button
                type="button"
                disabled={index === 0}
                onClick={() => setIndex((i) => Math.max(0, i - 1))}
                aria-label={t('previousVideo')}
                className="w-10 h-10 rounded-full bg-white/15 text-white disabled:opacity-30 flex items-center justify-center"
              >
                <ChevronUp className="w-5 h-5" />
              </button>
              <button
                type="button"
                disabled={index >= videos.length - 1}
                onClick={() => setIndex((i) => Math.min(videos.length - 1, i + 1))}
                aria-label={t('nextVideo')}
                className="w-10 h-10 rounded-full bg-white/15 text-white disabled:opacity-30 flex items-center justify-center"
              >
                <ChevronDown className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Comments Overlay Sheet */}
        {commentsOpen && (
          <div className="absolute inset-x-0 bottom-0 top-1/4 z-20 bg-white dark:bg-[#0D1426] rounded-t-3xl border-t border-slate-200 dark:border-slate-800 p-4 flex flex-col">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                {t('comments')} ({effectiveCommentCount})
              </h3>
              <button
                type="button"
                onClick={() => setCommentsOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-3 space-y-2.5">
              {commentsLoading ? (
                <p className="text-xs text-slate-500 text-center py-6">{t('loading')}</p>
              ) : commentsError ? (
                <div className="text-center py-6 space-y-2">
                  <p className="text-xs text-rose-600">{commentsError}</p>
                  <button
                    type="button"
                    onClick={() => setCommentsRetryKey((k) => k + 1)}
                    className="px-3 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-semibold"
                  >
                    {t('retry')}
                  </button>
                </div>
              ) : comments.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">{t('noCommentsYet')}</p>
              ) : (
                comments.map((c) => {
                  const canDelete = profile?.uid === c.authorId || isAdmin;
                  const liveCommenter = usersMap?.[c.authorId];
                  const commenterName = liveCommenter?.displayName || c.authorName;
                  const commenterUsername = liveCommenter?.username || c.authorUsername;
                  const commenterPhoto = liveCommenter ? liveCommenter.photoURL : c.authorPhoto;
                  return (
                    <div key={c.id} className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setCommentsOpen(false);
                          onOpenProfile(c.authorId);
                        }}
                      >
                        <UserAvatar src={commenterPhoto} name={commenterName} sizeClass="w-7 h-7" />
                      </button>
                      <div className="flex-1 min-w-0 rounded-xl bg-slate-50 dark:bg-slate-900 px-3 py-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-900 dark:text-white truncate">
                            {commenterName} ·{' '}
                            <span className="text-slate-400 font-normal">
                              @{commenterUsername} · {formatRelativeTime(c.createdAt, language)}
                            </span>
                          </span>
                          {canDelete && (
                            <button
                              type="button"
                              disabled={deletingCommentId === c.id}
                              onClick={() => handleDeleteComment(c)}
                              aria-label={t('deleteComment')}
                              className="text-slate-400 hover:text-rose-600 disabled:opacity-50 shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-200 break-words">
                          {c.content}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {commentActionError && (
              <p className="pb-1 text-xs text-rose-600">{commentActionError}</p>
            )}

            <form onSubmit={handleAddComment} className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={t('writeComment')}
                maxLength={800}
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={submittingComment || !commentText.trim()}
                className="w-9 h-9 rounded-xl bg-violet-600 text-white disabled:opacity-50 flex items-center justify-center shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </div>
      {videoActionError && (
        <p className="mt-2 text-center text-xs text-rose-600">{videoActionError}</p>
      )}
    </div>
  );
};
