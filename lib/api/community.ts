import type { ApiClient } from "./client";
import { isApiLocale, type ApiLocale } from "./locale";
import type { ApiResult } from "./response";

export type CommunityBoard = {
  id: string;
  boardKey: string;
  title: string;
  description: string | null;
  postCount: number;
  access: "AVAILABLE";
};

export type ThemeRoom = {
  themeId: string;
  boardId: string;
  title: string;
  description: string | null;
  imageUrl: string;
  access: "LOCKED" | "AVAILABLE";
};

export type CommunityAuthor = {
  userId: string;
  displayName: string | null;
  avatarUrl: string | null;
};

export type CommunityPostRecord = {
  id: string;
  boardId: string;
  title: string;
  body: string | null;
  containsSpoilers: boolean;
  spoilerProtected: boolean;
  createdAt: string;
  author: CommunityAuthor;
  reactionCount: number;
  myReaction: string | null;
  commentCount: number;
  contentLocale: ApiLocale;
};

export type CommunityComment = {
  id: string;
  postId: string;
  body: string;
  createdAt: string;
  parentCommentId: string | null;
  author: CommunityAuthor;
  reactionCount: number;
  myReaction: string | null;
};

export type CreatePostInput = {
  title: string;
  body: string;
  containsSpoilers: boolean;
  contentLocale: ApiLocale;
};

export type CreateLoungePostInput = {
  body: string;
  containsSpoilers: boolean;
  contentLocale: ApiLocale;
};

export type CreateCommentInput = {
  body: string;
  parentCommentId?: string | null;
};

export type ReportTargetType = "POST" | "COMMENT";

export type CommunityRepository = {
  listBoards: (locale: ApiLocale) => Promise<ApiResult<CommunityBoard[]>>;
  listThemeRooms: (locale: ApiLocale) => Promise<ApiResult<ThemeRoom[]>>;
  listPosts: (boardId: string) => Promise<ApiResult<CommunityPostRecord[]>>;
  getPost: (postId: string) => Promise<ApiResult<CommunityPostRecord>>;
  listComments: (postId: string) => Promise<ApiResult<CommunityComment[]>>;
  createPost: (boardId: string, input: CreatePostInput) => Promise<ApiResult<CommunityPostRecord>>;
  createLoungePost: (boardId: string, input: CreateLoungePostInput) => Promise<ApiResult<CommunityPostRecord>>;
  createComment: (postId: string, input: CreateCommentInput) => Promise<ApiResult<CommunityComment>>;
  reactToPost: (postId: string, reaction: string) => Promise<ApiResult<unknown>>;
  reactToComment: (commentId: string, reaction: string) => Promise<ApiResult<unknown>>;
  report: (targetType: ReportTargetType, targetId: string, reason: string) => Promise<ApiResult<unknown>>;
};

function assertCanonicalLocale(locale: ApiLocale) {
  if (!isApiLocale(locale)) throw new Error("Community requests require a canonical locale.");
}

/** Community endpoints are authenticated through the shared API client. */
export function createCommunityRepository(client: ApiClient): CommunityRepository {
  return {
    listBoards: async (locale) => {
      assertCanonicalLocale(locale);
      return client.request<CommunityBoard[]>({ path: "/api/v1/community/boards", query: { locale } });
    },
    listThemeRooms: async (locale) => {
      assertCanonicalLocale(locale);
      return client.request<ThemeRoom[]>({ path: "/api/v1/community/theme-rooms", query: { locale } });
    },
    listPosts: (boardId) => client.request<CommunityPostRecord[]>({ path: `/api/v1/community/boards/${boardId}/posts` }),
    getPost: (postId) => client.request<CommunityPostRecord>({ path: `/api/v1/community/posts/${postId}` }),
    listComments: (postId) => client.request<CommunityComment[]>({ path: `/api/v1/community/posts/${postId}/comments` }),
    createPost: (boardId, input) => {
      assertCanonicalLocale(input.contentLocale);
      return client.request<CommunityPostRecord>({ path: `/api/v1/community/boards/${boardId}/posts`, method: "POST", body: input });
    },
    createLoungePost: (boardId, input) => {
      assertCanonicalLocale(input.contentLocale);
      return client.request<CommunityPostRecord>({ path: `/api/v1/community/boards/${boardId}/lounge-posts`, method: "POST", body: input });
    },
    createComment: (postId, input) => client.request<CommunityComment>({ path: `/api/v1/community/posts/${postId}/comments`, method: "POST", body: input }),
    reactToPost: (postId, reaction) => client.request({ path: `/api/v1/community/posts/${postId}/reactions`, method: "POST", body: { reaction } }),
    reactToComment: (commentId, reaction) => client.request({ path: `/api/v1/community/comments/${commentId}/reactions`, method: "POST", body: { reaction } }),
    report: (targetType, targetId, reason) => client.request({ path: "/api/v1/community/reports", method: "POST", body: { targetType, targetId, reason } }),
  };
}

export function canReadThemeRoom(room: Pick<ThemeRoom, "access">): boolean {
  return room.access === "AVAILABLE";
}

/** A small guard for callers that would otherwise issue a room-scoped request. */
export async function requestForAvailableThemeRoom<T>(
  room: Pick<ThemeRoom, "access">,
  request: () => Promise<T>,
): Promise<T | null> {
  return canReadThemeRoom(room) ? request() : null;
}
