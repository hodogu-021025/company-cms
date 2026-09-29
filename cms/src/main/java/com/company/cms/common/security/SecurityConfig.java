package com.company.cms.common.security;

import com.company.cms.common.security.jwt.JwtAuthenticationFilter;
import com.company.cms.common.security.stream.StreamTicketFilter;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfigurationSource;

@Configuration
@EnableWebSecurity
@RequiredArgsConstructor
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final StreamTicketFilter streamTicketFilter;
    private final CorsConfigurationSource corsConfigurationSource;

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .cors(cors -> cors.configurationSource(corsConfigurationSource))
                .csrf(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        // SSE 스트림은 응답을 비동기로 이어 쓴다. 비동기 재진입(ASYNC) 때는 요청 인증이 이미 끝났고
                        // 티켓도 소모돼 인증을 다시 세울 수 없으므로 통과시킨다 (최초 요청에서 권한 검사를 마쳤다)
                        .dispatcherTypeMatchers(DispatcherType.ASYNC).permitAll()
                        .requestMatchers("/error").permitAll()
                        .requestMatchers("/api/auth/**").permitAll()
                        // "/api/posts/**" permitAll보다 먼저 와야 함: 더 구체적인 규칙이 우선 적용되도록
                        // 순서가 중요하다. 그렇지 않으면 /api/posts/my도 permitAll에 걸려버린다.
                        .requestMatchers(HttpMethod.GET, "/api/posts/my").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/posts", "/api/posts/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/categories").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/attachments/*/download").permitAll()
                        // "/api/inquiries/*" permitAll보다 먼저 와야 함: /my, /mine처럼 로그인이 필요한
                        // 구체적인 경로가 더 일반적인 permitAll 규칙에 먼저 걸려버리지 않도록 순서가 중요하다.
                        .requestMatchers(HttpMethod.GET, "/api/inquiries/my", "/api/inquiries/mine").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/inquiries", "/api/inquiries/*").permitAll()
                        // 챗봇 미응답 질문 보고: 비회원도 챗봇을 쓰므로 로그인 없이 허용
                        .requestMatchers(HttpMethod.POST, "/api/chat/unanswered").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/chat/rules").permitAll()
                        // 채용공고 조회: 공개 페이지라 로그인 없이 (만들기·고치기는 /api/intranet/careers/postings)
                        .requestMatchers(HttpMethod.GET, "/api/careers/postings", "/api/careers/postings/**").permitAll()
                        .requestMatchers("/api/admin/**").hasRole("ADMIN")
                        // 인트라넷(일정 등)은 직원·관리자만
                        .requestMatchers("/api/intranet/**").hasAnyRole("EMPLOYEE", "MANAGER", "ADMIN")
                        .anyRequest().authenticated()
                )
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint((request, response, authException) ->
                                response.sendError(HttpServletResponse.SC_UNAUTHORIZED, "인증이 필요합니다."))
                        .accessDeniedHandler((request, response, accessDeniedException) ->
                                response.sendError(HttpServletResponse.SC_FORBIDDEN, "접근 권한이 없습니다."))
                )
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class)
                // EventSource 는 헤더를 못 붙이므로 스트림 연결만 1회용 티켓으로 인증한다
                .addFilterAfter(streamTicketFilter, JwtAuthenticationFilter.class);

        return http.build();
    }
}
