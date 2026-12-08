import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Plus, Shield, Users, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  createCommunity,
  fetchCommunityMembers,
  setCommunityMemberRole,
  toggleCommunityMembership,
} from '../services/vybeData';
import type { Community, CommunityMember, Post, UserPublic } from '../types/vybe';
import { compressImageFile } from '../utils/imageCompressor';
import { AmbientImageBackdrop, MediaImage, UserAvatar } from './MediaImage';
import { PostCard } from './PostCard';

interface CommunitiesViewProps {
  communities: Community[];
  onSelectCommunity: (c: Community) => void;
}

export const CommunitiesView: React.FC<CommunitiesViewProps> = ({
  communities,
  onSelectCommunity,
}) => {
  const { profile } = useAuth();
  const { t } = useLanguage();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Design & Art');
  const [isPrivate, setIsPrivate] = useState(false);
  const [coverUrl, setCoverUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  const filtered = communities.filter(
    (c) =>
      c.name.toLowerCase().includes(search.trim().toLowerCase()) ||
      c.category.toLowerCase().includes(search.trim().toLowerCase())
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !name.trim()) return;
    setBusy(true);
    setFormError('');
    try {
      await createCommunity({
        creator: profile,
        name,
        description,
        category,
        isPrivate,
        coverUrl: coverUrl || undefined,
      });
      setModalOpen(false);
      setName('');
      setDescription('');
      setCoverUrl('');
    } catch (err) {
      setFormError(t('communityActionFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          {t('communitiesTitle')}
        </h1>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-semibold min-h-[44px]"
        >
          <Plus className="w-4 h-4" />
          <span>{t('createCommunity')}</span>
        </button>
      </div>

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={t('searchPlaceholder')}
        className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] text-sm text-slate-900 dark:text-white min-h-[44px]"
      />

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-10 text-center">
          <p className="text-sm text-slate-500">{t('noCommunitiesYet')}</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {filtered.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelectCommunity(c)}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] overflow-hidden text-start hover:border-violet-400 transition-colors"
            >
              <div className="relative aspect-[16/9] bg-slate-100 dark:bg-slate-900 overflow-hidden">
                <AmbientImageBackdrop
                  src={c.coverUrl}
                  className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-45"
                />
                <MediaImage
                  src={c.coverUrl}
                  alt={c.name}
                  fallbackText={c.name}
                  className="relative z-[1] w-full h-full object-contain"
                />
              </div>
              <div className="p-4">
                <p className="text-xs font-medium text-violet-600 dark:text-cyan-400">
                  {({ 'Design & Art': t('communityCategoryDesignArt'), Technology: t('communityCategoryTechnology'), Music: t('communityCategoryMusic'), Photography: t('communityCategoryPhotography'), Entrepreneurship: t('communityCategoryEntrepreneurship') } as Record<string, string>)[c.category] || c.category}
                </p>
                <h3 className="mt-0.5 font-display text-base font-bold text-slate-900 dark:text-white truncate">
                  {c.name}
                </h3>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                  {c.description}
                </p>
                <p className="mt-3 text-xs text-slate-500 flex items-center gap-1.5 tabular-nums">
                  <Users className="w-3.5 h-3.5" />
                  <span>
                    <span dir="ltr">{c.membersCount}</span> {c.membersCount === 1 ? t('memberSingular') : t('members')}
                  </span>
                </p>
              </div>
            </button>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {t('createCommunity')}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('communityName')}
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={60}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('category')}
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                >
                  <option value="Design & Art">{t('communityCategoryDesignArt')}</option>
                  <option value="Technology">{t('communityCategoryTechnology')}</option>
                  <option value="Music">{t('communityCategoryMusic')}</option>
                  <option value="Photography">{t('communityCategoryPhotography')}</option>
                  <option value="Entrepreneurship">{t('communityCategoryEntrepreneurship')}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('communityDesc')}
                </label>
                <textarea
                  rows={3}
                  required
                  maxLength={500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Cover Image
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    setFormError('');
                    try {
                      const img = await compressImageFile(f, 1080, 120000);
                      setCoverUrl(img);
                    } catch (err) {
                      setFormError(err instanceof Error ? err.message : t('errorGeneric'));
                    }
                  }}
                  className="text-xs text-slate-600 dark:text-slate-300"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                />
                <span>{t('privateCommunity')}</span>
              </label>
              {formError && <p className="text-xs text-rose-600">{formError}</p>}
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-sm font-semibold min-h-[44px]"
              >
                {busy ? t('loading') : t('createCommunity')}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

interface CommunityDetailsProps {
  community: Community;
  posts: Post[];
  usersMap?: Record<string, UserPublic>;
  followingIds: string[];
  savedPostIds: string[];
  isAdmin?: boolean;
  onNeedUsers?: (uids: string[]) => void;
  onBack: () => void;
  onOpenCreateCommunityPost: (communityId: string) => void;
  onToggleFollow: (uid: string) => void;
  onToggleSave: (postId: string) => void;
  onOpenProfile: (uid: string) => void;
  onEditPost: (post: Post) => void;
  onReportPost: (postId: string) => void;
  onSelectHashtag: (tag: string) => void;
}

export const CommunityDetailsView: React.FC<CommunityDetailsProps> = ({
  community,
  posts,
  usersMap,
  followingIds,
  savedPostIds,
  isAdmin = false,
  onNeedUsers,
  onBack,
  onOpenCreateCommunityPost,
  onToggleFollow,
  onToggleSave,
  onOpenProfile,
  onEditPost,
  onReportPost,
  onSelectHashtag,
}) => {
  const { profile } = useAuth();
  const { t, isRTL } = useLanguage();
  const [members, setMembers] = useState<CommunityMember[]>([]);
  const [tab, setTab] = useState<'posts' | 'members'>('posts');
  const [loadFailed, setLoadFailed] = useState(false);
  const [busyJoin, setBusyJoin] = useState(false);
  const [busyRoleUid, setBusyRoleUid] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  const BackIcon = isRTL ? ArrowRight : ArrowLeft;

  const loadMembers = async () => {
    try {
      const list = await fetchCommunityMembers(community.id);
      setMembers(list);
      setLoadFailed(false);
    } catch (err) {
      console.warn('Community members unavailable:', err);
      setMembers([]);
      setLoadFailed(true);
    }
  };

  useEffect(() => {
    setTab('posts');
    setMembers([]);
    setLoadFailed(false);
    setActionError('');
    loadMembers();
  }, [community.id]);

  const isMember = members.some((m) => m.userId === profile?.uid);
  const isOwner = community.creatorId === profile?.uid;
  const communityPosts = posts.filter((p) => p.communityId === community.id);

  const handleJoinLeave = async () => {
    if (!profile || busyJoin) return;
    setBusyJoin(true);
    setActionError('');
    try {
      const nowMember = await toggleCommunityMembership(community, profile, isMember);
      await loadMembers();
    } catch (err) {
      setActionError(t('communityActionFailed'));
    } finally {
      setBusyJoin(false);
    }
  };

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-violet-600"
      >
        <BackIcon className="w-4 h-4" />
        <span>{t('back')}</span>
      </button>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] overflow-hidden">
        <div className="relative aspect-[16/7] bg-slate-100 dark:bg-slate-900 overflow-hidden">
          <AmbientImageBackdrop
            src={community.coverUrl}
            className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-50"
          />
          <MediaImage
            src={community.coverUrl}
            alt={community.name}
            fallbackText={community.name}
            className="relative z-[1] w-full h-full object-contain"
          />
        </div>
        <div className="p-5 flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-xl">
            <p className="text-xs font-semibold text-violet-600 dark:text-cyan-400">
              {({ 'Design & Art': t('communityCategoryDesignArt'), Technology: t('communityCategoryTechnology'), Music: t('communityCategoryMusic'), Photography: t('communityCategoryPhotography'), Entrepreneurship: t('communityCategoryEntrepreneurship') } as Record<string, string>)[community.category] || community.category}
            </p>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              {community.name}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">{community.description}</p>
            <p className="text-xs text-slate-500 tabular-nums pt-1">
              {members.length === 0 ? t('noCommunityMembers') : <><span dir="ltr">{members.length}</span> {members.length === 1 ? t('memberSingular') : t('members')}</>}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {!isOwner && (
              <button
                type="button"
                disabled={busyJoin}
                onClick={handleJoinLeave}
                className={`px-4 py-2.5 rounded-xl text-xs font-semibold disabled:opacity-60 min-h-[44px] ${
                  isMember
                    ? 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    : 'bg-violet-600 text-white hover:bg-violet-700'
                }`}
              >
                {busyJoin ? t('loading') : isMember ? t('leave') : t('join')}
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenCreateCommunityPost(community.id)}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-semibold min-h-[44px]"
            >
              {t('createPost')}
            </button>
          </div>
        </div>
        {actionError && (
          <p className="px-5 pb-4 text-xs text-rose-600">{actionError}</p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setTab('posts')}
          className={`py-2 rounded-lg text-xs font-semibold ${
            tab === 'posts'
              ? 'bg-white dark:bg-slate-800 text-violet-600 dark:text-cyan-400'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          {t('communityPosts')} ({communityPosts.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('members')}
          className={`py-2 rounded-lg text-xs font-semibold ${
            tab === 'members'
              ? 'bg-white dark:bg-slate-800 text-violet-600 dark:text-cyan-400'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          {members.length === 0 ? t('noCommunityMembers') : <>{members.length === 1 ? t('memberSingular') : t('members')} (<span dir="ltr">{members.length}</span>)</>}
        </button>
      </div>

      {tab === 'posts' ? (
        communityPosts.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-10 text-center">
            <p className="text-sm text-slate-500">{t('noPostsYet')}</p>
          </div>
        ) : (
          <div className="space-y-4">
            {communityPosts.map((p) => (
              <PostCard
                key={p.id}
                post={p}
                usersMap={usersMap}
                isFollowingAuthor={followingIds.includes(p.authorId)}
                isSaved={savedPostIds.includes(p.id)}
                isAdmin={isAdmin}
                onNeedUsers={onNeedUsers}
                onToggleFollowAuthor={onToggleFollow}
                onToggleSave={onToggleSave}
                onOpenProfile={onOpenProfile}
                onSelectHashtag={onSelectHashtag}
                onEditPost={onEditPost}
                onReportPost={onReportPost}
              />
            ))}
          </div>
        )
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] divide-y divide-slate-100 dark:divide-slate-800">
          {loadFailed ? <p className="p-6 text-center text-sm text-rose-600">{t('communityLoadFailed')}</p> : members.length === 0 ? <p className="p-6 text-center text-sm text-slate-500">{t('noCommunityMembers')}</p> : members.map((m) => {
            const liveMember = usersMap?.[m.userId];
            const memberName = liveMember?.displayName || m.displayName || m.userId;
            const memberPhoto = liveMember ? liveMember.photoURL : m.photoURL;
            return (
            <div key={m.userId} className="p-4 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onOpenProfile(m.userId)}
                className="flex items-center gap-3 text-start"
              >
                <UserAvatar src={memberPhoto} name={memberName || 'Member'} />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {memberName}
                  </p>
                  <p className="text-xs text-slate-500 capitalize">{m.role}</p>
                </div>
              </button>

              {isOwner && m.userId !== profile?.uid && (
                <button
                  type="button"
                  disabled={busyRoleUid === m.userId}
                  onClick={async () => {
                    if (busyRoleUid) return;
                    setBusyRoleUid(m.userId);
                    setActionError('');
                    try {
                      const nextRole = m.role === 'moderator' ? 'member' : 'moderator';
                      await setCommunityMemberRole(community.id, m.userId, nextRole);
                      await loadMembers();
                    } catch (err) {
                      setActionError(t('communityActionFailed'));
                    } finally {
                      setBusyRoleUid(null);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-60"
                >
                  <Shield className="w-3.5 h-3.5 text-violet-600 dark:text-cyan-400" />
                  <span>
                    {m.role === 'moderator' ? t('removeModerator') : t('makeModerator')}
                  </span>
                </button>
              )}
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
