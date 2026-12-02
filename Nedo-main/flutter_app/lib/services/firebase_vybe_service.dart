import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:sign_in_with_apple/sign_in_with_apple.dart';
import '../firebase_options.dart';
import '../models/vybe_models.dart';

class FirebaseVybeService {
  final FirebaseAuth auth = FirebaseAuth.instance;
  final FirebaseFirestore db = FirebaseFirestore.instanceFor(
    app: Firebase.app(),
    databaseId: DefaultFirebaseOptions.firestoreDatabaseId,
  );

  static const String bootstrapAdminEmail = 'nedo38399@gmail.com';

  String _sanitizeUsername(String raw, String fallbackUid) {
    final cleaned = raw.toLowerCase().replaceAll(RegExp(r'[^a-z0-9_.]'), '');
    if (cleaned.length >= 3) {
      return cleaned.length > 30 ? cleaned.substring(0, 30) : cleaned;
    }
    final suffix =
        fallbackUid.length >= 6 ? fallbackUid.substring(0, 6) : fallbackUid;
    return 'vybe_$suffix';
  }

  String _sanitizeDisplayName(String? raw) {
    final trimmed = (raw ?? '').trim();
    if (trimmed.isEmpty) return 'VYBE Creator';
    return trimmed.length > 60 ? trimmed.substring(0, 60) : trimmed;
  }

  Future<bool> testFirestoreConnection() async {
    try {
      await db
          .collection('app_settings')
          .doc('global')
          .get(const GetOptions(source: Source.server));
      return true;
    } catch (_) {
      return false;
    }
  }

  Future<bool> isCurrentUserAdmin() async {
    final user = auth.currentUser;
    if (user == null) return false;
    if (user.email == bootstrapAdminEmail && user.emailVerified) return true;
    try {
      final adminDoc = await db.collection('admins').doc(user.uid).get();
      return adminDoc.exists;
    } catch (_) {
      return false;
    }
  }

  Future<void> signInWithEmail(String email, String password) async {
    final cred = await auth.signInWithEmailAndPassword(
      email: email.trim(),
      password: password,
    );
    if (cred.user != null) {
      await ensureUserProfile(cred.user!);
    }
  }

  Future<void> registerWithEmail({
    required String email,
    required String password,
    required String displayName,
    required String username,
  }) async {
    final cred = await auth.createUserWithEmailAndPassword(
      email: email.trim(),
      password: password,
    );
    await cred.user?.updateDisplayName(_sanitizeDisplayName(displayName));
    if (cred.user != null) {
      await ensureUserProfile(
        cred.user!,
        displayName: displayName,
        username: username,
      );
      await cred.user?.sendEmailVerification();
    }
  }

  Future<void> signInWithGoogle() async {
    final googleUser = await GoogleSignIn().signIn();
    if (googleUser == null) return;
    final googleAuth = await googleUser.authentication;
    final credential = GoogleAuthProvider.credential(
      accessToken: googleAuth.accessToken,
      idToken: googleAuth.idToken,
    );
    final cred = await auth.signInWithCredential(credential);
    if (cred.user != null) {
      await ensureUserProfile(cred.user!);
    }
  }

  Future<void> signInWithApple() async {
    final appleCredential = await SignInWithApple.getAppleIDCredential(
      scopes: [
        AppleIDAuthorizationScopes.email,
        AppleIDAuthorizationScopes.fullName,
      ],
    );
    final oauthCredential = OAuthProvider('apple.com').credential(
      idToken: appleCredential.identityToken,
      accessToken: appleCredential.authorizationCode,
    );
    final cred = await auth.signInWithCredential(oauthCredential);
    if (cred.user != null) {
      final fullName = [
        appleCredential.givenName ?? '',
        appleCredential.familyName ?? '',
      ].where((s) => s.isNotEmpty).join(' ');
      await ensureUserProfile(
        cred.user!,
        displayName: fullName.isNotEmpty ? fullName : cred.user?.displayName,
      );
    }
  }

  Future<void> sendPasswordReset(String email) async {
    await auth.sendPasswordResetEmail(email: email.trim());
  }

  Future<void> ensureUserProfile(
    User user, {
    String? displayName,
    String? username,
  }) async {
    final pubRef = db.collection('users').doc(user.uid);
    final pubSnap = await pubRef.get();
    if (!pubSnap.exists) {
      final safeUsername = _sanitizeUsername(
        username ?? user.email?.split('@').first ?? 'vybe_user',
        user.uid,
      );
      await pubRef.set({
        'uid': user.uid,
        'username': safeUsername,
        'displayName': _sanitizeDisplayName(displayName ?? user.displayName),
        'bio': 'Creating and connecting on VYBE.',
        'country': 'Global',
        'interests': ['design', 'music'],
        'followersCount': 0,
        'followingCount': 0,
        'postsCount': 0,
        'isVerified': false,
        'isSuspended': false,
        'isPrivateAccount': false,
        'createdAt': FieldValue.serverTimestamp(),
        'updatedAt': FieldValue.serverTimestamp(),
      });
    }

    final privRef = pubRef.collection('private').doc('info');
    final privSnap = await privRef.get();
    if (!privSnap.exists) {
      await privRef.set({
        'uid': user.uid,
        'email': user.email ?? '',
        'blockedUserIds': <String>[],
        'savedPostIds': <String>[],
        'language': 'en',
        'theme': 'system',
        'privacySettings': {'showActivityStatus': true},
        'subscriptionTier': 'free',
        'updatedAt': FieldValue.serverTimestamp(),
      });
    }
  }

  Stream<VybeUser?> watchUserProfile(String uid) {
    return db
        .collection('users')
        .doc(uid)
        .snapshots()
        .map((doc) => doc.exists ? VybeUser.fromDoc(doc) : null);
  }

  Stream<VybeUserPrivate?> watchUserPrivate(String uid) {
    return db
        .collection('users')
        .doc(uid)
        .collection('private')
        .doc('info')
        .snapshots()
        .map((doc) => doc.exists ? VybeUserPrivate.fromDoc(doc) : null);
  }

  Stream<List<VybePost>> watchPublicPosts() {
    return db
        .collection('posts')
        .where('privacy', isEqualTo: 'public')
        .orderBy('createdAt', descending: true)
        .limit(40)
        .snapshots()
        .map((s) => s.docs.map(VybePost.fromDoc).toList());
  }

  Future<void> createPost({
    required VybeUser author,
    required String type,
    required String content,
    String privacy = 'public',
    List<String> mediaUrls = const [],
  }) async {
    final trimmed = content.trim();
    final hashtags = RegExp(r'#([a-zA-Z0-9_]+)')
        .allMatches(trimmed)
        .map((m) => m.group(1)!.toLowerCase())
        .toSet()
        .take(15)
        .toList();
    final mentions = RegExp(r'@([a-zA-Z0-9_.]+)')
        .allMatches(trimmed)
        .map((m) => m.group(1)!.toLowerCase())
        .toSet()
        .take(15)
        .toList();
    final id = 'post_${DateTime.now().millisecondsSinceEpoch}';
    final batch = db.batch();
    batch.set(db.collection('posts').doc(id), {
      'authorId': author.uid,
      'authorName': _sanitizeDisplayName(author.displayName),
      'authorUsername': _sanitizeUsername(author.username, author.uid),
      'authorVerified': author.isVerified,
      'type': type,
      'content': trimmed.length > 2000 ? trimmed.substring(0, 2000) : trimmed,
      'mediaUrls': mediaUrls.take(6).toList(),
      'hashtags': hashtags,
      'mentions': mentions,
      'privacy': privacy,
      'likesCount': 0,
      'commentsCount': 0,
      'sharesCount': 0,
      'isSponsored': false,
      'createdAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
    });
    batch.update(db.collection('users').doc(author.uid), {
      'postsCount': FieldValue.increment(1),
      'updatedAt': FieldValue.serverTimestamp(),
    });
    await batch.commit();
  }

  Future<void> updatePost({
    required String postId,
    required String content,
    required String privacy,
  }) async {
    final trimmed = content.trim();
    await db.collection('posts').doc(postId).update({
      'content': trimmed.length > 2000 ? trimmed.substring(0, 2000) : trimmed,
      'privacy': privacy,
      'updatedAt': FieldValue.serverTimestamp(),
    });
  }

  Future<void> deletePost(String postId) async {
    await db.collection('posts').doc(postId).delete();
  }

  Stream<bool> watchIsPostLiked(String postId, String uid) {
    return db
        .collection('posts')
        .doc(postId)
        .collection('likes')
        .doc(uid)
        .snapshots()
        .map((d) => d.exists);
  }

  Future<void> toggleLike(VybePost post, String uid) async {
    final likeRef =
        db.collection('posts').doc(post.id).collection('likes').doc(uid);
    final likeSnap = await likeRef.get();
    final postRef = db.collection('posts').doc(post.id);
    if (likeSnap.exists) {
      await likeRef.delete();
      await postRef.update({
        'likesCount': FieldValue.increment(-1),
        'updatedAt': FieldValue.serverTimestamp(),
      });
    } else {
      await likeRef.set({
        'userId': uid,
        'createdAt': FieldValue.serverTimestamp(),
      });
      await postRef.update({
        'likesCount': FieldValue.increment(1),
        'updatedAt': FieldValue.serverTimestamp(),
      });
    }
  }

  Stream<List<VybeComment>> watchComments(String postId) {
    return db
        .collection('posts')
        .doc(postId)
        .collection('comments')
        .orderBy('createdAt', descending: false)
        .limit(50)
        .snapshots()
        .map((s) => s.docs.map(VybeComment.fromDoc).toList());
  }

  Future<void> addComment({
    required VybePost post,
    required VybeUser author,
    required String content,
  }) async {
    final trimmed = content.trim();
    if (trimmed.isEmpty) return;
    final commentId = 'cmt_${DateTime.now().millisecondsSinceEpoch}';
    await db
        .collection('posts')
        .doc(post.id)
        .collection('comments')
        .doc(commentId)
        .set({
      'authorId': author.uid,
      'authorName': _sanitizeDisplayName(author.displayName),
      'authorUsername': _sanitizeUsername(author.username, author.uid),
      'content': trimmed.length > 800 ? trimmed.substring(0, 800) : trimmed,
      'createdAt': FieldValue.serverTimestamp(),
    });
    await db.collection('posts').doc(post.id).update({
      'commentsCount': FieldValue.increment(1),
      'updatedAt': FieldValue.serverTimestamp(),
    });
  }

  Future<void> toggleFollow({
    required String followerId,
    required String targetUserId,
  }) async {
    if (followerId == targetUserId) return;
    final followId = '${followerId}_$targetUserId';
    final followRef = db.collection('follows').doc(followId);
    final snap = await followRef.get();
    if (snap.exists) {
      await followRef.delete();
      await db.collection('users').doc(targetUserId).update({
        'followersCount': FieldValue.increment(-1),
        'updatedAt': FieldValue.serverTimestamp(),
      });
    } else {
      await followRef.set({
        'followerId': followerId,
        'followingId': targetUserId,
        'createdAt': FieldValue.serverTimestamp(),
      });
      await db.collection('users').doc(targetUserId).update({
        'followersCount': FieldValue.increment(1),
        'updatedAt': FieldValue.serverTimestamp(),
      });
      await db.collection('users').doc(followerId).update({
        'followingCount': FieldValue.increment(1),
        'updatedAt': FieldValue.serverTimestamp(),
      });
    }
  }

  Stream<bool> watchIsFollowing(String followerId, String targetUserId) {
    return db
        .collection('follows')
        .doc('${followerId}_$targetUserId')
        .snapshots()
        .map((d) => d.exists);
  }

  Stream<List<String>> watchFollowerIds(String uid) {
    return db
        .collection('follows')
        .where('followingId', isEqualTo: uid)
        .snapshots()
        .map((s) => s.docs
            .map((d) => (d.data()['followerId'] ?? '') as String)
            .where((id) => id.isNotEmpty)
            .toList());
  }

  Stream<List<String>> watchFollowingIds(String uid) {
    return db
        .collection('follows')
        .where('followerId', isEqualTo: uid)
        .snapshots()
        .map((s) => s.docs
            .map((d) => (d.data()['followingId'] ?? '') as String)
            .where((id) => id.isNotEmpty)
            .toList());
  }

  Stream<List<VybeCommunity>> watchCommunities() {
    return db
        .collection('communities')
        .where('isPrivate', isEqualTo: false)
        .limit(30)
        .snapshots()
        .map((s) => s.docs.map(VybeCommunity.fromDoc).toList());
  }

  Stream<List<VybeProduct>> watchProducts() {
    return db
        .collection('marketplace_products')
        .where('status', isEqualTo: 'active')
        .orderBy('createdAt', descending: true)
        .limit(30)
        .snapshots()
        .map((s) => s.docs.map(VybeProduct.fromDoc).toList());
  }

  Stream<List<VybeUser>> watchUsers() {
    return db
        .collection('users')
        .where('isSuspended', isEqualTo: false)
        .limit(30)
        .snapshots()
        .map((s) => s.docs.map(VybeUser.fromDoc).toList());
  }

  Future<void> updateProfile({
    required String uid,
    required String displayName,
    required String username,
    required String bio,
    required String country,
  }) async {
    await db.collection('users').doc(uid).update({
      'displayName': _sanitizeDisplayName(displayName),
      'username': _sanitizeUsername(username, uid),
      'bio': bio.trim().length > 300 ? bio.trim().substring(0, 300) : bio.trim(),
      'country': country.trim().isEmpty ? 'Global' : country.trim(),
      'updatedAt': FieldValue.serverTimestamp(),
    });
  }

  Future<void> updatePrivacySettings({
    required String uid,
    required bool isPrivateAccount,
    required bool showActivityStatus,
  }) async {
    await db.collection('users').doc(uid).update({
      'isPrivateAccount': isPrivateAccount,
      'updatedAt': FieldValue.serverTimestamp(),
    });
    await db.collection('users').doc(uid).collection('private').doc('info').update({
      'privacySettings': {'showActivityStatus': showActivityStatus},
      'updatedAt': FieldValue.serverTimestamp(),
    });
  }

  Future<void> updateBlockedUsers({
    required String uid,
    required List<String> blockedUserIds,
  }) async {
    await db.collection('users').doc(uid).collection('private').doc('info').update({
      'blockedUserIds': blockedUserIds.take(200).toList(),
      'updatedAt': FieldValue.serverTimestamp(),
    });
  }

  Future<void> createCommunity({
    required VybeUser creator,
    required String name,
    required String description,
    required String category,
  }) async {
    final cleanName = name.trim();
    final slugBase = cleanName
        .toLowerCase()
        .replaceAll(RegExp(r'[^a-z0-9]+'), '-')
        .replaceAll(RegExp(r'^-|-$'), '');
    final slug = slugBase.length >= 2
        ? slugBase
        : 'community-${DateTime.now().millisecondsSinceEpoch}';
    final id = 'comm_${DateTime.now().millisecondsSinceEpoch}';
    await db.collection('communities').doc(id).set({
      'name': cleanName,
      'slug': slug,
      'description': description.trim(),
      'category': category.trim().isEmpty ? 'General' : category.trim(),
      'creatorId': creator.uid,
      'membersCount': 1,
      'isPrivate': false,
      'createdAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
    });
    await db
        .collection('communities')
        .doc(id)
        .collection('members')
        .doc(creator.uid)
        .set({
      'userId': creator.uid,
      'displayName': _sanitizeDisplayName(creator.displayName),
      'username': _sanitizeUsername(creator.username, creator.uid),
      'role': 'owner',
      'joinedAt': FieldValue.serverTimestamp(),
    });
  }

  Future<void> joinCommunity(String communityId, VybeUser user) async {
    final memberRef = db
        .collection('communities')
        .doc(communityId)
        .collection('members')
        .doc(user.uid);
    final snap = await memberRef.get();
    if (!snap.exists) {
      await memberRef.set({
        'userId': user.uid,
        'displayName': _sanitizeDisplayName(user.displayName),
        'username': _sanitizeUsername(user.username, user.uid),
        'role': 'member',
        'joinedAt': FieldValue.serverTimestamp(),
      });
      await db.collection('communities').doc(communityId).update({
        'membersCount': FieldValue.increment(1),
        'updatedAt': FieldValue.serverTimestamp(),
      });
    }
  }

  Future<String> startOrGetConversation({
    required String currentUid,
    required String peerUid,
  }) async {
    final sorted = [currentUid, peerUid]..sort();
    final convId = 'conv_${sorted[0]}_${sorted[1]}';
    final convRef = db.collection('conversations').doc(convId);
    final snap = await convRef.get();
    if (!snap.exists) {
      await convRef.set({
        'participantIds': sorted,
        'lastMessage': '',
        'lastSenderId': currentUid,
        'lastMessageAt': FieldValue.serverTimestamp(),
        'unreadBy': <String>[],
        'createdAt': FieldValue.serverTimestamp(),
      });
    }
    return convId;
  }

  Stream<List<Map<String, dynamic>>> watchConversations(String uid) {
    return db
        .collection('conversations')
        .where('participantIds', arrayContains: uid)
        .orderBy('lastMessageAt', descending: true)
        .limit(30)
        .snapshots()
        .map((s) => s.docs.map((d) => {'id': d.id, ...d.data()}).toList());
  }

  Stream<List<Map<String, dynamic>>> watchMessages(String conversationId) {
    return db
        .collection('conversations')
        .doc(conversationId)
        .collection('messages')
        .orderBy('createdAt', descending: false)
        .limit(100)
        .snapshots()
        .map((s) => s.docs.map((d) => {'id': d.id, ...d.data()}).toList());
  }

  Future<void> sendMessage({
    required String conversationId,
    required String senderId,
    required String text,
  }) async {
    final trimmed = text.trim();
    if (trimmed.isEmpty) return;
    final msgId = 'msg_${DateTime.now().millisecondsSinceEpoch}';
    await db
        .collection('conversations')
        .doc(conversationId)
        .collection('messages')
        .doc(msgId)
        .set({
      'senderId': senderId,
      'text': trimmed.length > 2000 ? trimmed.substring(0, 2000) : trimmed,
      'read': false,
      'createdAt': FieldValue.serverTimestamp(),
    });
    await db.collection('conversations').doc(conversationId).update({
      'lastMessage': trimmed.length > 500 ? trimmed.substring(0, 500) : trimmed,
      'lastSenderId': senderId,
      'lastMessageAt': FieldValue.serverTimestamp(),
    });
  }

  Stream<List<Map<String, dynamic>>> watchNotifications(String uid) {
    return db
        .collection('notifications')
        .where('recipientId', isEqualTo: uid)
        .orderBy('createdAt', descending: true)
        .limit(30)
        .snapshots()
        .map((s) => s.docs.map((d) => {'id': d.id, ...d.data()}).toList());
  }

  Future<void> createProduct({
    required VybeUser seller,
    required String title,
    required String description,
    required double price,
    required String category,
  }) async {
    final id = 'prod_${DateTime.now().millisecondsSinceEpoch}';
    await db.collection('marketplace_products').doc(id).set({
      'sellerId': seller.uid,
      'sellerName': _sanitizeDisplayName(seller.displayName),
      'sellerUsername': _sanitizeUsername(seller.username, seller.uid),
      'title': title.trim(),
      'description': description.trim(),
      'price': price,
      'currency': 'USD',
      'category': category.trim().isEmpty ? 'Other' : category.trim(),
      'condition': 'like_new',
      'imageUrls': <String>[],
      'status': 'active',
      'createdAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
    });
  }

  Future<void> submitReport({
    required String reporterId,
    required String targetType,
    required String targetId,
    required String reason,
    String details = '',
  }) async {
    final id = 'rep_${DateTime.now().millisecondsSinceEpoch}';
    await db.collection('reports').doc(id).set({
      'reporterId': reporterId,
      'targetType': targetType,
      'targetId': targetId,
      'reason': reason,
      'details': details,
      'status': 'pending',
      'createdAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
    });
  }

  Stream<List<VybeReport>> watchReportsForAdmin() {
    return db
        .collection('reports')
        .orderBy('createdAt', descending: true)
        .limit(40)
        .snapshots()
        .map((s) => s.docs.map(VybeReport.fromDoc).toList());
  }

  Future<void> updateReportStatus({
    required String reportId,
    required String status,
    required String reviewerUid,
  }) async {
    await db.collection('reports').doc(reportId).update({
      'status': status,
      'reviewedBy': reviewerUid,
      'updatedAt': FieldValue.serverTimestamp(),
    });
  }
}
