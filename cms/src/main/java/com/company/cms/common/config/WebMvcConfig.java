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
        registry.addInterceptor(accessLogInterceptor);
    }

    // 첨부파일은 더 이상 /files/**로 직접 정적 서빙하지 않는다.
    // PostAttachmentController.download()가 카테고리 접근권한을 검사한 뒤 스트리밍하므로,
    // 여기서 별도의 ResourceHandler를 등록하면 그 검사를 우회하는 경로가 다시 생기게 된다.
}
