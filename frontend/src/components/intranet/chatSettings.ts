// 사내 채팅 설정. 브라우저(localStorage)에만 저장되어 이 기기에서만 적용된다.
export interface ChatSettings {
  // 안 읽은 공지·메시지가 늘어날 때 알림음을 낼지
  sound: boolean;
  // 알림음 크기 0(무음)~1(최대)
  volume: number;
}

const STORAGE_KEY = "intranetChatSettings";
const DEFAULTS: ChatSettings = { sound: true, volume: 0.8 };

export function getChatSettings(): ChatSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<ChatSettings>;
    const merged = { ...DEFAULTS, ...parsed };
    // 잘못 저장된 값이 있어도 0~1 사이로 맞춘다
    merged.volume = Number.isFinite(merged.volume) ? Math.min(1, Math.max(0, merged.volume)) : DEFAULTS.volume;
    return merged;
  } catch {
    return { ...DEFAULTS };
  }
}

export function setChatSettings(patch: Partial<ChatSettings>): ChatSettings {
  const next = { ...getChatSettings(), ...patch };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 저장이 막힌 환경(시크릿 모드 등)에서는 이번 세션에만 적용된다
  }
  return next;
}
