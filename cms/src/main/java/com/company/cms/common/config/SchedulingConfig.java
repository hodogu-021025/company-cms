package com.company.cms.common.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

// @Scheduled 작업을 켠다. 지금은 인트라넷 SSE 연결의 유지 신호(IntranetStreamRegistry.heartbeat)가 쓴다.
@Configuration
@EnableScheduling
public class SchedulingConfig {
}
