package com.company.cms.domain.holiday;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;

// 공공데이터포털 "한국천문연구원_특일 정보" 의 공휴일 조회(getRestDeInfo). 해마다 확정 고시된 공휴일·대체공휴일·임시공휴일을 준다.
// 인증키는 공공데이터포털에서 활용 신청 뒤 발급받아 HOLIDAY_API_KEY 환경변수(로컬은 application-local.yml 의 app.holidays.api-key)로 넣는다.
// 키가 없으면 이 기능은 꺼지고, 관리자가 공휴일 관리에서 직접 넣는다
@Component
public class HolidayApiClient {

    private static final String ENDPOINT = "https://apis.data.go.kr/B090041/openapi/service/SpcdeInfoService/getRestDeInfo";
    private static final DateTimeFormatter LOCDATE = DateTimeFormatter.ofPattern("yyyyMMdd");

    private final String apiKey;
    private final ObjectMapper objectMapper;
    private final RestClient restClient = RestClient.create();

    public HolidayApiClient(@Value("${app.holidays.api-key:}") String apiKey, ObjectMapper objectMapper) {
        this.apiKey = apiKey == null ? "" : apiKey.strip();
        this.objectMapper = objectMapper;
    }

    public boolean isConfigured() {
        return !apiKey.isEmpty();
    }

    // 그 해의 공휴일 (날짜순). 키가 없거나 응답이 이상하면 IllegalStateException
    public List<Holidays.Holiday> fetch(int year) {
        if (!isConfigured()) throw new IllegalStateException("공휴일 API 인증키가 설정되지 않았습니다.");
        // 공공데이터포털은 "인코딩된 키"와 "디코딩된 키"를 둘 다 준다. 이미 인코딩된 키(% 가 든)는 그대로, 아니면 인코딩해 붙인다
        String key = apiKey.contains("%") ? apiKey : URLEncoder.encode(apiKey, StandardCharsets.UTF_8);
        URI uri = URI.create(ENDPOINT + "?solYear=" + year + "&numOfRows=100&_type=json&ServiceKey=" + key);
        String body;
        try {
            body = restClient.get().uri(uri).retrieve().body(String.class);
        } catch (RestClientException e) {
            throw new IllegalStateException("공휴일 API 에 연결하지 못했습니다. 잠시 뒤 다시 시도해주세요.", e);
        }
        return parse(body);
    }

    // 응답 JSON → 공휴일 목록. items.item 은 여러 건이면 배열, 한 건이면 객체, 없으면 빈 문자열로 온다.
    // isHoliday 가 Y 인 것만 (공휴일이 아닌 기념일은 뺀다)
    List<Holidays.Holiday> parse(String json) {
        JsonNode root;
        try {
            root = objectMapper.readTree(json);
        } catch (RuntimeException e) {
            throw new IllegalStateException("공휴일 API 응답을 읽을 수 없습니다. 인증키를 확인해주세요.", e);
        }
        JsonNode response = root.path("response");
        String resultCode = response.path("header").path("resultCode").asText("");
        if (!resultCode.isEmpty() && !"00".equals(resultCode)) {
            throw new IllegalStateException("공휴일 API 오류: " + response.path("header").path("resultMsg").asText(resultCode));
        }
        JsonNode item = response.path("body").path("items").path("item");
        List<JsonNode> items = new ArrayList<>();
        if (item.isArray()) item.forEach(items::add);
        else if (item.isObject()) items.add(item);
        List<Holidays.Holiday> result = new ArrayList<>();
        for (JsonNode node : items) {
            if (!"Y".equalsIgnoreCase(node.path("isHoliday").asText())) continue;
            LocalDate date = LocalDate.parse(node.path("locdate").asText(), LOCDATE);
            result.add(new Holidays.Holiday(date, node.path("dateName").asText().strip()));
        }
        return result;
    }
}
