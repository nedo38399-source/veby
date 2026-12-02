import 'package:flutter/material.dart';
import '../core/l10n/app_localizations.dart';
import '../models/vybe_models.dart';
import '../services/firebase_vybe_service.dart';
import 'vybe_screens.dart';

// 7. Explore & 19. Search
class ExploreAndSearchScreen extends StatefulWidget {
  final FirebaseVybeService service;
  final VybeUser currentUser;
  const ExploreAndSearchScreen({
    super.key,
    required this.service,
    required this.currentUser,
  });

  @override
  State<ExploreAndSearchScreen> createState() =>
      _ExploreAndSearchScreenState();
}

class _ExploreAndSearchScreenState extends State<ExploreAndSearchScreen> {
  final _searchCtrl = TextEditingController();
  String _query = '';

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text('${l10n.tr('explore')} & ${l10n.tr('search')}')),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(16),
            child: TextField(
              controller: _searchCtrl,
              decoration: InputDecoration(
                prefixIcon: const Icon(Icons.search),
                hintText: l10n.tr('search'),
              ),
              onChanged: (v) => setState(() => _query = v.trim().toLowerCase()),
            ),
          ),
          Expanded(
            child: StreamBuilder<List<VybePost>>(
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
                final posts = (snap.data ?? [])
                    .where((p) =>
                        _query.isEmpty ||
                        p.content.toLowerCase().contains(_query) ||
                        p.authorUsername.toLowerCase().contains(_query) ||
                        p.hashtags.any((h) => h.contains(_query)))
                    .toList();
                if (posts.isEmpty) {
                  return VybeStateMessage(
                    icon: Icons.search_off,
                    message: l10n.tr('noData'),
                  );
                }
                return ListView.separated(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  itemCount: posts.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 10),
                  itemBuilder: (_, i) {
                    final p = posts[i];
                    return Card(
                      child: ListTile(
                        title: Text('@${p.authorUsername}'),
                        subtitle: Text(p.content),
                        trailing: Text('${p.likesCount} ♥'),
                      ),
                    );
                  },
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

// 11. Community Details
class CommunityDetailsScreen extends StatelessWidget {
  final FirebaseVybeService service;
  final VybeCommunity community;
  final VybeUser currentUser;
  const CommunityDetailsScreen({
    super.key,
    required this.service,
    required this.community,
    required this.currentUser,
  });

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(community.name)),
      body: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(community.category,
                style: Theme.of(context).textTheme.labelLarge),
            const SizedBox(height: 8),
            Text(community.description),
            const SizedBox(height: 16),
            Text('${community.membersCount} ${l10n.tr('members')}'),
            const SizedBox(height: 20),
            FilledButton(
              onPressed: () async {
                await service.joinCommunity(community.id, currentUser);
                if (context.mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(content: Text(l10n.tr('joinedCommunity'))),
                  );
                }
              },
              child: Text(l10n.tr('joinCommunity')),
            ),
          ],
        ),
      ),
    );
  }
}

// 12. Direct Messages + Thread Screen
class DirectMessagesScreen extends StatefulWidget {
  final FirebaseVybeService service;
  final String currentUid;
  const DirectMessagesScreen({
    super.key,
    required this.service,
    required this.currentUid,
  });

  @override
  State<DirectMessagesScreen> createState() => _DirectMessagesScreenState();
}

class _DirectMessagesScreenState extends State<DirectMessagesScreen> {
  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.tr('messages'))),
      body: StreamBuilder<List<Map<String, dynamic>>>(
        stream: widget.service.watchConversations(widget.currentUid),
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
          final convs = snap.data ?? [];
          if (convs.isEmpty) {
            return VybeStateMessage(
              icon: Icons.chat_bubble_outline,
              message: l10n.tr('noData'),
            );
          }
          return ListView.builder(
            itemCount: convs.length,
            itemBuilder: (_, i) {
              final c = convs[i];
              final convId = (c['id'] ?? '').toString();
              return ListTile(
                leading:
                    const CircleAvatar(child: Icon(Icons.chat_bubble_outline)),
                title: Text(convId),
                subtitle: Text((c['lastMessage'] ?? '').toString()),
                onTap: () => Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) => ConversationThreadScreen(
                      service: widget.service,
                      conversationId: convId,
                      currentUid: widget.currentUid,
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

class ConversationThreadScreen extends StatefulWidget {
  final FirebaseVybeService service;
  final String conversationId;
  final String currentUid;

  const ConversationThreadScreen({
    super.key,
    required this.service,
    required this.conversationId,
    required this.currentUid,
  });

  @override
  State<ConversationThreadScreen> createState() =>
      _ConversationThreadScreenState();
}

class _ConversationThreadScreenState extends State<ConversationThreadScreen> {
  final _msgCtrl = TextEditingController();

  @override
  void dispose() {
    _msgCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.tr('messages'))),
      body: Column(
        children: [
          Expanded(
            child: StreamBuilder<List<Map<String, dynamic>>>(
              stream: widget.service.watchMessages(widget.conversationId),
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
                final messages = snap.data ?? [];
                if (messages.isEmpty) {
                  return VybeStateMessage(
                    icon: Icons.mark_chat_unread_outlined,
                    message: l10n.tr('noData'),
                  );
                }
                return ListView.builder(
                  padding: const EdgeInsets.all(16),
                  itemCount: messages.length,
                  itemBuilder: (_, i) {
                    final m = messages[i];
                    final isMine = m['senderId'] == widget.currentUid;
                    return Align(
                      alignment: isMine
                          ? AlignmentDirectional.centerEnd
                          : AlignmentDirectional.centerStart,
                      child: Container(
                        margin: const EdgeInsets.only(bottom: 8),
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 10,
                        ),
                        decoration: BoxDecoration(
                          color: isMine
                              ? Theme.of(context).colorScheme.primary
                              : Theme.of(context).colorScheme.surface,
                          borderRadius: BorderRadius.circular(14),
                        ),
                        child: Text(
                          (m['text'] ?? '').toString(),
                          style: TextStyle(
                            color: isMine ? Colors.white : null,
                          ),
                        ),
                      ),
                    );
                  },
                );
              },
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(12),
            child: Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _msgCtrl,
                    decoration: InputDecoration(
                      hintText: l10n.tr('sendMessage'),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                IconButton.filled(
                  onPressed: () async {
                    final text = _msgCtrl.text.trim();
                    if (text.isEmpty) return;
                    _msgCtrl.clear();
                    await widget.service.sendMessage(
                      conversationId: widget.conversationId,
                      senderId: widget.currentUid,
                      text: text,
                    );
                  },
                  icon: const Icon(Icons.send),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

// 13. Notifications
class NotificationsScreen extends StatefulWidget {
  final FirebaseVybeService service;
  final String currentUid;
  const NotificationsScreen({
    super.key,
    required this.service,
    required this.currentUid,
  });

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.tr('notifications'))),
      body: StreamBuilder<List<Map<String, dynamic>>>(
        stream: widget.service.watchNotifications(widget.currentUid),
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
              icon: Icons.notifications_none,
              message: l10n.tr('noData'),
            );
          }
          return ListView.builder(
            itemCount: items.length,
            itemBuilder: (_, i) {
              final n = items[i];
              return ListTile(
                leading: const Icon(Icons.notifications_outlined),
                title: Text((n['message'] ?? '').toString()),
                subtitle: Text((n['type'] ?? '').toString()),
              );
            },
          );
        },
      ),
    );
  }
}

// 14. User Profile, 15. Edit Profile, 16. Followers & Following
class UserProfileScreen extends StatelessWidget {
  final FirebaseVybeService service;
  final VybeUser user;
  const UserProfileScreen({
    super.key,
    required this.service,
    required this.user,
  });

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.tr('profile'))),
      body: StreamBuilder<VybeUser?>(
        stream: service.watchUserProfile(user.uid),
        builder: (context, snap) {
          final liveUser = snap.data ?? user;
          return ListView(
            padding: const EdgeInsets.all(20),
            children: [
              CircleAvatar(
                radius: 36,
                child: Text(
                  liveUser.displayName.isNotEmpty
                      ? liveUser.displayName[0].toUpperCase()
                      : 'V',
                  style: const TextStyle(
                      fontSize: 28, fontWeight: FontWeight.bold),
                ),
              ),
              const SizedBox(height: 12),
              Center(
                child: Text(liveUser.displayName,
                    style: Theme.of(context).textTheme.titleLarge),
              ),
              Center(child: Text('@${liveUser.username}')),
              const SizedBox(height: 12),
              Text(liveUser.bio, textAlign: TextAlign.center),
              const SizedBox(height: 16),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                children: [
                  TextButton(
                    onPressed: () => Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => FollowersFollowingScreen(
                          service: service,
                          user: liveUser,
                        ),
                      ),
                    ),
                    child: Text(
                        '${liveUser.followersCount} ${l10n.tr('followers')}'),
                  ),
                  TextButton(
                    onPressed: () => Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => FollowersFollowingScreen(
                          service: service,
                          user: liveUser,
                        ),
                      ),
                    ),
                    child: Text(
                        '${liveUser.followingCount} ${l10n.tr('following')}'),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              FilledButton.icon(
                onPressed: () => Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) =>
                        EditProfileScreen(service: service, user: liveUser),
                  ),
                ),
                icon: const Icon(Icons.edit),
                label: Text(l10n.tr('editProfile')),
              ),
            ],
          );
        },
      ),
    );
  }
}

class EditProfileScreen extends StatefulWidget {
  final FirebaseVybeService service;
  final VybeUser user;
  const EditProfileScreen({
    super.key,
    required this.service,
    required this.user,
  });

  @override
  State<EditProfileScreen> createState() => _EditProfileScreenState();
}

class _EditProfileScreenState extends State<EditProfileScreen> {
  late final _nameCtrl = TextEditingController(text: widget.user.displayName);
  late final _userCtrl = TextEditingController(text: widget.user.username);
  late final _bioCtrl = TextEditingController(text: widget.user.bio);
  late final _countryCtrl = TextEditingController(text: widget.user.country);
  bool _saving = false;
  String? _error;

  @override
  void dispose() {
    _nameCtrl.dispose();
    _userCtrl.dispose();
    _bioCtrl.dispose();
    _countryCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.tr('editProfile'))),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          if (_error != null)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Text(_error!,
                  style: const TextStyle(color: Colors.redAccent)),
            ),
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
          TextField(
            controller: _bioCtrl,
            maxLines: 3,
            decoration: InputDecoration(labelText: l10n.tr('bio')),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _countryCtrl,
            decoration: InputDecoration(labelText: l10n.tr('country')),
          ),
          const SizedBox(height: 20),
          FilledButton(
            onPressed: _saving
                ? null
                : () async {
                    setState(() {
                      _saving = true;
                      _error = null;
                    });
                    try {
                      await widget.service.updateProfile(
                        uid: widget.user.uid,
                        displayName: _nameCtrl.text,
                        username: _userCtrl.text,
                        bio: _bioCtrl.text,
                        country: _countryCtrl.text,
                      );
                      if (context.mounted) Navigator.pop(context);
                    } catch (e) {
                      if (mounted) setState(() => _error = e.toString());
                    } finally {
                      if (mounted) setState(() => _saving = false);
                    }
                  },
            child: Text(l10n.tr('save')),
          ),
        ],
      ),
    );
  }
}

class FollowersFollowingScreen extends StatelessWidget {
  final FirebaseVybeService service;
  final VybeUser user;
  const FollowersFollowingScreen({
    super.key,
    required this.service,
    required this.user,
  });

  Widget _buildList(BuildContext context, Stream<List<String>> stream) {
    final l10n = AppLocalizations.of(context);
    return StreamBuilder<List<String>>(
      stream: stream,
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
        final ids = snap.data ?? [];
        if (ids.isEmpty) {
          return VybeStateMessage(
            icon: Icons.people_outline,
            message: l10n.tr('noData'),
          );
        }
        return ListView.builder(
          itemCount: ids.length,
          itemBuilder: (_, i) => ListTile(
            leading: const CircleAvatar(child: Icon(Icons.person_outline)),
            title: Text(ids[i]),
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: AppBar(
          title: Text('@${user.username}'),
          bottom: TabBar(
            tabs: [
              Tab(text: '${user.followersCount} ${l10n.tr('followers')}'),
              Tab(text: '${user.followingCount} ${l10n.tr('following')}'),
            ],
          ),
        ),
        body: TabBarView(
          children: [
            _buildList(context, service.watchFollowerIds(user.uid)),
            _buildList(context, service.watchFollowingIds(user.uid)),
          ],
        ),
      ),
    );
  }
}

// 18. Product Details
class ProductDetailsScreen extends StatelessWidget {
  final FirebaseVybeService service;
  final VybeProduct product;
  final VybeUser currentUser;

  const ProductDetailsScreen({
    super.key,
    required this.service,
    required this.product,
    required this.currentUser,
  });

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(product.title)),
      body: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              '\$${product.price.toStringAsFixed(0)}',
              style: Theme.of(context)
                  .textTheme
                  .headlineMedium
                  ?.copyWith(fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 8),
            Text('${product.category} · ${product.condition}'),
            const SizedBox(height: 16),
            Text(product.description),
            const Spacer(),
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                onPressed: product.sellerId == currentUser.uid
                    ? null
                    : () async {
                        final convId = await service.startOrGetConversation(
                          currentUid: currentUser.uid,
                          peerUid: product.sellerId,
                        );
                        if (context.mounted) {
                          Navigator.push(
                            context,
                            MaterialPageRoute(
                              builder: (_) => ConversationThreadScreen(
                                service: service,
                                conversationId: convId,
                                currentUid: currentUser.uid,
                              ),
                            ),
                          );
                        }
                      },
                child: Text(l10n.tr('contactSeller')),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// 21. Privacy Settings (Firestore-backed)
class PrivacySettingsScreen extends StatelessWidget {
  final FirebaseVybeService service;
  final VybeUser currentUser;
  const PrivacySettingsScreen({
    super.key,
    required this.service,
    required this.currentUser,
  });

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.tr('privacy'))),
      body: StreamBuilder<VybeUser?>(
        stream: service.watchUserProfile(currentUser.uid),
        builder: (context, pubSnap) {
          return StreamBuilder<VybeUserPrivate?>(
            stream: service.watchUserPrivate(currentUser.uid),
            builder: (context, privSnap) {
              if (pubSnap.connectionState == ConnectionState.waiting ||
                  privSnap.connectionState == ConnectionState.waiting) {
                return const Center(child: CircularProgressIndicator());
              }
              final isPrivate =
                  pubSnap.data?.isPrivateAccount ?? currentUser.isPrivateAccount;
              final showActivity = privSnap.data?.showActivityStatus ?? true;

              return ListView(
                children: [
                  SwitchListTile(
                    title: Text(l10n.tr('privateAccount')),
                    subtitle: Text(l10n.tr('privateAccountDesc')),
                    value: isPrivate,
                    onChanged: (v) => service.updatePrivacySettings(
                      uid: currentUser.uid,
                      isPrivateAccount: v,
                      showActivityStatus: showActivity,
                    ),
                  ),
                  SwitchListTile(
                    title: Text(l10n.tr('activityStatus')),
                    value: showActivity,
                    onChanged: (v) => service.updatePrivacySettings(
                      uid: currentUser.uid,
                      isPrivateAccount: isPrivate,
                      showActivityStatus: v,
                    ),
                  ),
                ],
              );
            },
          );
        },
      ),
    );
  }
}

// 22. Help & Support
class HelpSupportScreen extends StatelessWidget {
  const HelpSupportScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.tr('help'))),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          ListTile(
            title: Text(l10n.tr('helpSecurityTitle')),
            subtitle: Text(l10n.tr('helpSecurityDesc')),
          ),
          ListTile(
            title: Text(l10n.tr('helpGuidelinesTitle')),
            subtitle: Text(l10n.tr('helpGuidelinesDesc')),
          ),
        ],
      ),
    );
  }
}

// 23. Report Content
class ReportContentScreen extends StatefulWidget {
  final FirebaseVybeService service;
  final String reporterId;
  final String initialTargetId;
  const ReportContentScreen({
    super.key,
    required this.service,
    required this.reporterId,
    this.initialTargetId = '',
  });

  @override
  State<ReportContentScreen> createState() => _ReportContentScreenState();
}

class _ReportContentScreenState extends State<ReportContentScreen> {
  late final _targetCtrl = TextEditingController(text: widget.initialTargetId);
  final _reasonCtrl = TextEditingController();
  bool _submitting = false;

  @override
  void dispose() {
    _targetCtrl.dispose();
    _reasonCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.tr('report'))),
      body: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          children: [
            TextField(
              controller: _targetCtrl,
              decoration: InputDecoration(labelText: l10n.tr('targetId')),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _reasonCtrl,
              decoration: InputDecoration(labelText: l10n.tr('reason')),
            ),
            const SizedBox(height: 20),
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                onPressed: _submitting
                    ? null
                    : () async {
                        if (_targetCtrl.text.trim().isEmpty ||
                            _reasonCtrl.text.trim().length < 2) {
                          return;
                        }
                        setState(() => _submitting = true);
                        await widget.service.submitReport(
                          reporterId: widget.reporterId,
                          targetType: 'post',
                          targetId: _targetCtrl.text.trim(),
                          reason: _reasonCtrl.text.trim(),
                        );
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(content: Text(l10n.tr('reportSubmitted'))),
                          );
                          Navigator.pop(context);
                        }
                      },
                child: Text(l10n.tr('submitReport')),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// 24. Blocked Users (Firestore-backed)
class BlockedUsersScreen extends StatelessWidget {
  final FirebaseVybeService service;
  final String currentUid;
  const BlockedUsersScreen({
    super.key,
    required this.service,
    required this.currentUid,
  });

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.tr('blocked'))),
      body: StreamBuilder<VybeUserPrivate?>(
        stream: service.watchUserPrivate(currentUid),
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
          final blocked = snap.data?.blockedUserIds ?? [];
          if (blocked.isEmpty) {
            return VybeStateMessage(
              icon: Icons.shield_outlined,
              message: l10n.tr('noData'),
            );
          }
          return ListView.builder(
            itemCount: blocked.length,
            itemBuilder: (_, i) {
              final targetId = blocked[i];
              return ListTile(
                leading: const Icon(Icons.person_off_outlined),
                title: Text(targetId),
                trailing: TextButton(
                  onPressed: () {
                    final next = List<String>.from(blocked)..remove(targetId);
                    service.updateBlockedUsers(
                      uid: currentUid,
                      blockedUserIds: next,
                    );
                  },
                  child: Text(l10n.tr('unblockUser')),
                ),
              );
            },
          );
        },
      ),
    );
  }
}

// 25. Admin Dashboard (Server-enforced via Firestore rules)
class AdminDashboardScreen extends StatelessWidget {
  final FirebaseVybeService service;
  const AdminDashboardScreen({super.key, required this.service});

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.tr('admin'))),
      body: FutureBuilder<bool>(
        future: service.isCurrentUserAdmin(),
        builder: (context, snap) {
          if (snap.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snap.data != true) {
            return VybeStateMessage(
              icon: Icons.lock_outline,
              message: l10n.tr('adminRestricted'),
            );
          }
          return StreamBuilder<List<VybeReport>>(
            stream: service.watchReportsForAdmin(),
            builder: (context, reportSnap) {
              if (reportSnap.connectionState == ConnectionState.waiting) {
                return const Center(child: CircularProgressIndicator());
              }
              if (reportSnap.hasError) {
                return VybeStateMessage(
                  icon: Icons.error_outline,
                  message: l10n.tr('errorLoading'),
                );
              }
              final reports = reportSnap.data ?? [];
              if (reports.isEmpty) {
                return VybeStateMessage(
                  icon: Icons.verified_user_outlined,
                  message: l10n.tr('noData'),
                );
              }
              return ListView.separated(
                padding: const EdgeInsets.all(16),
                itemCount: reports.length,
                separatorBuilder: (_, __) => const SizedBox(height: 10),
                itemBuilder: (_, i) {
                  final r = reports[i];
                  return Card(
                    child: ListTile(
                      title: Text('${r.targetType}: ${r.targetId}'),
                      subtitle: Text('${r.reason} · ${r.status}'),
                      trailing: r.status == 'pending'
                          ? Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                TextButton(
                                  onPressed: () => service.updateReportStatus(
                                    reportId: r.id,
                                    status: 'resolved',
                                    reviewerUid: service.auth.currentUser?.uid ?? '',
                                  ),
                                  child: Text(l10n.tr('resolve')),
                                ),
                                TextButton(
                                  onPressed: () => service.updateReportStatus(
                                    reportId: r.id,
                                    status: 'dismissed',
                                    reviewerUid: service.auth.currentUser?.uid ?? '',
                                  ),
                                  child: Text(l10n.tr('dismiss')),
                                ),
                              ],
                            )
                          : null,
                    ),
                  );
                },
              );
            },
          );
        },
      ),
    );
  }
}
