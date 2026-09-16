package com.company.cms;

import com.company.cms.domain.holiday.Holidays;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class HolidaysTest {

    @Test
    void 음력_공휴일과_대체공휴일이_날짜별로_들어_있다() {
        assertEquals("추석", Holidays.nameOf(LocalDate.of(2026, 9, 25)));
        assertEquals("설날", Holidays.nameOf(LocalDate.of(2026, 2, 17)));
        assertEquals("대체공휴일", Holidays.nameOf(LocalDate.of(2026, 3, 2)));
        // 2026년에 다시 공휴일이 된 제헌절과, 공직선거법상 공휴일인 지방선거일
        assertEquals("제헌절", Holidays.nameOf(LocalDate.of(2026, 7, 17)));
        assertEquals("지방선거일", Holidays.nameOf(LocalDate.of(2026, 6, 3)));
    }

    @Test
    void 공휴일이_아닌_날은_비어_있다() {
        assertFalse(Holidays.isHoliday(LocalDate.of(2026, 9, 23)));
        assertNull(Holidays.nameOf(LocalDate.of(2026, 7, 16)));
    }

    @Test
    void 기간으로_뽑으면_그_안의_공휴일만_날짜순으로_나온다() {
        List<Holidays.Holiday> chuseok = Holidays.between(LocalDate.of(2026, 9, 1), LocalDate.of(2026, 9, 30));

        assertEquals(List.of(
                new Holidays.Holiday(LocalDate.of(2026, 9, 24), "추석 연휴"),
                new Holidays.Holiday(LocalDate.of(2026, 9, 25), "추석"),
                new Holidays.Holiday(LocalDate.of(2026, 9, 26), "추석 연휴")), chuseok);
        assertEquals(List.of(), Holidays.between(LocalDate.of(2026, 11, 1), LocalDate.of(2026, 11, 30)));
    }

    @Test
    void 표가_앞으로_석_달_이상을_덮고_있다() {
        // 표가 끝나면 달력에 공휴일이 사라지고 근무일 계산도 달라진다. 이 테스트가 먼저 실패해 다음 해를 넣게 한다
        LocalDate needUntil = LocalDate.now().plusMonths(3);
        assertTrue(Holidays.lastKnownDate().isAfter(needUntil),
                "공휴일 표가 " + Holidays.lastKnownDate() + " 까지뿐입니다. Holidays 에 다음 해를 추가하세요.");
    }
}
