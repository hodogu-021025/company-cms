package com.company.cms;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.data.jpa.repository.config.EnableJpaAuditing;
import org.springframework.scheduling.annotation.EnableAsync;

@EnableJpaAuditing
@EnableAsync
@EnableCaching
@SpringBootApplication
public class CmsApplication {
	public static void main(String[] args) {
		// HikariCP 는 커넥션을 꺼낼 때 0.5초 이상 놀았으면 살아 있는지 먼저 물어본다(COM_PING). DB 가 원격이라 그 확인이
		// 요청마다 왕복 한 번(100ms+)을 더 쓰므로, 1분 안에 쓰였던 커넥션은 확인 없이 준다. 죽은 커넥션은 application.yml 의
		// keepalive-time 이 백그라운드에서 걸러낸다. HikariCP 클래스가 로드되기 전에 정해야 해서 여기서 둔다.
		System.setProperty("com.zaxxer.hikari.aliveBypassWindowMs",
				System.getProperty("com.zaxxer.hikari.aliveBypassWindowMs", "60000"));
		SpringApplication.run(CmsApplication.class, args);
	}
}