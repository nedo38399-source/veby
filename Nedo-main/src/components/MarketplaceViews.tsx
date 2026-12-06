import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Flag,
  Loader2,
  MapPin,
  MessageSquare,
  Plus,
  ShoppingBag,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  createMarketplaceProduct,
  updateMarketplaceProductStatus,
} from '../services/vybeData';
import type { MarketplaceProduct, UserPublic } from '../types/vybe';
import { compressImageFile } from '../utils/imageCompressor';
import {
  AmbientImageBackdrop,
  ImageLightboxModal,
  MediaImage,
  UserAvatar,
} from './MediaImage';

interface MarketplaceViewProps {
  products: MarketplaceProduct[];
  blockedUserIds?: string[];
  onSelectProduct: (p: MarketplaceProduct) => void;
}

export const MarketplaceView: React.FC<MarketplaceViewProps> = ({
  products,
  blockedUserIds = [],
  onSelectProduct,
}) => {
  const { profile } = useAuth();
  const { t } = useLanguage();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [prodCategory, setProdCategory] = useState('Audio Gear');
  const [condition, setCondition] = useState<'new' | 'like_new' | 'used'>('like_new');
  const [location, setLocation] = useState(profile?.country || t('countryGlobal'));
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  const categories = ['All', 'Audio Gear', 'Photography', 'Design Tools', 'Digital Assets', 'Other'];
  const categoryLabel: Record<string, string> = { 'All': t('categoryAll'), 'Audio Gear': t('categoryAudioGear'), 'Photography': t('categoryPhotography'), 'Design Tools': t('categoryDesignTools'), 'Digital Assets': t('categoryDigitalAssets'), 'Other': t('categoryOther') };

  const filtered = products.filter((p) => {
    if (p.status === 'removed' || blockedUserIds.includes(p.sellerId)) return false;
    const matchCat = category === 'All' || p.category === category;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q || p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setBusy(true);
    setFormError('');
    try {
      await createMarketplaceProduct({
        seller: profile,
        title,
        description,
        price: Number(price) || 0,
        category: prodCategory,
        condition,
        location,
        imageUrls,
      });
      setModalOpen(false);
      setTitle('');
      setDescription('');
      setPrice('');
      setImageUrls([]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          {t('marketplaceTitle')}
        </h1>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-semibold min-h-[44px]"
        >
          <Plus className="w-4 h-4" />
          <span>{t('publishProduct')}</span>
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300">
        {t('paymentDisabledNotice')}
      </div>

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={t('searchPlaceholder')}
        className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] text-sm text-slate-900 dark:text-white min-h-[44px]"
      />

      <div className="flex gap-1.5 overflow-x-auto overflow-y-hidden px-2 -mx-2 pb-2 scroll-px-2 snap-x">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap min-h-[38px] shrink-0 snap-start ${
              category === cat
                ? 'bg-violet-600 text-white'
                : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {categoryLabel[cat] || cat}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-10 text-center">
          <ShoppingBag className="w-8 h-8 mx-auto text-slate-400 mb-2" />
          <p className="text-sm text-slate-500">{t('noProductsYet')}</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectProduct(item)}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] overflow-hidden text-start hover:border-violet-400 transition-colors flex flex-col"
            >
              <div className="relative aspect-[4/3] bg-slate-100 dark:bg-slate-900 overflow-hidden">
                <AmbientImageBackdrop
                  src={item.imageUrls?.[0]}
                  className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-45"
                />
                <MediaImage
                  src={item.imageUrls?.[0]}
                  alt={item.title}
                  fallbackText={item.title}
                  className="relative z-[1] w-full h-full object-contain"
                />
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-500">{item.category}</span>
                    <span className="font-mono text-sm font-bold text-violet-600 dark:text-cyan-400 tabular-nums" dir="ltr">
                      ${item.price}
                    </span>
                  </div>
                  <h3 className="mt-1 font-display text-sm font-bold text-slate-900 dark:text-white line-clamp-1">
                    {item.title}
                  </h3>
                </div>
                <p className="mt-2 text-xs text-slate-500 truncate">
                  {item.location || t('countryGlobal')} · {item.sellerName}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {t('publishProduct')}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handlePublish} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('productTitle')}
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('price')}
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step="0.01"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('condition')}
                  </label>
                  <select
                    value={condition}
                    onChange={(e) => setCondition(e.target.value as 'new' | 'like_new' | 'used')}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="new">{t('conditionNew')}</option>
                    <option value="like_new">{t('conditionLikeNew')}</option>
                    <option value="used">{t('conditionUsed')}</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('category')}
                  </label>
                  <select
                    value={prodCategory}
                    onChange={(e) => setProdCategory(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  >
                    {categories.filter((c) => c !== 'All').map((c) => (
                      <option key={c} value={c}>
                        {categoryLabel[c] || c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('location')}
                  </label>
                  <input
                    type="text"
                    value={location === 'Global' || location === 'عالمي' ? t('countryGlobal') : location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('productDesc')}
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={5}
                  maxLength={1500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('addImages')}
                </label>
                <input
                  id="marketplace-images"
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={async (e) => {
                    const files = Array.from(e.target.files || []).slice(0, 3);
                    e.target.value = '';
                    if (files.length === 0) return;
                    setFormError('');
                    try {
                      const imgs = await Promise.all(
                        files.map((f) => compressImageFile(f, 960, 100000))
                      );
                      setImageUrls(imgs);
                    } catch (err) {
                      setFormError(err instanceof Error ? err.message : t('errorGeneric'));
                    }
                  }}
                  className="sr-only"
                  aria-label={t('addImages')}
                />
                <label htmlFor="marketplace-images" className="inline-flex cursor-pointer items-center rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs text-slate-700 dark:text-slate-300">{imageUrls.length ? `${imageUrls.length} ${t('filesSelected')}` : t('chooseFiles')}</label>
              </div>
              {formError && <p className="text-xs text-rose-600">{formError}</p>}
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-sm font-semibold min-h-[44px]"
              >
                {busy ? t('loading') : t('publish')}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export const ProductDetailsView: React.FC<{
  product: MarketplaceProduct;
  usersMap?: Record<string, UserPublic>;
  isSellerBlocked?: boolean;
  onBack: () => void;
  onContactSeller: (sellerId: string) => Promise<void> | void;
  onOpenProfile: (uid: string) => void;
  onReportProduct: (productId: string) => void;
}> = ({
  product,
  usersMap,
  isSellerBlocked = false,
  onBack,
  onContactSeller,
  onOpenProfile,
  onReportProduct,
}) => {
  const { profile } = useAuth();
  const { t, isRTL } = useLanguage();
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [contactBusy, setContactBusy] = useState(false);
  const [markBusy, setMarkBusy] = useState(false);
  const [contactError, setContactError] = useState('');
  const BackIcon = isRTL ? ArrowRight : ArrowLeft;
  const isSeller = profile?.uid === product.sellerId;
  const liveSeller = usersMap?.[product.sellerId];
  const sellerName = liveSeller?.displayName || product.sellerName;
  const sellerUsername = liveSeller?.username || product.sellerUsername || 'seller';
  const sellerPhoto = liveSeller ? liveSeller.photoURL : product.sellerPhoto;

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300"
      >
        <BackIcon className="w-4 h-4" />
        <span>{t('back')}</span>
      </button>

      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] overflow-hidden grid lg:grid-cols-2">
        <div className="relative aspect-[4/3] lg:aspect-auto min-h-[260px] bg-slate-100 dark:bg-slate-900 overflow-hidden">
          <AmbientImageBackdrop
            src={product.imageUrls?.[0]}
            className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-45"
          />
          <button
            type="button"
            disabled={!product.imageUrls?.[0]}
            onClick={() => product.imageUrls?.[0] && setLightboxOpen(true)}
            aria-label={product.imageUrls?.[0] ? t('viewFullImage') : product.title}
            className={`relative z-[1] w-full h-full flex items-center justify-center ${
              product.imageUrls?.[0] ? 'cursor-zoom-in' : 'cursor-default'
            }`}
          >
            <MediaImage
              src={product.imageUrls?.[0]}
              alt={product.title}
              fallbackText={product.title}
              className="w-full h-full object-contain max-h-[420px]"
            />
          </button>
        </div>
        <div className="p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-violet-600 dark:text-cyan-400">
                {product.category}
              </span>
              <span className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums" dir="ltr">
                ${product.price}
              </span>
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              {product.title}
            </h1>
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span className="capitalize">{product.condition.replace('_', ' ')}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" />
                {product.location || t('countryGlobal')}
              </span>
            </div>
            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {product.description}
            </p>
          </div>

          <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => onOpenProfile(product.sellerId)}
              className="flex items-center gap-3 text-start"
            >
              <UserAvatar src={sellerPhoto} name={sellerName} />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {sellerName}
                </p>
                <p className="text-xs text-slate-500">@{sellerUsername}</p>
              </div>
            </button>

            <div className="flex flex-wrap gap-2">
              {!isSeller ? (
                isSellerBlocked ? (
                  <p className="flex-1 text-xs text-rose-600 py-2.5">{t('blockedSellerNotice')}</p>
                ) : (
                  <button
                    type="button"
                    disabled={contactBusy}
                    onClick={async () => {
                      if (contactBusy) return;
                      setContactBusy(true);
                      setContactError('');
                      try {
                        await onContactSeller(product.sellerId);
                      } catch (err) {
                        setContactError(err instanceof Error ? err.message : t('messageStartError'));
                      } finally {
                        setContactBusy(false);
                      }
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-sm font-semibold disabled:opacity-60 min-h-[44px]"
                  >
                    {contactBusy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <MessageSquare className="w-4 h-4" />
                    )}
                    <span>{contactBusy ? t('openingChat') : t('contactSeller')}</span>
                  </button>
                )
              ) : product.status === 'removed' ? (
                <p className="flex-1 text-xs font-semibold text-rose-600 py-2.5">
                  {t('removedItemNotice')}
                </p>
              ) : (
                <button
                  type="button"
                  disabled={markBusy || product.status === 'sold'}
                  onClick={async () => {
                    if (markBusy) return;
                    setMarkBusy(true);
                    setContactError('');
                    try {
                      await updateMarketplaceProductStatus(product.id, 'sold');
                      onBack();
                    } catch (err) {
                      setContactError(err instanceof Error ? err.message : t('errorGeneric'));
                    } finally {
                      setMarkBusy(false);
                    }
                  }}
                  className="flex-1 px-5 py-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold disabled:opacity-60 min-h-[44px]"
                >
                  {markBusy ? t('loading') : product.status === 'sold' ? t('soldBadge') : t('markAsSold')}
                </button>
              )}

              <button
                type="button"
                onClick={() => onReportProduct(product.id)}
                className="px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-amber-600 min-h-[44px]"
                title={t('report')}
              >
                <Flag className="w-4 h-4" />
              </button>
            </div>
            {contactError && <p className="text-xs text-rose-600">{contactError}</p>}
            <p className="text-[11px] text-slate-500">{t('paymentDisabledNotice')}</p>
          </div>
        </div>
      </div>
      <ImageLightboxModal
        src={lightboxOpen ? product.imageUrls?.[0] || null : null}
        alt={product.title}
        onClose={() => setLightboxOpen(false)}
      />
    </div>
  );
};
