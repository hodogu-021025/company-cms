import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PasswordInput } from "./PasswordInput";

describe("PasswordInput", () => {
  it("기본은 가려진 비밀번호이고, 아이콘을 누르면 평문으로 보였다가 다시 가려진다", async () => {
    const user = userEvent.setup();
    render(<PasswordInput id="pw" value="secret" onChange={() => {}} />);
    const input = document.getElementById("pw") as HTMLInputElement;

    expect(input).toHaveAttribute("type", "password");

    await user.click(screen.getByRole("button", { name: "비밀번호 표시" }));
    expect(input).toHaveAttribute("type", "text");
    expect(input).toHaveValue("secret");

    await user.click(screen.getByRole("button", { name: "비밀번호 숨기기" }));
    expect(input).toHaveAttribute("type", "password");
  });

  it("type을 제외한 input 속성과 onChange를 그대로 전달한다", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<PasswordInput id="pw" value="" onChange={onChange} autoComplete="current-password" placeholder="비밀번호" />);
    const input = screen.getByPlaceholderText("비밀번호");

    expect(input).toHaveAttribute("autocomplete", "current-password");
    await user.type(input, "a");
    expect(onChange).toHaveBeenCalled();
  });
});
