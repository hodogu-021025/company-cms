package com.company.cms.common.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

// @Scheduled 작업을 켠다. 서버마다 도는 것(실시간 연결 유지 신호, 접속 로그 기록)은 각 클래스에 두고,
// DB 를 고치는 예약 작업은 BatchJobs 에 모아 app.batch-jobs.enabled 로 켜고 끈다 (개발 PC 에서는 끈다).
@Configuration
@EnableScheduling
public class SchedulingConfig {
}
