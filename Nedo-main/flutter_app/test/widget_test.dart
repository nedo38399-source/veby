import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vybe/core/l10n/app_localizations.dart';
import 'package:vybe/core/theme/vybe_theme.dart';
import 'package:vybe/screens/vybe_screens.dart';

void main() {
  testWidgets('VYBE SplashScreen renders English LTR in Light Mode',
      (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: VybeTheme.light(),
        darkTheme: VybeTheme.dark(),
        themeMode: ThemeMode.light,
        locale: const Locale('en'),
        supportedLocales: const [Locale('en'), Locale('ar')],
        localizationsDelegates: const [
          AppLocalizations.delegate,
          GlobalMaterialLocalizations.delegate,
          GlobalWidgetsLocalizations.delegate,
          GlobalCupertinoLocalizations.delegate,
        ],
        home: const SplashScreen(),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('VYBE'), findsOneWidget);
    expect(find.text('Connect. Create. Discover.'), findsOneWidget);
    final dir = Directionality.of(tester.element(find.byType(SplashScreen)));
    expect(dir, TextDirection.ltr);
  });

  testWidgets('VYBE SplashScreen renders Arabic RTL in Dark Mode',
      (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: VybeTheme.light(),
        darkTheme: VybeTheme.dark(),
        themeMode: ThemeMode.dark,
        locale: const Locale('ar'),
        supportedLocales: const [Locale('en'), Locale('ar')],
        localizationsDelegates: const [
          AppLocalizations.delegate,
          GlobalMaterialLocalizations.delegate,
          GlobalWidgetsLocalizations.delegate,
          GlobalCupertinoLocalizations.delegate,
        ],
        home: const SplashScreen(),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('VYBE'), findsOneWidget);
    expect(find.text('تواصل. أبدع. اكتشف.'), findsOneWidget);
    final dir = Directionality.of(tester.element(find.byType(SplashScreen)));
    expect(dir, TextDirection.rtl);
  });
}
