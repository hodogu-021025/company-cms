package com.company.cms.common.config;

import com.company.cms.common.web.AccessLogInterceptor;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
@RequiredArgsConstructor
public class WebMvcConfig implements WebMvcConfigurer {

    private final AccessLogInterceptor accessLogInterceptor;

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        // 인트라넷(직원 전용) API 는 방문자 통계 대상이 아니고, 특히 사내 채팅은 화면이 몇 초마다 폴링하므로 접속 로그에
        // 남기지 않는다 (통계에 의미 없는 행이 시간당 수천 건 쌓이고, 그 INSERT 가 원격 DB 커넥션을 차지해 정작 채팅 조회가 느려진다)
        // /error 는 스프링이 오류 응답을 만들려고 내부에서 다시 부르는 경로라 방문이 아니다 (같은 요청이 두 줄로 남는다)
        registry.addInterceptor(accessLogInterceptor).excludePathPatterns("/api/intranet/**", "/error");
    }

    // 첨부파일은 더 이상 /files/**로 직접 정적 서빙하지 않는다.
    // PostAttachmentController.download()가 카테고리 접근권한을 검사한 뒤 스트리밍하므로,
    // 여기서 별도의 ResourceHandler를 등록하면 그 검사를 우회하는 경로가 다시 생기게 된다.
}
