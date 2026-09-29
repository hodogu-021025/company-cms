package com.company.cms.domain.holiday;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;

// 공공데이터포털 특일 정보 응답 읽기 (네트워크 없이 응답 모양만 확인)
class HolidayApiClientTest {

    private final HolidayApiClient client = new HolidayApiClient("", JsonMapper.builder().build());

    @Test
    void 여러_건이면_배열로_오고_공휴일만_골라_날짜와_이름을_읽는다() {
        String json = """
            {"response":{"header":{"resultCode":"00","resultMsg":"NORMAL SERVICE."},
             "body":{"items":{"item":[
               {"dateKind":"01","dateName":"신정","isHoliday":"Y","locdate":20280101,"seq":1},
               {"dateKind":"01","dateName":"식목일","isHoliday":"N","locdate":20280405,"seq":1},
               {"dateKind":"01","dateName":"추석","isHoliday":"Y","locdate":20281003,"seq":1}
             ]},"numOfRows":100,"pageNo":1,"totalCount":3}}}
            """;
        assertEquals(List.of(
                new Holidays.Holiday(LocalDate.of(2028, 1, 1), "신정"),
                new Holidays.Holiday(LocalDate.of(2028, 10, 3), "추석")), client.parse(json));
    }

    @Test
    void 한_건이면_객체로_오고_없으면_빈_문자열로_온다() {
        String one = """
            {"response":{"header":{"resultCode":"00"},"body":{"items":{"item":{"dateName":"성탄절","isHoliday":"Y","locdate":20281225}},"totalCount":1}}}
            """;
        assertEquals(List.of(new Holidays.Holiday(LocalDate.of(2028, 12, 25), "성탄절")), client.parse(one));
        String none = """
            {"response":{"header":{"resultCode":"00"},"body":{"items":"","totalCount":0}}}
            """;
        assertEquals(List.of(), client.parse(none));
    }

    @Test
    void 오류_코드나_읽을_수_없는_응답은_알려준다() {
        String error = """
            {"response":{"header":{"resultCode":"30","resultMsg":"SERVICE KEY IS NOT REGISTERED ERROR."}}}
            """;
        assertThrows(IllegalStateException.class, () -> client.parse(error));
        assertThrows(IllegalStateException.class, () -> client.parse("<OpenAPI_ServiceResponse>인증키 오류</OpenAPI_ServiceResponse>"));
        assertFalse(client.isConfigured());
    }
}
