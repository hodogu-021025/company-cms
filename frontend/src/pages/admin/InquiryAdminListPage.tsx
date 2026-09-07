import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError, apiJson } from "../../api/client";
import type { InquiryStatus, InquirySummary, UserSummary } from "../../api/types";

const STATUS_LABEL: Record<InquiryStatus, string> = {
  PENDING: "대기중",
  IN_PROGRESS: "처리중",
  COMPLETED: "완료",
};

const STATUS_FILTERS: { label: string; value: InquiryStatus | null }[] = [
  { label: "전체", value: null },
  { label: "대기중", value: "PENDING" },
  { label: "처리중", value: "IN_PROGRESS" },
  { label: "완료", value: "COMPLETED" },
];

export function InquiryAdminListPage() {
  const [status, setStatus] = useState<InquiryStatus | null>(null);
  const [inquiries, setInquiries] = useState<InquirySummary[]>([]);
  const [employees, setEmployees] = useState<UserSummary[]>([]);
  const [selectedEmployee, setSelectedEmployee] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [assigningId, setAssigningId] = useState<number | null>(null);

  useEffect(() => {
    apiJson<UserSummary[]>("/admin/users").then(setEmployees).catch(() => setEmployees([]));
  }, []);

  function loadInquiries() {
    setLoading(true);
    setError(null);
    const query = status ? `?status=${status}` : "";
    apiJson<InquirySummary[]>(`/inquiries${query}`)
      .then(setInquiries)
      .catch(() => setError("문의 목록을 불러오지 못했습니다."))
      .finally(() => setLoading(false));
  }

  useEffect(loadInquiries, [status]);

  async function handleAssign(inquiryId: number) {
    const employeeId = selectedEmployee[inquiryId];
    if (!employeeId) return;

    setAssigningId(inquiryId);
    setError(null);
    try {
      await apiJson<void>(`/admin/inquiries/${inquiryId}/assign`, {
        method: "POST",
        body: JSON.stringify({ employeeId: Number(employeeId) }),
      });
      loadInquiries();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "담당자 배정에 실패했습니다.");
    } finally {
      setAssigningId(null);
    }
  }

  return (
    <div style={{ maxWidth: 960, margin: "40px auto" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1>문의 관리</h1>
        <Link to="/">게시판으로</Link>
      </header>

      <nav style={{ margin: "16px 0" }}>
        {STATUS_FILTERS.map((filter) => (
          <button
            key={filter.label}
            type="button"
            onClick={() => setStatus(filter.value)}
            style={{ fontWeight: status === filter.value ? "bold" : "normal" }}
          >
            {filter.label}
          </button>
        ))}
      </nav>

      {loading && <p>불러오는 중...</p>}
      {error && <p style={{ color: "crimson" }}>{error}</p>}

      {!loading && inquiries.length === 0 && <p>해당하는 문의가 없습니다.</p>}

      {!loading && inquiries.length > 0 && (
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ borderBottom: "2px solid #333", textAlign: "left" }}>
              <th>문의자</th>
              <th>제목</th>
              <th>상태</th>
              <th>담당자</th>
              <th>등록일</th>
              <th>담당자 배정</th>
            </tr>
          </thead>
          <tbody>
            {inquiries.map((inquiry) => (
              <tr key={inquiry.id} style={{ borderBottom: "1px solid #ddd" }}>
                <td>{inquiry.inquirerName}</td>
                <td>{inquiry.subject}</td>
                <td>{STATUS_LABEL[inquiry.status]}</td>
                <td>{inquiry.assignedUserName ?? "-"}</td>
                <td>{new Date(inquiry.createdAt).toLocaleDateString()}</td>
                <td>
                  <select
                    value={selectedEmployee[inquiry.id] ?? ""}
                    onChange={(e) =>
                      setSelectedEmployee((prev) => ({ ...prev, [inquiry.id]: e.target.value }))
                    }
                  >
                    <option value="">선택</option>
                    {employees.map((employee) => (
                      <option key={employee.id} value={employee.id}>
                        {employee.fullName} ({employee.department})
                      </option>
                    ))}
                  </select>{" "}
                  <button
                    type="button"
                    disabled={!selectedEmployee[inquiry.id] || assigningId === inquiry.id}
                    onClick={() => handleAssign(inquiry.id)}
                  >
                    배정
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
