import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Edit3,
  EyeOff,
  Flag,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Send,
  Share2,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  addPostComment,
  checkPostLiked,
  deletePost,
  deletePostComment,
  recordPostShare,
  subscribePostComments,
  togglePostLike,
} from '../services/vybeData';
import { recordPositiveInteraction } from '../services/feedAlgorithm';
import type { Post, PostComment, UserPublic } from '../types/vybe';
import { formatRelativeTime, sanitizeExternalUrl } from '../utils/imageCompressor';
import {
  AmbientImageBackdrop,
  ImageLightboxModal,
  MediaImage,
  UserAvatar,
} from './MediaImage';

interface PostCardProps {
  post: Post;
  usersMap?: Record<string, UserPublic>;
  isFollowingAuthor: boolean;
  isSaved: boolean;
  defaultCommentsOpen?: boolean;
  onNeedUsers?: (uids: string[]) => void;
  onToggleFollowAuthor: (authorId: string) => void;
  onToggleSave: (postId: string) => void;
  onOpenProfile: (uid: string) => void;
  onSelectHashtag: (tag: string) => void;
  onEditPost: (post: Post) => void;
  onReportPost: (postId: string) => void;
  onNotInterested?: (post: Post) => void;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  usersMap,
  isFollowingAuthor,
  isSaved,
  defaultCommentsOpen = false,
  onNeedUsers,
  onToggleFollowAuthor,
  onToggleSave,
  onOpenProfile,
  onSelectHashtag,
  onEditPost,
  onReportPost,
  onNotInterested,
}) => {
  const { profile, hasPermission } = useAuth();
  const { t, language } = useLanguage();
  const [liked, setLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(post.likesCount || 0);
  const [sharesCount, setSharesCount] = useState(post.sharesCount || 0);
  const [commentsCount, setCommentsCount] = useState(post.commentsCount || 0);
  const [commentsOpen, setCommentsOpen] = useState(defaultCommentsOpen);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [hasLoadedComments, setHasLoadedComments] = useState(false);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState('');
  const [commentsRetryKey, setCommentsRetryKey] = useState(0);
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);
  const [commentActionError, setCommentActionError] = useState('');
  const [postActionError, setPostActionError] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const likingRef = useRef(false);
  const sharingRef = useRef(false);
  const tRef = useRef(t);
  tRef.current = t;
  const onNeedUsersRef = useRef(onNeedUsers);
  onNeedUsersRef.current = onNeedUsers;

  useEffect(() => {
    setComments([]);
    setHasLoadedComments(false);
    setCommentsError('');
    setCommentActionError('');
    setPostActionError('');
  }, [post.id]);

  useEffect(() => {
    setLikesCount(post.likesCount || 0);
  }, [post.likesCount]);

  useEffect(() => {
    setSharesCount(post.sharesCount || 0);
  }, [post.sharesCount]);

  useEffect(() => {
    setCommentsCount(
      hasLoadedComments
        ? comments.length < 100
          ? comments.length
          : Math.max(post.commentsCount || 0, comments.length)
        : Math.max(0, post.commentsCount || 0)
    );
  }, [post.commentsCount, hasLoadedComments, comments.length]);

  useEffect(() => {
    if (!profile) return;
    let mounted = true;
    checkPostLiked(post.id, profile.uid)
      .then((res) => {
        if (mounted) setLiked(res);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [post.id, profile?.uid]);

  useEffect(() => {
    if (!commentsOpen) return;
    setCommentsLoading(true);
    setCommentsError('');
    const unsubscribe = subscribePostComments(
      post.id,
      (list) => {
        setComments(list);
        setHasLoadedComments(true);
        setCommentsCount(
          list.length < 100 ? list.length : Math.max(post.commentsCount || 0, list.length)
        );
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
    return () => {
      unsubscribe();
    };
  }, [commentsOpen, post.id, commentsRetryKey]);

  const handleLike = async () => {
    if (!profile || likingRef.current) return;
    likingRef.current = true;
    const prev = liked;
    setLiked(!prev);
    setLikesCount((c) => Math.max(0, c + (prev ? -1 : 1)));
    if (!prev) {
      recordPositiveInteraction(post.authorId, post.hashtags || [], 2);
    }
    try {
      await togglePostLike(post, profile, prev);
    } catch (err) {
      setLiked(prev);
      setLikesCount(post.likesCount || 0);
      setPostActionError(err instanceof Error ? err.message : t('errorGeneric'));
    } finally {
      likingRef.current = false;
    }
  };

  const handleToggleComments = () => {
    setCommentActionError('');
    setCommentsOpen((prev) => !prev);
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !commentText.trim() || submittingComment) return;
    const textToSubmit = commentText.trim();
    setSubmittingComment(true);
    setCommentActionError('');
    try {
      await addPostComment(post, profile, textToSubmit);
      setCommentText('');
      setCommentsCount((c) => c + 1);
      recordPositiveInteraction(post.authorId, post.hashtags || [], 3);
    } catch (err) {
      setCommentActionError(err instanceof Error ? err.message : t('errorGeneric'));
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (comment: PostComment) => {
    if (!profile || deletingCommentId) return;
    const prevComments = comments;
    const prevCount = commentsCount;
    setDeletingCommentId(comment.id);
    setCommentActionError('');
    setComments((list) => list.filter((c) => c.id !== comment.id));
    setCommentsCount((c) => Math.max(0, c - 1));
    try {
      await deletePostComment(post.id, comment.id, prevCount);
    } catch (err) {
      setComments(prevComments);
      setCommentsCount(prevCount);
      setCommentActionError(err instanceof Error ? err.message : t('errorGeneric'));
    } finally {
      setDeletingCommentId(null);
    }
  };

  const handleShare = async () => {
    if (!profile || sharingRef.current) return;
    sharingRef.current = true;
    setPostActionError('');
    try {
      const recorded = await recordPostShare(post.id, profile.uid);
      if (recorded) {
        setSharesCount((c) => c + 1);
        recordPositiveInteraction(post.authorId, post.hashtags || [], 3);
      }
      const shareUrl = `${window.location.origin}/?post=${post.id}`;
      try {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedShare(true);
        setTimeout(() => setCopiedShare(false), 1800);
      } catch {
        // ignore clipboard restriction
      }
    } catch (err) {
      setSharesCount(post.sharesCount || 0);
      setPostActionError(err instanceof Error ? err.message : t('errorGeneric'));
    } finally {
      sharingRef.current = false;
    }
  };

  const isOwn = profile?.uid === post.authorId;
  const liveAuthor = usersMap?.[post.authorId];
  const authorName = liveAuthor?.displayName || post.authorName;
  const authorUsername = liveAuthor?.username || post.authorUsername;
  const authorPhoto = liveAuthor ? liveAuthor.photoURL : post.authorPhoto;
  const authorVerified = liveAuthor ? liveAuthor.isVerified : post.authorVerified;

  return (
    <>
      <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-4 sm:p-5 transition-colors">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <button
            type="button"
            onClick={() => onOpenProfile(post.authorId)}
            className="flex items-center gap-3 text-start min-w-0 group"
          >
            <UserAvatar src={authorPhoto} name={authorName} sizeClass="w-10 h-10" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-sm text-slate-900 dark:text-white group-hover:text-violet-600 dark:group-hover:text-cyan-400 truncate">
                  {authorName}
                </span>
                {authorVerified && (
                  <span
                    className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-blue-600 text-white shrink-0"
                    title={t('verifiedAccount')}
                  >
                    <Check className="w-2.5 h-2.5" />
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <span className="truncate" dir="ltr">@<span dir="ltr">{String(authorUsername || '').replace(/^@+/, '')}</span></span>
                <span aria-hidden="true">·</span>
                <span className="whitespace-nowrap" dir="ltr">{formatRelativeTime(post.createdAt, language)}</span>
                <span aria-hidden="true">·</span>
                <span className="whitespace-nowrap">{t(post.privacy === 'public' ? 'privacyPublic' : post.privacy === 'followers' ? 'privacyFollowers' : 'privacyPrivate')}</span>
              </div>
            </div>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isOwn && (
              <button
                type="button"
                onClick={() => onToggleFollowAuthor(post.authorId)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                  isFollowingAuthor
                    ? 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    : 'bg-violet-600 hover:bg-violet-700 text-white'
                }`}
              >
                {isFollowingAuthor ? t('unfollow') : t('follow')}
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-label="Post options"
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
              {menuOpen && (
                <div className="absolute end-0 mt-1 w-44 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-1 z-20">
                  {isOwn && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onEditPost(post);
                        }}
                        className="w-full px-3.5 py-2 text-start text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>{t('edit')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setMenuOpen(false);
                          if (!profile) return;
                          setPostActionError('');
                          try {
                            await deletePost(post.id, post.authorId, profile.uid);
                          } catch (err) {
                            setPostActionError(err instanceof Error ? err.message : t('errorGeneric'));
                          }
                        }}
                        className="w-full px-3.5 py-2 text-start text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t('delete')}</span>
                      </button>
                    </>
                  )}
                  {!isOwn && onNotInterested && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onNotInterested(post);
                      }}
                      className="w-full px-3.5 py-2 text-start text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2"
                    >
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>{t('notInterested')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onReportPost(post.id);
                    }}
                    className="w-full px-3.5 py-2 text-start text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>{t('report')}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Body text */}
        {post.content && (
          <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words">
            {post.content}
          </p>
        )}

        {/* Interactive Hashtags */}
        {post.hashtags && post.hashtags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-x-2.5 gap-y-1">
            {post.hashtags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => onSelectHashtag(tag)}
                className="text-xs font-medium text-violet-600 dark:text-cyan-400 hover:underline"
              >
                #{tag}
              </button>
            ))}
          </div>
        )}

        {/* Media (Preserves original aspect ratio cleanly without cropping) */}
        {post.mediaUrls && post.mediaUrls.length > 0 && (
          <div className="mt-3">
            {post.type === 'video' ? (
              <div className="rounded-xl overflow-hidden bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-center">
                <video
                  src={sanitizeExternalUrl(post.mediaUrls[0])}
                  controls
                  playsInline
                  preload="metadata"
                  className="w-full max-h-[540px] object-contain"
                />
              </div>
            ) : post.mediaUrls.length === 1 ? (
              <button
                type="button"
                onClick={() => setLightboxSrc(post.mediaUrls![0])}
                aria-label={t('viewFullImage')}
                className="w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 flex items-center justify-center cursor-zoom-in"
              >
                <MediaImage
                  src={post.mediaUrls[0]}
                  alt={post.authorName}
                  className="w-full h-auto max-h-[540px] object-contain"
                />
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {post.mediaUrls.slice(0, 4).map((url, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setLightboxSrc(url)}
                    aria-label={t('viewFullImage')}
                    className="relative h-48 sm:h-60 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 flex items-center justify-center cursor-zoom-in"
                  >
                    <AmbientImageBackdrop
                      src={url}
                      className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-45"
                    />
                    <MediaImage
                      src={url}
                      alt={`${post.authorName} ${idx + 1}`}
                      className="relative z-[1] w-full h-full object-contain"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Action Bar */}
        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={handleLike}
              aria-label={t('likePost')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors min-h-[40px] ${
                liked
                  ? 'text-rose-600 bg-rose-50 dark:bg-rose-950/40'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Heart className={`w-4 h-4 ${liked ? 'fill-current' : ''}`} />
              <span className="tabular-nums" dir="ltr">{likesCount}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleComments}
              aria-label={t('comments')}
              aria-expanded={commentsOpen}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors min-h-[40px] ${
                commentsOpen
                  ? 'text-violet-600 dark:text-cyan-400 bg-violet-50 dark:bg-violet-950/40'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <MessageCircle className="w-4 h-4" />
              <span className="tabular-nums" dir="ltr">{commentsCount}</span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              aria-label={t('sharePost')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[40px]"
            >
              <Share2 className="w-4 h-4" />
              <span className="tabular-nums" dir="ltr">{copiedShare ? 'Copied' : sharesCount}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!isSaved) {
                recordPositiveInteraction(post.authorId, post.hashtags || [], 3);
              }
              onToggleSave(post.id);
            }}
            aria-label={isSaved ? t('savedPost') : t('savePost')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors min-h-[40px] ${
              isSaved
                ? 'text-violet-600 dark:text-cyan-400 bg-violet-50 dark:bg-violet-950/40'
                : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
            <span className="hidden sm:inline">{isSaved ? t('savedPost') : t('savePost')}</span>
          </button>
        </div>

        {postActionError && (
          <p className="mt-2 text-xs text-rose-600">{postActionError}</p>
        )}

        {/* Comments Drawer */}
        {commentsOpen && (
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
            {commentsLoading ? (
              <p className="text-xs text-slate-500 py-1">{t('loading')}</p>
            ) : commentsError ? (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 p-3 flex items-center justify-between gap-2">
                <p className="text-xs text-rose-700 dark:text-rose-300">{commentsError}</p>
                <button
                  type="button"
                  onClick={() => setCommentsRetryKey((k) => k + 1)}
                  className="px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-medium shrink-0"
                >
                  {t('retry')}
                </button>
              </div>
            ) : comments.length === 0 ? (
              <p className="text-xs text-slate-500 py-1">{t('noCommentsYet')}</p>
            ) : (
              <div className="space-y-2.5 max-h-64 overflow-y-auto pe-1">
                {comments.map((c) => {
                  const canDelete = profile?.uid === c.authorId ||
                    hasPermission('manage_content') ||
                    hasPermission('moderate_reports');
                  const liveCommenter = usersMap?.[c.authorId];
                  const commenterName = liveCommenter?.displayName || c.authorName;
                  const commenterUsername = liveCommenter?.username || c.authorUsername;
                  const commenterPhoto = liveCommenter ? liveCommenter.photoURL : c.authorPhoto;
                  return (
                    <div key={c.id} className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => onOpenProfile(c.authorId)}
                        className="shrink-0"
                      >
                        <UserAvatar src={commenterPhoto} name={commenterName} sizeClass="w-7 h-7" />
                      </button>
                      <div className="flex-1 min-w-0 rounded-xl bg-slate-50 dark:bg-slate-900 px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenProfile(c.authorId)}
                            className="flex flex-wrap items-center gap-1.5 text-xs text-start min-w-0"
                          >
                            <span className="font-semibold text-slate-900 dark:text-white truncate">
                              {commenterName}
                            </span>
                            <span className="text-slate-400 truncate">@<span dir="ltr">{String(commenterUsername || '').replace(/^@+/, '')}</span></span>
                            <span className="text-slate-400" aria-hidden="true">·</span>
                            <span className="text-[11px] text-slate-400 whitespace-nowrap">
                              {formatRelativeTime(c.createdAt, language)}
                            </span>
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              disabled={deletingCommentId === c.id}
                              onClick={() => handleDeleteComment(c)}
                              title={t('deleteComment')}
                              aria-label={t('deleteComment')}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50 shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words">
                          {c.content}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {commentActionError && (
              <p className="text-xs text-rose-600">{commentActionError}</p>
            )}

            <form onSubmit={handleAddComment} className="flex items-center gap-2">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={t('writeComment')}
                maxLength={800}
                className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500 min-h-[40px]"
              />
              <button
                type="submit"
                disabled={submittingComment || !commentText.trim()}
                aria-label={t('send')}
                className="w-10 h-10 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white flex items-center justify-center shrink-0 transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </article>

      <ImageLightboxModal
        src={lightboxSrc}
        alt={post.authorName}
        onClose={() => setLightboxSrc(null)}
      />
    </>
  );
};
