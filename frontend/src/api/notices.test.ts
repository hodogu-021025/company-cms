import { beforeEach, describe, expect, it, vi } from "vitest";

const client = vi.hoisted(() => ({ apiJson: vi.fn() }));
vi.mock("./client", () => ({ apiJson: client.apiJson }));

import { fetchBoardPage, fetchBoardPosts, fetchNoticePage, fetchNotices } from "./notices";

// 목록은 카테고리 slug 를 서버에 바로 넘긴다. id 를 알려고 /categories 를 먼저 부르지 않는다 (인트라넷 메인이 세 목록을 한꺼번에 읽는다)
describe("notices api", () => {
  beforeEach(() => {
    client.apiJson.mockReset();
  });

  it("공지 미리보기는 slug 로 한 번에 읽는다", async () => {
    client.apiJson.mockResolvedValue([{ id: 1 }]);
    await expect(fetchNotices(5)).resolves.toEqual([{ id: 1 }]);
    expect(client.apiJson).toHaveBeenCalledTimes(1);
    expect(client.apiJson).toHaveBeenCalledWith("/posts?categorySlug=notice&size=5");
  });

  it("번호 페이지 목록도 slug 와 말머리를 넘기고, 미리보기는 내용만 돌려준다", async () => {
    client.apiJson.mockResolvedValue({ content: [{ id: 2 }], page: 0, size: 5, totalElements: 1, totalPages: 1 });
    await fetchNoticePage(1, "IMPORTANT", 10);
    expect(client.apiJson).toHaveBeenLastCalledWith("/posts/page?categorySlug=notice&page=1&size=10&tag=IMPORTANT");
    await fetchBoardPage(0);
    expect(client.apiJson).toHaveBeenLastCalledWith("/posts/page?categorySlug=employee-board&page=0&size=10");
    await expect(fetchBoardPosts(5, "ANONYMOUS")).resolves.toEqual([{ id: 2 }]);
    expect(client.apiJson).toHaveBeenLastCalledWith("/posts/page?categorySlug=employee-board&page=0&size=5&tag=ANONYMOUS");
    expect(client.apiJson.mock.calls.every(([url]) => !String(url).startsWith("/categories"))).toBe(true);
  });
});
