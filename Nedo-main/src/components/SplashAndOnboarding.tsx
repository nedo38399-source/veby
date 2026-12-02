import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Compass, Globe, Sparkles } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { VybeLogo } from './VybeLogo';
import { MediaImage } from './MediaImage';
import heroCommunityImg from '../assets/images/vybe_hero_community_1795801852626.jpg';
import musicStudioImg from '../assets/images/vybe_post_music_studio_1795801853575.jpg';
import architectureImg from '../assets/images/vybe_post_architecture_1795801853772.jpg';

export const SplashScreen: React.FC = () => {
  const { t } = useLanguage();
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-white dark:bg-[#070B19] px-6">
      <motion.div
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="flex flex-col items-center text-center"
      >
        <VybeLogo size={72} showWordmark={false} />
        <h1 className="mt-5 font-display text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          {t('appName')}
        </h1>
        <p className="mt-2 text-base font-medium text-slate-500 dark:text-slate-400">
          {t('tagline')}
        </p>
        <div className="mt-8 w-36 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: '100%' }}
            transition={{ repeat: Infinity, duration: 1.1, ease: 'easeInOut' }}
            className="h-full w-1/2 rounded-full bg-gradient-to-r from-violet-600 via-blue-600 to-cyan-500"
          />
        </div>
      </motion.div>
    </div>
  );
};

export const OnboardingScreens: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const { t, isRTL, language, setLanguage } = useLanguage();
  const [step, setStep] = useState(0);

  const slides = [
    {
      title: t('onboard1Title'),
      desc: t('onboard1Desc'),
      image: heroCommunityImg,
      icon: Globe,
    },
    {
      title: t('onboard2Title'),
      desc: t('onboard2Desc'),
      image: musicStudioImg,
      icon: Sparkles,
    },
    {
      title: t('onboard3Title'),
      desc: t('onboard3Desc'),
      image: architectureImg,
      icon: Compass,
    },
  ];

  const current = slides[step];
  const Icon = current.icon;
  const NextIcon = isRTL ? ArrowLeft : ArrowRight;

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#070B19]">
      <header className="max-w-6xl w-full mx-auto px-6 py-5 flex items-center justify-between gap-8">
        <VybeLogo />
        <div className="flex items-center gap-3">
          <button
            onClick={() => setLanguage(language === 'en' ? 'ar' : 'en')}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors min-h-[40px]"
          >
            {language === 'en' ? 'العربية' : 'English'}
          </button>
          <button
            onClick={onDone}
            className="px-3.5 py-2 text-sm font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors min-h-[40px]"
          >
            {t('skip')}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8 grid lg:grid-cols-2 gap-10 items-center">
        <div className="aspect-[4/3] rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
          <MediaImage src={current.image} alt={current.title} />
        </div>

        <div className="space-y-6">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-600 to-blue-600 text-white flex items-center justify-center">
            <Icon className="w-6 h-6" />
          </div>
          <h1 className="font-display text-3xl lg:text-5xl font-bold text-slate-900 dark:text-white text-balance">
            {current.title}
          </h1>
          <p className="text-base lg:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
            {current.desc}
          </p>

          <div className="flex items-center gap-2 pt-2">
            {slides.map((_, idx) => (
              <button
                key={idx}
                onClick={() => setStep(idx)}
                aria-label={`Slide ${idx + 1}`}
                className={`h-2 rounded-full transition-all ${
                  idx === step
                    ? 'w-8 bg-violet-600 dark:bg-cyan-400'
                    : 'w-2 bg-slate-200 dark:bg-slate-800'
                }`}
              />
            ))}
          </div>

          <div className="pt-2 flex items-center gap-3">
            {step < slides.length - 1 ? (
              <button
                onClick={() => setStep((s) => s + 1)}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-700 hover:to-blue-700 text-white font-medium text-sm transition-all min-h-[44px]"
              >
                <span>{t('next')}</span>
                <NextIcon className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={onDone}
                className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-xl bg-gradient-to-r from-violet-600 via-blue-600 to-cyan-500 text-white font-semibold text-sm transition-all min-h-[44px]"
              >
                <span>{t('getStarted')}</span>
                <NextIcon className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
