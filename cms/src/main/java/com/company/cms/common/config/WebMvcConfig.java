package com.company.cms.common.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

// 방문 기록은 API 요청마다 남기지 않는다. 화면이 페이지를 열 때 보내는 방문 신호(VisitController)로만 남긴다
// (예전 요청 단위 기록은 로그인하지 않은 방문자를 놓치고 직원 업무 요청을 방문으로 셌다).
@Configuration
public class WebMvcConfig implements WebMvcConfigurer {

    // 첨부파일은 더 이상 /files/**로 직접 정적 서빙하지 않는다.
    // PostAttachmentController.download()가 카테고리 접근권한을 검사한 뒤 스트리밍하므로,
    // 여기서 별도의 ResourceHandler를 등록하면 그 검사를 우회하는 경로가 다시 생기게 된다.
}
