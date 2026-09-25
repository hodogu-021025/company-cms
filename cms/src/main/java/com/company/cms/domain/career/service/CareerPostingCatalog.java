package com.company.cms.domain.career.service;

import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// 채용공고의 모집 기간 (서버 쪽 사본). 공고 본문은 프론트 데이터(frontend/src/data/careerPostings.ts)에 있지만,
// 지원 가능 여부·적성검사 기한·"같은 채용 기간에 한 번만 지원"은 서버가 판단해야 하므로 기간만 여기(careers/postings.json)에 둔다.
// 두 곳이 어긋나지 않도록 프론트 테스트(careerPostings.test.ts)가 이 파일과 비교한다.
@Component
public class CareerPostingCatalog {

    // 공고 한 건. deadline 이 null 이면 상시 채용
    public record Posting(String group, String id, String title, LocalDate postedOn, LocalDate deadline) {
        public boolean closedOn(LocalDate today) {
            return deadline != null && deadline.isBefore(today);
        }
    }

    private static final Pattern ENTRY = Pattern.compile(
            "\\{\\s*\"group\"\\s*:\\s*\"([a-z]+)\"\\s*,\\s*\"id\"\\s*:\\s*\"([a-z0-9-]+)\"\\s*,\\s*\"title\"\\s*:\\s*\"([^\"]+)\"\\s*,"
                    + "\\s*\"postedOn\"\\s*:\\s*\"(\\d{4}-\\d{2}-\\d{2})\"\\s*,\\s*\"deadline\"\\s*:\\s*(null|\"\\d{4}-\\d{2}-\\d{2}\")\\s*}");

    private final List<Posting> postings;

    public CareerPostingCatalog() throws IOException {
        try (InputStream in = new ClassPathResource("careers/postings.json").getInputStream()) {
            this.postings = parse(new String(in.readAllBytes(), StandardCharsets.UTF_8));
        }
    }

    // 항목 모양이 단순하고 고정이라 JSON 라이브러리 없이 읽는다. 한 항목이라도 형식이 틀리면 기동을 막는다
    static List<Posting> parse(String json) {
        List<Posting> result = new ArrayList<>();
        Matcher m = ENTRY.matcher(json);
        while (m.find()) {
            String deadline = m.group(5);
            result.add(new Posting(m.group(1), m.group(2), m.group(3), LocalDate.parse(m.group(4)),
                    "null".equals(deadline) ? null : LocalDate.parse(deadline.substring(1, deadline.length() - 1))));
        }
        long entries = json.chars().filter(c -> c == '{').count();
        if (result.isEmpty() || result.size() != entries) {
            throw new IllegalStateException("careers/postings.json 의 공고 형식이 올바르지 않습니다 (" + result.size() + "/" + entries + ")");
        }
        return List.copyOf(result);
    }

    public Optional<Posting> find(String group, String id) {
        return postings.stream().filter(p -> p.group().equals(group) && p.id().equals(id)).findFirst();
    }
}
