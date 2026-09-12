import messageAlarm from "../../image/message_alarm.m4a";
import { createAlertSound } from "../../lib/alertSound";

// 사내 채팅 알림음. 안 읽은 공지·메시지 수가 늘어날 때 IntranetChatButton 이 울린다.
export const chatAlertSound = createAlertSound(messageAlarm);
