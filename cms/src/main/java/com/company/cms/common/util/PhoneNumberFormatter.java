package com.company.cms.common.util;

/**
 * 전화번호를 저장용 표준 형식으로 맞춘다. 사용자가 "01012345678", "010 1234 5678", "010-1234-5678" 어떤 식으로 넣어도
 * DB 에는 항상 하이픈이 들어간 한 가지 모양("010-1234-5678")만 남도록, 저장 직전에 서비스 계층이 호출한다.
 * 형식 통일은 DB 제약이 아니라 여기(애플리케이션)에서 하고, 이미 저장된 옛 데이터는 V6 마이그레이션이 같은 규칙으로 고쳤다.
 *
 * 지원 형태 (숫자만 추린 뒤 자릿수·앞자리로 판단):
 *  - 11자리: 010-1234-5678 (휴대폰, 0XX 지역번호 11자리도 동일)
 *  - 10자리: 02-1234-5678 (서울) / 031-123-4567 (그 외 지역·옛 휴대폰)
 *  -  9자리: 02-123-4567 (서울)
 *  -  8자리: 1588-1234 (대표번호)
 */
public final class PhoneNumberFormatter {

    private PhoneNumberFormatter() {
    }

    public static String normalize(String raw) {
        if (raw == null) {
            return null;
        }
        String digits = raw.replaceAll("\\D", "");
        if (digits.isEmpty()) {
            throw new IllegalArgumentException("전화번호 형식이 올바르지 않습니다.");
        }
        boolean seoul = digits.startsWith("02");
        return switch (digits.length()) {
            case 11 -> join(digits, 3, 4);
            case 10 -> seoul ? join(digits, 2, 4) : join(digits, 3, 3);
            case 9 -> seoul ? join(digits, 2, 3) : reject();
            case 8 -> join(digits, 4, 0);
            default -> reject();
        };
    }

    // 앞 first 자리 - 가운데 middle 자리 - 나머지. middle 이 0 이면 두 토막만 만든다.
    private static String join(String digits, int first, int middle) {
        if (middle == 0) {
            return digits.substring(0, first) + "-" + digits.substring(first);
        }
        return digits.substring(0, first) + "-" + digits.substring(first, first + middle) + "-" + digits.substring(first + middle);
    }

    private static String reject() {
        throw new IllegalArgumentException("전화번호 형식이 올바르지 않습니다.");
    }
}
