import React, { useState } from 'react';
import { Film, Image as ImageIcon, Images, Type, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { createPost, updatePost } from '../services/vybeData';
import type { Community, Post, PostPrivacy, PostType } from '../types/vybe';
import { compressImageFile } from '../utils/imageCompressor';
import { MediaImage } from './MediaImage';

interface CreatePostModalProps {
  editingPost?: Post | null;
  communities: Community[];
  defaultCommunityId?: string;
  onClose: () => void;
  onPublished: () => void;
}

export const CreatePostModal: React.FC<CreatePostModalProps> = ({
  editingPost,
  communities,
  defaultCommunityId,
  onClose,
  onPublished,
}) => {
  const { profile, firebaseUser } = useAuth();
  const { t, language } = useLanguage();

  const [type, setType] = useState<PostType>(editingPost?.type || 'text');
  const [content, setContent] = useState(editingPost?.content || '');
  const [privacy, setPrivacy] = useState<PostPrivacy>(editingPost?.privacy || 'public');
  const [communityId, setCommunityId] = useState(
    editingPost?.communityId || defaultCommunityId || ''
  );
  const [mediaUrls, setMediaUrls] = useState<string[]>(editingPost?.mediaUrls || []);
  const [videoUrl, setVideoUrl] = useState(
    editingPost?.type === 'video' ? editingPost.mediaUrls?.[0] || '' : ''
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, type === 'multi_image' ? 4 : 1);
    e.target.value = '';
    if (files.length === 0) return;
    setError('');
    try {
      const compressed = await Promise.all(
        files.map((f) => compressImageFile(f, 1080, 110000))
      );
      if (type === 'image') {
        setMediaUrls([compressed[0]]);
      } else {
        setMediaUrls((prev) => [...prev, ...compressed].slice(0, 4));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errorGeneric'));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (!firebaseUser?.emailVerified) {
      setError(language === 'ar' ? 'أكّد بريدك الإلكتروني أولاً لتتمكن من النشر.' : 'Please verify your email first to post.');
      return;
    }
    if (!content.trim() && mediaUrls.length === 0 && !videoUrl.trim()) {
      setError('Add text or media before publishing.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const finalMedia =
        type === 'video'
          ? videoUrl.trim()
            ? [videoUrl.trim()]
            : []
          : mediaUrls;

      if (editingPost) {
        await updatePost(editingPost.id, {
          content,
          privacy,
          mediaUrls: finalMedia,
        });
      } else {
        await createPost({
          author: profile,
          type,
          content,
          mediaUrls: finalMedia,
          privacy,
          communityId: communityId || undefined,
        });
      }
      onPublished();
      onClose();
    } catch (err) {
      console.error('VYBE post publish failed:', err);
      const message = err instanceof Error ? err.message : String(err);
      const permissionFailure = /permission|insufficient permissions|Missing or insufficient/i.test(message);
      setError(permissionFailure
        ? (language === 'ar' ? 'أكّد بريدك الإلكتروني أولاً لتتمكن من النشر.' : 'Please verify your email first to post.')
        : t('errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-6 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {editingPost ? t('editPost') : t('createPost')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!editingPost && (
          <div className="mt-4 grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
            {(
              [
                ['text', Type, t('postTypeText')],
                ['image', ImageIcon, t('postTypeImage')],
                ['multi_image', Images, t('postTypeMulti')],
                ['video', Film, t('postTypeVideo')],
              ] as const
            ).map(([val, Icon, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  setType(val);
                  if (val === 'text') setMediaUrls([]);
                }}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  type === val
                    ? 'bg-white dark:bg-slate-800 text-violet-600 dark:text-cyan-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <textarea
            rows={4}
            maxLength={2000}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={t('whatsOnYourMind')}
            className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
          />

          {(type === 'image' || type === 'multi_image') && (
            <div className="space-y-3">
              <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-violet-400 dark:border-cyan-500/60 text-xs font-medium text-violet-700 dark:text-cyan-300 cursor-pointer hover:bg-violet-50 dark:hover:bg-violet-950/30">
                <ImageIcon className="w-4 h-4" />
                <span>{t('addImages')}</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple={type === 'multi_image'}
                  onChange={handleImagePick}
                  className="hidden"
                />
              </label>

              {mediaUrls.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {mediaUrls.map((url, idx) => (
                    <div
                      key={idx}
                      className="relative aspect-square rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 flex items-center justify-center"
                    >
                      <MediaImage
                        src={url}
                        alt={`Upload ${idx + 1}`}
                        className="w-full h-full object-contain"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setMediaUrls((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="absolute top-1.5 end-1.5 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {type === 'video' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('videoUrlLabel')}
              </label>
              <input
                type="url"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Privacy
              </label>
              <select
                value={privacy}
                onChange={(e) => setPrivacy(e.target.value as PostPrivacy)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white min-h-[40px]"
              >
                <option value="public">{t('privacyPublic')}</option>
                <option value="followers">{t('privacyFollowers')}</option>
                <option value="private">{t('privacyPrivate')}</option>
              </select>
            </div>

            {!editingPost && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('communityOptional')}
                </label>
                <select
                  value={communityId}
                  onChange={(e) => setCommunityId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white min-h-[40px]"
                >
                  <option value="">None</option>
                  {communities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {!firebaseUser?.emailVerified && <p className="text-xs text-amber-600 dark:text-amber-400">{t('verifyPostHint')}</p>}
          {error && (
            <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{error}</p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[44px]"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={busy || (!firebaseUser?.emailVerified)}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-semibold hover:from-violet-700 hover:to-blue-700 disabled:opacity-50 min-h-[44px]"
            >
              {busy ? t('loading') : editingPost ? t('save') : t('publish')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
