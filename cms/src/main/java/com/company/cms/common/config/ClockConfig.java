package com.company.cms.common.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Clock;
import java.time.ZoneId;

// "지금"을 빈으로 두어 시각에 따라 달라지는 로직(출퇴근 판정 등)을 테스트에서 고정할 수 있게 한다.
// 서비스 시각은 서버가 어디에 있든 한국 시간 기준이다.
@Configuration
public class ClockConfig {

    public static final ZoneId ZONE = ZoneId.of("Asia/Seoul");

    @Bean
    public Clock clock() {
        return Clock.system(ZONE);
    }
}
