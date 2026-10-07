package com.company.cms.common.config;

import com.company.cms.domain.attendance.service.AttendanceService;
import com.company.cms.domain.career.service.AptitudeTestService;
import com.company.cms.domain.holiday.HolidayService;
import com.company.cms.domain.notification.service.NotificationService;
import com.company.cms.domain.user.service.EmailVerificationService;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

// DB 를 고치는 예약 작업을 한곳에 모은다. 처리 로직은 각 서비스에 있고, 여기서는 언제 부를지만 정한다.
//
// app.batch-jobs.enabled=false 면 이 빈을 만들지 않아 아무 작업도 돌지 않는다. 개발 PC 는 운영 DB 를 함께 쓰므로
// (SSH 터널, deploy/db/README.md) 로컬 서버에서도 돌면 같은 작업이 두 번 돈다: 적성검사 결과 메일 두 번 발송,
// 자정 초과 근무 알림 두 번 등. 그래서 application-local.yml 에서 끄고, 운영(기본값 true)에서만 돈다.
// 서버마다 따로 돌아야 하는 작업(실시간 연결 유지 신호, 접속 로그 기록)은 여기 두지 않는다.
@Component
@ConditionalOnProperty(name = "app.batch-jobs.enabled", havingValue = "true", matchIfMissing = true)
@RequiredArgsConstructor
public class BatchJobs {

    private static final Logger log = LoggerFactory.getLogger(BatchJobs.class);

    private final AttendanceService attendanceService;
    private final AptitudeTestService aptitudeTestService;
    private final HolidayService holidayService;
    private final EmailVerificationService emailVerificationService;
    private final com.company.cms.domain.user.service.RefreshTokenService refreshTokenService;
    private final NotificationService notificationService;
    private final com.company.cms.domain.career.service.CareerApplicationService careerApplicationService;
    private final com.company.cms.domain.chat.service.ChatQuestionService chatQuestionService;
    private final com.company.cms.domain.billing.BillingService billingService;
    private final com.company.cms.domain.log.service.AccessLogService accessLogService;
    private final com.company.cms.common.storage.FileDeletionRetryService fileDeletionRetryService;

    // 서버 로그로 켜져 있는지 알 수 있게 (꺼져 있으면 이 빈이 없어 아무것도 찍히지 않는다).
    // 서버가 꺼져 있던 동안(배포·재부팅) 지나간 18:00 자동 퇴근과 자정 초과 근무 종료, 05:00 구독 자동 갱신을 켜자마자 되짚는다
    @EventListener(ApplicationReadyEvent.class)
    public void announce() {
        log.info("예약 작업(BatchJobs)이 켜져 있습니다. 끄려면 app.batch-jobs.enabled=false");
        catchUpAttendance();
        catchUpRenewals();
    }

    // 05:00 에 꺼져 있었으면 다음 날 05:00 까지 기다리지 않고 바로 갱신한다 (이미 갱신된 구독은 건너뛴다)
    void catchUpRenewals() {
        try {
            billingService.renewDue();
        } catch (RuntimeException e) {
            log.warn("켜질 때 구독 자동 갱신을 되짚지 못했습니다: {}", e.getMessage());
        }
    }

    void catchUpAttendance() {
        try {
            attendanceService.autoClockOut();
            attendanceService.autoEndOvertime();
        } catch (RuntimeException e) {
            log.warn("켜질 때 근태 자동 처리를 되짚지 못했습니다: {}", e.getMessage());
        }
    }

    // 근무일 18:00: 아직 퇴근하지 않은 사람을 18:00 으로 퇴근 처리
    @Scheduled(cron = "${attendance.auto-clock-out-cron:0 0 18 * * *}", zone = "Asia/Seoul")
    public void autoClockOut() {
        attendanceService.autoClockOut();
    }

    // 자정: 끝내지 않은 초과 근무를 그 날 24:00 으로 끝내고 알림을 남긴다
    @Scheduled(cron = "${attendance.auto-end-overtime-cron:0 0 0 * * *}", zone = "Asia/Seoul")
    public void autoEndOvertime() {
        attendanceService.autoEndOvertime();
    }

    // 10분마다: 시간이 지난 적성검사와 마감이 지나도록 시작하지 않은 지원서를 불합격 처리하고 메일을 보낸다
    @Scheduled(cron = "0 */10 * * * *", zone = "Asia/Seoul")
    public void expireAptitudeTests() {
        aptitudeTestService.expireOverdue();
    }

    // 매달 1일 04:00: 공공데이터포털에서 올해와 내년 공휴일을 가져온다 (인증키가 없으면 아무것도 하지 않는다)
    @Scheduled(cron = "${app.holidays.sync-cron:0 0 4 1 * *}", zone = "Asia/Seoul")
    public void syncHolidays() {
        holidayService.syncMonthly();
    }

    // 매일 04:20: 하루 넘게 지난 이메일 인증 행 정리
    @Scheduled(cron = "0 20 4 * * *", zone = "Asia/Seoul")
    public void purgeEmailVerifications() {
        emailVerificationService.purgeStale();
    }

    // 매일 04:35: 결과가 정해진 지 보관 기간(기본 180일)이 지난 불합격·적성검사 탈락 지원서의 이력서 파일 삭제
    @Scheduled(cron = "${app.careers.resume-purge-cron:0 35 4 * * *}", zone = "Asia/Seoul")
    public void purgeExpiredResumes() {
        careerApplicationService.purgeExpiredResumes();
    }

    // 매일 04:40: 보관 기간(기본 180일)이 지난 챗봇 미응답 질문 정리
    @Scheduled(cron = "${chat.unanswered.purge-cron:0 40 4 * * *}", zone = "Asia/Seoul")
    public void purgeChatQuestions() {
        chatQuestionService.purgeOld();
    }

    // 매일 05:00: 이용 기간이 끝난 구독을 마지막 카드로 자동 갱신 결제 (모의 결제)
    @Scheduled(cron = "${app.billing.renew-cron:0 0 5 * * *}", zone = "Asia/Seoul")
    public void renewSubscriptions() {
        billingService.renewDue();
    }

    // 매일 04:50: 지우지 못했던 파일(이력서 등)을 다시 지운다
    @Scheduled(cron = "${app.storage.deletion-retry-cron:0 50 4 * * *}", zone = "Asia/Seoul")
    public void retryFileDeletions() {
        fileDeletionRetryService.retryAll();
    }

    // 매일 04:45: 보관 기간(기본 90일)이 지난 방문 기록 정리
    @Scheduled(cron = "${access-log.purge-cron:0 45 4 * * *}", zone = "Asia/Seoul")
    public void purgeAccessLogs() {
        accessLogService.purgeOld();
    }

    // 매일 04:25: 만료된 지 하루 지난 로그인 유지 토큰 기록 정리
    @Scheduled(cron = "0 25 4 * * *", zone = "Asia/Seoul")
    public void purgeRefreshTokens() {
        refreshTokenService.purgeExpired();
    }

    // 매일 04:30: 읽은 지 오래된 알림 정리
    @Scheduled(cron = "${app.notifications.purge-cron:0 30 4 * * *}", zone = "Asia/Seoul")
    public void purgeOldNotifications() {
        notificationService.purgeOldRead();
    }
}
