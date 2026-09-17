import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SelectMenu } from "./SelectMenu";

const options = [
  { value: "", label: "미배정" },
  { value: "1", label: "개발팀" },
];

function listPanel() {
  return screen.getByRole("listbox").parentElement as HTMLElement;
}

describe("SelectMenu", () => {
  afterEach(() => vi.restoreAllMocks());

  it("여유가 있으면 상자 왼쪽에 맞춰 목록을 연다", async () => {
    render(<SelectMenu ariaLabel="부서" value="" options={options} onChange={() => {}} minWidth={140} />);
    await userEvent.click(screen.getByRole("combobox", { name: "부서" }));
    expect(listPanel().style.left).toBe("0px");
    expect(listPanel().style.right).toBe("");
  });

  it("목록이 화면 오른쪽 밖으로 나가면 상자 오른쪽 끝에 맞춰 연다", async () => {
    // 375px 화면에서 상자가 오른쪽 끝(300px)에 있고 목록 폭이 140px 인 상황
    vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(375);
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(140);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ left: 300, right: 440, top: 0, bottom: 30, width: 140, height: 30, x: 300, y: 0, toJSON: () => ({}) });
    const onChange = vi.fn();
    render(<SelectMenu ariaLabel="부서" value="" options={options} onChange={onChange} minWidth={140} />);
    await userEvent.click(screen.getByRole("combobox", { name: "부서" }));
    expect(listPanel().style.right).toBe("0px");
    expect(listPanel().style.left).toBe("");

    // 고르면 닫히고, 다시 열 때 다시 잰다
    await userEvent.click(screen.getByRole("option", { name: "개발팀" }));
    expect(onChange).toHaveBeenCalledWith("1");
    expect(screen.queryByRole("listbox")).toBeNull();
  });
});
