package com.company.cms.domain.holiday;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

// 관공서 공휴일. 설날·추석·부처님오신날은 음력이라 해마다 날짜가 달라지고 대체공휴일은 요일에 따라 생기므로,
// 계산하지 않고 표로 둔다. 화면(달력)과 계산(근무일, 휴가 일수)이 같은 표를 보도록 여기 한 곳에만 둔다.
//
// 출처와 확인 사항
//  - 2026, 2027년 날짜: time.is 대한민국 달력, publicholidays.co.kr
//  - 2026-07-17 제헌절: 2026년 5월 11일 시행된 대통령령 개정으로 다시 공휴일이 됐다
//  - 2026-06-03: 제9회 전국동시지방선거. 공직선거법상 임기만료 선거일은 공휴일이다
//  - 2027-07-17 제헌절은 토요일이라 대체공휴일이 생길 수 있는데, 아직 확정 고시를 확인하지 못해 넣지 않았다
//
// 표의 마지막 해가 지나면 달력에 공휴일이 비고 근무일 계산도 달라진다. 연말에 다음 해를 추가한다
// (HolidaysTest 가 "올해와 내년이 들어 있는지"를 확인해 잊지 않도록 막아 준다).
public final class Holidays {

    private static final Map<LocalDate, String> BY_DATE = new TreeMap<>();

    static {
        put("2026-01-01", "신정");
        put("2026-02-16", "설날 연휴");
        put("2026-02-17", "설날");
        put("2026-02-18", "설날 연휴");
        put("2026-03-01", "삼일절");
        put("2026-03-02", "대체공휴일");
        put("2026-05-05", "어린이날");
        put("2026-05-24", "부처님오신날");
        put("2026-05-25", "대체공휴일");
        put("2026-06-03", "지방선거일");
        put("2026-06-06", "현충일");
        put("2026-07-17", "제헌절");
        put("2026-08-15", "광복절");
        put("2026-08-17", "대체공휴일");
        put("2026-09-24", "추석 연휴");
        put("2026-09-25", "추석");
        put("2026-09-26", "추석 연휴");
        put("2026-10-03", "개천절");
        put("2026-10-05", "대체공휴일");
        put("2026-10-09", "한글날");
        put("2026-12-25", "성탄절");

        put("2027-01-01", "신정");
        put("2027-02-06", "설날 연휴");
        put("2027-02-07", "설날");
        put("2027-02-08", "설날 연휴");
        put("2027-02-09", "대체공휴일");
        put("2027-03-01", "삼일절");
        put("2027-05-05", "어린이날");
        put("2027-05-13", "부처님오신날");
        put("2027-06-06", "현충일");
        put("2027-06-07", "대체공휴일");
        put("2027-07-17", "제헌절");
        put("2027-08-15", "광복절");
        put("2027-08-16", "대체공휴일");
        put("2027-09-14", "추석 연휴");
        put("2027-09-15", "추석");
        put("2027-09-16", "추석 연휴");
        put("2027-10-03", "개천절");
        put("2027-10-04", "대체공휴일");
        put("2027-10-09", "한글날");
        put("2027-10-11", "대체공휴일");
        put("2027-12-25", "성탄절");
        put("2027-12-27", "대체공휴일");
    }

    private Holidays() {
    }

    private static void put(String date, String name) {
        BY_DATE.put(LocalDate.parse(date), name);
    }

    public static boolean isHoliday(LocalDate date) {
        return BY_DATE.containsKey(date);
    }

    // 공휴일 이름 (공휴일이 아니면 null)
    public static String nameOf(LocalDate date) {
        return BY_DATE.get(date);
    }

    // start~end 사이의 공휴일 (달력 한 화면이 여러 달에 걸치므로 기간으로 받는다)
    public static List<Holiday> between(LocalDate start, LocalDate end) {
        return BY_DATE.entrySet().stream()
                .filter(e -> !e.getKey().isBefore(start) && !e.getKey().isAfter(end))
                .map(e -> new Holiday(e.getKey(), e.getValue()))
                .toList();
    }

    // 표에 들어 있는 마지막 날 (연말에 다음 해를 넣었는지 확인용)
    public static LocalDate lastKnownDate() {
        return ((TreeMap<LocalDate, String>) BY_DATE).lastKey();
    }

    public record Holiday(LocalDate date, String name) {
    }
}
