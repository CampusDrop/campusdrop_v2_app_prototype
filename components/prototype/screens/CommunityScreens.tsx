"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { communityPosts, themes } from "@/lib/prototype/data";
import type { CommunityPost } from "@/lib/prototype/types";
import { toOutboundLocale } from "@/lib/api/locale";
import type { ApiFailure } from "@/lib/api/response";
import {
  canReadThemeRoom,
  createCommunityRepository,
  type CommunityBoard,
  type CommunityComment,
  type CommunityPostRecord,
  type ThemeRoom,
} from "@/lib/api/community";
import { usePrototypeDataSource } from "../ApiFoundationProvider";
import { useDemo } from "../DemoProvider";
import { Tag } from "../ui";

type Loadable<T> = { state: "loading" } | { state: "ready"; value: T } | { state: "failed"; error: ApiFailure };

function initialLoad<T>(): Loadable<T> {
  return { state: "loading" };
}

function relativeDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("ko", { month: "short", day: "numeric" }).format(date);
}

function failureMessage(error: ApiFailure) {
  if (error.kind === "CONFLICT" && error.code === "REPORT_EXISTS") return "이미 신고한 콘텐츠예요.";
  if (error.kind === "VALIDATION") return "입력 내용을 확인해 주세요.";
  if (error.kind === "NETWORK") return "네트워크를 확인한 뒤 다시 시도해 주세요.";
  return "커뮤니티 정보를 불러오지 못했어요.";
}

function CommunityAccessScreen({ error }: { error: ApiFailure }) {
  const router = useRouter();
  if (error.kind === "AUTHENTICATION_REQUIRED") {
    return <div className="center-screen community-lock"><b>🔐</b><h1>로그인이 필요해요</h1><p>커뮤니티는 로그인한 사용자만 이용할 수 있어요.</p><button className="primary" onClick={() => router.push("/auth")}>로그인하기</button></div>;
  }
  if (error.kind === "VERIFICATION_REQUIRED" && error.code === "THEME_ROOM_COMPLETION_REQUIRED") {
    return <div className="center-screen community-lock"><b>🔒</b><Tag>완료 인증 필요</Tag><h1>이 테마방은<br />완료한 탐사원 전용이에요</h1><p>테마를 완료하면 게시글과 댓글을 볼 수 있어요.</p><button className="primary" onClick={() => router.push("/community")}>테마방 목록으로</button></div>;
  }
  if (error.kind === "VERIFICATION_REQUIRED") {
    return <div className="center-screen community-lock"><b>🎓</b><Tag>학교 인증 필요</Tag><h1>학교 인증 후<br />커뮤니티를 이용할 수 있어요</h1><p>안전한 학교 커뮤니티를 위해 인증된 사용자만 읽고 쓸 수 있어요.</p><button className="primary" onClick={() => router.push("/verification")}>학교 인증하기</button></div>;
  }
  return <div className="center-screen community-lock"><b>⚠️</b><h1>잠시 문제가 생겼어요</h1><p>{failureMessage(error)}</p><button className="primary" onClick={() => window.location.reload()}>다시 시도</button></div>;
}

function DemoCommunityHome() {
  const router = useRouter();
  const { state, notify } = useDemo();
  const canEnterTheme = (themeId: string) => state.completed && themeId === "missing-key";
  return (
    <div className="screen community-home">
      <section className="community-intro"><p className="eyebrow">CAMPUS LOUNGE</p><h1>같이 푼 사람들과<br />다음 이야기를 나눠요</h1><p>일반 게시판은 모두에게 열려 있고, 테마방은 직접 완료한 탐사원만 입장할 수 있어요.</p></section>
      <button className="general-room-card" onClick={() => router.push("/community/general")}><span>☕</span><div><Tag tone="mint">누구나 입장</Tag><h2>캠퍼스 라운지</h2><p>탐험대 모집, 학교 생활, 자유로운 이야기</p></div><i>›</i></button>
      <section className="content-section"><div className="section-title"><div><p className="eyebrow">THEME ROOMS</p><h2>테마별 비밀방</h2></div><button onClick={() => router.push("/my/completed")}>완료 기록</button></div><div className="theme-room-list">{themes.map((theme) => {
        const open = canEnterTheme(theme.id);
        return <button key={theme.id} data-locked={!open} onClick={() => open ? router.push(`/community/themes/${theme.id}`) : notify("테마를 완료하면 비밀방이 열려요")}><span style={{ "--room-color": theme.color } as React.CSSProperties}>{theme.emoji}</span><div><b>{theme.title}</b><small>{open ? "완료 인증됨 · 입장 가능" : "완료한 탐사원만 입장"}</small></div><i>{open ? "›" : "🔒"}</i></button>;
      })}</div></section>
      <button className="friends-shortcut" onClick={() => router.push("/friends")}><span>♧</span><p><b>내 친구 보기</b><small>QR로 추가한 친구와 다시 탐험해요</small></p><i>›</i></button>
    </div>
  );
}

function RealCommunityHome() {
  const router = useRouter();
  const { state } = useDemo();
  const source = usePrototypeDataSource();
  const repository = useMemo(() => source.mode === "real" ? createCommunityRepository(source.client) : null, [source]);
  const [boards, setBoards] = useState<Loadable<CommunityBoard[]>>(initialLoad);
  const [rooms, setRooms] = useState<Loadable<ThemeRoom[]>>(initialLoad);
  const locale = toOutboundLocale(state.language);

  useEffect(() => {
    if (!repository) return;
    let active = true;
    void Promise.all([repository.listBoards(locale), repository.listThemeRooms(locale)]).then(([boardsResult, roomsResult]) => {
      if (!active) return;
      setBoards(boardsResult.ok ? { state: "ready", value: boardsResult.data } : { state: "failed", error: boardsResult.error });
      setRooms(roomsResult.ok ? { state: "ready", value: roomsResult.data } : { state: "failed", error: roomsResult.error });
    });
    return () => { active = false; };
  }, [locale, repository]);

  if (boards.state === "failed") return <CommunityAccessScreen error={boards.error} />;
  if (rooms.state === "failed") return <CommunityAccessScreen error={rooms.error} />;
  if (boards.state === "loading" || rooms.state === "loading") return <div className="center-screen"><p>커뮤니티를 불러오는 중…</p></div>;
  const general = findGeneralBoard(boards.value);
  return (
    <div className="screen community-home">
      <section className="community-intro"><p className="eyebrow">CAMPUS LOUNGE</p><h1>같이 푼 사람들과<br />다음 이야기를 나눠요</h1><p>일반 게시판은 모두에게 열려 있고, 테마방은 직접 완료한 탐사원만 입장할 수 있어요.</p></section>
      {general && <button className="general-room-card" onClick={() => router.push("/community/general")}><span>☕</span><div><Tag tone="mint">입장 가능</Tag><h2>{general.title}</h2><p>{general.description ?? `${general.postCount}개의 이야기`}</p></div><i>›</i></button>}
      <section className="content-section"><div className="section-title"><div><p className="eyebrow">THEME ROOMS</p><h2>테마별 비밀방</h2></div><button onClick={() => router.push("/my/completed")}>완료 기록</button></div><div className="theme-room-list">{rooms.value.map((room) => {
        const open = canReadThemeRoom(room);
        return <button key={room.boardId} data-locked={!open} onClick={() => router.push(`/community/themes/${room.themeId}`)}><span style={{ "--room-color": "var(--color-surface-soft)" } as React.CSSProperties}>🗝️</span><div><b>{room.title}</b><small>{open ? "완료 인증됨 · 입장 가능" : "완료한 탐사원만 입장"}</small></div><i>{open ? "›" : "🔒"}</i></button>;
      })}</div></section>
    </div>
  );
}

function findGeneralBoard(boards: CommunityBoard[]) {
  return boards.find((board) => board.boardKey === "GENERAL" || board.boardKey === "CAMPUS_LOUNGE") ?? (boards.length === 1 ? boards[0] : null);
}

export function CommunityHomeScreen() {
  const source = usePrototypeDataSource();
  return source.mode === "demo" ? <DemoCommunityHome /> : <RealCommunityHome />;
}

function DemoFeed({ scope, title, description, themed = false }: { scope: string; title: string; description: string; themed?: boolean }) {
  const { state, update, notify } = useDemo();
  const [draft, setDraft] = useState("");
  const posts = [...state.communityPosts, ...communityPosts].filter((post) => post.scope === scope);
  function submit() {
    const post: CommunityPost = { id: `my-post-${Date.now()}`, scope, author: state.nickname, content: draft.trim(), likes: 0, createdAt: "방금 전" };
    update({ communityPosts: [post, ...state.communityPosts] });
    setDraft("");
    notify("게시글을 등록했어요");
  }
  return <div className="screen community-feed"><section className={`community-room-head ${themed ? "themed" : ""}`}><div>{themed && <Tag tone="mint">✓ 완료한 탐사원 전용</Tag>}<h1>{title}</h1><p>{description}</p></div><span>{themed ? "🔐" : "☕"}</span></section><section className="post-composer"><textarea rows={3} maxLength={220} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={themed ? "완료한 사람들과 이야기해 보세요." : "탐험대 모집이나 캠퍼스 이야기를 남겨 보세요."} /><div><small>{draft.length}/220</small><button className="small-primary" disabled={draft.trim().length < 5} onClick={submit}>등록</button></div></section><div className="post-list">{posts.map((post) => <article key={post.id}><header><span>🧭</span><p><b>{post.author}</b><small>{post.createdAt}</small></p><button aria-label="게시글 메뉴">···</button></header><p>{post.content}</p><footer><button onClick={() => notify("공감했어요")}>♡ 공감 {post.likes}</button><button onClick={() => notify("댓글 기능은 다음 단계에서 연결돼요")}>말풍선 댓글</button></footer></article>)}</div></div>;
}

function RealFeed({ board, themed, themeTitle }: { board: CommunityBoard | ThemeRoom; themed: boolean; themeTitle?: string }) {
  const { state, notify } = useDemo();
  const source = usePrototypeDataSource();
  const repository = useMemo(() => source.mode === "real" ? createCommunityRepository(source.client) : null, [source]);
  const boardId = "boardId" in board ? board.boardId : board.id;
  const locale = toOutboundLocale(state.language);
  const [posts, setPosts] = useState<Loadable<CommunityPostRecord[]>>(initialLoad);
  const [draft, setDraft] = useState("");
  const [title, setTitle] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<ApiFailure | null>(null);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);

  const reloadPosts = useCallback(async () => {
    if (!repository) return;
    const result = await repository.listPosts(boardId);
    setPosts(result.ok ? { state: "ready", value: result.data } : { state: "failed", error: result.error });
  }, [boardId, repository]);

  useEffect(() => {
    if (!repository) return;
    let active = true;
    void repository.listPosts(boardId).then((result) => {
      if (!active) return;
      setPosts(result.ok ? { state: "ready", value: result.data } : { state: "failed", error: result.error });
    });
    return () => { active = false; };
  }, [boardId, repository]);
  if (posts.state === "failed") return <CommunityAccessScreen error={posts.error} />;
  if (posts.state === "loading") return <div className="center-screen"><p>게시글을 불러오는 중…</p></div>;

  async function submit() {
    if (!repository || submitting) return;
    setSubmitting(true);
    setActionError(null);
    const result = themed
      ? await repository.createPost(boardId, { title: title.trim(), body: draft.trim(), containsSpoilers: false, contentLocale: locale })
      : await repository.createLoungePost(boardId, { body: draft.trim(), containsSpoilers: false, contentLocale: locale });
    setSubmitting(false);
    if (!result.ok) { setActionError(result.error); return; }
    setDraft("");
    setTitle("");
    await reloadPosts();
    notify("게시글을 등록했어요");
  }

  const validDraft = draft.trim().length > 0 && (!themed || title.trim().length > 0);
  return <div className="screen community-feed">
    <section className={`community-room-head ${themed ? "themed" : ""}`}><div>{themed && <Tag tone="mint">✓ 완료한 탐사원 전용</Tag>}<h1>{themeTitle ?? board.title}</h1><p>{board.description ?? (themed ? "이 테마를 완료한 탐사원만 볼 수 있는 비밀방이에요." : "학교와 탐험에 관한 이야기를 자유롭게 나눠요.")}</p></div><span>{themed ? "🔐" : "☕"}</span></section>
    <section className="post-composer">{themed && <input maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="제목" />}<textarea rows={3} maxLength={themed ? 5000 : 220} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={themed ? "완료한 사람들과 이야기해 보세요." : "탐험대 모집이나 캠퍼스 이야기를 남겨 보세요."} /><div><small>{draft.length}/{themed ? 5000 : 220}</small><button className="small-primary" disabled={!validDraft || submitting} onClick={() => void submit()}>{submitting ? "등록 중…" : "등록"}</button></div></section>
    {actionError && <p className="error-card">{failureMessage(actionError)}</p>}
    <div className="post-list">{posts.value.map((post) => <RealPostCard key={post.id} post={post} repository={repository!} onUpdated={reloadPosts} onOpenComments={() => setSelectedPostId(post.id)} onFailure={setActionError} />)}</div>
    {selectedPostId && <PostDetail postId={selectedPostId} repository={repository!} onClose={() => setSelectedPostId(null)} onFailure={setActionError} />}
  </div>;
}

function RealPostCard({ post, repository, onUpdated, onOpenComments, onFailure }: { post: CommunityPostRecord; repository: ReturnType<typeof createCommunityRepository>; onUpdated: () => Promise<void>; onOpenComments: () => void; onFailure: (error: ApiFailure) => void }) {
  const [busy, setBusy] = useState(false);
  async function react() {
    if (busy) return;
    setBusy(true);
    const result = await repository.reactToPost(post.id, post.myReaction === "LIKE" ? "NONE" : "LIKE");
    setBusy(false);
    if (!result.ok) { onFailure(result.error); return; }
    await onUpdated();
  }
  async function report() {
    const result = await repository.report("POST", post.id, "Inappropriate community content");
    if (!result.ok) { onFailure(result.error); return; }
  }
  return <article><header><span>🧭</span><p><b>{post.author.displayName ?? "CampusDrop"}</b><small>{relativeDate(post.createdAt)} · {post.contentLocale}</small></p><button aria-label="게시글 신고" onClick={() => void report()}>···</button></header><b>{post.title}</b>{post.spoilerProtected ? <p data-hidden="true">스포일러가 포함된 게시글이에요.</p> : <p>{post.body}</p>}<footer><button disabled={busy} onClick={() => void react()}>{post.myReaction ? "♥" : "♡"} 공감 {post.reactionCount}</button><button onClick={onOpenComments}>말풍선 댓글 {post.commentCount}</button></footer></article>;
}

function PostDetail({ postId, repository, onClose, onFailure }: { postId: string; repository: ReturnType<typeof createCommunityRepository>; onClose: () => void; onFailure: (error: ApiFailure) => void }) {
  const [post, setPost] = useState<Loadable<CommunityPostRecord>>(initialLoad);
  const [comments, setComments] = useState<Loadable<CommunityComment[]>>(initialLoad);
  const [draft, setDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const reload = useCallback(async () => {
    const [postResult, commentResult] = await Promise.all([repository.getPost(postId), repository.listComments(postId)]);
    setPost(postResult.ok ? { state: "ready", value: postResult.data } : { state: "failed", error: postResult.error });
    setComments(commentResult.ok ? { state: "ready", value: commentResult.data } : { state: "failed", error: commentResult.error });
  }, [postId, repository]);
  useEffect(() => {
    let active = true;
    void Promise.all([repository.getPost(postId), repository.listComments(postId)]).then(([postResult, commentResult]) => {
      if (!active) return;
      setPost(postResult.ok ? { state: "ready", value: postResult.data } : { state: "failed", error: postResult.error });
      setComments(commentResult.ok ? { state: "ready", value: commentResult.data } : { state: "failed", error: commentResult.error });
    });
    return () => { active = false; };
  }, [postId, repository]);
  if (post.state === "failed") return <CommunityAccessScreen error={post.error} />;
  if (comments.state === "failed") return <CommunityAccessScreen error={comments.error} />;
  if (post.state === "loading" || comments.state === "loading") return <div className="center-screen"><p>댓글을 불러오는 중…</p></div>;
  async function submit() {
    if (!draft.trim() || submitting) return;
    setSubmitting(true);
    const result = await repository.createComment(postId, { body: draft.trim() });
    setSubmitting(false);
    if (!result.ok) { onFailure(result.error); return; }
    setDraft("");
    await reload();
  }
  async function react(comment: CommunityComment) {
    const result = await repository.reactToComment(comment.id, comment.myReaction === "LIKE" ? "NONE" : "LIKE");
    if (!result.ok) { onFailure(result.error); return; }
    await reload();
  }
  async function report(comment: CommunityComment) {
    const result = await repository.report("COMMENT", comment.id, "Inappropriate community content");
    if (!result.ok) onFailure(result.error);
  }
  return <section className="post-list"><article><header><p><b>{post.value.title}</b><small>댓글 {comments.value.length}</small></p><button aria-label="댓글 닫기" onClick={onClose}>×</button></header>{post.value.spoilerProtected ? <p data-hidden="true">스포일러가 포함된 게시글이에요.</p> : <p>{post.value.body}</p>}</article><section className="post-composer"><textarea rows={2} maxLength={2000} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="댓글을 남겨 보세요." /><div><small>{draft.length}/2000</small><button className="small-primary" disabled={!draft.trim() || submitting} onClick={() => void submit()}>{submitting ? "등록 중…" : "댓글 등록"}</button></div></section>{comments.value.map((comment) => <article key={comment.id}><header><span>🧭</span><p><b>{comment.author.displayName ?? "CampusDrop"}</b><small>{relativeDate(comment.createdAt)}</small></p><button aria-label="댓글 신고" onClick={() => void report(comment)}>···</button></header><p>{comment.body}</p><footer><button onClick={() => void react(comment)}>{comment.myReaction ? "♥" : "♡"} 공감 {comment.reactionCount}</button></footer></article>)}</section>;
}

export function GeneralCommunityScreen() {
  const source = usePrototypeDataSource();
  const { state } = useDemo();
  const repository = useMemo(() => source.mode === "real" ? createCommunityRepository(source.client) : null, [source]);
  const [boards, setBoards] = useState<Loadable<CommunityBoard[]>>(initialLoad);
  const locale = toOutboundLocale(state.language);
  useEffect(() => {
    if (!repository) return;
    let active = true;
    void repository.listBoards(locale).then((result) => { if (active) setBoards(result.ok ? { state: "ready", value: result.data } : { state: "failed", error: result.error }); });
    return () => { active = false; };
  }, [locale, repository]);
  if (source.mode === "demo") return <DemoFeed scope="general" title="캠퍼스 라운지" description="학교와 탐험에 관한 이야기를 자유롭게 나눠요." />;
  if (boards.state === "failed") return <CommunityAccessScreen error={boards.error} />;
  if (boards.state === "loading") return <div className="center-screen"><p>게시판을 불러오는 중…</p></div>;
  const board = findGeneralBoard(boards.value);
  return board ? <RealFeed board={board} themed={false} /> : <div className="center-screen"><h1>열린 게시판이 없어요</h1><p>현재 언어로 제공되는 게시판이 없어요.</p></div>;
}

export function ThemeCommunityScreen() {
  const pathname = usePathname();
  const router = useRouter();
  const source = usePrototypeDataSource();
  const { state } = useDemo();
  const themeId = pathname.split("/").at(-1) ?? "";
  const repository = useMemo(() => source.mode === "real" ? createCommunityRepository(source.client) : null, [source]);
  const [rooms, setRooms] = useState<Loadable<ThemeRoom[]>>(initialLoad);
  const locale = toOutboundLocale(state.language);
  useEffect(() => {
    if (!repository) return;
    let active = true;
    void repository.listThemeRooms(locale).then((result) => { if (active) setRooms(result.ok ? { state: "ready", value: result.data } : { state: "failed", error: result.error }); });
    return () => { active = false; };
  }, [locale, repository]);
  if (source.mode === "demo") {
    const theme = themes.find((item) => item.id === themeId) ?? themes[0];
    if (!(state.completed && theme.id === "missing-key")) return <div className="center-screen community-lock"><b>🔒</b><Tag>완료 인증 필요</Tag><h1>{theme.title}<br />비밀방이에요</h1><p>스포일러로부터 탐험 경험을 보호하기 위해 테마를 완료한 사용자만 입장할 수 있어요.</p><button className="primary" onClick={() => router.push(`/themes/${theme.id}`)}>이 테마 도전하기</button><button className="text-button" onClick={() => router.push("/community")}>다른 커뮤니티 보기</button></div>;
    return <DemoFeed scope={theme.id} title={`${theme.emoji} ${theme.title}`} description="이 테마를 완료한 탐사원만 볼 수 있는 비밀방이에요." themed />;
  }
  if (rooms.state === "failed") return <CommunityAccessScreen error={rooms.error} />;
  if (rooms.state === "loading") return <div className="center-screen"><p>테마방을 확인하는 중…</p></div>;
  const room = rooms.value.find((item) => item.themeId === themeId);
  if (!room) return <div className="center-screen"><h1>테마방을 찾을 수 없어요</h1><button className="primary" onClick={() => router.push("/community")}>커뮤니티로 돌아가기</button></div>;
  // This return happens before RealFeed mounts, so LOCKED rooms never make post,
  // detail, comment, create, reaction, or report calls.
  if (!canReadThemeRoom(room)) return <div className="center-screen community-lock"><b>🔒</b><Tag>완료 인증 필요</Tag><h1>{room.title}<br />비밀방이에요</h1><p>이 테마를 완료하면 스포일러 없는 카드 대신 실제 대화에 참여할 수 있어요.</p><button className="text-button" onClick={() => router.push("/community")}>다른 커뮤니티 보기</button></div>;
  return <RealFeed board={room} themed themeTitle={room.title} />;
}
