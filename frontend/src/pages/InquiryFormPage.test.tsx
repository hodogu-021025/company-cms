import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("../components/Header", () => ({ Header: () => null }));
vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({ user: { userId: 1, username: "me", fullName: "김고객", email: "me@star.com", phoneNumber: "010-1234-5678", roles: ["ROLE_MEMBER"] }, loading: false }),
}));

import { InquiryFormPage } from "./InquiryFormPage";

function renderPage() {
  return render(
    <MemoryRouter>
      <InquiryFormPage />
    </MemoryRouter>,
  );
}

describe("InquiryFormPage", () => {
  it("입력칸은 서버와 같은 길이까지만 받는다", () => {
    renderPage();
    expect(document.getElementById("inquirerName")).toHaveAttribute("maxLength", "50");
    expect(document.getElementById("email")).toHaveAttribute("maxLength", "100");
    expect(document.getElementById("phone")).toHaveAttribute("maxLength", "30");
    expect(document.getElementById("subject")).toHaveAttribute("maxLength", "200");
    expect(document.getElementById("message")).toHaveAttribute("maxLength", "5000");
  });

  it("첨부는 5개까지만 받고, 넘치면 알려 준다", async () => {
    renderPage();
    const picker = screen.getByLabelText(/파일$/);
    const files = Array.from({ length: 6 }, (_, i) => new File([String(i)], `자료${i}.pdf`, { type: "application/pdf" }));
    await userEvent.upload(picker, files);
    expect(screen.getAllByRole("button", { name: /^자료\d\.pdf 삭제$/ })).toHaveLength(5);
    expect(screen.getByText("첨부파일은 5개까지 올릴 수 있습니다.")).toBeInTheDocument();
  });
});
