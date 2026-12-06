export type Language = 'en' | 'ar';
export type ThemeMode = 'light' | 'dark' | 'system';

export type ScreenRoute =
  | 'splash'
  | 'onboarding'
  | 'login'
  | 'signup'
  | 'forgot_password'
  | 'feed'
  | 'explore'
  | 'short_videos'
  | 'create_post'
  | 'communities'
  | 'community_details'
  | 'messages'
  | 'notifications'
  | 'profile'
  | 'edit_profile'
  | 'followers_following'
  | 'marketplace'
  | 'product_details'
  | 'search'
  | 'settings'
  | 'privacy_settings'
  | 'help_support'
  | 'report_content'
  | 'blocked_users'
  | 'post_details'
  | 'admin_dashboard'
  | 'creator_studio'
  | 'terms'
  | 'privacy'
  | 'not_found';

export type AdminRole = 'super_admin' | 'admin' | 'moderator';

export type AdminPermission =
  | 'manage_users'
  | 'moderate_reports'
  | 'manage_content'
  | 'manage_ads'
  | 'manage_settings'
  | 'review_verifications'
  | 'review_appeals'
  | 'view_audit_logs';

export const ALL_ADMIN_PERMISSIONS: AdminPermission[] = [
  'manage_users',
  'moderate_reports',
  'manage_content',
  'manage_ads',
  'manage_settings',
  'review_verifications',
  'review_appeals',
  'view_audit_logs',
];

export interface AdminRecord {
  uid: string;
  role: AdminRole;
  permissions: AdminPermission[];
  grantedBy: string;
  displayName?: string;
  username?: string;
  createdAt: any;
  updatedAt: any;
}

export interface SystemAuthority {
  superAdminUid: string;
  setupMethod: 'owner_provisioned' | 'admin_sdk';
  claimedAt: any;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: AdminRole;
  action: string;
  targetType: 'user' | 'post' | 'comment' | 'report' | 'product' | 'community' | 'ad' | 'settings' | 'role' | 'verification' | 'appeal';
  targetId: string;
  summary: string;
  createdAt: any;
}

export interface VerificationRequest {
  id: string;
  userId: string;
  displayName: string;
  username: string;
  category: string;
  reason: string;
  portfolioUrl?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewerNote?: string;
  reviewedBy?: string;
  createdAt: any;
  updatedAt: any;
}

export interface ContentAppeal {
  id: string;
  userId: string;
  targetType: 'account_suspension' | 'post_removal' | 'product_removal';
  targetId: string;
  reason: string;
  details?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewerNote?: string;
  reviewedBy?: string;
  createdAt: any;
  updatedAt: any;
}

export interface NotificationPrefs {
  follows: boolean;
  likes: boolean;
  comments: boolean;
  mentions: boolean;
  messages: boolean;
  community: boolean;
}

export interface PrivacySettings {
  privateAccount: boolean;
  allowMessagesFrom: 'everyone' | 'followers' | 'none';
  showActivityStatus: boolean;
  showReadReceipts: boolean;
  personalizedRecommendations: boolean;
  safeContentFilter: boolean;
}

export interface UserPublic {
  uid: string;
  username: string;
  displayName: string;
  photoURL?: string;
  coverURL?: string;
  bio?: string;
  country?: string;
  interests?: string[];
  followersCount: number;
  followingCount: number;
  postsCount: number;
  isVerified: boolean;
  isSuspended: boolean;
  suspensionReason?: string;
  isPrivateAccount?: boolean;
  lastFollowTargetId?: string;
  lastPostId?: string;
  createdAt: any;
  updatedAt: any;
}

export interface BlockRecord {
  id: string;
  blockerId: string;
  blockedId: string;
  createdAt: any;
}

export interface FollowerPostIndex {
  id: string;
  postId: string;
  authorId: string;
  createdAt: any;
}

export interface UserPrivate {
  uid: string;
  email?: string;
  blockedUserIds?: string[];
  savedPostIds?: string[];
  language: Language;
  theme: ThemeMode;
  notificationPrefs?: NotificationPrefs;
  privacySettings?: PrivacySettings;
  subscriptionTier: 'free' | 'pro' | 'creator';
  updatedAt: any;
}

export type PostType = 'text' | 'image' | 'multi_image' | 'video';
export type PostPrivacy = 'public' | 'followers' | 'private';

export interface Post {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorPhoto?: string;
  authorVerified?: boolean;
  type: PostType;
  content: string;
  mediaUrls?: string[];
  hashtags?: string[];
  mentions?: string[];
  communityId?: string;
  privacy: PostPrivacy;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  lastCommentId?: string;
  isSponsored?: boolean;
  createdAt: any;
  updatedAt: any;
}

export interface PostComment {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorPhoto?: string;
  content: string;
  createdAt: any;
}

export interface FollowRecord {
  id: string;
  followerId: string;
  followingId: string;
  createdAt: any;
}

export interface Community {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  coverUrl?: string;
  creatorId: string;
  membersCount: number;
  isPrivate: boolean;
  createdAt: any;
  updatedAt: any;
}

export interface CommunityMember {
  userId: string;
  displayName?: string;
  username?: string;
  photoURL?: string;
  role: 'owner' | 'moderator' | 'member';
  joinedAt: any;
}

export interface ConversationParticipantInfo {
  displayName: string;
  username: string;
  photoURL?: string;
}

export interface Conversation {
  id: string;
  participantIds: string[];
  participantSummary?: Record<string, ConversationParticipantInfo>;
  lastMessage: string;
  lastSenderId?: string;
  lastMessageAt: any;
  unreadBy?: string[];
  createdAt: any;
}

export interface DirectMessage {
  id: string;
  senderId: string;
  text?: string;
  imageUrl?: string;
  read: boolean;
  createdAt: any;
}

export type NotificationType =
  | 'follow'
  | 'like'
  | 'comment'
  | 'mention'
  | 'message'
  | 'community'
  | 'verification'
  | 'appeal'
  | 'system';

export interface NotificationItem {
  id: string;
  recipientId: string;
  actorId: string;
  actorName?: string;
  actorPhoto?: string;
  type: NotificationType;
  targetId?: string;
  message: string;
  read: boolean;
  createdAt: any;
}

export interface MarketplaceProduct {
  id: string;
  sellerId: string;
  sellerName: string;
  sellerUsername?: string;
  sellerPhoto?: string;
  title: string;
  description: string;
  price: number;
  currency: string;
  category: string;
  condition: 'new' | 'like_new' | 'used';
  location?: string;
  imageUrls?: string[];
  status: 'active' | 'sold' | 'removed';
  createdAt: any;
  updatedAt: any;
}

export interface ReportItem {
  id: string;
  reporterId: string;
  targetType: 'post' | 'user' | 'product' | 'community';
  targetId: string;
  reason: string;
  details?: string;
  status: 'pending' | 'reviewed' | 'resolved' | 'dismissed';
  reviewedBy?: string;
  createdAt: any;
  updatedAt: any;
}

export interface Advertisement {
  id: string;
  sponsorName: string;
  title: string;
  body: string;
  imageUrl?: string;
  ctaLabel?: string;
  targetUrl?: string;
  budget?: number;
  impressions?: number;
  clicks?: number;
  status: 'draft' | 'active' | 'paused';
  createdAt: any;
  updatedAt: any;
}

export interface AppSettings {
  id?: string;
  maintenanceMode: boolean;
  allowRegistrations: boolean;
  monetizationEnabled: boolean;
  featuredHashtags?: string[];
  updatedBy?: string;
  updatedAt: any;
}
