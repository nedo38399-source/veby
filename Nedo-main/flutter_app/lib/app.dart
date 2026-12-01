import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'core/l10n/app_localizations.dart';
import 'core/theme/vybe_theme.dart';
import 'models/vybe_models.dart';
import 'screens/vybe_screens.dart';
import 'screens/vybe_secondary_screens.dart';
import 'services/firebase_vybe_service.dart';

class VybeApp extends StatefulWidget {
  const VybeApp({super.key});

  @override
  State<VybeApp> createState() => _VybeAppState();
}

class _VybeAppState extends State<VybeApp> {
  ThemeMode _themeMode = ThemeMode.system;
  Locale _locale = const Locale('en');
  bool _onboarded = false;
  int _tabIndex = 0;

  late final FirebaseVybeService _service = FirebaseVybeService();

  @override
  void initState() {
    super.initState();
    _loadPrefs();
  }

  Future<void> _loadPrefs() async {
    final prefs = await SharedPreferences.getInstance();
    final savedTheme = prefs.getString('vybe_theme') ?? 'system';
    final savedLocale = prefs.getString('vybe_locale') ?? 'en';
    final onboarded = prefs.getBool('vybe_onboarded') ?? false;
    if (!mounted) return;
    setState(() {
      _themeMode = savedTheme == 'light'
          ? ThemeMode.light
          : savedTheme == 'dark'
              ? ThemeMode.dark
              : ThemeMode.system;
      _locale = Locale(savedLocale == 'ar' ? 'ar' : 'en');
      _onboarded = onboarded;
    });
  }

  Future<void> _setTheme(ThemeMode mode) async {
    setState(() => _themeMode = mode);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      'vybe_theme',
      mode == ThemeMode.light
          ? 'light'
          : mode == ThemeMode.dark
              ? 'dark'
              : 'system',
    );
  }

  Future<void> _setLocale(Locale locale) async {
    setState(() => _locale = locale);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('vybe_locale', locale.languageCode);
  }

  Future<void> _completeOnboarding() async {
    setState(() => _onboarded = true);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool('vybe_onboarded', true);
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'VYBE',
      debugShowCheckedModeBanner: false,
      theme: VybeTheme.light(),
      darkTheme: VybeTheme.dark(),
      themeMode: _themeMode,
      locale: _locale,
      supportedLocales: const [Locale('en'), Locale('ar')],
      localizationsDelegates: const [
        AppLocalizations.delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      home: _VybeRootShell(
        service: _service,
        onboarded: _onboarded,
        onCompleteOnboarding: _completeOnboarding,
        tabIndex: _tabIndex,
        onTabChanged: (i) => setState(() => _tabIndex = i),
        themeMode: _themeMode,
        onThemeChanged: _setTheme,
        locale: _locale,
        onLocaleChanged: _setLocale,
      ),
    );
  }
}

class _VybeRootShell extends StatelessWidget {
  final FirebaseVybeService service;
  final bool onboarded;
  final VoidCallback onCompleteOnboarding;
  final int tabIndex;
  final ValueChanged<int> onTabChanged;
  final ThemeMode themeMode;
  final ValueChanged<ThemeMode> onThemeChanged;
  final Locale locale;
  final ValueChanged<Locale> onLocaleChanged;

  const _VybeRootShell({
    required this.service,
    required this.onboarded,
    required this.onCompleteOnboarding,
    required this.tabIndex,
    required this.onTabChanged,
    required this.themeMode,
    required this.onThemeChanged,
    required this.locale,
    required this.onLocaleChanged,
  });

  void _openCreatePostSheet(BuildContext context, VybeUser currentUser) {
    final l10n = AppLocalizations.of(context);
    final ctrl = TextEditingController();
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => Padding(
        padding: EdgeInsets.only(
          left: 20,
          right: 20,
          top: 20,
          bottom: MediaQuery.of(ctx).viewInsets.bottom + 20,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: ctrl,
              maxLines: 3,
              decoration: InputDecoration(
                hintText: l10n.tr('createPost'),
              ),
            ),
            const SizedBox(height: 12),
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                onPressed: () async {
                  if (ctrl.text.trim().isNotEmpty) {
                    await service.createPost(
                      author: currentUser,
                      type: 'text',
                      content: ctrl.text,
                    );
                    if (ctx.mounted) Navigator.pop(ctx);
                  }
                },
                child: Text(l10n.tr('publish')),
              ),
            ),
          ],
        ),
      ),
    ).whenComplete(ctrl.dispose);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return StreamBuilder<User?>(
      stream: service.auth.authStateChanges(),
      builder: (context, authSnap) {
        if (authSnap.connectionState == ConnectionState.waiting) {
          return const SplashScreen();
        }
        final user = authSnap.data;
        if (user == null) {
          if (!onboarded) {
            return OnboardingScreen(onComplete: onCompleteOnboarding);
          }
          return AuthFlowScreen(service: service);
        }

        return StreamBuilder<VybeUser?>(
          stream: service.watchUserProfile(user.uid),
          builder: (context, profileSnap) {
            final fallbackUser = VybeUser(
              uid: user.uid,
              username: user.email?.split('@').first ?? 'vybe_user',
              displayName: user.displayName ?? 'VYBE Creator',
            );
            final currentUser = profileSnap.data ?? fallbackUser;

            final pages = [
              HomeFeedScreen(service: service, currentUser: currentUser),
              ShortVideosScreen(service: service, currentUser: currentUser),
              CommunitiesScreen(service: service, currentUser: currentUser),
              MarketplaceScreen(service: service, currentUser: currentUser),
              SettingsAndSafetyScreen(
                service: service,
                currentUser: currentUser,
                themeMode: themeMode,
                onThemeChanged: onThemeChanged,
                locale: locale,
                onLocaleChanged: onLocaleChanged,
              ),
            ];

            return Scaffold(
              appBar: AppBar(
                title: Text(l10n.tr('appName')),
                actions: [
                  IconButton(
                    icon: const Icon(Icons.search),
                    onPressed: () => Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => ExploreAndSearchScreen(
                          service: service,
                          currentUser: currentUser,
                        ),
                      ),
                    ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.chat_bubble_outline),
                    onPressed: () => Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => DirectMessagesScreen(
                          service: service,
                          currentUid: currentUser.uid,
                        ),
                      ),
                    ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.notifications_outlined),
                    onPressed: () => Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => NotificationsScreen(
                          service: service,
                          currentUid: currentUser.uid,
                        ),
                      ),
                    ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.person_outline),
                    onPressed: () => Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => UserProfileScreen(
                          service: service,
                          user: currentUser,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
              body: pages[tabIndex],
              floatingActionButton: tabIndex == 0
                  ? FloatingActionButton(
                      onPressed: () =>
                          _openCreatePostSheet(context, currentUser),
                      child: const Icon(Icons.add),
                    )
                  : null,
              bottomNavigationBar: NavigationBar(
                selectedIndex: tabIndex,
                onDestinationSelected: onTabChanged,
                destinations: [
                  NavigationDestination(
                    icon: const Icon(Icons.home_outlined),
                    label: l10n.tr('home'),
                  ),
                  NavigationDestination(
                    icon: const Icon(Icons.play_circle_outline),
                    label: l10n.tr('videos'),
                  ),
                  NavigationDestination(
                    icon: const Icon(Icons.groups_outlined),
                    label: l10n.tr('communities'),
                  ),
                  NavigationDestination(
                    icon: const Icon(Icons.storefront_outlined),
                    label: l10n.tr('marketplace'),
                  ),
                  NavigationDestination(
                    icon: const Icon(Icons.settings_outlined),
                    label: l10n.tr('settings'),
                  ),
                ],
              ),
            );
          },
        );
      },
    );
  }
}
