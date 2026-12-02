import 'package:cloud_firestore/cloud_firestore.dart';

class VybeUser {
  final String uid;
  final String username;
  final String displayName;
  final String? photoURL;
  final String? coverURL;
  final String bio;
  final String country;
  final List<String> interests;
  final int followersCount;
  final int followingCount;
  final int postsCount;
  final bool isVerified;
  final bool isSuspended;
  final bool isPrivateAccount;

  const VybeUser({
    required this.uid,
    required this.username,
    required this.displayName,
    this.photoURL,
    this.coverURL,
    this.bio = '',
    this.country = 'Global',
    this.interests = const [],
    this.followersCount = 0,
    this.followingCount = 0,
    this.postsCount = 0,
    this.isVerified = false,
    this.isSuspended = false,
    this.isPrivateAccount = false,
  });

  factory VybeUser.fromDoc(DocumentSnapshot<Map<String, dynamic>> doc) {
    final d = doc.data() ?? {};
    return VybeUser(
      uid: doc.id,
      username: (d['username'] ?? 'vybe_user') as String,
      displayName: (d['displayName'] ?? 'VYBE User') as String,
      photoURL: d['photoURL'] as String?,
      coverURL: d['coverURL'] as String?,
      bio: (d['bio'] ?? '') as String,
      country: (d['country'] ?? 'Global') as String,
      interests: List<String>.from(d['interests'] ?? const []),
      followersCount: ((d['followersCount'] ?? 0) as num).toInt(),
      followingCount: ((d['followingCount'] ?? 0) as num).toInt(),
      postsCount: ((d['postsCount'] ?? 0) as num).toInt(),
      isVerified: (d['isVerified'] ?? false) as bool,
      isSuspended: (d['isSuspended'] ?? false) as bool,
      isPrivateAccount: (d['isPrivateAccount'] ?? false) as bool,
    );
  }
}

class VybeUserPrivate {
  final String uid;
  final String email;
  final List<String> blockedUserIds;
  final List<String> savedPostIds;
  final String language;
  final String theme;
  final bool showActivityStatus;

  const VybeUserPrivate({
    required this.uid,
    this.email = '',
    this.blockedUserIds = const [],
    this.savedPostIds = const [],
    this.language = 'en',
    this.theme = 'system',
    this.showActivityStatus = true,
  });

  factory VybeUserPrivate.fromDoc(DocumentSnapshot<Map<String, dynamic>> doc) {
    final d = doc.data() ?? {};
    final privacy = (d['privacySettings'] as Map<String, dynamic>?) ?? {};
    return VybeUserPrivate(
      uid: doc.id,
      email: (d['email'] ?? '') as String,
      blockedUserIds: List<String>.from(d['blockedUserIds'] ?? const []),
      savedPostIds: List<String>.from(d['savedPostIds'] ?? const []),
      language: (d['language'] ?? 'en') as String,
      theme: (d['theme'] ?? 'system') as String,
      showActivityStatus: (privacy['showActivityStatus'] ?? true) as bool,
    );
  }
}

class VybePost {
  final String id;
  final String authorId;
  final String authorName;
  final String authorUsername;
  final String? authorPhoto;
  final bool authorVerified;
  final String type;
  final String content;
  final List<String> mediaUrls;
  final List<String> hashtags;
  final String privacy;
  final int likesCount;
  final int commentsCount;
  final int sharesCount;

  const VybePost({
    required this.id,
    required this.authorId,
    required this.authorName,
    required this.authorUsername,
    this.authorPhoto,
    this.authorVerified = false,
    required this.type,
    required this.content,
    this.mediaUrls = const [],
    this.hashtags = const [],
    this.privacy = 'public',
    this.likesCount = 0,
    this.commentsCount = 0,
    this.sharesCount = 0,
  });

  factory VybePost.fromDoc(DocumentSnapshot<Map<String, dynamic>> doc) {
    final d = doc.data() ?? {};
    return VybePost(
      id: doc.id,
      authorId: (d['authorId'] ?? '') as String,
      authorName: (d['authorName'] ?? '') as String,
      authorUsername: (d['authorUsername'] ?? '') as String,
      authorPhoto: d['authorPhoto'] as String?,
      authorVerified: (d['authorVerified'] ?? false) as bool,
      type: (d['type'] ?? 'text') as String,
      content: (d['content'] ?? '') as String,
      mediaUrls: List<String>.from(d['mediaUrls'] ?? const []),
      hashtags: List<String>.from(d['hashtags'] ?? const []),
      privacy: (d['privacy'] ?? 'public') as String,
      likesCount: ((d['likesCount'] ?? 0) as num).toInt(),
      commentsCount: ((d['commentsCount'] ?? 0) as num).toInt(),
      sharesCount: ((d['sharesCount'] ?? 0) as num).toInt(),
    );
  }
}

class VybeComment {
  final String id;
  final String authorId;
  final String authorName;
  final String authorUsername;
  final String content;

  const VybeComment({
    required this.id,
    required this.authorId,
    required this.authorName,
    required this.authorUsername,
    required this.content,
  });

  factory VybeComment.fromDoc(DocumentSnapshot<Map<String, dynamic>> doc) {
    final d = doc.data() ?? {};
    return VybeComment(
      id: doc.id,
      authorId: (d['authorId'] ?? '') as String,
      authorName: (d['authorName'] ?? '') as String,
      authorUsername: (d['authorUsername'] ?? '') as String,
      content: (d['content'] ?? '') as String,
    );
  }
}

class VybeCommunity {
  final String id;
  final String name;
  final String slug;
  final String description;
  final String category;
  final String creatorId;
  final int membersCount;
  final bool isPrivate;

  const VybeCommunity({
    required this.id,
    required this.name,
    required this.slug,
    required this.description,
    required this.category,
    required this.creatorId,
    this.membersCount = 1,
    this.isPrivate = false,
  });

  factory VybeCommunity.fromDoc(DocumentSnapshot<Map<String, dynamic>> doc) {
    final d = doc.data() ?? {};
    return VybeCommunity(
      id: doc.id,
      name: (d['name'] ?? '') as String,
      slug: (d['slug'] ?? '') as String,
      description: (d['description'] ?? '') as String,
      category: (d['category'] ?? 'General') as String,
      creatorId: (d['creatorId'] ?? '') as String,
      membersCount: ((d['membersCount'] ?? 1) as num).toInt(),
      isPrivate: (d['isPrivate'] ?? false) as bool,
    );
  }
}

class VybeProduct {
  final String id;
  final String sellerId;
  final String sellerName;
  final String title;
  final String description;
  final double price;
  final String category;
  final String condition;
  final String status;

  const VybeProduct({
    required this.id,
    required this.sellerId,
    required this.sellerName,
    required this.title,
    required this.description,
    required this.price,
    required this.category,
    this.condition = 'like_new',
    this.status = 'active',
  });

  factory VybeProduct.fromDoc(DocumentSnapshot<Map<String, dynamic>> doc) {
    final d = doc.data() ?? {};
    return VybeProduct(
      id: doc.id,
      sellerId: (d['sellerId'] ?? '') as String,
      sellerName: (d['sellerName'] ?? '') as String,
      title: (d['title'] ?? '') as String,
      description: (d['description'] ?? '') as String,
      price: ((d['price'] ?? 0) as num).toDouble(),
      category: (d['category'] ?? 'Other') as String,
      condition: (d['condition'] ?? 'like_new') as String,
      status: (d['status'] ?? 'active') as String,
    );
  }
}

class VybeReport {
  final String id;
  final String reporterId;
  final String targetType;
  final String targetId;
  final String reason;
  final String details;
  final String status;

  const VybeReport({
    required this.id,
    required this.reporterId,
    required this.targetType,
    required this.targetId,
    required this.reason,
    this.details = '',
    this.status = 'pending',
  });

  factory VybeReport.fromDoc(DocumentSnapshot<Map<String, dynamic>> doc) {
    final d = doc.data() ?? {};
    return VybeReport(
      id: doc.id,
      reporterId: (d['reporterId'] ?? '') as String,
      targetType: (d['targetType'] ?? 'post') as String,
      targetId: (d['targetId'] ?? '') as String,
      reason: (d['reason'] ?? '') as String,
      details: (d['details'] ?? '') as String,
      status: (d['status'] ?? 'pending') as String,
    );
  }
}
