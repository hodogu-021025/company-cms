import { fetchTodayAttendance, type TodayAttendance } from "../../api/attendance";

// 오늘 근태 읽기를 한곳에서 한다. 근태 화면과 왼쪽 "오늘 근무" 카드가 같은 순간에 읽으면(화면 열기, 서버 신호)
// 요청을 두 번 보내지 않고 진행 중인 하나를 나눠 쓴다. 결과는 저장해 두지 않는다 (늘 서버 값을 새로 읽는다)
let inFlight: Promise<TodayAttendance> | null = null;

export function loadTodayAttendance(): Promise<TodayAttendance> {
  if (inFlight) return inFlight;
  const request = fetchTodayAttendance().finally(() => {
    if (inFlight === request) inFlight = null;
  });
  inFlight = request;
  return request;
}

export function resetTodayAttendanceCache(): void {
  inFlight = null;
}
