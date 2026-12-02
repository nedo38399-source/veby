import 'package:flutter/foundation.dart'
    show defaultTargetPlatform, kIsWeb, TargetPlatform;
import 'package:flutter/material.dart';
import '../core/l10n/app_localizations.dart';
import '../core/theme/vybe_theme.dart';
import '../models/vybe_models.dart';
import '../services/firebase_vybe_service.dart';
import 'vybe_secondary_screens.dart';

class VybeLogoMark extends StatelessWidget {
  final double size;
  const VybeLogoMark({super.key, this.size = 56});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        gradient: VybeTheme.brandGradient,
        borderRadius: BorderRadius.circular(size * 0.28),
      ),
      child: Center(
        child: Text(
          'V',
          style: TextStyle(
            color: Colors.white,
            fontSize: size * 0.56,
            fontWeight: FontWeight.w800,
          ),
        ),
      ),
    );
  }
}

class VybeStateMessage extends StatelessWidget {
  final IconData icon;
  final String message;
  final String? actionLabel;
  final VoidCallback? onAction;

  const VybeStateMessage({
    super.key,
    required this.icon,
    required this.message,
    this.actionLabel,
    this.onAction,
  });

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 42, color: Theme.of(context).colorScheme.primary),
            const SizedBox(height: 12),
            Text(message, textAlign: TextAlign.center),
            if (actionLabel != null && onAction != null) ...[
              const SizedBox(height: 12),
              OutlinedButton(onPressed: onAction, child: Text(actionLabel!)),
            ],
          ],
        ),
      ),
    );
  }
}

// 1. Splash Screen
class SplashScreen extends StatelessWidget {
  const SplashScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const VybeLogoMark(size: 76),
            const SizedBox(height: 16),
            Text(
              l10n.tr('appName'),
              style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
            ),
            const SizedBox(height: 6),
            Text(l10n.tr('tagline')),
          ],
        ),
      ),
    );
  }
}

// 2. Onboarding Screens
class OnboardingScreen extends StatefulWidget {
  final VoidCallback onComplete;
  const OnboardingScreen({super.key, required this.onComplete});

  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  final PageController _controller = PageController();
  int _page = 0;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final slides = [
      (l10n.tr('onboard1Title'), l10n.tr('onboard1Desc'), Icons.public),
      (l10n.tr('onboard2Title'), l10n.tr('onboard2Desc'), Icons.videocam_rounded),
      (l10n.tr('onboard3Title'), l10n.tr('onboard3Desc'), Icons.storefront_rounded),
    ];

    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.tr('appName')),
        actions: [
          TextButton(
            onPressed: widget.onComplete,
            child: Text(l10n.tr('skip')),
          ),
        ],
      ),
      body: Column(
        children: [
          Expanded(
            child: PageView.builder(
              controller: _controller,
              onPageChanged: (i) => setState(() => _page = i),
              itemCount: slides.length,
              itemBuilder: (_, idx) {
                final item = slides[idx];
                return Padding(
                  padding: const EdgeInsets.all(24),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Container(
                        width: 108,
                        height: 108,
                        decoration: BoxDecoration(
                          gradient: VybeTheme.brandGradient,
                          borderRadius: BorderRadius.circular(28),
                        ),
                        child: Icon(item.$3, size: 52, color: Colors.white),
                      ),
                      const SizedBox(height: 28),
                      Text(
                        item.$1,
                        textAlign: TextAlign.center,
                        style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                              fontWeight: FontWeight.w700,
                            ),
                      ),
                      const SizedBox(height: 12),
                      Text(
                        item.$2,
                        textAlign: TextAlign.center,
                        style: Theme.of(context).textTheme.bodyMedium,
                      ),
                    ],
                  ),
                );
              },
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(24),
            child: SizedBox(
              width: double.infinity,
              height: 48,
              child: FilledButton(
                onPressed: () {
                  if (_page < slides.length - 1) {
                    _controller.nextPage(
                      duration: const Duration(milliseconds: 280),
                      curve: Curves.easeOut,
                    );
                  } else {
                    widget.onComplete();
                  }
                },
                child: Text(
                  _page < slides.length - 1
                      ? l10n.tr('next')
                      : l10n.tr('getStarted'),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

// 3, 4, 5. Auth Screens (Login, Sign Up, Forgot Password, Google, Apple)
class AuthFlowScreen extends StatefulWidget {
  final FirebaseVybeService service;
  const AuthFlowScreen({super.key, required this.service});

  @override
  State<AuthFlowScreen> createState() => _AuthFlowScreenState();
}

class _AuthFlowScreenState extends State<AuthFlowScreen> {
  String _mode = 'login'; // 'login' | 'signup' | 'forgot'
  final _emailCtrl = TextEditingController();
  final _passCtrl = TextEditingController();
  final _nameCtrl = TextEditingController();
  final _userCtrl = TextEditingController();
  bool _busy = false;
  String? _message;
  bool _isError = true;

  @override
  void dispose() {
    _emailCtrl.dispose();
    _passCtrl.dispose();
    _nameCtrl.dispose();
    _userCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final l10n = AppLocalizations.of(context);
    setState(() {
      _busy = true;
      _message = null;
      _isError = true;
    });
    try {
      if (_mode == 'login') {
        await widget.service.signInWithEmail(_emailCtrl.text, _passCtrl.text);
      } else if (_mode == 'signup') {
        await widget.service.registerWithEmail(
          email: _emailCtrl.text,
          password: _passCtrl.text,
          displayName: _nameCtrl.text,
          username: _userCtrl.text,
        );
      } else {
        await widget.service.sendPasswordReset(_emailCtrl.text);
        if (mounted) {
          setState(() {
            _isError = false;
            _message = l10n.tr('resetSent');
          });
        }
      }
    } catch (e) {
      if (mounted) setState(() => _message = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _handleOAuth(Future<void> Function() action) async {
    setState(() {
      _busy = true;
      _message = null;
      _isError = true;
    });
    try {
      await action();
    } catch (e) {
      if (mounted) setState(() => _message = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final showApple = !kIsWeb &&
        (defaultTargetPlatform == TargetPlatform.iOS ||
            defaultTargetPlatform == TargetPlatform.macOS);

    return Scaffold(
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SizedBox(height: 16),
              const Align(
                alignment: AlignmentDirectional.centerStart,
                child: VybeLogoMark(),
              ),
              const SizedBox(height: 20),
              Text(
                _mode == 'login'
                    ? l10n.tr('login')
                    : _mode == 'signup'
                        ? l10n.tr('signup')
                        : l10n.tr('forgotPassword'),
                style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
              ),
              const SizedBox(height: 16),
              if (_message != null)
                Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: Text(
                    _message!,
                    style: TextStyle(
                      color: _isError ? Colors.redAccent : Colors.green,
                    ),
                  ),
                ),
              if (_mode == 'signup') ...[
                TextField(
                  controller: _nameCtrl,
                  decoration: InputDecoration(labelText: l10n.tr('displayName')),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _userCtrl,
                  decoration: InputDecoration(labelText: l10n.tr('username')),
                ),
                const SizedBox(height: 12),
              ],
              TextField(
                controller: _emailCtrl,
                keyboardType: TextInputType.emailAddress,
                decoration: InputDecoration(labelText: l10n.tr('email')),
              ),
              if (_mode != 'forgot') ...[
                const SizedBox(height: 12),
                TextField(
                  controller: _passCtrl,
                  obscureText: true,
                  decoration: InputDecoration(labelText: l10n.tr('password')),
                ),
              ],
              const SizedBox(height: 16),
              SizedBox(
                height: 48,
                child: FilledButton(
                  onPressed: _busy ? null : _submit,
                  child: _busy
                      ? const SizedBox(
                          width: 20,
                          height: 20,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : Text(
                          _mode == 'login'
                              ? l10n.tr('login')
                              : _mode == 'signup'
                                  ? l10n.tr('signup')
                                  : l10n.tr('sendReset'),
                        ),
                ),
              ),
              if (_mode != 'forgot') ...[
                const SizedBox(height: 12),
                SizedBox(
                  height: 46,
                  child: OutlinedButton.icon(
                    onPressed: _busy
                        ? null
                        : () => _handleOAuth(widget.service.signInWithGoogle),
                    icon: const Icon(Icons.login),
                    label: Text(l10n.tr('googleSignIn')),
                  ),
                ),
                if (showApple) ...[
                  const SizedBox(height: 10),
                  SizedBox(
                    height: 46,
                    child: OutlinedButton.icon(
                      onPressed: _busy
                          ? null
                          : () => _handleOAuth(widget.service.signInWithApple),
                      icon: const Icon(Icons.apple),
                      label: Text(l10n.tr('appleSignIn')),
                    ),
                  ),
                ],
              ],
              const SizedBox(height: 12),
              if (_mode == 'login')
                TextButton(
                  onPressed: () => setState(() => _mode = 'forgot'),
                  child: Text(l10n.tr('forgotPassword')),
                ),
              TextButton(
                onPressed: () => setState(
                  () => _mode = _mode == 'login' ? 'signup' : 'login',
                ),
                child: Text(
                  _mode == 'login' ? l10n.tr('signup') : l10n.tr('login'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

// 6. Home Feed Screen (with Likes, Comments, Follow, Edit/Delete, Report)
class HomeFeedScreen extends StatefulWidget {
  final FirebaseVybeService service;
  final VybeUser currentUser;
  const HomeFeedScreen({
    super.key,
    required this.service,
    required this.currentUser,
  });

  @override
  State<HomeFeedScreen> createState() => _HomeFeedScreenState();
}

class _HomeFeedScreenState extends State<HomeFeedScreen> {
  void _openCommentsSheet(VybePost post) {
    final l10n = AppLocalizations.of(context);
    final ctrl = TextEditingController();
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => Padding(
        padding: EdgeInsets.only(
          left: 16,
          right: 16,
          top: 16,
          bottom: MediaQuery.of(ctx).viewInsets.bottom + 16,
        ),
        child: SizedBox(
          height: MediaQuery.of(ctx).size.height * 0.55,
          child: Column(
            children: [
              Text(
                l10n.tr('comments'),
                style: Theme.of(ctx).textTheme.titleMedium,
              ),
              const SizedBox(height: 8),
              Expanded(
                child: StreamBuilder<List<VybeComment>>(
                  stream: widget.service.watchComments(post.id),
                  builder: (context, snap) {
                    if (snap.connectionState == ConnectionState.waiting) {
                      return const Center(child: CircularProgressIndicator());
                    }
                    if (snap.hasError) {
                      return VybeStateMessage(
                        icon: Icons.error_outline,
                        message: l10n.tr('errorLoading'),
                      );
                    }
                    final comments = snap.data ?? [];
                    if (comments.isEmpty) {
                      return VybeStateMessage(
                        icon: Icons.chat_bubble_outline,
                        message: l10n.tr('noData'),
                      );
                    }
                    return ListView.builder(
                      itemCount: comments.length,
                      itemBuilder: (_, i) {
                        final c = comments[i];
                        return ListTile(
                          title: Text('@${c.authorUsername}'),
                          subtitle: Text(c.content),
                        );
                      },
                    );
                  },
                ),
              ),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: ctrl,
                      decoration: InputDecoration(
                        hintText: l10n.tr('addComment'),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  FilledButton(
                    onPressed: () async {
                      final text = ctrl.text.trim();
                      if (text.isEmpty) return;
                      ctrl.clear();
                      await widget.service.addComment(
                        post: post,
                        author: widget.currentUser,
                        content: text,
                      );
                    },
                    child: Text(l10n.tr('postComment')),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    ).whenComplete(ctrl.dispose);
  }

  void _openEditPostDialog(VybePost post) {
    final l10n = AppLocalizations.of(context);
    final ctrl = TextEditingController(text: post.content);
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l10n.tr('editPost')),
        content: TextField(controller: ctrl, maxLines: 4),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text(l10n.tr('cancel')),
          ),
          FilledButton(
            onPressed: () async {
              await widget.service.updatePost(
                postId: post.id,
                content: ctrl.text,
                privacy: post.privacy,
              );
              if (ctx.mounted) Navigator.pop(ctx);
            },
            child: Text(l10n.tr('save')),
          ),
        ],
      ),
    ).whenComplete(ctrl.dispose);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return StreamBuilder<List<VybePost>>(
      stream: widget.service.watchPublicPosts(),
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snapshot.hasError) {
          return VybeStateMessage(
            icon: Icons.error_outline,
            message: l10n.tr('errorLoading'),
            actionLabel: l10n.tr('retry'),
            onAction: () => setState(() {}),
          );
        }
        final posts = snapshot.data ?? [];
        if (posts.isEmpty) {
          return VybeStateMessage(
            icon: Icons.dynamic_feed_outlined,
            message: l10n.tr('noData'),
          );
        }
        return ListView.separated(
          padding: const EdgeInsets.all(16),
          itemCount: posts.length,
          separatorBuilder: (_, __) => const SizedBox(height: 12),
          itemBuilder: (_, idx) {
            final p = posts[idx];
            final isAuthor = p.authorId == widget.currentUser.uid;
            return Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            '${p.authorName} · @${p.authorUsername}',
                            style: const TextStyle(fontWeight: FontWeight.w700),
                          ),
                        ),
                        if (!isAuthor)
                          StreamBuilder<bool>(
                            stream: widget.service.watchIsFollowing(
                              widget.currentUser.uid,
                              p.authorId,
                            ),
                            builder: (_, followSnap) {
                              final following = followSnap.data ?? false;
                              return TextButton(
                                onPressed: () => widget.service.toggleFollow(
                                  followerId: widget.currentUser.uid,
                                  targetUserId: p.authorId,
                                ),
                                child: Text(
                                  following
                                      ? l10n.tr('unfollow')
                                      : l10n.tr('follow'),
                                ),
                              );
                            },
                          ),
                        PopupMenuButton<String>(
                          onSelected: (value) async {
                            if (value == 'edit') {
                              _openEditPostDialog(p);
                            } else if (value == 'delete') {
                              await widget.service.deletePost(p.id);
                            } else if (value == 'report') {
                              Navigator.push(
                                context,
                                MaterialPageRoute(
                                  builder: (_) => ReportContentScreen(
                                    service: widget.service,
                                    reporterId: widget.currentUser.uid,
                                    initialTargetId: p.id,
                                  ),
                                ),
                              );
                            }
                          },
                          itemBuilder: (_) => [
                            if (isAuthor) ...[
                              PopupMenuItem(
                                value: 'edit',
                                child: Text(l10n.tr('editPost')),
                              ),
                              PopupMenuItem(
                                value: 'delete',
                                child: Text(l10n.tr('deletePost')),
                              ),
                            ] else
                              PopupMenuItem(
                                value: 'report',
                                child: Text(l10n.tr('report')),
                              ),
                          ],
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Text(p.content),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        StreamBuilder<bool>(
                          stream: widget.service.watchIsPostLiked(
                            p.id,
                            widget.currentUser.uid,
                          ),
                          builder: (_, likeSnap) {
                            final liked = likeSnap.data ?? false;
                            return TextButton.icon(
                              onPressed: () => widget.service.toggleLike(
                                p,
                                widget.currentUser.uid,
                              ),
                              icon: Icon(
                                liked
                                    ? Icons.favorite
                                    : Icons.favorite_border,
                                color: liked ? Colors.pinkAccent : null,
                                size: 18,
                              ),
                              label: Text('${p.likesCount} ${l10n.tr('likes')}'),
                            );
                          },
                        ),
                        const SizedBox(width: 8),
                        TextButton.icon(
                          onPressed: () => _openCommentsSheet(p),
                          icon: const Icon(Icons.comment_outlined, size: 18),
                          label:
                              Text('${p.commentsCount} ${l10n.tr('comments')}'),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );
  }
}

// 8. Short Videos Screen
class ShortVideosScreen extends StatefulWidget {
  final FirebaseVybeService service;
  final VybeUser currentUser;
  const ShortVideosScreen({
    super.key,
    required this.service,
    required this.currentUser,
  });

  @override
  State<ShortVideosScreen> createState() => _ShortVideosScreenState();
}

class _ShortVideosScreenState extends State<ShortVideosScreen> {
  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return StreamBuilder<List<VybePost>>(
      stream: widget.service.watchPublicPosts(),
      builder: (context, snap) {
        if (snap.connectionState == ConnectionState.waiting) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snap.hasError) {
          return VybeStateMessage(
            icon: Icons.error_outline,
            message: l10n.tr('errorLoading'),
            actionLabel: l10n.tr('retry'),
            onAction: () => setState(() {}),
          );
        }
        final videos =
            (snap.data ?? []).where((p) => p.type == 'video').toList();
        if (videos.isEmpty) {
          return VybeStateMessage(
            icon: Icons.videocam_off_outlined,
            message: l10n.tr('noData'),
          );
        }
        return PageView.builder(
          scrollDirection: Axis.vertical,
          itemCount: videos.length,
          itemBuilder: (_, idx) {
            final v = videos[idx];
            return Container(
              color: Colors.black,
              padding: const EdgeInsets.all(24),
              alignment: AlignmentDirectional.bottomStart,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Expanded(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '@${v.authorUsername}',
                          style: const TextStyle(
                            color: Colors.white,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Text(v.content,
                            style: const TextStyle(color: Colors.white70)),
                      ],
                    ),
                  ),
                  IconButton(
                    onPressed: () => widget.service
                        .toggleLike(v, widget.currentUser.uid),
                    icon: const Icon(Icons.favorite, color: Colors.white),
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

// 10. Communities Screen
class CommunitiesScreen extends StatefulWidget {
  final FirebaseVybeService service;
  final VybeUser currentUser;
  const CommunitiesScreen({
    super.key,
    required this.service,
    required this.currentUser,
  });

  @override
  State<CommunitiesScreen> createState() => _CommunitiesScreenState();
}

class _CommunitiesScreenState extends State<CommunitiesScreen> {
  void _openCreateCommunityDialog() {
    final l10n = AppLocalizations.of(context);
    final nameCtrl = TextEditingController();
    final descCtrl = TextEditingController();
    final catCtrl = TextEditingController(text: 'Design');
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l10n.tr('createCommunity')),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: nameCtrl,
              decoration: InputDecoration(labelText: l10n.tr('title')),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: descCtrl,
              decoration: InputDecoration(labelText: l10n.tr('description')),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: catCtrl,
              decoration: InputDecoration(labelText: l10n.tr('category')),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text(l10n.tr('cancel')),
          ),
          FilledButton(
            onPressed: () async {
              if (nameCtrl.text.trim().length < 2) return;
              await widget.service.createCommunity(
                creator: widget.currentUser,
                name: nameCtrl.text,
                description: descCtrl.text,
                category: catCtrl.text,
              );
              if (ctx.mounted) Navigator.pop(ctx);
            },
            child: Text(l10n.tr('publish')),
          ),
        ],
      ),
    ).whenComplete(() {
      nameCtrl.dispose();
      descCtrl.dispose();
      catCtrl.dispose();
    });
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      floatingActionButton: FloatingActionButton.small(
        onPressed: _openCreateCommunityDialog,
        child: const Icon(Icons.group_add_outlined),
      ),
      body: StreamBuilder<List<VybeCommunity>>(
        stream: widget.service.watchCommunities(),
        builder: (context, snap) {
          if (snap.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snap.hasError) {
            return VybeStateMessage(
              icon: Icons.error_outline,
              message: l10n.tr('errorLoading'),
              actionLabel: l10n.tr('retry'),
              onAction: () => setState(() {}),
            );
          }
          final list = snap.data ?? [];
          if (list.isEmpty) {
            return VybeStateMessage(
              icon: Icons.groups_outlined,
              message: l10n.tr('noData'),
            );
          }
          return ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: list.length,
            separatorBuilder: (_, __) => const SizedBox(height: 12),
            itemBuilder: (_, idx) {
              final c = list[idx];
              return Card(
                child: ListTile(
                  title: Text(c.name,
                      style: const TextStyle(fontWeight: FontWeight.w700)),
                  subtitle: Text(
                      '${c.category} · ${c.membersCount} ${l10n.tr('members')}'),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => CommunityDetailsScreen(
                        service: widget.service,
                        community: c,
                        currentUser: widget.currentUser,
                      ),
                    ),
                  ),
                ),
              );
            },
          );
        },
      ),
    );
  }
}

// 17. Marketplace Screen
class MarketplaceScreen extends StatefulWidget {
  final FirebaseVybeService service;
  final VybeUser currentUser;
  const MarketplaceScreen({
    super.key,
    required this.service,
    required this.currentUser,
  });

  @override
  State<MarketplaceScreen> createState() => _MarketplaceScreenState();
}

class _MarketplaceScreenState extends State<MarketplaceScreen> {
  void _openCreateListingDialog() {
    final l10n = AppLocalizations.of(context);
    final titleCtrl = TextEditingController();
    final descCtrl = TextEditingController();
    final priceCtrl = TextEditingController();
    final catCtrl = TextEditingController(text: 'Gear');
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l10n.tr('listProduct')),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: titleCtrl,
              decoration: InputDecoration(labelText: l10n.tr('title')),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: descCtrl,
              decoration: InputDecoration(labelText: l10n.tr('description')),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: priceCtrl,
              keyboardType: TextInputType.number,
              decoration: InputDecoration(labelText: l10n.tr('price')),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: catCtrl,
              decoration: InputDecoration(labelText: l10n.tr('category')),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text(l10n.tr('cancel')),
          ),
          FilledButton(
            onPressed: () async {
              final price = double.tryParse(priceCtrl.text.trim()) ?? -1;
              if (titleCtrl.text.trim().length < 2 ||
                  descCtrl.text.trim().length < 5 ||
                  price < 0) {
                return;
              }
              await widget.service.createProduct(
                seller: widget.currentUser,
                title: titleCtrl.text,
                description: descCtrl.text,
                price: price,
                category: catCtrl.text,
              );
              if (ctx.mounted) Navigator.pop(ctx);
            },
            child: Text(l10n.tr('publish')),
          ),
        ],
      ),
    ).whenComplete(() {
      titleCtrl.dispose();
      descCtrl.dispose();
      priceCtrl.dispose();
      catCtrl.dispose();
    });
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      floatingActionButton: FloatingActionButton.small(
        onPressed: _openCreateListingDialog,
        child: const Icon(Icons.add_shopping_cart),
      ),
      body: StreamBuilder<List<VybeProduct>>(
        stream: widget.service.watchProducts(),
        builder: (context, snap) {
          if (snap.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snap.hasError) {
            return VybeStateMessage(
              icon: Icons.error_outline,
              message: l10n.tr('errorLoading'),
              actionLabel: l10n.tr('retry'),
              onAction: () => setState(() {}),
            );
          }
          final items = snap.data ?? [];
          if (items.isEmpty) {
            return VybeStateMessage(
              icon: Icons.storefront_outlined,
              message: l10n.tr('noData'),
            );
          }
          return ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: items.length,
            separatorBuilder: (_, __) => const SizedBox(height: 12),
            itemBuilder: (_, idx) {
              final p = items[idx];
              return Card(
                child: ListTile(
                  title: Text(p.title,
                      style: const TextStyle(fontWeight: FontWeight.w700)),
                  subtitle: Text('${p.category} · ${p.sellerName}'),
                  trailing: Text(
                    '\$${p.price.toStringAsFixed(0)}',
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => ProductDetailsScreen(
                        service: widget.service,
                        product: p,
                        currentUser: widget.currentUser,
                      ),
                    ),
                  ),
                ),
              );
            },
          );
        },
      ),
    );
  }
}

// 20. Settings & Safety Hub
class SettingsAndSafetyScreen extends StatelessWidget {
  final FirebaseVybeService service;
  final VybeUser currentUser;
  final ThemeMode themeMode;
  final ValueChanged<ThemeMode> onThemeChanged;
  final Locale locale;
  final ValueChanged<Locale> onLocaleChanged;

  const SettingsAndSafetyScreen({
    super.key,
    required this.service,
    required this.currentUser,
    required this.themeMode,
    required this.onThemeChanged,
    required this.locale,
    required this.onLocaleChanged,
  });

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        ListTile(
          title: Text(l10n.tr('theme')),
          trailing: DropdownButton<ThemeMode>(
            value: themeMode,
            onChanged: (v) {
              if (v != null) onThemeChanged(v);
            },
            items: [
              DropdownMenuItem(
                value: ThemeMode.system,
                child: Text(l10n.tr('themeSystem')),
              ),
              DropdownMenuItem(
                value: ThemeMode.light,
                child: Text(l10n.tr('themeLight')),
              ),
              DropdownMenuItem(
                value: ThemeMode.dark,
                child: Text(l10n.tr('themeDark')),
              ),
            ],
          ),
        ),
        ListTile(
          title: Text(l10n.tr('language')),
          trailing: DropdownButton<String>(
            value: locale.languageCode,
            onChanged: (code) {
              if (code != null) onLocaleChanged(Locale(code));
            },
            items: const [
              DropdownMenuItem(value: 'en', child: Text('English (LTR)')),
              DropdownMenuItem(value: 'ar', child: Text('العربية (RTL)')),
            ],
          ),
        ),
        const Divider(),
        ListTile(
          leading: const Icon(Icons.person_outline),
          title: Text(l10n.tr('profile')),
          onTap: () => Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) =>
                  UserProfileScreen(service: service, user: currentUser),
            ),
          ),
        ),
        ListTile(
          leading: const Icon(Icons.lock_outline),
          title: Text(l10n.tr('privacy')),
          onTap: () => Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) => PrivacySettingsScreen(
                service: service,
                currentUser: currentUser,
              ),
            ),
          ),
        ),
        ListTile(
          leading: const Icon(Icons.block),
          title: Text(l10n.tr('blocked')),
          onTap: () => Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) => BlockedUsersScreen(
                service: service,
                currentUid: currentUser.uid,
              ),
            ),
          ),
        ),
        ListTile(
          leading: const Icon(Icons.flag_outlined),
          title: Text(l10n.tr('report')),
          onTap: () => Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) => ReportContentScreen(
                service: service,
                reporterId: currentUser.uid,
              ),
            ),
          ),
        ),
        ListTile(
          leading: const Icon(Icons.help_outline),
          title: Text(l10n.tr('help')),
          onTap: () => Navigator.push(
            context,
            MaterialPageRoute(builder: (_) => const HelpSupportScreen()),
          ),
        ),
        ListTile(
          leading: const Icon(Icons.admin_panel_settings_outlined),
          title: Text(l10n.tr('admin')),
          onTap: () => Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) => AdminDashboardScreen(service: service),
            ),
          ),
        ),
        const Divider(),
        ListTile(
          leading: const Icon(Icons.logout, color: Colors.redAccent),
          title: Text(l10n.tr('logout')),
          onTap: () => service.auth.signOut(),
        ),
      ],
    );
  }
}
