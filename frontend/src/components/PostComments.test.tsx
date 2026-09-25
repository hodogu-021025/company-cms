import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PostComment } from "../api/comments";

vi.mock("./LogoLoader", () => ({ LogoLoader: () => null }));
const api = vi.hoisted(() => ({ fetchComments: vi.fn(), createComment: vi.fn(), updateComment: vi.fn(), deleteComment: vi.fn() }));
vi.mock("../api/comments", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/comments")>();
  return { ...actual, fetchComments: api.fetchComments, createComment: api.createComment, updateComment: api.updateComment, deleteComment: api.deleteComment };
});

import { PostComments } from "./PostComments";

function comment(overrides: Partial<PostComment>): PostComment {
  return {
    id: 1,
    parentId: null,
    content: "댓글",
    createdAt: "2026-09-26T09:00:00",
    editedAt: null,
    deleted: false,
    authorId: 2,
    authorName: "김직원",
    anonymousLabel: null,
    mine: false,
    editable: false,
    deletable: false,
    ...overrides,
  };
}

describe("PostComments", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.createComment.mockResolvedValue(comment({ id: 99 }));
    api.deleteComment.mockResolvedValue(undefined);
  });

  it("댓글이 없으면 빈 상태 카드를 보여주고, 누르면 입력 칸이 열리며, 등록하면 목록을 다시 읽는다", async () => {
    api.fetchComments.mockResolvedValueOnce([]).mockResolvedValueOnce([comment({ id: 99, content: "첫 댓글", mine: true, editable: true, deletable: true })]);
    render(<PostComments postId={5} />);
    // 처음에는 입력 칸이 없고, 빈 카드를 누르면 그 아래에 열린다 (바로 입력할 수 있게 포커스)
    const empty = await screen.findByRole("button", { name: "첫 댓글을 남겨 보세요." });
    expect(screen.queryByRole("textbox", { name: "댓글을 입력하세요" })).toBeNull();
    await userEvent.click(empty);
    expect(screen.queryByRole("button", { name: "첫 댓글을 남겨 보세요." })).toBeNull();
    expect(screen.getByRole("textbox", { name: "댓글을 입력하세요" })).toHaveFocus();

    const submit = screen.getByRole("button", { name: "등록" });
    expect(submit).toBeDisabled();
    await userEvent.type(screen.getByRole("textbox", { name: "댓글을 입력하세요" }), "  첫 댓글  ");
    await userEvent.click(submit);
    expect(api.createComment).toHaveBeenCalledWith(5, "첫 댓글", null);
    expect(await screen.findByText("첫 댓글")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "댓글을 입력하세요" })).toHaveValue("");
    expect(screen.getByRole("heading", { name: "댓글 1" })).toBeInTheDocument();
  });

  it("답글은 원 댓글 아래에 들여 쓰고, 답글 버튼으로 그 댓글에 답한다", async () => {
    api.fetchComments.mockResolvedValue([
      comment({ id: 1, content: "원 댓글" }),
      comment({ id: 2, parentId: 1, content: "답글입니다", authorName: "이대리" }),
    ]);
    render(<PostComments postId={5} />);
    const replies = await screen.findByLabelText("답글");
    expect(within(replies).getByText("답글입니다")).toBeInTheDocument();
    // 답글에는 답글 버튼이 없다 (한 단계만)
    expect(screen.getAllByRole("button", { name: "답글" })).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: "답글" }));
    await userEvent.type(screen.getByRole("textbox", { name: "답글을 입력하세요" }), "저도요");
    await userEvent.click(screen.getByRole("button", { name: "답글 등록" }));
    expect(api.createComment).toHaveBeenCalledWith(5, "저도요", 1);
  });

  it("익명 글의 댓글은 글쓴이·익명 번호로 보이고, 본인에게는 실명이 괄호로 붙는다", async () => {
    api.fetchComments.mockResolvedValue([
      comment({ id: 1, anonymousLabel: "익명1", authorName: null, authorId: null, content: "남의 댓글" }),
      comment({ id: 2, anonymousLabel: "글쓴이", authorName: null, authorId: null, content: "글쓴이 답" }),
      comment({ id: 3, anonymousLabel: "익명2", authorName: "홍길동", content: "내 댓글", mine: true, editable: true, deletable: true }),
    ]);
    render(<PostComments postId={5} />);
    expect(await screen.findByText("익명1")).toBeInTheDocument();
    expect(screen.getByText("글쓴이")).toBeInTheDocument();
    expect(screen.getByText("익명2 (홍길동)")).toBeInTheDocument();
  });

  it("내 댓글은 고치고 지울 수 있고, 지운 댓글은 안내 문구만 남는다", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    // 고치기는 쓴 지 5분 안에만: 방금 쓴 댓글은 수정 버튼이 있고, 오래된 댓글은 서버가 editable 이어도 감춘다
    api.fetchComments.mockResolvedValue([
      comment({ id: 7, content: "고칠 댓글", createdAt: new Date().toISOString(), mine: true, editable: true, deletable: true }),
      comment({ id: 9, content: "오래된 내 댓글", createdAt: new Date(Date.now() - 6 * 60 * 1000).toISOString(), mine: true, editable: true, deletable: true }),
    ]);
    api.updateComment.mockResolvedValue(comment({ id: 7, content: "고친 댓글", createdAt: new Date().toISOString(), editedAt: new Date().toISOString(), mine: true, editable: true, deletable: true }));
    render(<PostComments postId={5} />);
    await screen.findByText("오래된 내 댓글");
    expect(screen.getAllByRole("button", { name: "수정" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "삭제" })).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: "수정" }));
    const box = screen.getByRole("textbox", { name: "저장" });
    await userEvent.clear(box);
    await userEvent.type(box, "고친 댓글");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(api.updateComment).toHaveBeenCalledWith(5, 7, "고친 댓글");
    expect(await screen.findByText("고친 댓글")).toBeInTheDocument();
    expect(screen.getByText(/수정됨/)).toBeInTheDocument();

    api.fetchComments.mockResolvedValue([
      comment({ id: 7, deleted: true, content: "삭제된 댓글입니다", authorName: null }),
      comment({ id: 8, parentId: 7, content: "남은 답글" }),
    ]);
    await userEvent.click(screen.getAllByRole("button", { name: "삭제" })[0]);
    expect(api.deleteComment).toHaveBeenCalledWith(5, 7);
    expect(await screen.findByText("삭제된 댓글입니다")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("heading", { name: "댓글 1" })).toBeInTheDocument());
  });
});
