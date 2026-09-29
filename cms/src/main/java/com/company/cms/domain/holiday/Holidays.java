package com.company.cms.domain.holiday;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

// 관공서 공휴일. 설날·추석·부처님오신날은 음력이라 해마다 날짜가 달라지고 대체공휴일은 요일에 따라 생기므로,
// 계산하지 않고 표로 둔다. 화면(달력)과 계산(근무일, 휴가 일수)이 같은 표를 보도록 여기 한 곳에만 둔다.
//
// 실제 표는 DB(holidays, V45)에 있다. 관리자가 "공휴일 관리"에서 고치거나 공공데이터포털에서 가져오고,
// 서버가 켜질 때·바뀔 때 HolidayService 가 replaceAll 로 이 표를 통째로 바꿔 끼운다.
// 아래 static 블록의 2026~2027년 값은 DB 를 읽기 전(단위 테스트 등)에 쓰는 기본값이자 V45 의 초기 데이터다.
//
// 출처와 확인 사항
//  - 2026, 2027년 날짜: time.is 대한민국 달력, publicholidays.co.kr
//  - 2026-07-17 제헌절: 2026년 5월 11일 시행된 대통령령 개정으로 다시 공휴일이 됐다
//  - 2026-06-03: 제9회 전국동시지방선거. 공직선거법상 임기만료 선거일은 공휴일이다
//  - 2027-07-17 제헌절은 토요일이라 대체공휴일이 생길 수 있는데, 아직 확정 고시를 확인하지 못해 넣지 않았다
//
// 표의 마지막 해가 지나면 달력에 공휴일이 비고 근무일 계산도 달라진다. 운영에서는 매달 공공데이터포털에서 올해·내년을 가져오고,
// 키가 없으면 관리자가 공휴일 관리에서 다음 해를 넣는다.
public final class Holidays {

    // 읽기는 잠금 없이 하고, 바꿀 때는 새 표를 만들어 통째로 갈아 끼운다
    private static volatile TreeMap<LocalDate, String> byDate = new TreeMap<>();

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
        byDate.put(LocalDate.parse(date), name);
    }

    // DB 에서 읽은 표로 통째로 바꾼다 (HolidayService)
    public static void replaceAll(Map<LocalDate, String> holidays) {
        byDate = new TreeMap<>(holidays);
    }

    public static boolean isHoliday(LocalDate date) {
        return byDate.containsKey(date);
    }

    // 공휴일 이름 (공휴일이 아니면 null)
    public static String nameOf(LocalDate date) {
        return byDate.get(date);
    }

    // start~end 사이의 공휴일 (달력 한 화면이 여러 달에 걸치므로 기간으로 받는다)
    public static List<Holiday> between(LocalDate start, LocalDate end) {
        return byDate.subMap(start, true, end, true).entrySet().stream()
                .map(e -> new Holiday(e.getKey(), e.getValue()))
                .toList();
    }

    // 표에 들어 있는 마지막 날 (다음 해가 들어 있는지 확인용). 표가 비었으면 null
    public static LocalDate lastKnownDate() {
        TreeMap<LocalDate, String> current = byDate;
        return current.isEmpty() ? null : current.lastKey();
    }

    public record Holiday(LocalDate date, String name) {
    }
}
