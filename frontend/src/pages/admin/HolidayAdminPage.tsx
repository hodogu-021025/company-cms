import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { ApiError } from "../../api/client";
import { deleteHoliday, fetchAdminHolidays, importHolidays, saveHoliday, type AdminHolidayYear } from "../../api/holidays";
import { DatePicker } from "../../components/DatePicker";
import { EmptyStateCard } from "../../components/EmptyStateCard";
import { Header } from "../../components/Header";
import { LogoLoader } from "../../components/LogoLoader";
import { inputStyle, labelStyle, panelCardStyle } from "../../styles/shared";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError && err.message ? err.message : fallback;
}

// "2026-09-25" → "2026.09.25 (금)"
function formatDay(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return `${key.replaceAll("-", ".")} (${WEEKDAYS[new Date(y, m - 1, d).getDay()]})`;
}

// 공휴일 관리: 근무일 계산(지각·결근·휴가 일수)과 달력이 쓰는 공휴일 표. 해마다 새 공휴일을 넣거나,
// 공공데이터포털 인증키가 있으면 한 번에 가져온다 (서버가 매달 1일에도 자동으로 가져온다)
export function HolidayAdminPage() {
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [data, setData] = useState<AdminHolidayYear | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [date, setDate] = useState("");
  const [name, setName] = useState("");

  useEffect(() => {
    let cancelled = false;
    setData(null);
    fetchAdminHolidays(year)
      .then((result) => !cancelled && setData(result))
      .catch((err) => !cancelled && setError(errorMessage(err, "공휴일을 불러오지 못했습니다.")));
    return () => {
      cancelled = true;
    };
  }, [year, reloadKey]);

  async function run(action: () => Promise<unknown>, fallback: string, done?: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      if (done) setNotice(done);
      setReloadKey((k) => k + 1);
      return true;
    } catch (err) {
      setError(errorMessage(err, fallback));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!date || !name.trim()) return;
    const saved = await run(() => saveHoliday(date, name.trim()), "공휴일을 저장하지 못했습니다.");
    if (saved) {
      // 넣은 날의 해로 옮겨 바로 보이게 한다
      setYear(Number(date.slice(0, 4)));
      setDate("");
      setName("");
    }
  }

  function remove(key: string, holidayName: string) {
    if (!window.confirm(`${formatDay(key)} "${holidayName}"을(를) 공휴일에서 뺄까요? 그 날은 다시 근무일로 계산됩니다.`)) return;
    void run(() => deleteHoliday(key), "공휴일을 빼지 못했습니다.");
  }

  function importYear() {
    void (async () => {
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        const { changed } = await importHolidays(year);
        setNotice(changed === 0 ? `${year}년 공휴일이 이미 최신입니다.` : `${year}년 공휴일 ${changed}건을 새로 넣거나 고쳤습니다.`);
        setReloadKey((k) => k + 1);
      } catch (err) {
        setError(errorMessage(err, "공휴일을 가져오지 못했습니다."));
      } finally {
        setBusy(false);
      }
    })();
  }

  const canAdd = date !== "" && name.trim() !== "" && !busy;

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 1080, margin: "40px auto", padding: "0 24px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 8, flexWrap: "wrap" }}>
          <h1 style={{ margin: 0, color: "var(--color-text)" }}>공휴일 관리</h1>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button type="button" onClick={() => setYear((y) => y - 1)} aria-label="이전 해" style={navButtonStyle}>
              ‹
            </button>
            <strong style={{ minWidth: 60, textAlign: "center", fontSize: 16, color: "var(--color-text)" }}>{year}년</strong>
            <button type="button" onClick={() => setYear((y) => y + 1)} aria-label="다음 해" style={navButtonStyle}>
              ›
            </button>
            <button
              type="button"
              onClick={importYear}
              disabled={busy || !data?.apiConfigured}
              title={data && !data.apiConfigured ? "공공데이터포털 인증키(HOLIDAY_API_KEY)를 설정하면 쓸 수 있습니다" : undefined}
              style={{ ...primaryButtonStyle, opacity: busy || !data?.apiConfigured ? 0.5 : 1 }}
            >
              {year}년 가져오기
            </button>
          </div>
        </div>
        <p style={{ margin: "0 0 20px", fontSize: 14, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>
          지각·결근·휴가 일수 계산과 달력에 쓰는 공휴일입니다. 고치면 바로 반영됩니다.
          {data && (data.apiConfigured ? " 매달 1일에 공공데이터포털에서 올해와 내년을 자동으로 가져옵니다." : " 공공데이터포털 인증키가 없어 자동으로 가져오지 않으니, 새해 공휴일은 직접 넣어 주세요.")}
        </p>

        {error && <p style={{ margin: "0 0 12px", fontSize: 14, color: "var(--color-danger)" }}>{error}</p>}
        {notice && <p role="status" style={{ margin: "0 0 12px", fontSize: 14, color: "var(--color-primary)" }}>{notice}</p>}

        {/* 한 날 넣기: 이미 있는 날이면 이름이 바뀐다 */}
        <form onSubmit={add} aria-label="공휴일 추가" style={{ ...panelCardStyle, padding: 16, marginBottom: 16, display: "flex", alignItems: "flex-end", gap: 12, flexWrap: "wrap" }}>
          <div style={{ width: 180 }}>
            <span style={labelStyle}>날짜</span>
            <DatePicker value={date} onChange={setDate} ariaLabel="공휴일 날짜" style={inputStyle} />
          </div>
          <div style={{ flex: 1, minWidth: 200 }}>
            <label htmlFor="holiday-name" style={labelStyle}>
              이름
            </label>
            <input id="holiday-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={50} placeholder="예: 임시공휴일, 창립기념일" style={inputStyle} />
          </div>
          <button type="submit" disabled={!canAdd} style={{ ...primaryButtonStyle, opacity: canAdd ? 1 : 0.5 }}>
            추가
          </button>
        </form>

        <section style={{ ...panelCardStyle, padding: 0 }} aria-label={`${year}년 공휴일`}>
          {data === null ? (
            <LogoLoader size={28} style={{ padding: "28px 0" }} />
          ) : data.holidays.length === 0 ? (
            <EmptyStateCard style={{ border: "none" }}>{`${year}년에 등록된 공휴일이 없습니다.`}</EmptyStateCard>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ color: "var(--color-text-muted)", fontSize: 12 }}>
                  <th style={{ ...thStyle, borderTopLeftRadius: 12 }}>날짜</th>
                  <th style={thStyle}>이름</th>
                  <th style={thStyle}>출처</th>
                  <th style={{ ...thStyle, borderTopRightRadius: 12 }}></th>
                </tr>
              </thead>
              <tbody>
                {data.holidays.map((h) => (
                  <tr key={h.date} style={{ borderTop: "1px solid var(--color-border)" }}>
                    <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>{formatDay(h.date)}</td>
                    <td style={tdStyle}>{h.name}</td>
                    <td style={{ ...tdStyle, whiteSpace: "nowrap", color: "var(--color-text-muted)" }}>{h.source === "API" ? "공공데이터" : "직접 입력"}</td>
                    <td style={{ ...tdStyle, textAlign: "right", whiteSpace: "nowrap" }}>
                      <button type="button" onClick={() => remove(h.date, h.name)} disabled={busy} aria-label={`${h.date} ${h.name} 빼기`} style={{ ...linkButtonStyle, color: "var(--color-danger)" }}>
                        빼기
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </div>
  );
}

const thStyle: CSSProperties = { textAlign: "left", fontWeight: 600, padding: "10px 14px", whiteSpace: "nowrap", backgroundColor: "var(--color-button-bg)" };
const tdStyle: CSSProperties = { padding: "10px 14px", color: "var(--color-text)" };
const linkButtonStyle: CSSProperties = { padding: 0, border: "none", background: "transparent", color: "var(--color-primary)", fontWeight: 600, cursor: "pointer", fontFamily: "inherit", fontSize: 13 };
const primaryButtonStyle: CSSProperties = { padding: "9px 16px", fontSize: 14, fontWeight: 700, borderRadius: 8, border: "none", backgroundColor: "var(--color-primary)", color: "var(--color-primary-text)", cursor: "pointer", fontFamily: "inherit" };
const navButtonStyle: CSSProperties = { width: 32, height: 32, borderRadius: 8, border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface)", color: "var(--color-text)", cursor: "pointer", fontSize: 16 };
